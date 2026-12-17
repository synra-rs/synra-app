//! Interactive peer for Android emulator acceptance. No physical network interface is bound.
use super::*;
use std::net::UdpSocket;
use synra_core::{inbound, listener};

fn serve(listener: TcpListener, state: Arc<AppState>, stop: mpsc::Receiver<()>) {
    let plugins = synra_core::dispatch::PluginSet::new(
        Backend::new(Arc::new(ScriptedBackend::new())),
        Arc::new(RefusingHost),
    )
    .into_shared()
    .unwrap();
    let router = Arc::new(synra_core::dispatch::Router::new(
        plugins,
        Arc::clone(&state.board),
    ));
    let offer: Arc<inbound::OfferCallback> = Arc::new(|_| inbound::OfferDecision::Refuse);
    let cancel: Arc<listener::CancelCallback> = Arc::new(|_| true);
    let progress: Arc<listener::ProgressCallback> = Arc::new(|_| {});
    for stream in listener.incoming() {
        let stream = stream.unwrap();
        if stop.try_recv().is_ok() {
            break;
        }
        stream
            .set_read_timeout(Some(Duration::from_secs(10)))
            .unwrap();
        let result = listener::handle_within_with(
            &state.host,
            stream,
            &state.paths.data_dir(),
            LIMIT,
            &router,
            &listener::no_answer(),
            &progress,
            &offer,
            &cancel,
            &listener::no_kernel_events(),
        );
        if let Some(error) = result.ended {
            eprintln!("test connection ended: {error}");
        }
    }
}

fn input() -> String {
    let mut line = String::new();
    assert_ne!(
        std::io::stdin().read_line(&mut line).unwrap(),
        0,
        "requires an interactive terminal"
    );
    line.trim().to_owned()
}

#[test]
#[ignore = "interactive Android emulator with a loopback UDP redirection"]
fn emulator_sync_confirmation() {
    let port: u16 = std::env::var("SYNRA_EMULATOR_UDP_PORT")
        .unwrap()
        .parse()
        .unwrap();
    let (_root, state, changed) = peer("Synra Test PC", PlatformKind::Desktop);
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let address = listener.local_addr().unwrap();
    let announcement = state.host.lock().local_peer().announcement(address.port());
    let data = synra_protocol::discovery::encode_response(&announcement).unwrap();
    let (stop, stopped) = mpsc::channel();
    let server = Arc::clone(&state);
    let worker = std::thread::spawn(move || serve(listener, server, stopped));
    let (end, done) = mpsc::channel();
    let beacon = std::thread::spawn(move || {
        let socket = UdpSocket::bind("127.0.0.1:0").unwrap();
        loop {
            socket.send_to(&data, ("127.0.0.1", port)).unwrap();
            if !matches!(
                done.recv_timeout(Duration::from_secs(2)),
                Err(mpsc::RecvTimeoutError::Timeout)
            ) {
                break;
            }
        }
    });
    eprintln!("Waiting for pairing on {address}. Select Synra Test PC in the emulator.");
    loop {
        changed
            .recv_timeout(Duration::from_secs(300))
            .expect("no pairing request");
        if let Some(ask) = devices_pairing_snapshot(&state).unwrap().ask {
            eprintln!("Enter the code shown in the emulator. Any mismatch refuses the request.");
            let confirmed = input() == ask.code;
            devices_pairing_respond(&state, confirmed, false).unwrap();
            assert!(confirmed, "pairing refused");
            break;
        }
    }
    eprintln!("Open a missing plugin's sync confirmation and cancel it. Press Enter to end.");
    input();
    end.send(()).unwrap();
    beacon.join().unwrap();
    stop.send(()).unwrap();
    std::net::TcpStream::connect(address).unwrap();
    worker.join().unwrap();
    assert_eq!(state.db().paired_devices().unwrap().len(), 1);
    assert!(state.db().plugins().unwrap().is_empty());
}
