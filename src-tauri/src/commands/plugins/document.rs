//! Android's document picker can return a non-seekable stream, while ZIP needs random access.
use crate::AppState;
use std::io::{self, Read};
use synra_ipc::{InstallReport, IpcError};
use synra_protocol::ErrorCode;

#[cfg(all(feature = "tauri-shell", target_os = "android"))]
pub(crate) fn install(
    app: &tauri::AppHandle,
    state: &AppState,
    path: &str,
) -> Result<InstallReport, IpcError> {
    use tauri_plugin_fs::{FilePath, FsExt, OpenOptions};

    let url = tauri::Url::parse(path)
        .ok()
        .filter(|url| url.scheme() == "content" && url.host_str().is_some())
        .ok_or_else(|| IpcError::unknown(ErrorCode::InvalidArgument))?;
    let mut options = OpenOptions::new();
    options.read(true);
    let document = app
        .fs()
        .open(FilePath::Url(url), options)
        .map_err(read_failure)?;
    install_stream(state, document)
}

fn read_failure(error: io::Error) -> IpcError {
    IpcError::unknown(ErrorCode::InvalidArgument).with_params(serde_json::json!({
        "stage":"document",
        "reason":error.kind().to_string()
    }))
}

fn stage(
    input: impl Read,
    directory: &std::path::Path,
    limit: u64,
) -> io::Result<tempfile::NamedTempFile> {
    let mut file = tempfile::Builder::new()
        .suffix(".synra")
        .tempfile_in(directory)?;
    // Document providers need not publish a meaningful size. Bound the copy itself.
    if io::copy(&mut input.take(limit + 1), &mut file)? > limit {
        return Err(io::ErrorKind::FileTooLarge.into());
    }
    Ok(file)
}

pub(super) fn install_stream(
    state: &AppState,
    input: impl Read,
) -> Result<InstallReport, IpcError> {
    let limit = synra_plugin_ui::artifact::ArchiveLimits::package().max_total_uncompressed;
    let archive = stage(input, &state.paths.cache_dir(), limit).map_err(read_failure)?;
    let installed = super::install_directory(state, archive.path())?;
    // A one-time picker grant has no reusable path. Never keep a stale cache path for reload.
    let note = state
        .paths
        .plugin_dir(installed.plugin_id.as_str())
        .join("source.json");
    let _ = std::fs::remove_file(note);
    Ok(installed)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_stream_without_size_metadata_is_bounded_and_always_cleaned_up() {
        let root = tempfile::tempdir().unwrap();
        let staged = stage(io::repeat(5).take(9), root.path(), 9).unwrap();
        assert_eq!(std::fs::read(staged.path()).unwrap(), [5; 9]);
        drop(staged);
        let error = stage(io::repeat(5), root.path(), 9).unwrap_err();
        assert_eq!(error.kind(), io::ErrorKind::FileTooLarge);
        assert_eq!(root.path().read_dir().unwrap().count(), 0);
    }
}
