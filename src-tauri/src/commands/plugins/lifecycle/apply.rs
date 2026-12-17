use super::*;

/// Brings one plugin's compiled form in line with the row the user just changed.
///
/// # Why a command calls this
///
/// Because start-up is not the only moment a plugin begins or stops running. Enabling after install, confirming the
/// capabilities of an already-enabled plugin, and updating all change the answer to "should this run", and a host that
/// only loaded at start-up would make all three require a restart. The design's lifecycle says enable is *activating*;
/// this is the function that makes that true without moving a WebView.
///
/// # Errors
///
/// The reason the engine or the manifest refused, so an enable can tell the user instead of leaving a switch on over a
/// plugin that is not running. The refusal is recorded on the load report first, so the card carries the same sentence
/// the command returns.
pub(crate) fn apply_lifecycle(state: &AppState, id: &PluginId) -> Result<(), String> {
    let Ok(plugins) = state.plugin_set() else {
        // No engine: the row is the user's decision and the card explains why nothing runs. A command that failed here
        // would make "the plugin is on but this build cannot run it" look like the switch did not take.
        return Ok(());
    };
    let revocations = revocations(state);
    let mut set = plugins.lock();
    // Match consent's lock order. A concurrent decision cannot retire a guest
    // between checking its current authority and loading its replacement.
    let allowed = state
        .db()
        .plugin_is_allowed(id.as_str())
        .map_err(|error| format!("the plugin decision could not be read: {error}"))?;
    if !allowed {
        unload(state, id, Some(set));
        return Ok(());
    }

    let activation = synra_core::plugin::activation_config(set.host().as_ref());
    // ★ A faulted plugin is retried as itself: clear the fault and call `activate` again. The old path unloaded and
    // reloaded it, which threw away the compiled artifact and the lifecycle record just to reach the same call. Only a
    // plugin the ladder actually faulted takes this path; every other reason to reload still reloads.
    let faulted = matches!(
        set.lifecycle(id).map(synra_plugin_host::Lifecycle::state),
        Some(synra_plugin_host::State::Faulted { .. })
    );
    if faulted
        && set
            .clear_fault(
                id,
                u64::try_from(synra_store::sqlite::now_ms()).unwrap_or(0),
            )
            .unwrap_or(false)
    {
        let now = u64::try_from(synra_store::sqlite::now_ms()).unwrap_or(0);
        let outcome = synra_core::plugin::reactivate_loaded(&mut set, id, &activation, now);
        drop(set);
        return match outcome {
            Ok(()) => {
                state.note_plugin_loaded(id.clone());
                Ok(())
            }
            Err(reason) => {
                plugins.lock().unload(id);
                Err(format!("it loaded but did not activate: {reason}"))
            }
        };
    }
    let outcome = {
        synra_core::plugin::load_plugin_with_config(
            &mut set,
            &state.db,
            &state.paths.plugins_dir(),
            id.as_str(),
            &revocations,
            &activation,
        )
    };
    // ★ The set's lock is gone before the report is written. `announce` and `plugins_list` take the same lock, and this
    // mutex is not reentrant — a same-thread deadlock whose only symptom is a window that stops answering.
    drop(set);
    match outcome {
        Ok(loaded) => {
            state.note_plugin_loaded(loaded);
            Ok(())
        }
        Err(reason) => {
            state.note_plugin_refused(id.as_str(), reason.clone());
            Err(reason)
        }
    }
}

/// Drops one plugin's compiled form and its place in the load report.
pub(crate) fn apply_unload(state: &AppState, id: &PluginId) {
    unload(
        state,
        id,
        state.plugin_set().ok().map(|plugins| plugins.lock()),
    );
}

fn unload(
    state: &AppState,
    id: &PluginId,
    set: Option<parking_lot::MutexGuard<'_, synra_core::dispatch::PluginSet>>,
) {
    // Let a running guest release its resources before dropping the runtime
    // lock and taking the independent load-report lock.
    if let Some(mut set) = set {
        let now = u64::try_from(synra_store::sqlite::now_ms()).unwrap_or(0);
        synra_core::plugin::deactivate(&mut set, id, now);
    }
    state.plugin_loads.lock().record_unloaded(id);
}
