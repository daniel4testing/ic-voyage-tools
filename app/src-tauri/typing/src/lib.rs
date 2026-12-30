//! Types one line and Enter into the chat box of the game window in front, while the player may be writing there (1.8).
//!
//! - All its keys go to Windows in one go. Windows never puts the player's own keys in between those.
//! - The same go starts by cutting what's in the chat box, so the line starts in an empty one and goes where it should.
//!   What was cut is pasted back in front of anything written since, and the clipboard gets back what it had.
//! - If the chat box was empty, nothing is cut and the clipboard stays as it was.
//!
//! What's in the chat box and on the clipboard is never looked at, kept or sent anywhere: the clipboard's contents are
//! held as they are, in memory, for the second this takes.
#![cfg(windows)]

use std::thread::sleep;
use std::time::{Duration, Instant};
use windows::Win32::Foundation::{HANDLE, HGLOBAL, HWND};
use windows::Win32::System::DataExchange::{
    CloseClipboard, EmptyClipboard, EnumClipboardFormats, GetClipboardData, GetClipboardOwner, GetClipboardSequenceNumber, OpenClipboard,
    SetClipboardData,
};
use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalSize, GlobalUnlock, GMEM_MOVEABLE};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    GetAsyncKeyState, GetKeyboardLayout, SendInput, VkKeyScanExW, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS,
    KEYEVENTF_EXTENDEDKEY, KEYEVENTF_KEYUP, VIRTUAL_KEY, VK_A, VK_CONTROL, VK_END, VK_HOME, VK_MENU, VK_RETURN, VK_SHIFT, VK_V, VK_X,
};
use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowThreadProcessId};

/// The game cuts within this time, if there was anything to cut.
const CUT_WITHIN: Duration = Duration::from_millis(800);
/// The game has usually read the clipboard by then, so it can have its old contents back.
const PASTED_BY: Duration = Duration::from_millis(700);
/// A busy game takes longer. It's waited for this long at most, or it would paste the old contents into the chat box.
const PASTED_AT_LAST: Duration = Duration::from_millis(2500);
/// A shortcut's own keys are let go within this time.
const LET_GO_WITHIN: Duration = Duration::from_millis(1000);
/// More than this on the clipboard is left alone: the chat box isn't cleared then, only the keys stay together.
const MOST_HELD: usize = 128 << 20;

/// `game`: the game's window, which has to be in front. `own`: a window of this program, which the clipboard's old
/// contents are put back with.
pub fn type_line(game: HWND, own: HWND, line: &str) -> Result<(), String> {
    let keys = keys_for(game, line)?;
    let held = wait_for_modifiers();
    let before = Clipboard::hold(own);

    let mut burst: Vec<INPUT> = held.iter().map(|k| key(*k, true)).collect();
    if before.is_some() {
        burst.extend(with_ctrl(VK_A));
        burst.extend(with_ctrl(VK_X));
    }
    burst.extend(keys);
    burst.extend(press(VK_RETURN));
    in_front(game)?;
    let mark = unsafe { GetClipboardSequenceNumber() };
    send(&burst)?;

    let Some(before) = before else { return Ok(()) };
    if !cut_came(game, mark) {
        return Ok(());
    }
    // In front of whatever was written since, with the cursor at the end again. In another window it stays on the
    // clipboard, where the player can still paste it from.
    // The line itself was sent, so none of this counts as an error.
    if in_front(game).is_err() {
        return Ok(());
    }
    let mut back: Vec<INPUT> = wait_for_modifiers().iter().map(|k| key(*k, true)).collect();
    back.extend(press(VK_HOME));
    back.extend(with_ctrl(VK_V));
    back.extend(press(VK_END));
    let mark = unsafe { GetClipboardSequenceNumber() };
    if send(&back).is_ok() {
        wait_for_paste(mark);
        before.put_back(own, game);
    }
    Ok(())
}

fn in_front(game: HWND) -> Result<(), String> {
    if unsafe { GetForegroundWindow() } == game {
        Ok(())
    } else {
        Err("not_in_front".into())
    }
}

// ---------- Keys ----------

fn key(vk: VIRTUAL_KEY, up: bool) -> INPUT {
    let mut flags = KEYBD_EVENT_FLAGS(0);
    if up {
        flags |= KEYEVENTF_KEYUP;
    }
    if vk == VK_HOME || vk == VK_END {
        flags |= KEYEVENTF_EXTENDEDKEY; // the keys above the arrows, not the number pad's
    }
    INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: vk, wScan: 0, dwFlags: flags, time: 0, dwExtraInfo: 0 } } }
}

fn press(vk: VIRTUAL_KEY) -> [INPUT; 2] {
    [key(vk, false), key(vk, true)]
}

fn with_ctrl(vk: VIRTUAL_KEY) -> [INPUT; 4] {
    [key(VK_CONTROL, false), key(vk, false), key(vk, true), key(VK_CONTROL, true)]
}

/// The game window's own keyboard layout, so "/" is found on any layout (e.g. Brazilian ABNT2).
fn keys_for(game: HWND, line: &str) -> Result<Vec<INPUT>, String> {
    let layout = unsafe { GetKeyboardLayout(GetWindowThreadProcessId(game, None)) };
    let mut keys = Vec::new();
    for ch in line.encode_utf16() {
        let scan = unsafe { VkKeyScanExW(ch, layout) };
        if scan == -1 {
            return Err(format!("Can't type '{}' on this keyboard layout.", char::from_u32(ch as u32).unwrap_or('?')));
        }
        let mods = (scan >> 8) & 0xff;
        let down: Vec<VIRTUAL_KEY> = [(1, VK_SHIFT), (2, VK_CONTROL), (4, VK_MENU)].iter().filter(|(bit, _)| mods & bit != 0).map(|(_, k)| *k).collect();
        keys.extend(down.iter().map(|k| key(*k, false)));
        keys.extend(press(VIRTUAL_KEY((scan & 0xff) as u16)));
        keys.extend(down.iter().rev().map(|k| key(*k, true)));
    }
    Ok(keys)
}

