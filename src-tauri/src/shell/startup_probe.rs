//! Windows benchmark of a hidden dashboard, before desktop integrations are registered.

use std::time::{Duration, Instant, SystemTime};
use tauri::{Listener as _, Manager as _};

pub(super) fn requested(app: &tauri::App) -> Result<bool, String> {
    if std::env::args_os().nth(1).as_deref() != Some(std::ffi::OsStr::new("--startup-probe")) {
        return Ok(false);
    }
    let config = app.config();
    let schemes = config
        .plugins
        .0
        .get("deep-link")
        .and_then(|config| config.pointer("/desktop/schemes"))
        .and_then(serde_json::Value::as_array);
    let expected = if std::env::var_os("SYNRA_PROBE_HOTKEY").is_some() {
        super::plugin_probe::PROFILE
    } else {
        "com.synra.startup-probe"
    };
    if config.identifier != expected || !schemes.is_some_and(Vec::is_empty) {
        return Err("startup probe requires an isolated profile and no deep links".to_owned());
    }
    Ok(true)
}

pub(super) fn observe(app: &tauri::App, started: Instant) -> Result<(), String> {
    let package = std::env::var_os("SYNRA_PROBE_HOTKEY").map(std::path::PathBuf::from);
    let hold = std::env::var("SYNRA_PROBE_HOLD_SECONDS")
        .ok()
        .and_then(|seconds| seconds.parse::<u64>().ok())
        .unwrap_or(0)
        .min(900);
    let path = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join(format!("home-{}.json", std::process::id()));
    let (send, receive) = std::sync::mpsc::channel();
    app.once("synra-home-ready", move |_| {
        let elapsed = started.elapsed();
        let wall = SystemTime::now()
            .duration_since(SystemTime::UNIX_EPOCH)
            .unwrap_or_default();
        let value = serde_json::json!({
            "builderUs": elapsed.as_micros(),
            "readyUs": wall.as_micros(),
        });
        let _ = send.send(std::fs::write(path, value.to_string()).is_ok());
    });
    let handle = app.handle().clone();
    std::thread::Builder::new()
        .name("synra-startup-probe".to_owned())
        .spawn(move || {
            if receive.recv_timeout(Duration::from_secs(15)) == Ok(true) {
                if let Some(path) = package
                    && let Err(error) = super::plugin_probe::measure(&handle, &path)
                {
                    crate::crash::note(&error);
                    handle.exit(2);
                    return;
                }
                std::thread::sleep(Duration::from_secs(hold));
                handle.exit(0);
            } else {
                handle.exit(1);
            }
        })
        .map_err(|error| error.to_string())?;
    Ok(())
}
