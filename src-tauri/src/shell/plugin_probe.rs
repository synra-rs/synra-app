//! Two hidden WebView opens in a dedicated Windows test profile. No input or send grants.
use std::{
    path::Path,
    sync::{Arc, mpsc},
    time::{Duration, Instant},
};

use crate::{AppState, commands::plugins};
use tauri::Manager as _;

const FIXTURE: &str = "@synra-plugin/ui-probe";
pub(super) const PROFILE: &str = "com.synra.ui-probe";
const TIMEOUT: Duration = Duration::from_secs(10);

pub(crate) struct Probe(mpsc::SyncSender<(String, Instant)>);

pub(super) fn ready(webview: &tauri::Webview) {
    if let Some(probe) = webview.try_state::<Probe>() {
        let _ = probe
            .0
            .try_send((webview.label().to_owned(), Instant::now()));
    }
}

fn prepare(state: &AppState, path: &Path) -> Result<(), String> {
    if !state
        .db()
        .paired_devices()
        .map_err(|e| e.to_string())?
        .is_empty()
    {
        return Err("plugin probe requires an unpaired profile".into());
    }
    let installed = state.db().plugins().map_err(|e| e.to_string())?;
    let report = match installed.as_slice() {
        [] => plugins::install_directory(state, path),
        [fixture] if fixture.plugin_id == FIXTURE => {
            plugins::update_directory(state, FIXTURE, path)
        }
        _ => return Err("unexpected plugins in probe profile".into()),
    }
    .map_err(|e| format!("probe install: {e:?}"))?;
    if report.plugin_id.as_str() != FIXTURE {
        return Err("expected the isolated UI fixture".into());
    }
    plugins::plugins_consent_respond(state, FIXTURE, &["device:list".to_owned()])
        .map_err(|e| format!("probe permissions: {e:?}"))?;
    plugins::plugins_enable(state, FIXTURE).map_err(|e| format!("probe enable: {e:?}"))
}

fn open(
    app: &tauri::AppHandle,
    ready: &mpsc::Receiver<(String, Instant)>,
) -> Result<Duration, String> {
    let home = app
        .get_webview_window("main")
        .ok_or("missing home window")?;
    let started = Instant::now();
    home.eval(r#"void window.__TAURI_INTERNALS__.invoke('plugin_ui_open', {pluginId:'@synra-plugin/ui-probe'})"#)
        .map_err(|e| e.to_string())?;
    let (label, at) = ready
        .recv_timeout(TIMEOUT)
        .map_err(|_| "plugin ready timeout")?;
    let window = app
        .get_webview_window(&label)
        .ok_or("plugin window closed early")?;
    let (send, closed) = mpsc::sync_channel(1);
    window.on_window_event(move |event| {
        if matches!(event, tauri::WindowEvent::Destroyed) {
            let _ = send.try_send(());
        }
    });
    window.destroy().map_err(|e| e.to_string())?;
    closed
        .recv_timeout(TIMEOUT)
        .map_err(|_| "plugin close timeout")?;
    Ok(at.duration_since(started))
}

pub(super) fn measure(app: &tauri::AppHandle, package: &Path) -> Result<(), String> {
    let state = app.state::<Arc<AppState>>();
    prepare(&state, package)?;
    let (send, receive) = mpsc::sync_channel(1);
    app.manage(Probe(send));
    let first = open(app, &receive)?;
    let second = open(app, &receive)?;
    let path = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join(format!("plugin-{}.json", std::process::id()));
    let sample = serde_json::json!({
        "firstUs": first.as_micros(),
        "reopenedUs": second.as_micros(),
    });
    std::fs::write(path, sample.to_string()).map_err(|e| e.to_string())
}
