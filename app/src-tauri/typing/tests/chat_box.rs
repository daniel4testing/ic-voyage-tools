//! Types into a real Java window (ChatBox.java) while somebody else is typing there too. It takes over the keyboard and the
//! clipboard, so it only runs when asked for: cargo test -p barnacle-typing -- --ignored (Windows, with Java).
#![cfg(windows)]

use std::path::PathBuf;
use std::process::{Child, Command};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, Arc};
use std::thread::{sleep, spawn};
use std::time::{Duration, Instant};
use windows::core::w;
use windows::Win32::Foundation::{HANDLE, HGLOBAL, HWND};
use windows::Win32::System::DataExchange::{CloseClipboard, EmptyClipboard, GetClipboardData, OpenClipboard, SetClipboardData};
use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalSize, GlobalUnlock, GMEM_MOVEABLE};
use windows::Win32::UI::Input::KeyboardAndMouse::{SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP, VIRTUAL_KEY, VK_CONTROL, VK_MENU};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DispatchMessageW, FindWindowW, GetForegroundWindow, GetMessageW, SetForegroundWindow, MSG, WINDOW_EX_STYLE, WS_OVERLAPPED,
};

const TEXT: u32 = 13;
const PICTURE: u32 = 8;
const CALL: &str = "/vessel Kraken down! Tentacles back in 3 turns.";

struct Game(Child);
impl Drop for Game {
    fn drop(&mut self) {
        let _ = self.0.kill();
    }
}

fn key(k: u16, up: bool) {
    let flags = if up { KEYEVENTF_KEYUP } else { KEYBD_EVENT_FLAGS(0) };
    let i = INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: VIRTUAL_KEY(k), dwFlags: flags, ..Default::default() } } };
    unsafe { SendInput(&[i], std::mem::size_of::<INPUT>() as i32) };
}

/// A person at the keyboard: one key at a time.
fn write(text: &str, each: u64) {
    for c in text.chars() {
        key(c.to_ascii_uppercase() as u16, false);
        key(c.to_ascii_uppercase() as u16, true);
        sleep(Duration::from_millis(each));
    }
}

fn set_clipboard(own: HWND, format: u32, bytes: &[u8]) {
    unsafe {
        while OpenClipboard(own).is_err() {
            sleep(Duration::from_millis(5));
        }
        EmptyClipboard().unwrap();
        let m = GlobalAlloc(GMEM_MOVEABLE, bytes.len()).unwrap();
        std::ptr::copy_nonoverlapping(bytes.as_ptr(), GlobalLock(m) as *mut u8, bytes.len());
        let _ = GlobalUnlock(m);
        SetClipboardData(format, HANDLE(m.0)).unwrap();
        CloseClipboard().unwrap();
    }
}

fn clipboard(own: HWND, format: u32, len: usize) -> Vec<u8> {
    unsafe {
        while OpenClipboard(own).is_err() {
            sleep(Duration::from_millis(5));
        }
        let got = GetClipboardData(format).map(|h| {
            let m = HGLOBAL(h.0);
            let all = std::slice::from_raw_parts(GlobalLock(m) as *const u8, GlobalSize(m)).to_vec();
            let _ = GlobalUnlock(m);
            all
        });
        CloseClipboard().unwrap();
        let mut got = got.unwrap_or_default();
        got.truncate(len);
        got
    }
}

fn utf16(text: &str) -> Vec<u8> {
    text.encode_utf16().chain([0]).flat_map(|c| c.to_le_bytes()).collect()
}