fn send(keys: &[INPUT]) -> Result<(), String> {
    if unsafe { SendInput(keys, std::mem::size_of::<INPUT>() as i32) } as usize == keys.len() {
        Ok(())
    } else {
        Err("Windows blocked the keystrokes.".into())
    }
}

/// Shift, Ctrl and Alt would change what's typed: waits until they're let go. Returns the ones that still aren't.
/// No other key is ever asked about.
fn wait_for_modifiers() -> Vec<VIRTUAL_KEY> {
    let until = Instant::now() + LET_GO_WITHIN;
    loop {
        let held: Vec<VIRTUAL_KEY> = [VK_SHIFT, VK_CONTROL, VK_MENU].into_iter().filter(|k| unsafe { GetAsyncKeyState(k.0 as i32) } < 0).collect();
        if held.is_empty() || Instant::now() >= until {
            return held;
        }
        sleep(Duration::from_millis(10));
    }
}

// ---------- The clipboard ----------

fn program_of(window: HWND) -> u32 {
    let mut program = 0;
    unsafe { GetWindowThreadProcessId(window, Some(&mut program)) };
    program
}

/// What's on the clipboard was put there by the game.
fn is_the_games(game: HWND) -> bool {
    let owner = unsafe { GetClipboardOwner() }.map(program_of).unwrap_or(0);
    owner != 0 && owner == program_of(game)
}

/// Waits for the game's cut. False: there was nothing in the chat box.
fn cut_came(game: HWND, mark: u32) -> bool {
    let until = Instant::now() + CUT_WITHIN;
    while Instant::now() < until {
        if unsafe { GetClipboardSequenceNumber() } != mark {
            sleep(Duration::from_millis(30)); // it's emptied first, then filled
            return is_the_games(game);
        }
        sleep(Duration::from_millis(10));
    }
    false
}

/// Java only hands over the text it cut when it's pasted, and Windows counts that as a change (see `put_back`).
fn wait_for_paste(mark: u32) {
    let began = Instant::now();
    sleep(PASTED_BY);
    while unsafe { GetClipboardSequenceNumber() } == mark && began.elapsed() < PASTED_AT_LAST {
        sleep(Duration::from_millis(10));
    }
}

/// Another program may have it open for a moment.
fn open_clipboard(own: HWND) -> bool {
    for _ in 0..20 {
        if unsafe { OpenClipboard(own) }.is_ok() {
            return true;
        }
        sleep(Duration::from_millis(10));
    }
    false
}

/// The clipboard's contents, in every form it has them in: text, a picture, files.
struct Clipboard(Vec<(u32, Vec<u8>)>);

impl Clipboard {
    /// None if they can't be held whole: then the clipboard has to be left alone.
    fn hold(own: HWND) -> Option<Clipboard> {
        if !open_clipboard(own) {
            return None;
        }
        let mut all = Vec::new();
        let mut size = 0;
        let mut whole = true;
        unsafe {
            let mut format = EnumClipboardFormats(0);
            while format != 0 {
                // Drawing objects rather than bytes. Windows makes them again by itself from the picture's bytes.
                let drawing = matches!(format, 2 | 3 | 9 | 14 | 0x80..=0x8e | 0x200..=0x3ff);
                if !drawing {
                    // Some programs name a form they then don't have
                    if let Some(bytes) = GetClipboardData(format).ok().and_then(|h| bytes_of(HGLOBAL(h.0))) {
                        size += bytes.len();
                        all.push((format, bytes));
                    }
                    if size > MOST_HELD {
                        whole = false;
                        break;
                    }
                }
                format = EnumClipboardFormats(format);
            }
            whole &= !all.is_empty() || EnumClipboardFormats(0) == 0;
            let _ = CloseClipboard();
        }
        whole.then_some(Clipboard(all))
    }

    /// In place of the game's cut. If another program copied something since, that stays. (Windows' count of changes can't
    /// tell: Java only hands over the text when it's pasted, and that counts as one.)
    fn put_back(self, own: HWND, game: HWND) {
        if !is_the_games(game) || !open_clipboard(own) {
            return;
        }
        unsafe {
            if EmptyClipboard().is_ok() {
                for (format, bytes) in &self.0 {
                    let Ok(memory) = GlobalAlloc(GMEM_MOVEABLE, bytes.len().max(1)) else { continue };
                    let start = GlobalLock(memory) as *mut u8;
                    if start.is_null() {
                        continue;
                    }
                    std::ptr::copy_nonoverlapping(bytes.as_ptr(), start, bytes.len());
                    let _ = GlobalUnlock(memory);
                    let _ = SetClipboardData(*format, HANDLE(memory.0)); // Windows' from now on
                }
            }
            let _ = CloseClipboard();
        }
    }
}

unsafe fn bytes_of(memory: HGLOBAL) -> Option<Vec<u8>> {
    let size = GlobalSize(memory);
    let start = GlobalLock(memory) as *const u8;
    if start.is_null() {
        return None;
    }
    let bytes = std::slice::from_raw_parts(start, size).to_vec();
    let _ = GlobalUnlock(memory);
    Some(bytes)
}
