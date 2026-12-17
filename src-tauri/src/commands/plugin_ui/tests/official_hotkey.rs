//! Two independent application states, real Wasm and loopback TCP connections.
//! The receiver denies key simulation. No OS key events should ever be generated.

use super::super::{
    bind_custom_events, events::dispatch_event_rpc, plugin_ui_ready, plugin_ui_rpc,
};
use crate::{AppState, commands::plugins, plugin_host::DesktopHost};
use serde_json::{Value, json};
use std::net::{Ipv4Addr, SocketAddr};
use std::path::Path;
use std::sync::Arc;
use std::time::{Duration, Instant};
use synra_core::{
    dispatch::PluginSet, listener::Incoming, plugin_events::EventService, supervisor::Cancellation,
};
use synra_plugin_host::{Backend, BackendKind, engine::WasmtimeBackend};

const ID: &str = "@synra-plugin/hotkey";
const READY: &str = "_plugin.@synra-plugin/hotkey.ready";
const LIMIT: Duration = Duration::from_secs(5);
const GRANTS: [&str; 7] = [
    "device:list",
    "device:send:*",
    "platform:simulate-keys",
    "log:*",
    "action:declare:*",
    "event:emit:_plugin.@synra-plugin/hotkey.ready",
    "event:subscribe:_plugin.@synra-plugin/hotkey.*",
];

struct Peer {
    state: Arc<AppState>,
    events: Arc<EventService>,
    address: SocketAddr,
    _root: crate::testing::Root,
}

impl Peer {
    fn new(package: &Path) -> Self {
        let (root, state) = crate::testing::file_state();
        let host = Arc::new(DesktopHost::new(Arc::clone(&state.db)).with_network(&state.host));
        let events = host.events();
        let backend = WasmtimeBackend::new(BackendKind::WasmtimeCranelift).unwrap();
        let plugins = PluginSet::new(Backend::new(Arc::new(backend)), host)
            .with_event_delivery(Arc::clone(&events))
            .into_shared()
            .unwrap();
        let state = Arc::new(state.with_plugins(plugins));
        bind_custom_events(&state);
        let installed = plugins::install_directory(&state, package).unwrap();
        assert_eq!(installed.plugin_id.as_str(), ID);
        plugins::plugins_consent_respond(&state, ID, &GRANTS.map(str::to_owned)).unwrap();
        plugins::plugins_enable(&state, ID).unwrap();
        let address = state
            .host
            .lock()
            .listen_on((Ipv4Addr::LOCALHOST, 0).into())
            .unwrap();
        Self {
            state,
            events,
            address,
            _root: root,
        }
    }

    fn pair(&self, other: &Self) {
        self.state
            .db()
            .pair_device(&synra_store::Paired {
                device_id: other.state.host.lock().device_id().to_string(),
                display_name: "Loopback".to_owned(),
                platform: "windows".to_owned(),
                features: "[]".to_owned(),
                paired_at_ms: 1_000,
                address: Some(other.address.to_string()),
            })
            .unwrap();
    }

    fn incoming(&self) -> Incoming {
        Incoming::new(&self.state.host.lock(), &Cancellation::new()).unwrap()
    }

    fn receive(&self, incoming: &mut Incoming, expected: &str) {
        let host = &self.state.host;
        let stream = incoming
            .accept(Some(LIMIT))
            .unwrap()
            .expect("incoming event");
        let (dial, flags) = host.lock().dialling_parts();
        let now = synra_core::reading_millis(synra_store::sqlite::now_ms());
        let accepted = dial.accept_stream(stream, flags, now).unwrap();
        let mut link = host.lock().adopt(accepted, now).unwrap();
        link.set_read_timeout(Some(LIMIT));
        let envelope = link.receive().unwrap();
        assert_eq!(envelope.event.as_str(), expected);
        if expected == "_synra.plugin.status.request" {
            let response = synra_core::plugin_sync::answer_plugin_status(
                &self.state.db(),
                &envelope,
                host.lock().device_id(),
                synra_store::sqlite::now_ms(),
            )
            .unwrap();
            link.send(&response).unwrap();
            return;
        }
        self.events.receive_remote(&envelope, &link.peer()).unwrap();
    }
}

impl Drop for Peer {
    fn drop(&mut self) {
        self.events.stop();
    }
}

