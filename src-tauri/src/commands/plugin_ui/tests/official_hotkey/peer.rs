//! Real plugin package, isolated app state and one bounded loopback listener per endpoint.
use super::{ID, LIMIT, bind_custom_events, keyboard::Keyboard};
use crate::{AppState, commands::plugins, plugin_host::DesktopHost};
use std::net::{Ipv4Addr, SocketAddr};
use std::path::Path;
use std::sync::Arc;
use std::time::Instant;
use synra_core::{
    dispatch::PluginSet, listener::Incoming, plugin_events::EventService, supervisor::Cancellation,
};
use synra_plugin_host::{Backend, BackendKind, engine::WasmtimeBackend};

const GRANTS: [&str; 7] = [
    "device:list",
    "device:send:*",
    "platform:simulate-keys",
    "log:*",
    "action:declare:*",
    "event:emit:_plugin.@synra-plugin/hotkey.ready",
    "event:subscribe:_plugin.@synra-plugin/hotkey.*",
];

pub(super) struct Peer {
    pub(super) state: Arc<AppState>,
    events: Arc<EventService>,
    address: SocketAddr,
    pub(super) keyboard: Keyboard,
    _root: crate::testing::Root,
}

impl Peer {
    pub(super) fn new(package: &Path, allow_keys: bool) -> Self {
        let root = crate::testing::Root::fresh("hotkey-package");
        synra_store::Paths::under(root.path())
            .ensure_directories()
            .unwrap();
        let state = crate::testing::state_in(&root);
        let keyboard = Keyboard::default();
        let host = Arc::new(
            DesktopHost::with_platform(Arc::clone(&state.db), keyboard.platform(allow_keys))
                .with_network(&state.host),
        );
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
            keyboard,
            _root: root,
        }
    }

    pub(super) fn withdraw_keys(&self, incoming: &mut Incoming) {
        let mut grants = GRANTS.map(str::to_owned).to_vec();
        grants.retain(|grant| grant != "platform:simulate-keys");
        let card = plugins::plugins_consent_respond(&self.state, ID, &grants).unwrap();
        // This guest imports the revoked function. The loader refuses its new
        // grant set, and the old compiled guest must no longer be reachable.
        assert_eq!(card.state, "faulted");
        assert!(
            !self
                .state
                .plugin_set()
                .unwrap()
                .lock()
                .contains(&card.plugin_id)
        );
        let before = self.events.report().unhandled;
        self.receive(incoming, "_plugin.@synra-plugin/hotkey.execute");
        let deadline = Instant::now() + LIMIT;
        while self.events.report().unhandled == before {
            assert!(Instant::now() < deadline, "expected an unhandled event");
            std::thread::sleep(std::time::Duration::from_millis(5));
        }
        self.keyboard.assert_idle();
    }

    pub(super) fn reapprove(&self) {
        let card =
            plugins::plugins_consent_respond(&self.state, ID, &GRANTS.map(str::to_owned)).unwrap();
        assert_eq!(card.state, "active");
    }

    pub(super) fn pair(&self, other: &Self) {
        self.state
            .db()
            .pair_device(&synra_store::Paired {
                device_id: other.state.host.lock().device_id().to_string(),
                display_name: "Loopback".to_owned(),
                platform: "linux".to_owned(),
                features: "[]".to_owned(),
                paired_at_ms: 1_000,
                address: Some(other.address.to_string()),
            })
            .unwrap();
    }

    pub(super) fn incoming(&self) -> Incoming {
        Incoming::new(&self.state.host.lock(), &Cancellation::new()).unwrap()
    }

    pub(super) fn receive(&self, incoming: &mut Incoming, expected: &str) {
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
