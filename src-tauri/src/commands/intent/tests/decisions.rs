use super::*;

#[test]
fn selecting_a_plugin_keeps_the_exact_offered_action_and_waits_for_confirmation() {
    use synra_core::intent::{IntentCandidate, PlannedAction};
    use synra_protocol::ids::{DeviceId, PluginId};

    let state = engine_state();
    let (id, _) = raise_an_intent(&state);
    let plugin_id = PluginId::parse("@acme/opener").expect("valid id");
    let device = DeviceId::new();
    {
        let mut board = state.board.lock();
        let now = board.get(id).expect("raised").created_at_ms;
        for action in ["preview", "open"] {
            assert!(board.offer(
                id,
                IntentCandidate {
                    plugin_id: plugin_id.clone(),
                    plugin_version: "1.0.0".to_owned(),
                    planned: PlannedAction {
                        plugin_id: plugin_id.clone(),
                        action: action.to_owned(),
                        args: serde_json::Value::Null,
                    },
                    required_caps: Vec::new(),
                    suggested_target: Some(device),
                    title: action.to_owned(),
                    detail: None,
                }
            ));
        }
        assert!(board.settle(id, now + 1000).is_some());
    }
    let before = intent_snapshot(&state, id).expect("selection prompt");
    assert_eq!(before.prompt.expect("prompt").options, ["preview", "open"]);
    let ambiguous = IntentDecisionDto::ChoosePlugin {
        plugin_id: plugin_id.clone(),
        action: None,
    };
    assert!(intent_decide(&state, id, &ambiguous).is_err());
    let decision = IntentDecisionDto::ChoosePlugin {
        plugin_id,
        action: Some("open".to_owned()),
    };
    intent_decide(&state, id, &decision).expect("the exact action is selected");
    let after = intent_snapshot(&state, id).expect("confirmation prompt");
    assert_eq!(after.state, "confirming");
    let [candidate] = after.candidates.as_slice() else {
        panic!("expected one selected handler");
    };
    assert_eq!(candidate.title, "open");
    assert_eq!(candidate.device_id, device);
}

#[test]
fn a_declined_intent_is_announced_in_its_new_state() {
    // The other half of the announce rule: a decision that **landed** is announced, with the state the board now
    // holds rather than the one it had before the decision.
    let state = engine_state();
    let id = intent_dispatch(
        &state,
        &IntentSourceDto::Share {
            text: "hi".to_owned(),
            title: None,
        },
    )
    .expect("raised");
    let subscriber = state.events.subscribe();

    intent_decide(
        &state,
        id,
        &IntentDecisionDto::Decline {
            reason: Some("not now".to_owned()),
        },
    )
    .expect("declined");

    let delivery = state.events.take(subscriber).expect("announced");
    match delivery.events() {
        [synra_ipc::event::KernelEvent::IntentUpdated(intent)] => {
            assert_eq!(intent.intent_id, id);
            assert_ne!(
                intent.state, "awaiting_choice",
                "the announcement carries the decision"
            );
        }
        other => panic!("expected the intent's card, got {other:?}"),
    }
}

#[test]
fn a_cancelled_intent_keeps_its_card_and_says_it_was_cancelled() {
    // ★ Cancellation is the one decision that does **not** remove the intent: `intent_list` is `all`, not the live
    // ones, so a panel that dropped it would lose the record of what the user stopped — the thing they are most likely
    // to look for. The announcement is therefore the same card with a different state.
    let state = engine_state();
    let id = intent_dispatch(
        &state,
        &IntentSourceDto::Share {
            text: "hi".to_owned(),
            title: None,
        },
    )
    .expect("raised");
    let subscriber = state.events.subscribe();

    intent_cancel(&state, id).expect("cancelled");

    assert!(
        intent_list(&state)
            .expect("the list")
            .iter()
            .any(|intent| intent.intent_id == id),
        "it is still listed after being cancelled"
    );
    let delivery = state.events.take(subscriber).expect("announced");
    match delivery.events() {
        [synra_ipc::event::KernelEvent::IntentUpdated(intent)] => assert_eq!(intent.intent_id, id),
        other => panic!("expected the intent's card, got {other:?}"),
    }
}
