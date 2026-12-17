//! Isolated Android acceptance peer. Announce to one test phone and refuse all file transfers.
use crate::AppState;
use crate::commands::pairing::{devices_pairing_respond, devices_pairing_snapshot};
use std::net::{Ipv4Addr, SocketAddrV4, TcpListener, UdpSocket};
use std::sync::{Arc, mpsc};
use std::time::Duration;
use synra_core::{inbound, listener};
use synra_plugin_host::{Backend, ScriptedBackend, testing::RefusingHost};

fn serve(listener: TcpListener, state: Arc<AppState>, stop: mpsc::Receiver<()>, phone: Ipv4Addr) {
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
        if !matches!(stop.try_recv(), Err(mpsc::TryRecvError::Empty)) {
            break;
        }
        if stream.peer_addr().unwrap().ip() != phone {
            continue;
        }
        stream
            .set_read_timeout(Some(Duration::from_secs(10)))
            .unwrap();
        let result = listener::handle_within_with(
            &state.host,
            stream,
            &state.paths.data_dir(),
            Duration::from_secs(5),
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

pub(crate) fn input() -> String {
    let mut line = String::new();
    assert_ne!(
        std::io::stdin().read_line(&mut line).unwrap(),
        0,
        "requires an interactive terminal"
    );
    line.trim().to_owned()
}

pub(crate) fn target() -> SocketAddrV4 {
    if let Ok(port) = std::env::var("SYNRA_EMULATOR_UDP_PORT") {
        return SocketAddrV4::new(Ipv4Addr::LOCALHOST, port.parse().unwrap());
    }
    let ip: Ipv4Addr = std::env::var("SYNRA_TEST_PHONE")
        .expect("set test phone IPv4")
        .parse()
        .unwrap();
    assert!(ip.is_private(), "only a private test network is supported");
    SocketAddrV4::new(ip, 32101)
}

pub(crate) fn with_phone(state: &Arc<AppState>, target: SocketAddrV4, run: impl FnOnce()) {
    let (notify, changed) = mpsc::channel();
    state.host.lock().rename_self("Synra Test PC").unwrap();
    state.host.lock().pairing().set_sink(Arc::new(move || {
        let _ = notify.send(());
    }));
    let socket = UdpSocket::bind((Ipv4Addr::UNSPECIFIED, 0)).unwrap();
    socket.connect(target).unwrap();
    let listener = TcpListener::bind((socket.local_addr().unwrap().ip(), 0)).unwrap();
    let address = listener.local_addr().unwrap();
    let announcement = state.host.lock().local_peer().announcement(address.port());
    let data = synra_protocol::discovery::encode_response(&announcement).unwrap();
    let (stop, stopped) = mpsc::channel();
    let server = Arc::clone(state);
    let worker = std::thread::spawn(move || serve(listener, server, stopped, *target.ip()));
    let (end, done) = mpsc::channel();
    let beacon = std::thread::spawn(move || {
        loop {
            socket.send(&data).unwrap();
            if !matches!(
                done.recv_timeout(Duration::from_secs(2)),
                Err(mpsc::RecvTimeoutError::Timeout)
            ) {
                break;
            }
        }
    });
    eprintln!("Waiting for pairing on {address}. Select Synra Test PC on Android.");
    loop {
        changed
            .recv_timeout(Duration::from_secs(300))
            .expect("no pairing request");
        if let Some(ask) = devices_pairing_snapshot(state).unwrap().ask {
            eprintln!("Enter the code shown on Android. Any mismatch refuses the request.");
            let confirmed = input() == ask.code;
            devices_pairing_respond(state, confirmed, false).unwrap();
            assert!(confirmed, "pairing refused");
            break;
        }
    }
    run();
    end.send(()).unwrap();
    beacon.join().unwrap();
    stop.send(()).unwrap();
    std::net::TcpStream::connect(address).unwrap();
    worker.join().unwrap();
    assert_eq!(state.db().paired_devices().unwrap().len(), 1);
}
