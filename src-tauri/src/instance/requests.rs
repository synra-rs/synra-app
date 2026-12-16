use std::path::Path;

use notify::{RecommendedWatcher, RecursiveMode, Watcher as _};

// Create, write and close can all report the same request. Only the successful remover shows the window.
fn consume(path: &Path, show: &impl Fn()) {
    if std::fs::remove_file(path).is_ok() {
        show();
    }
}

fn subscribe(
    request: &Path,
    show: impl Fn() + Clone + Send + 'static,
) -> notify::Result<RecommendedWatcher> {
    let directory = request.parent().ok_or_else(notify::Error::path_not_found)?;
    let pending = request.to_owned();
    let notify = show.clone();
    let mut watcher = notify::recommended_watcher(move |event: notify::Result<notify::Event>| {
        // A rescan or overflow is also a reason to check the one durable request.
        if !matches!(event, Ok(event) if event.kind.is_remove()) {
            consume(&pending, &notify);
        }
    })?;
    watcher.watch(directory, RecursiveMode::NonRecursive)?;
    consume(request, &show);
    Ok(watcher)
}

/// Bring the main window forward on a second launch, once the first window exists.
#[cfg(feature = "tauri-shell")]
pub fn watch(app: tauri::AppHandle, request: std::path::PathBuf) {
    use tauri::Manager as _;

    let handle = app.clone();
    let show = move || crate::window::show_main(&handle);
    match subscribe(&request, show.clone()) {
        Ok(watcher) => {
            app.manage(watcher);
        }
        Err(error) => {
            // Some network profiles do not support native filesystem notifications.
            eprintln!("synra: falling back to polling launch requests: {error}");
            if let Err(error) = std::thread::Builder::new()
                .name("synra-instance".to_owned())
                .spawn(move || {
                    loop {
                        consume(&request, &show);
                        std::thread::sleep(std::time::Duration::from_millis(500));
                    }
                })
            {
                eprintln!("synra: the single-instance watcher could not start: {error}");
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::subscribe;
    use crate::instance::{Start, claim};
    use std::time::{Duration, Instant};

    #[test]
    fn consumes_pending_and_live_requests_once_and_stops_on_drop() {
        let root = tempfile::tempdir().unwrap();
        let Start::First(guard) = claim(root.path()).unwrap() else {
            panic!("first launch")
        };
        let request = || assert!(matches!(claim(root.path()), Ok(Start::Second)));
        request();
        let (send, receive) = std::sync::mpsc::channel();
        let watcher = subscribe(guard.request_path(), move || send.send(()).unwrap()).unwrap();
        receive.recv_timeout(Duration::from_secs(2)).unwrap();
        request();
        receive.recv_timeout(Duration::from_secs(2)).unwrap();
        assert!(!guard.request_path().exists());
        drop(watcher);
        assert!(receive.recv_timeout(Duration::from_millis(200)).is_err());
        request();
        assert!(guard.request_path().exists());
    }

    #[test]
    #[ignore = "wall-clock comparison of second launch to show callback"]
    fn launch_request_latency() {
        let root = tempfile::tempdir().unwrap();
        let Start::First(guard) = claim(root.path()).unwrap() else {
            panic!("first launch")
        };
        let (send, receive) = std::sync::mpsc::channel();
        let _watcher = subscribe(guard.request_path(), move || send.send(()).unwrap()).unwrap();
        let mut samples = Vec::new();
        for i in 0..20 {
            std::thread::sleep(Duration::from_millis(12 + i * 175 % 500));
            let started = Instant::now();
            assert!(matches!(claim(root.path()), Ok(Start::Second)));
            receive.recv_timeout(Duration::from_secs(2)).unwrap();
            samples.push(started.elapsed().as_micros());
        }
        samples.sort_unstable();
        println!("request to show callback (us): {samples:?}");
    }
}
