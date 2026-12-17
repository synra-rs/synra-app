//! Native integrations available to each application shell.
pub(super) fn builder() -> tauri::Builder<tauri::Wry> {
    let builder = tauri::Builder::default()
        // ★ The one native dialog this application needs: choosing a file to send. It is a plugin rather than a
        // dependency of the webview, and its permission is named in `capabilities/default.json` beside `core:default`.
        .plugin(tauri_plugin_dialog::init())
        // ★ `synra://` links. The plugin owns the scheme registration and the event; `deeplink.rs` owns what a link
        // means, and the setup below only hands it the URLs.
        .plugin(tauri_plugin_deep_link::init());
    // Android's document picker returns content URIs. Only the native installer reads them.
    #[cfg(target_os = "android")]
    let builder = builder.plugin(tauri_plugin_fs::init());
    // ★ The two that only a desktop has, added after the chain is built because `.plugin()` returns a builder and Rust
    // cannot `#[cfg]` a single method call inside a chain. A phone has no tray to put an icon in and no session to start
    // with, and neither plugin has an Android implementation at all — see `Cargo.toml`'s note.
    #[cfg(desktop)]
    let builder = builder
        // ★ Registering the application to start with the session is the platform's job; the settings page only asks
        // the plugin to switch it on or off. Starting with the arguments we were launched with, not a second copy.
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        // ★ One shortcut, and it does the thing a tray app needs: bring the window back without hunting for it. The
        // handler is here rather than in a page because a page is not running when the window is hidden.
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state == tauri_plugin_global_shortcut::ShortcutState::Pressed {
                        crate::window::show_main(app);
                    }
                })
                .build(),
        );
    builder
}
