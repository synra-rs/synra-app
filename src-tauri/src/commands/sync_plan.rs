//! Query only the package selected by the user. A failed read leaves the cached row intact.
//! A reply with no installation removes only that peer's row for this package.

use std::time::Instant;

use crate::state::{AppState, internal};
use synra_core::plugin_sync::{ConflictPolicy, RemoteState, SyncAction, ask_plugin_status, decide};
use synra_ipc::IpcError;
use synra_ipc::dto::{SyncPlanDto, SyncTarget};
use synra_protocol::limits::HELLO_TIMEOUT;
use synra_protocol::session::{PluginQuery, PluginSummary};
use synra_protocol::{DeviceId, ErrorCode, PluginId};

/// A paired device remains visible when its current status is unknown.
struct PeerView {
    device_id: DeviceId,
    display_name: String,
    answer: Option<PluginSummary>,
}

fn plan_for(
    plugin_id: PluginId,
    our_version: &str,
    our_digest: &str,
    peers: &[PeerView],
    policy: ConflictPolicy,
) -> SyncPlanDto {
    let targets = peers
        .iter()
        .map(|peer| {
            let remote = peer.answer.as_ref().map_or_else(
                || RemoteState::absent(plugin_id.clone()),
                RemoteState::from_summary,
            );
            let action = decide(our_version, our_digest, &remote, policy);
            SyncTarget {
                device_id: peer.device_id,
                display_name: peer.display_name.clone(),
                needs_artifact: matches!(action, SyncAction::Push { .. }),
                version: remote.version,
                setup: peer
                    .answer
                    .as_ref()
                    .and_then(|answer| answer.installation.as_ref())
                    .map(|row| row.setup),
                online: peer.answer.is_some(),
            }
        })
        .collect();
    SyncPlanDto { plugin_id, targets }
}

fn remember(
    db: &synra_store::SynraDb,
    peer: &str,
    answer: &PluginSummary,
    now: i64,
) -> Result<(), synra_store::DbError> {
    let id = answer.plugin_id.as_str();
    match &answer.installation {
        Some(installed) => db.record_sync(
            id,
            peer,
            &installed.version,
            installed.digest.as_deref().unwrap_or_default(),
            now,
        ),
        None => db.forget_synced_plugin(id, peer),
    }
}

/// Bind the query to a live paired identity. Never hold a host or database lock across the dial.
pub(crate) fn ask(
    state: &AppState,
    to: DeviceId,
    query: &PluginQuery,
) -> Result<PluginSummary, IpcError> {
    let address = super::peers::address_of(state, to)?;
    let now_ms = synra_store::sqlite::now_ms();
    let (parts, flags) = state.host.lock().dialling_parts();
    let dialled = synra_core::host::dial_peer(
        &parts,
        flags,
        address,
        to,
        synra_core::reading_millis(now_ms),
    )
    .map_err(|_| IpcError::unknown(ErrorCode::DeviceOffline))?;
    let mut link = dialled
        .into_link()
        .with_metrics(std::sync::Arc::clone(&state.metrics));
    let paired = || -> Result<(), IpcError> {
        if state
            .db()
            .is_paired_with(&to.to_string())
            .map_err(internal)?
        {
            Ok(())
        } else {
            Err(IpcError::unknown(ErrorCode::NotPaired))
        }
    };
    paired()?;
    let answer = ask_plugin_status(&mut link, query, now_ms, Instant::now() + HELLO_TIMEOUT)
        .map_err(|error| match error {
            synra_core::SessionError::Payload { .. } => {
                IpcError::unknown(ErrorCode::ProtocolViolation)
            }
            synra_core::SessionError::Link(synra_core::link::LinkError::TimedOut) => {
                IpcError::unknown(ErrorCode::Timeout)
            }
            _ => IpcError::unknown(ErrorCode::DeviceOffline),
        })?;
    paired()?;
    Ok(answer)
}

/// Plan sync without sharing or replacing the peer's plugin inventory.
///
/// # Errors
/// Refuses malformed plugin ids, missing source packages or unreadable local state.
pub fn plugins_sync_plan(
    state: &AppState,
    plugin_id: &str,
    target: Option<DeviceId>,
) -> Result<SyncPlanDto, IpcError> {
    let id = super::plugins::parse(plugin_id)?;
    let (version, digest) = state
        .db()
        .active_plugin_version(id.as_str())
        .map_err(internal)?
        .ok_or_else(|| {
            IpcError::unknown(ErrorCode::PluginNotInstalled)
                .with_params(serde_json::json!({"pluginId": plugin_id}))
        })?;
    // A plugin-originated request must never fall back to querying other peers.
    let devices = match target {
        Some(peer) => vec![
            state
                .db()
                .paired_device(&peer.to_string())
                .map_err(internal)?
                .filter(|row| !row.blocked)
                .ok_or_else(|| IpcError::unknown(ErrorCode::NotPaired))?,
        ],
        None => state.db().paired_devices().map_err(internal)?,
    };
    let query = PluginQuery {
        plugin_id: id,
        capability: None,
    };
    let mut peers = Vec::with_capacity(devices.len());
    for device in devices.into_iter().filter(|device| !device.blocked) {
        let Ok(to) = device.device_id.parse::<DeviceId>() else {
            continue;
        };
        let answer = match ask(state, to, &query) {
            Ok(answer) => {
                if let Err(error) = remember(
                    &state.db(),
                    &device.device_id,
                    &answer,
                    synra_store::sqlite::now_ms(),
                ) {
                    eprintln!("synra: plugin status could not be recorded: {error}");
                }
                Some(answer)
            }
            Err(error) if error.code == ErrorCode::NotPaired => continue,
            Err(_) => None,
        };
        peers.push(PeerView {
            device_id: to,
            display_name: device.display_name,
            answer,
        });
    }
    Ok(plan_for(
        query.plugin_id,
        &version,
        &digest,
        &peers,
        ConflictPolicy::NeverDowngrade,
    ))
}

#[cfg(test)]
#[path = "sync_plan/network_tests.rs"]
mod network_tests;
#[cfg(test)]
mod tests;
