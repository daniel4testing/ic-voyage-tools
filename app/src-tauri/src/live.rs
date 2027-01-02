// 1.9: the way to a phone or tablet (barnacle.here/live). The window can't use the internet, so this holds the connection for
// it: only to our own server, only to the one address there, and only for the main window. What goes through is locked by the
// window first (src/live-lock.ts), and what comes in is handed to it as it is.
use std::collections::HashMap;
use std::net::TcpStream;
use std::sync::mpsc::{channel, Receiver, RecvTimeoutError, Sender, TryRecvError};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};
use tungstenite::stream::MaybeTlsStream;
use tungstenite::{Message, WebSocket};

const ADDRESS: &str = "wss://lists.barnacle.here/api/live?as=pc&room=";
/// More than this in one message is refused.
const MOST: usize = 50_000;
/// How long one look for something new takes, so how long a message from the window can wait.
const LOOK: Duration = Duration::from_millis(150);
const PING: Duration = Duration::from_secs(25);
/// No answer to that for this long: the connection is gone, even if Windows hasn't noticed.
const SILENT: Duration = Duration::from_secs(70);

/// One connection for the phones that are linked, one more while a phone is being linked.
#[derive(Default)]
pub struct Live(Mutex<HashMap<&'static str, Sender<String>>>);

#[derive(Clone, serde::Serialize)]
struct Told {
    slot: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    up: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    text: Option<String>,
}

fn slot_of(slot: &str) -> Result<&'static str, String> {
    ["live", "link"].into_iter().find(|s| *s == slot).ok_or_else(|| "No such connection.".into())
}
/// 128 random bits, as the window makes them.
fn is_room(room: &str) -> bool {
    room.len() == 32 && room.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

/// Connects, and keeps trying until `live_close`. A second one in the same slot takes the first one's place.
#[tauri::command]
pub fn live_open(window: tauri::WebviewWindow, app: AppHandle, live: tauri::State<'_, Live>, slot: String, room: String) -> Result<(), String> {
    let slot = slot_of(&slot)?;
    if window.label() != "main" || !is_room(&room) {
        return Err("That isn't allowed.".into());
    }
    let (tx, rx) = channel();
    live.0.lock().map_err(|e| e.to_string())?.insert(slot, tx); // the old one's sender goes, which ends its thread
    std::thread::spawn(move || run(&format!("{ADDRESS}{room}"), &rx, |up, text| {
        let _ = app.emit_to("main", "live", Told { slot, up, text });
    }));
    Ok(())
}

#[tauri::command]
pub fn live_send(window: tauri::WebviewWindow, live: tauri::State<'_, Live>, slot: String, text: String) -> Result<(), String> {
    if window.label() != "main" || text.len() > MOST {
        return Err("That isn't allowed.".into());
    }
    let open = live.0.lock().map_err(|e| e.to_string())?;
    open.get(slot_of(&slot)?).ok_or("Not connected.")?.send(text).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn live_close(window: tauri::WebviewWindow, live: tauri::State<'_, Live>, slot: String) -> Result<(), String> {
    if window.label() == "main" {
        live.0.lock().map_err(|e| e.to_string())?.remove(slot_of(&slot)?);
    }
    Ok(())
}

/// Until the window lets go of its end. `tell`: connected or not, or what came in.
fn run(address: &str, rx: &Receiver<String>, tell: impl Fn(Option<bool>, Option<String>)) {
    let mut wait = 2;
    loop {
        if let Ok(mut ws) = connect(address) {
            tell(Some(true), None);
            let began = Instant::now();
            let ended = talk(&mut ws, rx, |text| tell(None, Some(text)));
            let _ = ws.close(None);
            let _ = ws.flush();
            // Also when another connection took this one's place, which closes it from the other end
            if ended || matches!(rx.try_recv(), Err(TryRecvError::Disconnected)) {
                return;
            }
            tell(Some(false), None);
            if began.elapsed() > Duration::from_secs(60) {
                wait = 2;
            }
        }
        // Not connected: what the window says meanwhile is out of date by the time it is
        let until = Instant::now() + Duration::from_secs(wait);
        while let Some(left) = until.checked_duration_since(Instant::now()) {
            match rx.recv_timeout(left) {
                Err(RecvTimeoutError::Disconnected) => return,
                _ => {}
            }
        }
        wait = (wait * 2).min(60);
    }
}

type Line = WebSocket<MaybeTlsStream<TcpStream>>;

fn connect(address: &str) -> Result<Line, Box<dyn std::error::Error>> {
    let (ws, _) = tungstenite::connect(address)?;
    let tcp = match ws.get_ref() {
        MaybeTlsStream::Plain(s) => s,
        MaybeTlsStream::NativeTls(s) => s.get_ref(),
        _ => return Err("an unknown kind of connection".into()),
    };
    tcp.set_read_timeout(Some(LOOK))?;
    tcp.set_write_timeout(Some(Duration::from_secs(10)))?;
    tcp.set_nodelay(true)?;
    Ok(ws)
}

/// True: the window is done with it. False: the connection broke.
fn talk(ws: &mut Line, rx: &Receiver<String>, mut heard: impl FnMut(String)) -> bool {
    let (mut last, mut pinged) = (Instant::now(), Instant::now());
    loop {
        loop {
            match rx.try_recv() {
                Ok(text) => {
                    if ws.send(Message::text(text)).is_err() {
                        return false;
                    }
                }
                Err(TryRecvError::Empty) => break,
                Err(TryRecvError::Disconnected) => return true,
            }
        }
        if pinged.elapsed() > PING {
            pinged = Instant::now();
            // Answered by Cloudflare without waking the room up
            if ws.send(Message::text("ping")).is_err() {
                return false;
            }
        }
        match ws.read() {
            Ok(Message::Text(text)) => {
                last = Instant::now();
                if text.len() <= MOST + 200 && text.as_str() != "pong" {
                    heard(text.as_str().to_owned());
                }
            }
            Ok(Message::Close(_)) => return false,
            Ok(_) => last = Instant::now(),
            Err(tungstenite::Error::Io(e)) if matches!(e.kind(), std::io::ErrorKind::WouldBlock | std::io::ErrorKind::TimedOut) => {}
            Err(_) => return false,
        }
        if last.elapsed() > SILENT {
            return false;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;

    #[test]
    fn only_a_room_and_its_two_slots() {
        assert!(is_room("0123456789abcdef0123456789abcdef"));
        for bad in ["", "0123456789ABCDEF0123456789abcdef", "0123456789abcdef0123456789abcde&", "0123456789abcdef0123456789abcdef0"] {
            assert!(!is_room(bad), "{bad}");
        }
        assert_eq!(slot_of("live"), Ok("live"));
        assert!(slot_of("other").is_err());
    }

    #[test]
    fn passes_on_what_is_said_comes_back_after_a_break_and_ends_when_let_go() {
        let server = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = format!("ws://{}/", server.local_addr().unwrap());
        let phone = std::thread::spawn(move || {
            let mut first = tungstenite::accept(server.accept().unwrap().0).unwrap();
            assert_eq!(first.read().unwrap().into_text().unwrap().as_str(), "hello");
            first.send(Message::text("pong")).unwrap(); // never handed on
            first.send(Message::text("a tap")).unwrap();
            first.close(None).unwrap();
            while first.read().is_ok() {}
            let mut second = tungstenite::accept(server.accept().unwrap().0).unwrap();
            second.send(Message::text("again")).unwrap();
            while second.read().is_ok() {}
        });
        let (tx, rx) = channel();
        let (said, heard) = channel();
        tx.send("hello".to_owned()).unwrap();
        let line = std::thread::spawn(move || run(&address, &rx, |up, text| said.send((up, text)).unwrap()));
        let next = || heard.recv_timeout(Duration::from_secs(10)).unwrap();
        assert_eq!(next(), (Some(true), None));
        assert_eq!(next(), (None, Some("a tap".into())));
        assert_eq!(next(), (Some(false), None));
        assert_eq!(next(), (Some(true), None));
        assert_eq!(next(), (None, Some("again".into())));
        drop(tx);
        line.join().unwrap();
        phone.join().unwrap();
    }
}
