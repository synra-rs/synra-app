//! Two independent application states, real Wasm and loopback TCP connections.
//! Both peers use recording keyboards. No OS key events should ever be generated.

mod keyboard;
mod peer;

use peer::Peer;

use super::super::{
    bind_custom_events, events::dispatch_event_rpc, plugin_ui_ready, plugin_ui_rpc,
};
use serde_json::{Value, json};
use std::path::Path;
use std::time::{Duration, Instant};
use synra_core::listener::Incoming;

const ID: &str = "@synra-plugin/hotkey";
const READY: &str = "_plugin.@synra-plugin/hotkey.ready";
const LIMIT: Duration = Duration::from_secs(5);

#[tokio::test]
async fn official_hotkey_notifies_the_page_only_after_a_remote_result_is_readable() {
    exercise(false).await;
}

#[tokio::test]
async fn official_hotkey_checks_consent_at_execution_and_recovers_after_reapproval() {
    exercise(true).await;
}

async fn exercise(allow_keys: bool) {
    let path = std::env::var_os("SYNRA_HOTKEY_PACKAGE").expect("set SYNRA_HOTKEY_PACKAGE to dist");
    let phone = Peer::new(Path::new(&path), false);
    let pc = Peer::new(Path::new(&path), allow_keys);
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
    let setup = |requests: &mut Incoming| {
        std::thread::scope(|scope| {
            let query = json!({"deviceId":target,"capability":"platform:simulate-keys"});
            let worker = scope.spawn(|| probe(query));
            pc.receive(requests, "_synra.plugin.status.request");
            worker.join().unwrap().unwrap()
        })
    };
    // Stored consent and the platform's independent policy are separate checks.
    assert_eq!(setup(&mut requests), "enabled");
    let runs = match std::env::var("SYNRA_HOTKEY_PROFILE").as_deref() {
        Ok("1") => 100,
        _ => 0,
    };
    let mut samples = Vec::new();
    let last = if allow_keys { runs + 2 } else { runs };
    for index in 0..=last {
        let request_id = format!("request-{index}");
        let started = Instant::now();
        let queued = invoke(
            "hotkey.execute",
            json!({
                "requestId":request_id,"platform":"linux","shortcutId":"copy","target":target
            }),
        );
        let queued_at = started.elapsed();
        assert_eq!(queued["status"], "queued");
        let take = || invoke("hotkey.take-response", json!({"requestId":request_id}));
        if index == 0 {
            assert!(take().is_null());
        }
        if index == runs + 1 {
            // Withdraw after queueing, while the sender still sees valid setup.
            pc.withdraw_keys(&mut requests);
            assert_eq!(setup(&mut requests), "permissionRequired");
            assert!(take().is_null());
            pc.reapprove();
            assert_eq!(setup(&mut requests), "enabled");
            continue;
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
        assert_eq!(result["requestId"], request_id);
        if !allow_keys {
            assert_eq!(result["status"], "error");
            assert!(
                result["message"]
                    .as_str()
                    .unwrap()
                    .contains("simulating keys is not enabled")
            );
            pc.keyboard.assert_idle();
        } else {
            assert_eq!(result["status"], "ok");
            pc.keyboard.assert_copy();
        }
        phone.keyboard.assert_idle();
        assert!(take().is_null());
        // The first request checks the pre-delivery read and warms both guests.
        if (1..=runs).contains(&index) {
            samples.push([queued_at, forwarded_at, finished]);
        }
        if index < last {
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
            let case = if allow_keys { "recorded" } else { "denied" };
            println!("hotkey {case} n=100 start to {phase} us p50/p95/p99={us:?}");
        }
    }
}