#[tokio::test]
async fn official_hotkey_notifies_the_page_only_after_a_remote_result_is_readable() {
    let path = std::env::var_os("SYNRA_HOTKEY_PACKAGE").expect("set SYNRA_HOTKEY_PACKAGE to dist");
    let phone = Peer::new(Path::new(&path));
    let pc = Peer::new(Path::new(&path));
    phone.pair(&pc);
    pc.pair(&phone);
    let mut requests = pc.incoming();
    let mut responses = phone.incoming();
    let opened = super::opened(&phone.state, ID);
    plugin_ui_ready(&phone.state, &opened.label).unwrap();
    let token = phone
        .state
        .hosted_ui
        .lock()
        .get(&opened.label)
        .unwrap()
        .nonce
        .to_string();
    let stream = dispatch_event_rpc(
        &phone.state,
        &opened.label,
        &token,
        "event.subscribe",
        &json!({"subscriptionId":1,"pattern":READY}),
    )
    .await
    .unwrap()
    .unwrap();
    let invoke = |action: &str, args: Value| {
        plugin_ui_rpc(
            &phone.state,
            &token,
            "self.invoke",
            &json!({"action":action,"args":args}),
        )
        .unwrap()
    };
    let target = pc.state.host.lock().device_id();
    let prompt = |label: &str, args| super::super::sync_prompt(&phone.state, label, &token, &args);
    assert_eq!(
        prompt(&opened.label, json!({"deviceId":target})).unwrap(),
        json!({"pluginId":ID,"deviceId":target})
    );
    assert!(prompt("main", json!({"deviceId":target})).is_err());
    assert!(prompt(&opened.label, json!({"deviceId":target,"pluginId":ID})).is_err());
    assert!(
        prompt(
            &opened.label,
            json!({"deviceId":phone.state.host.lock().device_id()})
        )
        .is_err()
    );
    let probe = |args| plugin_ui_rpc(&phone.state, &token, "device.pluginStatus", &args);
    for extra in [
        json!({"deviceId":target,"pluginId":"other"}),
        json!({"deviceId":target,"capability":"platform:control-pointer"}),
        json!({"deviceId":target,"capability":"device:send:*"}),
    ] {
        assert!(probe(extra).is_err());
    }
    std::thread::scope(|scope| {
        let worker =
            scope.spawn(|| probe(json!({"deviceId":target,"capability":"platform:simulate-keys"})));
        pc.receive(&mut requests, "_synra.plugin.status.request");
        // This checks stored consent only. The system policy below still rejects execution.
        assert_eq!(worker.join().unwrap().unwrap(), "enabled");
    });
    let runs = match std::env::var("SYNRA_HOTKEY_PROFILE").as_deref() {
        Ok("1") => 100,
        _ => 0,
    };
    let mut samples = Vec::new();
    for index in 0..=runs {
        let request_id = format!("request-{index}");
        let started = Instant::now();
        let queued = invoke(
            "hotkey.execute",
            json!({
                "requestId":request_id,"platform":"windows","shortcutId":"copy","target":target
            }),
        );
        let queued_at = started.elapsed();
        assert_eq!(queued["status"], "queued");
        let take = || invoke("hotkey.take-response", json!({"requestId":request_id}));
        if index == 0 {
            assert!(take().is_null());
        }
        pc.receive(&mut requests, "_plugin.@synra-plugin/hotkey.execute");
        let forwarded_at = started.elapsed();
        phone.receive(&mut responses, "_plugin.@synra-plugin/hotkey.response");
        let frame = tokio::time::timeout(
            LIMIT,
            dispatch_event_rpc(
                &phone.state,
                &opened.label,
                &token,
                "event.poll",
                &json!({"streamId":stream}),
            ),
        )
        .await
        .unwrap()
        .unwrap()
        .unwrap();
        assert_eq!(frame["name"], READY);
        assert_eq!(frame["payload"], json!({"requestId":request_id}));
        let result = take();
        let finished = started.elapsed();
        assert_eq!(result["status"], "error");
        assert!(
            result["message"]
                .as_str()
                .unwrap()
                .contains("simulating keys is not enabled")
        );
        assert!(take().is_null());
        // The first request checks the pre-delivery read and warms both guests.
        if index > 0 {
            samples.push([queued_at, forwarded_at, finished]);
        }
        if index < runs {
            tokio::time::sleep(Duration::from_millis(120)).await;
        }
    }
    if !samples.is_empty() {
        for (index, phase) in ["queued", "receiver dispatch", "result read"]
            .iter()
            .enumerate()
        {
            samples.sort_unstable_by_key(|sample| sample[index]);
            let us = [49, 94, 98].map(|rank| samples[rank][index].as_micros());
            println!("hotkey denied n=100 start to {phase} us p50/p95/p99={us:?}");
        }
    }
}
