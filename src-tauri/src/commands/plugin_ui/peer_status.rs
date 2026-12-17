//! A page can check its own installation on one paired device. Do not expose the
//! peer's plugin inventory, package fingerprints or raw permission records.
use super::{authority, internal, require_grant};
use crate::commands::{plugins, sync_plan};
use crate::state::{AppState, HostedUi};
use serde_json::Value;
use synra_ipc::IpcError;
use synra_plugin_ui::ValidatedSession;
use synra_protocol::{DeviceId, ErrorCode, session::PluginQuery};

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Probe {
    device_id: DeviceId,
    capability: Option<String>,
}

pub(super) fn check(
    state: &AppState,
    entry: &HostedUi,
    session: &ValidatedSession,
    method: &str,
    args: &Value,
) -> Result<Value, IpcError> {
    require_grant(session, "device:list", method)?;
    let probe: Probe = serde::Deserialize::deserialize(args)
        .map_err(|_| IpcError::unknown(ErrorCode::InvalidArgument))?;
    require_grant(session, &format!("device:send:{}", probe.device_id), method)?;

    // A controller may declare a receiver-only capability without holding it locally.
    if let Some(name) = &probe.capability {
        let manifest = plugins::read_manifest(state, entry.plugin_id.as_str())
            .ok_or_else(authority::refused)?;
        if name.contains('*') || !manifest.capabilities.iter().any(|item| item.cap == *name) {
            return Err(IpcError::unknown(ErrorCode::CapabilityDenied));
        }
    }
    let query = PluginQuery {
        plugin_id: entry.plugin_id.clone(),
        capability: probe.capability,
    };
    let result = sync_plan::ask(state, probe.device_id, &query);
    if !state
        .hosted_ui
        .lock()
        .values()
        .any(|ui| ui.nonce == entry.nonce)
    {
        return Err(authority::refused());
    }
    authority::validate(state, entry)?;
    match result?.installation {
        Some(row) => serde_json::to_value(row.setup).map_err(internal),
        None => Ok(Value::from("missing")),
    }
}
#[cfg(any(feature = "tauri-shell", test))]
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Destination {
    device_id: DeviceId,
}

/// Navigation only. Identity comes from the calling window. The host must ask before sending.
#[cfg(any(feature = "tauri-shell", test))]
pub(crate) fn sync_prompt(
    state: &AppState,
    label: &str,
    token: &str,
    args: &Value,
) -> Result<Value, IpcError> {
    let nonce = token.parse().map_err(|_| authority::refused())?;
    let (entry, session) = authority::validate_page(state, label, nonce)?;
    let Destination { device_id } = serde::Deserialize::deserialize(args)
        .map_err(|_| IpcError::unknown(ErrorCode::InvalidArgument))?;
    let method = synra_ipc::PluginUiOp::DeviceOpenPluginSync.as_str();
    require_grant(&session, "device:list", method)?;
    require_grant(&session, &format!("device:send:{device_id}"), method)?;
    if !state
        .db()
        .paired_device(&device_id.to_string())
        .map_err(internal)?
        .is_some_and(|row| !row.blocked)
    {
        return Err(IpcError::unknown(ErrorCode::NotPaired));
    }
    Ok(serde_json::json!({"pluginId":entry.plugin_id,"deviceId":device_id}))
}
