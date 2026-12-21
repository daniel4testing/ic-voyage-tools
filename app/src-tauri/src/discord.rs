//! Shows Barnacle on the player's Discord profile (Rich Presence, 1.7), the way games show up.
//!
//! It talks only to the Discord desktop app on this PC, through the named pipe Discord opens for this.
//! No sign-in, no token, and nothing goes to our server. The app window can only choose two short lines of
//! text, a start time and one of three pictures of Barney; everything else is fixed here.
//! If Discord isn't running, nothing happens; it's tried again every 15 seconds.

use serde::Deserialize;
use serde_json::{json, Value};
use std::io::{self, Read, Write};
use std::sync::mpsc::{Receiver, RecvTimeoutError};
use std::time::{Duration, Instant};

/// Barnacle's own Discord application (public; the same one as the bot).
const APP_ID: &str = "1579934512652230688";
/// Discord takes about 5 updates in 20 seconds; more are dropped.
const MIN_GAP: Duration = Duration::from_secs(5);
/// How often to look for Discord when it isn't running.
const RETRY: Duration = Duration::from_secs(15);
/// Sent again this often even if nothing changed, so a restarted Discord is noticed.
const REFRESH: Duration = Duration::from_secs(60);
/// Discord's replies are small; anything bigger means we've lost our place.
const MAX_REPLY: u32 = 1 << 20;

const OP_HANDSHAKE: u32 = 0;
const OP_FRAME: u32 = 1;
const OP_CLOSE: u32 = 2;
const OP_PING: u32 = 3;
const OP_PONG: u32 = 4;

#[derive(Deserialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Picture {
    Calm,
    Santa,
    Cannon,
}

#[derive(Deserialize, Clone, PartialEq, Debug)]
pub struct Activity {
    details: Option<String>,
    state: Option<String>,
    /// When it started, in seconds since 1970: Discord counts up from it.
    start: Option<u64>,
    picture: Picture,
}

impl Activity {
    /// Discord wants 2 to 128 characters per line.
    pub fn is_valid(&self) -> bool {
        [&self.details, &self.state].into_iter().flatten().all(|t| {
            (2..=128).contains(&t.chars().count()) && !t.chars().any(char::is_control)
        })
    }

    fn to_json(&self) -> Value {
        // Discord only animates pictures that come from a web address. A beta's pictures aren't on
        // barnacle.here yet (the site follows main), so betas load them from the repository.
        let base = if env!("CARGO_PKG_VERSION").contains('-') {
            "https://raw.githubusercontent.com/daniel4testing/ic-voyage-tools/bfe271710d0bd9a329d5d555d97574069375ea9c/docs/site/img"
        } else {
            "https://barnacle.here/img"
        };
        let name = match self.picture {
            Picture::Calm => "calm",
            Picture::Santa => "santa",
            Picture::Cannon => "cannon",
        };
        let mut a = json!({
            "type": 0, // "Playing": Discord has no "Using"
            "assets": { "large_image": format!("{base}/discord-barney-{name}.gif"), "large_text": "Barney the barnacle" },
            "buttons": [{ "label": "Get Barnacle", "url": "https://barnacle.here" }],
        });
        if let Some(d) = &self.details { a["details"] = json!(d); }
        if let Some(s) = &self.state { a["state"] = json!(s); }
        if let Some(t) = self.start { a["timestamps"] = json!({ "start": t }); }
        a
    }
}

fn write_frame(s: &mut impl Write, op: u32, body: &[u8]) -> io::Result<()> {
    let mut frame = Vec::with_capacity(8 + body.len());
    frame.extend_from_slice(&op.to_le_bytes());
    frame.extend_from_slice(&(body.len() as u32).to_le_bytes());
    frame.extend_from_slice(body);
    s.write_all(&frame) // in one write: Discord reads a frame at a time
}

/// The next reply, answering any pings on the way.
fn read_reply(s: &mut (impl Read + Write)) -> io::Result<Value> {
    loop {
        let mut head = [0u8; 8];
        s.read_exact(&mut head)?;
        let op = u32::from_le_bytes([head[0], head[1], head[2], head[3]]);
        let len = u32::from_le_bytes([head[4], head[5], head[6], head[7]]);
        if len > MAX_REPLY {
            return Err(io::Error::new(io::ErrorKind::InvalidData, "reply too long"));
        }
        let mut body = vec![0u8; len as usize];
        s.read_exact(&mut body)?;
        match op {
            OP_PING => write_frame(s, OP_PONG, &body)?,
            OP_CLOSE => return Err(io::Error::new(io::ErrorKind::ConnectionAborted, "Discord closed the connection")),
            _ => return serde_json::from_slice(&body).map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e)),
        }
    }
}

fn hello(s: &mut (impl Read + Write)) -> io::Result<()> {
    write_frame(s, OP_HANDSHAKE, json!({ "v": 1, "client_id": APP_ID }).to_string().as_bytes())?;
    read_reply(s).map(|_| ())
}

fn send(s: &mut (impl Read + Write), activity: &Activity, nonce: u64) -> io::Result<()> {
    let body = json!({
        "cmd": "SET_ACTIVITY",
        "args": { "pid": std::process::id(), "activity": activity.to_json() },
        "nonce": nonce.to_string(),
    });
    write_frame(s, OP_FRAME, body.to_string().as_bytes())?;
    read_reply(s).map(|_| ())
}

