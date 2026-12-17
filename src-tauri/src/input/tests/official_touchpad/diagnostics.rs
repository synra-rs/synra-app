//! Exercise the packaged guest and its local timing channel without native input.
use super::{AppState, Arc, Duration, Instant, PLUGIN, invoke, json, wait};

pub(super) fn check_move(phone: &Arc<AppState>, token: &str) {
    let start = Instant::now();
    let mut snapshot = invoke(
        phone,
        token,
        json!({"op":"frames","frames":[
            {"nowMs":0,"contacts":[{"id":1,"x":0,"y":0}]},
            {"nowMs":20,"contacts":[{"id":1,"x":12,"y":-4}],"sampleId":17},
            {"nowMs":30,"contacts":[]}
        ]}),
    );
    wait(|| {
        if snapshot.get("receipts").is_none() {
            snapshot = invoke(phone, token, json!({"op":"status"}));
        }
        snapshot.get("receipts").is_some()
    });
    let receipt = &snapshot["receipts"][0];
    assert_eq!(receipt["kind"], "move");
    assert_eq!(receipt["first"], 17);
    assert_eq!(receipt["last"], 17);
    assert!(Duration::from_micros(receipt["ageUs"].as_u64().unwrap()) <= start.elapsed());
    let next = invoke(phone, token, json!({"op":"status"}));
    assert!(next.get("receipts").is_none());
}

/// Compare an isolated ownership lookup with the full warm action path, including that lookup.
/// Neither sample includes the WebView bridge. Durations are observations, never pass criteria.
pub(super) fn profile(phone: &Arc<AppState>, token: &str) {
    let mut lookup = Vec::with_capacity(240);
    let mut calls = Vec::with_capacity(240);
    for _ in 0..240 {
        let start = Instant::now();
        assert!(phone.db().plugin_has_action(PLUGIN, "touchpad").unwrap());
        lookup.push(start.elapsed());
        let start = Instant::now();
        let snapshot = invoke(phone, token, json!({"op":"status"}));
        calls.push(start.elapsed());
        assert_eq!(snapshot["phase"], "active");
    }
    for (label, mut times) in [("action lookup", lookup), ("warm status RPC", calls)] {
        times.sort_unstable();
        println!(
            "{label} n=240 p50={:?} p95={:?} p99={:?}",
            times[119], times[227], times[237]
        );
    }
}