#[test]
#[ignore]
fn a_call_never_mixes_with_what_the_player_writes() {
    let folder = std::env::temp_dir().join(format!("chat-box-{}", std::process::id()));
    std::fs::create_dir_all(&folder).unwrap();
    let java = std::env::var("JAVA_HOME").map(|h| PathBuf::from(h).join("bin/java.exe")).unwrap_or("java".into());
    let _game = Game(Command::new(java).arg(concat!(env!("CARGO_MANIFEST_DIR"), "/tests/ChatBox.java")).arg(&folder).spawn().unwrap());

    // A window of ours, with its messages answered, as in Barnacle
    let (tx, rx) = mpsc::channel();
    spawn(move || unsafe {
        let own = CreateWindowExW(WINDOW_EX_STYLE(0), w!("STATIC"), w!("own"), WS_OVERLAPPED, 0, 0, 10, 10, HWND::default(), None, None, None).unwrap();
        tx.send(own.0 as isize).unwrap();
        let mut msg = MSG::default();
        while GetMessageW(&mut msg, HWND::default(), 0, 0).as_bool() {
            DispatchMessageW(&msg);
        }
    });
    let own = HWND(rx.recv().unwrap() as *mut _);

    let until = Instant::now() + Duration::from_secs(40);
    let game = loop {
        if let Ok(g) = unsafe { FindWindowW(None, w!("Puzzle Pirates - Tester on the Emerald ocean")) } {
            let _ = unsafe { SetForegroundWindow(g) };
            sleep(Duration::from_millis(500));
            if unsafe { GetForegroundWindow() } == g {
                break g;
            }
        }
        assert!(Instant::now() < until, "the Java window didn't come to the front");
        sleep(Duration::from_millis(200));
    };
    sleep(Duration::from_millis(1000));
    let read = |name: &str| std::fs::read_to_string(folder.join(name)).unwrap();
    let post = |line: &str| {
        barnacle_typing::type_line(game, own, line).unwrap();
        sleep(Duration::from_millis(300));
    };
    let mut lines: Vec<String> = Vec::new();

    // An empty chat box: the line goes out, and the clipboard isn't touched
    set_clipboard(own, TEXT, &utf16("something copied"));
    post(CALL);
    lines.push(CALL.into());
    assert_eq!(read("sent.txt").lines().collect::<Vec<_>>(), lines, "an empty box");
    assert_eq!(read("box.txt"), "");

    // Half-written text is set aside and given back, and so is what was on the clipboard
    write("thats so ", 20);
    post(CALL);
    lines.push(CALL.into());
    assert_eq!(read("sent.txt").lines().collect::<Vec<_>>(), lines, "half-written text");
    assert_eq!(read("box.txt"), "thats so ");
    assert_eq!(clipboard(own, TEXT, utf16("something copied").len()), utf16("something copied"));
    write("unfair", 20);
    key(0x0d, false);
    key(0x0d, true);
    sleep(Duration::from_millis(300));
    lines.push("thats so unfair".into());
    assert_eq!(read("sent.txt").lines().collect::<Vec<_>>(), lines, "the player's own line, finished afterwards");

    // A picture on the clipboard, such as a screenshot, comes back whole
    let mut picture = vec![40u8, 0, 0, 0, 64, 0, 0, 0, 64, 0, 0, 0, 1, 0, 32, 0];
    picture.resize(40, 0);
    picture.extend((0..64 * 64 * 4).map(|i| (i * 7 % 251) as u8));
    set_clipboard(own, PICTURE, &picture);
    write("look", 20);
    post(CALL);
    lines.push(CALL.into());
    assert_eq!(read("box.txt"), "look");
    assert!(clipboard(own, PICTURE, picture.len()) == picture, "the picture changed");

    // Somebody who never stops writing, through several calls. No letter gets into a call, and none is lost.
    let going = Arc::new(AtomicBool::new(true));
    let writer = spawn({
        let going = going.clone();
        move || {
            let mut all = String::new();
            for c in ('a'..='z').cycle() {
                if !going.load(Ordering::Relaxed) {
                    break;
                }
                write(&c.to_string(), 45);
                all.push(c);
            }
            all
        }
    });
    for call in ["/vessel OOZ next!", CALL, "/vessel Head up next!", CALL, "/vessel OOZ next!", CALL] {
        sleep(Duration::from_millis(700));
        post(call);
        lines.push(call.into());
    }
    going.store(false, Ordering::Relaxed);
    let written = writer.join().unwrap();
    sleep(Duration::from_millis(500));
    assert_eq!(read("sent.txt").lines().collect::<Vec<_>>(), lines, "while somebody writes");
    assert_eq!(read("box.txt"), format!("look{written}"));

    // A shortcut's keys, still held when it starts
    key(VK_CONTROL.0, false);
    key(VK_MENU.0, false);
    let let_go = spawn(|| {
        sleep(Duration::from_millis(250));
        key(VK_MENU.0, true);
        key(VK_CONTROL.0, true);
    });
    post(CALL);
    let_go.join().unwrap();
    lines.push(CALL.into());
    assert_eq!(read("sent.txt").lines().collect::<Vec<_>>(), lines, "from a shortcut");
}