/// Keeps Discord showing the latest activity from `updates`. Runs on its own thread until the app closes;
/// Discord takes Barnacle off the profile by itself when the connection ends.
pub fn run<S: Read + Write>(updates: Receiver<Activity>, connect: impl Fn() -> Option<S>) {
    let mut wanted: Option<Activity> = None;
    let mut shown: Option<Activity> = None;
    let mut discord: Option<S> = None;
    let mut last_sent: Option<Instant> = None;
    let mut nonce = 0;
    loop {
        let since = last_sent.map_or(REFRESH, |t| t.elapsed());
        let wait = match (&wanted, &discord) {
            (None, _) => REFRESH,
            (_, None) => RETRY,
            (w, _) if *w != shown => MIN_GAP.saturating_sub(since),
            _ => REFRESH.saturating_sub(since),
        };
        match updates.recv_timeout(wait) {
            Ok(a) => wanted = Some(a),
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => return,
        }
        while let Ok(a) = updates.try_recv() { wanted = Some(a); }
        let Some(activity) = &wanted else { continue };
        if discord.is_none() {
            discord = connect().and_then(|mut s| hello(&mut s).ok().map(|_| s));
            shown = None;
        }
        let Some(s) = discord.as_mut() else { continue };
        let since = last_sent.map_or(REFRESH, |t| t.elapsed());
        if since < MIN_GAP || (shown.as_ref() == Some(activity) && since < REFRESH) { continue; }
        nonce += 1;
        last_sent = Some(Instant::now());
        match send(s, activity, nonce) {
            Ok(()) => shown = Some(activity.clone()),
            Err(_) => { discord = None; shown = None; }
        }
    }
}

/// Discord's pipe on this PC: the first of discord-ipc-0 to 9 that answers.
#[cfg(windows)]
pub fn connect() -> Option<std::fs::File> {
    (0..10).find_map(|n| {
        std::fs::OpenOptions::new().read(true).write(true).open(format!(r"\\.\pipe\discord-ipc-{n}")).ok()
    })
}

#[cfg(not(windows))]
pub fn connect() -> Option<std::fs::File> { None }

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use std::os::unix::net::UnixStream;
    use std::sync::{mpsc, Mutex};

    fn activity(details: Option<&str>) -> Activity {
        Activity { details: details.map(String::from), state: None, start: Some(1_797_000_000), picture: Picture::Cannon }
    }

    fn frame(s: &mut UnixStream) -> (u32, Value) {
        let mut head = [0u8; 8];
        s.read_exact(&mut head).unwrap();
        let mut body = vec![0u8; u32::from_le_bytes(head[4..].try_into().unwrap()) as usize];
        s.read_exact(&mut body).unwrap();
        (u32::from_le_bytes(head[..4].try_into().unwrap()), serde_json::from_slice(&body).unwrap())
    }

    #[test]
    fn only_short_plain_text_is_accepted() {
        assert!(activity(None).is_valid());
        assert!(activity(Some("Pillaging on Emerald")).is_valid());
        assert!(!activity(Some("x")).is_valid());
        assert!(!activity(Some(&"x".repeat(129))).is_valid());
        assert!(!activity(Some("two\nlines")).is_valid());
    }

    #[test]
    fn says_hello_answers_pings_and_comes_back_after_discord_restarts() {
        let (app1, mut discord1) = UnixStream::pair().unwrap();
        let (app2, mut discord2) = UnixStream::pair().unwrap();
        let pipes = Mutex::new(vec![app2, app1]);
        let (tx, rx) = mpsc::channel();
        std::thread::spawn(move || run(rx, || pipes.lock().unwrap().pop()));

        tx.send(activity(None)).unwrap();
        let (op, hello) = frame(&mut discord1);
        assert_eq!((op, hello["client_id"].as_str()), (OP_HANDSHAKE, Some(APP_ID)));
        write_frame(&mut discord1, OP_FRAME, br#"{"evt":"READY"}"#).unwrap();
        let (op, sent) = frame(&mut discord1);
        assert_eq!((op, sent["cmd"].as_str()), (OP_FRAME, Some("SET_ACTIVITY")));
        assert!(sent["args"]["activity"].get("details").is_none());
        write_frame(&mut discord1, OP_PING, b"{}").unwrap();
        assert_eq!(frame(&mut discord1).0, OP_PONG);
        write_frame(&mut discord1, OP_FRAME, b"{}").unwrap();

        // Two quick changes: only the last is sent, after the gap
        let asked = Instant::now();
        tx.send(activity(Some("Pillaging"))).unwrap();
        tx.send(activity(Some("Watching a blockade"))).unwrap();
        let (_, sent) = frame(&mut discord1);
        assert!(asked.elapsed() > MIN_GAP - Duration::from_secs(1));
        let shown = &sent["args"]["activity"];
        assert_eq!(shown["details"], "Watching a blockade");
        assert_eq!(shown["timestamps"]["start"], 1_797_000_000u64);
        assert!(shown["assets"]["large_image"].as_str().unwrap().ends_with("/discord-barney-cannon.gif"));

        // Discord closes without answering, then is back on a new pipe
        drop(discord1);
        tx.send(activity(Some("SMH"))).unwrap();
        assert_eq!(frame(&mut discord2).0, OP_HANDSHAKE);
        write_frame(&mut discord2, OP_FRAME, br#"{"evt":"READY"}"#).unwrap();
        assert_eq!(frame(&mut discord2).1["args"]["activity"]["details"], "SMH");
    }
}
