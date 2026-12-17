//! Use the actual Hotkey UI with an inert test component and no input permissions.
use std::{fs, path::PathBuf};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let source = PathBuf::from(
        std::env::args_os()
            .nth(1)
            .ok_or("expected a Hotkey package")?,
    );
    let manifest: serde_json::Value =
        serde_json::from_slice(&fs::read(source.join("manifest.json"))?)?;
    if manifest["id"] != "@synra-plugin/hotkey" {
        return Err("expected a Hotkey package".into());
    }
    let fixture = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("target/ui-probe");
    fs::create_dir_all(&fixture)?;
    let package = serde_json::json!({
        "id": "@synra-plugin/ui-probe",
        "version": manifest["version"],
        "title": "UI benchmark",
        "publisher": manifest["publisher"],
        "sdk": manifest["sdk"],
        "wit": manifest["wit"],
        "capabilities": [{"cap": "device:list", "reason": "Read the empty test list."}],
        "runtime": {
            "headless": {"artifact": "plugin.wasm", "stateful": false},
            "ui": {"artifact": "ui.zip", "entry": "index.html"}
        }
    });
    fs::write(fixture.join("manifest.json"), serde_json::to_vec(&package)?)?;
    fs::write(
        fixture.join("plugin.wasm"),
        synra_testkit::component::inert_component()?,
    )?;
    fs::copy(source.join("ui.zip"), fixture.join("ui.zip"))?;
    Ok(())
}
