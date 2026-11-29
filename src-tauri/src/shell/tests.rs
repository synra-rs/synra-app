use std::str::FromStr as _;

#[test]
fn the_main_webview_requires_explicit_creation() {
    let config: tauri::Config = serde_json::from_str(include_str!("../../tauri.conf.json"))
        .expect("valid Tauri configuration");
    let main = config
        .app
        .windows
        .iter()
        .find(|window| window.label == "main")
        .expect("the main window is configured");

    assert!(!main.create, "Tauri would load the WebView before .setup()");
}

#[test]
fn the_wake_shortcut_parses_before_it_is_registered() {
    // Registering a string the platform cannot parse fails at runtime with the window already gone; parsing it here
    // turns a typo into a failing test.
    assert!(
        tauri_plugin_global_shortcut::Shortcut::from_str(super::WAKE_SHORTCUT).is_ok(),
        "{} is not a shortcut",
        super::WAKE_SHORTCUT
    );
}
