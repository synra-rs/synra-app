//! What the kernel tells the window about, as it happens.
//!
//! # Why this module exists at all
//!
//! The frontend has had a `SequenceTracker` and an event dispatcher for two rounds and **no producer**: every page was a
//! snapshot taken when it was opened, so a plugin enabled in another window or a scan that finished while a dialog was
//! open stayed invisible until the user navigated away and back.
//!
//! # Why the wire events and not the kernel's own
//!
//! Because the interface is this stream's only consumer. `synra-ipc`'s `KernelEvent` is shaped for the screen — a
//! device card, a plugin card, an intent snapshot — while `synra_core::KernelEvent` is shaped for the headless kernel,
//! which has no cards. Publishing the wire shape means there is no mapping layer to drift; publishing the kernel shape
//! would mean writing one and maintaining it twice.
//!
//! # Why a thread rather than an async task
//!
//! The bus blocks the bridge until a publication, unsubscribe or maintenance deadline. A dedicated thread keeps
//! blocking waits off the async runtime and remains available when a plugin occupies the runtime's worker.

#[cfg(feature = "tauri-shell")]
use std::sync::Arc;
#[cfg(feature = "tauri-shell")]
use std::time::Duration;

use synra_core::bus::Delivery;
#[cfg(feature = "tauri-shell")]
use synra_core::bus::EventBus;
use synra_ipc::event::{KernelEvent, KernelEventEnvelope};

/// The one channel every kernel event arrives on.
///
/// The same string the interface listens on (`src/ipc/channel.ts`, `KERNEL_EVENT_CHANNEL`). It is written here as well
/// because the two sides are compiled separately; a mismatch is a window that receives nothing, which is exactly the
/// state this module was added to end.
pub const CHANNEL: &str = "kernel-event";

/// Bound the lifetime of incomplete uploads and stale windows even when the bus is quiet.
#[cfg(feature = "tauri-shell")]
const SWEEP_INTERVAL: Duration = Duration::from_secs(1);

/// The envelopes for one delivery, numbered from the bus's own count.
///
/// # Why `first_seq + index`
///
/// Because a subscriber's queue is contiguous — the events were emitted one after another — so the batch's first number
/// and its position are enough. A delivery that follows an overflow says so with [`Delivery::missed`], and the bridge
/// hands the events over regardless: the interface's tracker is what decides to re-read a snapshot.
#[must_use]
pub fn envelopes(delivery: &Delivery<KernelEvent>, at: i64) -> Vec<KernelEventEnvelope> {
    let first = delivery.first_seq();
    delivery
        .events()
        .iter()
        .enumerate()
        .map(|(index, event)| KernelEventEnvelope {
            seq: first.saturating_add(u64::try_from(index).unwrap_or(u64::MAX)),
            at,
            event: event.clone(),
        })
        .collect()
}

/// Starts the bridge: every event the kernel publishes reaches the window from now on.
///
/// Unsubscribe the returned id on shutdown to wake the thread. A failed emit also releases its queue.
#[cfg(feature = "tauri-shell")]
#[must_use]
pub fn spawn(
    app: tauri::AppHandle,
    events: Arc<EventBus<KernelEvent>>,
) -> synra_core::bus::SubscriberId {
    use std::sync::mpsc::RecvTimeoutError;
    use tauri::Emitter as _;
    use tauri::Manager as _;

    let subscriber = events.subscribe();
    std::thread::spawn(move || {
        #[cfg(not(mobile))]
        let mut tray_language = None;
        // Reuse the existing maintenance wakeup. Skip a busy runtime rather than queueing
        // behind an in-flight guest on the event delivery thread.
        let guest_interval = Duration::from_secs(60);
        let mut next_guests = std::time::Instant::now() + guest_interval;
        let mut next_sweep = std::time::Instant::now() + SWEEP_INTERVAL;
        loop {
            if std::time::Instant::now() >= next_sweep {
                if let Some(state) = app.try_state::<Arc<crate::AppState>>() {
                    if std::time::Instant::now() >= next_guests {
                        next_guests = std::time::Instant::now() + guest_interval;
                        if let Some(plugins) = &state.plugins
                            && let Some(mut set) = plugins.try_lock()
                        {
                            let now = synra_core::reading_millis(synra_store::sqlite::now_ms());
                            set.evict_idle_stateless(now);
                        }
                    }
                    state
                        .uploads
                        .sweep(crate::commands::plugin_ui::upload_time_ms(&state));
                    for label in crate::commands::plugin_ui::stale_windows(&state) {
                        if let Some(window) = app.get_webview_window(&label) {
                            let _ = window.destroy();
                        }
                    }
                }
                next_sweep = std::time::Instant::now() + SWEEP_INTERVAL;
            }
            match events.take_until(subscriber, next_sweep) {
                Ok(delivery) => {
                    let at = synra_store::sqlite::now_ms();
                    if let Some(state) = app.try_state::<Arc<crate::AppState>>() {
                        crate::commands::plugin_ui::project_events(&state, &delivery, at);
                    }
                    for envelope in envelopes(&delivery, at) {
                        #[cfg(not(mobile))]
                        if let KernelEvent::InputUpdated(snapshot) = &envelope.event
                            && snapshot.session.as_ref().is_some_and(|session| {
                                session.phase == synra_ipc::InputPhase::Pending
                            })
                        {
                            crate::window::show_main(&app);
                        }
                        #[cfg(not(mobile))]
                        if let KernelEvent::ConfigUpdated(snapshot) = &envelope.event {
                            let language = crate::locale::from_preference(
                                snapshot
                                    .values
                                    .get("ui.locale")
                                    .and_then(serde_json::Value::as_str),
                            );
                            // Desktop only: the tray is what carries the language, and there is no tray on Android.
                            #[cfg(desktop)]
                            if tray_language != Some(language) {
                                match crate::tray::refresh_language(&app, language) {
                                    Ok(()) => tray_language = Some(language),
                                    Err(error) => eprintln!(
                                        "synra: the tray language could not be refreshed: {error}"
                                    ),
                                }
                            }
                            // Android has no tray to keep in step, but the variable is still declared above for
                            // symmetry — silence the unused warning rather than cfg-ing the declaration too.
                            #[cfg(not(desktop))]
                            let _ = (&mut tray_language, language);
                        }
                        if app
                            .emit_to(
                                tauri::EventTarget::webview_window("main"),
                                CHANNEL,
                                &envelope,
                            )
                            .is_err()
                        {
                            // The window is gone. Nothing else can be delivered and the bus would only queue for a
                            // subscriber nobody reads.
                            events.unsubscribe(subscriber);
                            return;
                        }
                    }
                }
                Err(RecvTimeoutError::Timeout) => continue,
                Err(RecvTimeoutError::Disconnected) => return,
            }
        }
    });
    subscriber
}

#[cfg(test)]
mod tests;
