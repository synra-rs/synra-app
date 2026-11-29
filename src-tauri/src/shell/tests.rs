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

#[test]
#[ignore = "measures fresh native engine starts with different installed plugin counts"]
fn native_plugin_startup_profile() {
    use std::time::Instant;
    use synra_observe::crash::StartupVerdict;

    let component = synra_testkit::component::inert_component().expect("a valid component");
    for count in [0_u8, 1, 4] {
        let root = crate::testing::Root::fresh("native-startup");
        synra_store::Paths::under(root.path().to_path_buf())
            .ensure_directories()
            .expect("desktop startup paths");
        let fixture = crate::testing::state_in(&root);
        for index in 0..count {
            seed_startup_plugin(&fixture, &component, index);
        }
        let mut samples = Vec::new();
        for _ in 0..5 {
            let state = crate::testing::reopen(&fixture);
            let started = Instant::now();
            let state = super::plugins::with_plugins_or_refuse(state, &StartupVerdict::Clean);
            samples.push(started.elapsed());
            let loads = state.plugin_loads();
            assert_eq!(
                loads.len(),
                usize::from(count),
                "refused: {:?}",
                loads.refused
            );
        }
        samples.sort_unstable();
        println!(
            "{count} enabled plugins: median {:.1} ms",
            samples[2].as_secs_f64() * 1000.0
        );
    }
}

fn seed_startup_plugin(state: &crate::state::AppState, component: &[u8], index: u8) {
    let id = format!("@bench/plugin-{index}");
    let manifest = serde_json::json!({
        "id": id,
        "version": "1.0.0",
        "title": "Startup fixture",
        "publisher": { "id": "bench" },
        "sdk": { "min": "0.1.0" },
        "wit": synra_plugin_host::host_world(),
        "capabilities": [{ "cap": "log:*" }],
        "runtime": { "headless": { "artifact": "plugin.wasm", "stateful": false } }
    })
    .to_string();
    let mut artifact = component.to_vec();
    // A custom section gives each fixture a distinct artifact without changing its activation behavior.
    artifact.extend_from_slice(&[0, 3, 1, b'x', index]);
    let directory = state.paths.plugin_dir(&id);
    std::fs::create_dir_all(&directory).unwrap();
    std::fs::write(directory.join("manifest.json"), &manifest).unwrap();
    std::fs::write(directory.join("plugin.wasm"), artifact).unwrap();
    let db = state.db();
    let now = crate::testing::FIXED_NOW_MS;
    db.insert_plugin(&id, true, true, "installed", now, now)
        .unwrap();
    db.record_grants(
        &id,
        &[("log:*".to_owned(), true)],
        now,
        &synra_plugin_api::manifest_digest(&manifest),
    )
    .unwrap();
}
