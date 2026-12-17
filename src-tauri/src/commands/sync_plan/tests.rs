//! What a plan says about each kind of peer.

use super::{PeerView, plan_for, remember};
use synra_core::plugin_sync::ConflictPolicy;
use synra_protocol::ids::{DeviceId, PluginId};
use synra_protocol::session::{PluginInstallation, PluginSetup, PluginSummary};

/// A peer holding this version and this digest, or nothing when both are `None`.
fn peer(name: &str, online: bool, version: Option<&str>, digest: Option<&str>) -> PeerView {
    let answer = online.then(|| PluginSummary {
        plugin_id: PluginId::parse("@acme/hello").expect("an id"),
        installation: version.map(|version| PluginInstallation {
            version: version.to_owned(),
            digest: digest.map(str::to_owned),
            setup: PluginSetup::Disabled,
        }),
    });
    PeerView {
        device_id: DeviceId::new(),
        display_name: name.to_owned(),
        answer,
    }
}

fn plan(peers: &[PeerView]) -> synra_ipc::dto::SyncPlanDto {
    plan_for(
        PluginId::parse("@acme/hello").expect("an id"),
        "1.2.3",
        "sha256-mine",
        peers,
        ConflictPolicy::SourceWins,
    )
}

#[test]
fn a_peer_with_the_same_bytes_needs_nothing() {
    let wanted = plan(&[peer("Study PC", true, Some("1.2.3"), Some("sha256-mine"))]);

    assert_eq!(wanted.targets.len(), 1);
    assert!(
        !wanted.targets[0].needs_artifact,
        "the same bytes are the same plugin"
    );
}

#[test]
fn a_peer_with_different_bytes_needs_the_artifact() {
    // Same version string, different digest: the case a version-only comparison would call "already synced".
    let wanted = plan(&[peer("Study PC", true, Some("1.2.3"), Some("sha256-theirs"))]);

    assert!(
        wanted.targets[0].needs_artifact,
        "different bytes are a different artifact"
    );
}

#[test]
fn a_peer_that_did_not_answer_is_reported_as_offline_and_unsynced() {
    // ★ "We could not ask" is not "it has it": dropping the row would make the panel claim a sync that never happened.
    let wanted = plan(&[peer("Study PC", false, None, None)]);

    assert_eq!(wanted.targets.len(), 1, "the device is still listed");
    assert!(wanted.targets[0].needs_artifact);
    assert!(
        !wanted.targets[0].online,
        "and the interface can see why it has not happened"
    );
    assert_eq!(wanted.targets[0].version, None);
}

#[test]
fn the_plan_names_the_plugin_and_every_device_asked() {
    let wanted = plan(&[
        peer("Study PC", true, Some("1.2.3"), Some("sha256-mine")),
        peer("Laptop", true, None, None),
    ]);

    assert_eq!(wanted.plugin_id.as_str(), "@acme/hello");
    assert_eq!(wanted.targets.len(), 2, "one row per device asked");
    assert_eq!(wanted.targets[0].display_name, "Study PC");
    assert_eq!(wanted.targets[1].display_name, "Laptop");
}

#[test]
fn current_bytes_do_not_mean_the_remote_plugin_is_enabled() {
    let wanted = plan(&[peer("Study", true, Some("1.2.3"), Some("sha256-mine"))]);
    assert_eq!(wanted.targets[0].setup, Some(PluginSetup::Disabled));
    assert!(!wanted.targets[0].needs_artifact);
}

#[test]
fn absence_clears_only_the_queried_package_and_offline_is_unknown() {
    let state = crate::testing::state();
    let db = state.db();
    db.record_sync("@acme/private", "b", "2", "private", 1)
        .unwrap();
    let installed = peer("Study", true, Some("1.2.3"), None).answer.unwrap();
    remember(&db, "b", &installed, 2).unwrap();
    let rows = db.sync_records().unwrap();
    assert_eq!(rows.len(), 2);
    assert_eq!(rows[0].digest, "");
    let absent = peer("Study", true, None, None);
    remember(&db, "b", absent.answer.as_ref().unwrap(), 3).unwrap();
    let rows = db.sync_records().unwrap();
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0].plugin_id, "@acme/private");
    let result = plan(&[absent, peer("Offline", false, None, None)]);
    assert!(result.targets[0].online);
    assert!(result.targets[0].needs_artifact);
    assert!(!result.targets[1].online);
    assert!(result.targets.iter().all(|target| target.setup.is_none()));
}
