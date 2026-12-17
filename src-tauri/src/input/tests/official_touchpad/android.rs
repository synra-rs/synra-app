//! Manual Android pairing and input with the official plugin and a recording pointer.
use super::{Effects, installed};
use crate::{commands::input, testing::android};
use parking_lot::Mutex;
use std::sync::Arc;
use synra_ipc::InputPhase;
use synra_platform::pointer::Command;

#[test]
#[ignore = "requires an Android test device and explicit terminal consent"]
fn android_touchpad_session() {
    assert!(std::env::var_os("SYNRA_NATIVE_POINTER_SMOKE").is_none());
    let target = android::target();
    let effects = Arc::new(Mutex::new(Effects::default()));
    let (_root, pc) = installed(Some(Arc::clone(&effects)));
    android::with_phone(&pc, target, || {
        eprintln!("Connect Touchpad to Synra Test PC. Type allow, status or stop.");
        loop {
            let command = android::input();
            let snapshot = pc.input.snapshot();
            match command.as_str() {
                "allow" => {
                    let Some(pending) = snapshot.session.filter(|s| s.phase == InputPhase::Pending)
                    else {
                        eprintln!("No pending request");
                        continue;
                    };
                    input::devices_input_respond(&pc, &pending.session_id.to_string(), true)
                        .unwrap();
                    eprintln!("Allowed recording pointer");
                }
                "stop" => {
                    if let Some(current) = snapshot.session {
                        input::devices_input_stop(&pc, &current.session_id.to_string()).unwrap();
                    }
                    break;
                }
                _ => {
                    let phase = snapshot.session.map(|s| s.phase);
                    let seen = effects.lock();
                    eprintln!(
                        "Phase {phase:?} commands {} released {}",
                        seen.commands.len(),
                        seen.released
                    );
                }
            }
        }
    });
    let seen = effects.lock();
    let moves = seen
        .commands
        .iter()
        .filter(|c| matches!(c, Command::Move { .. }))
        .count();
    let clicks = seen
        .commands
        .iter()
        .filter(|c| matches!(c, Command::LeftClick))
        .count();
    eprintln!(
        "Moves {moves} clicks {clicks} sessions {} released {}",
        seen.created, seen.released
    );
    assert!(moves > 0 && clicks > 0);
    assert_eq!(seen.released, seen.created);
}
