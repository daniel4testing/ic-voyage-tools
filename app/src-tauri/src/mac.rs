//! What the app asks a Mac (first Mac beta): where the game's window is, whether it's in front, how long the
//! player has been away, and sitting beside the game. None of it needs a permission.
//! The app doesn't type into the game on a Mac: every line has a Copy button instead.

use objc2::rc::Retained;
use objc2::runtime::AnyObject;
use objc2::MainThreadMarker;
use objc2_app_kit::{
    NSFloatingWindowLevel, NSNormalWindowLevel, NSPasteboard, NSPasteboardTypeString, NSScreen, NSWindow, NSWindowOrderingMode, NSWorkspace,
};
use objc2_foundation::{ns_string, NSActivityOptions, NSArray, NSDictionary, NSNumber, NSPoint, NSProcessInfo, NSRect, NSSize, NSString};
use std::path::{Path, PathBuf};

#[link(name = "CoreGraphics", kind = "framework")]
extern "C" {
    fn CGWindowListCopyWindowInfo(option: u32, relative_to: u32) -> *mut NSArray<NSDictionary<NSString, AnyObject>>;
    fn CGEventSourceSecondsSinceLastEventType(source: i32, event: u32) -> f64;
}
/// Every window of every program, the hidden ones too.
const ALL_WINDOWS: u32 = 0;
/// Only what's on the screen now, from front to back, without the desktop.
const ON_SCREEN: u32 = 1 | 16;

/// Narrowest a docked window may get when squeezing it into the space beside the game.
const MIN_DOCK_WIDTH: f64 = 280.0;

/// A window on the screen, measured from the main screen's top left corner.
#[derive(Clone, Copy, PartialEq, Debug)]
struct Rect {
    x: f64,
    y: f64,
    w: f64,
    h: f64,
}

struct Window {
    number: isize,
    pid: i32,
    owner: String,
    rect: Rect,
}

/// Ordinary windows (not menus, the Dock and so on), from front to back.
fn windows(which: u32) -> Vec<Window> {
    // "Copy" functions hand over the list for us to release: Retained does that
    let Some(list) = (unsafe { Retained::from_raw(CGWindowListCopyWindowInfo(which, 0)) }) else { return Vec::new() };
    let number = |d: &NSDictionary<NSString, AnyObject>, key: &NSString| d.objectForKey(key).and_then(|v| v.downcast::<NSNumber>().ok()).map(|n| n.as_f64());
    list.iter()
        .filter_map(|d| {
            if number(&d, ns_string!("kCGWindowLayer"))? != 0.0 {
                return None;
            }
            let owner = d.objectForKey(ns_string!("kCGWindowOwnerName")).and_then(|v| v.downcast::<NSString>().ok());
            let bounds = d.objectForKey(ns_string!("kCGWindowBounds"))?.downcast::<NSDictionary>().ok()?;
            // Its keys are text, as CGRectCreateDictionaryRepresentation writes them
            let bounds: Retained<NSDictionary<NSString, AnyObject>> = unsafe { Retained::cast_unchecked(bounds) };
            Some(Window {
                number: number(&d, ns_string!("kCGWindowNumber"))? as isize,
                pid: number(&d, ns_string!("kCGWindowOwnerPID"))? as i32,
                owner: owner.map(|o| o.to_string()).unwrap_or_default(),
                rect: Rect {
                    x: number(&bounds, ns_string!("X"))?,
                    y: number(&bounds, ns_string!("Y"))?,
                    w: number(&bounds, ns_string!("Width"))?,
                    h: number(&bounds, ns_string!("Height"))?,
                },
            })
        })
        .collect()
}

/// The program a process is running, e.g. "/Applications/Puzzle Pirates.app/Contents/runtime/…/bin/java".
fn program_of(pid: i32) -> Option<PathBuf> {
    let mut buf = vec![0u8; libc::PROC_PIDPATHINFO_MAXSIZE as usize];
    let n = unsafe { libc::proc_pidpath(pid, buf.as_mut_ptr().cast(), buf.len() as u32) };
    (n > 0).then(|| PathBuf::from(String::from_utf8_lossy(&buf[..n as usize]).into_owned()))
}

/// The game's own folder, from the program it runs: the outermost "Puzzle Pirates…" in the path.
fn game_root(program: &Path) -> Option<PathBuf> {
    let mut root = PathBuf::new();
    for part in program.components() {
        root.push(part);
        if part.as_os_str().to_string_lossy().to_lowercase().starts_with("puzzle pirates") {
            return Some(root);
        }
    }
    None
}

/// The game is a Java program: told apart by where it runs from, or else by the name the Mac shows for it.
fn is_game(w: &Window) -> bool {
    w.owner == "Puzzle Pirates" || program_of(w.pid).as_deref().and_then(game_root).is_some()
}

/// Where the game's logs can be inside its folder or app.
pub fn log_folders_in(root: &Path) -> Vec<PathBuf> {
    let mut dirs = vec![root.join("Contents/app"), root.to_path_buf(), root.join("app")];
    // Steam keeps the app inside a folder of the same name
    dirs.push(root.join("Puzzle Pirates.app/Contents/app"));
    dirs
}

/// The log folders of the games open now.
pub fn game_folders() -> Vec<PathBuf> {
    let mut dirs = Vec::new();
    for w in windows(ALL_WINDOWS).iter().filter(|w| is_game(w)) {
        if let Some(root) = program_of(w.pid).as_deref().and_then(game_root) {
            for dir in log_folders_in(&root) {
                if !dirs.contains(&dir) {
                    dirs.push(dir);
                }
            }
        }
    }
    dirs
}

/// The game's windows, front first. Tiny ones (Java keeps a few hidden helpers) don't count.
fn game_windows(which: u32) -> Vec<Window> {
    windows(which).into_iter().filter(|w| w.rect.w >= 300.0 && w.rect.h >= 200.0 && is_game(w)).collect()
}

/// Whether the game is open, minimised or on another desktop included. A Mac doesn't tell the windows' titles, so
/// these don't name the pirate: see `mac_game`.
pub fn client_windows() -> Vec<(isize, String)> {
    game_windows(ALL_WINDOWS).into_iter().map(|w| (w.number, w.owner)).collect()
}

fn front_pid() -> Option<i32> {
    NSWorkspace::sharedWorkspace().frontmostApplication().map(|a| a.processIdentifier())
}

pub fn client_in_front() -> bool {
    let Some(front) = front_pid() else { return false };
    game_windows(ON_SCREEN).iter().any(|w| w.pid == front)
}

pub fn front_client() -> Option<String> {
    None
}

pub fn idle_seconds() -> u64 {
    // The player's own keyboard and mouse (state 1), any kind of input
    let s = unsafe { CGEventSourceSecondsSinceLastEventType(1, u32::MAX) };
    if s.is_finite() { s.max(0.0) as u64 } else { 0 }
}

pub fn type_into_client(_text: &str, _bring_to_front: bool, _pirate: Option<&str>) -> Result<(), String> {
    Err("Barnacle doesn't type into the game on a Mac. Use the Copy buttons.".into())
}

pub fn copy_text(text: &str) -> Result<(), String> {
    let board = NSPasteboard::generalPasteboard();
    board.clearContents();
    let ok = board.setString_forType(&NSString::from_str(text), unsafe { NSPasteboardTypeString });
    if ok { Ok(()) } else { Err("The Mac didn't take the text.".into()) }
}

/// A Mac slows down programs whose windows are covered, which would make warnings and clocks late.
pub fn stay_awake() {
    let activity = NSProcessInfo::processInfo().beginActivityWithOptions_reason(
        NSActivityOptions::UserInitiatedAllowingIdleSystemSleep,
        ns_string!("Watching the game's logs"),
    );
    std::mem::forget(activity); // for as long as the app is open
}

/// One of our own windows. Only on the main thread, where window commands run.
fn own_window(own: isize) -> Option<&'static NSWindow> {
    MainThreadMarker::new()?;
    unsafe { (own as *const NSWindow).as_ref() }
}

pub fn set_topmost(own: isize, on: bool) {
    if let Some(w) = own_window(own) {
        let level = if on { NSFloatingWindowLevel } else { NSNormalWindowLevel };
        if w.level() != level {
            w.setLevel(level);
        }
    }
}

pub fn reopen(own: isize) {
    if let Some(w) = own_window(own) {
        if w.isMiniaturized() {
            w.deminiaturize(None);
        }
    }
}

/// Keeps the window just above the game, below any program in front of the game.
fn sit_above(own: &NSWindow, game: &Window, on_screen: &[Window]) {
    let me = std::process::id() as i32;
    let own_number = own.windowNumber();
    let mut other = false; // another program's window between us and the game
    let mut above = false;
    for w in on_screen {
        if w.number == game.number {
            break;
        }
        if w.number == own_number {
            above = true;
        } else if above && w.pid != me && w.pid != game.pid {
            other = true;
        }
    }
    let front = front_pid();
    let playing = front == Some(game.pid) || front == Some(me);
    if !above || (other && !playing) {
        own.orderWindow_relativeTo(NSWindowOrderingMode::Above, game.number);
    }
}

/// Where a window `width` wide goes beside the game. `work`: the usable part of the game's screen.
fn beside(game: Rect, width: f64, work: Rect, left: bool) -> (f64, f64, &'static str) {
    let room_left = game.x - work.x;
    let room_right = work.x + work.w - (game.x + game.w);
    let fit = |room: f64| if room >= width { Some(width) } else if room >= MIN_DOCK_WIDTH { Some(room) } else { None };
    match (left, fit(room_left), fit(room_right)) {
        (true, Some(w), _) => (game.x - w, w, "docked"),
        (false, _, Some(w)) => (game.x + game.w, w, "docked"),
        (false, Some(w), None) => (game.x - w, w, "flipped"),
        (true, None, Some(w)) => (game.x + game.w, w, "flipped"),
        (true, None, None) => (game.x, width, "overlap"),
        (false, None, None) => (game.x + game.w - width, width, "overlap"),
    }
}

fn shared_area(a: Rect, b: Rect) -> f64 {
    let w = (a.x + a.w).min(b.x + b.w) - a.x.max(b.x);
    let h = (a.y + a.h).min(b.y + b.h) - a.y.max(b.y);
    w.max(0.0) * h.max(0.0)
}

/// Cocoa measures up from the main screen's bottom left corner, the window list down from its top left.
fn flipped(r: NSRect, main_height: f64) -> Rect {
    Rect { x: r.origin.x, y: main_height - r.origin.y - r.size.height, w: r.size.width, h: r.size.height }
}

/// Sits against the game's edge, matching its height. Unlike on Windows, it doesn't minimise with the game: a
/// minimised game and one on another desktop look the same here, so the window is left where it is.
pub fn dock(own: isize, left: bool, _pirate: Option<&str>, _follow: &mut super::DockFollow) -> Result<String, String> {
    let mtm = MainThreadMarker::new().ok_or("Not on the main thread.")?;
    let own = own_window(own).ok_or("No window to dock.")?;
    let on_screen = windows(ON_SCREEN);
    // Two games open: the one being played, or else the one further forward
    let front = front_pid();
    let games: Vec<&Window> = on_screen.iter().filter(|w| w.rect.w >= 300.0 && w.rect.h >= 200.0 && is_game(w)).collect();
    let Some(game) = games.iter().find(|w| Some(w.pid) == front).or(games.first()) else {
        return Ok("none".into());
    };
    if own.isMiniaturized() {
        return Ok("none".into());
    }
    if own.level() != NSNormalWindowLevel {
        own.setLevel(NSNormalWindowLevel);
    }
    sit_above(own, game, &on_screen);

    let screens = NSScreen::screens(mtm);
    let main_height = screens.iter().next().ok_or("No screen found.")?.frame().size.height;
    let screen = screens
        .iter()
        .max_by(|a, b| {
            let area = |s: &NSScreen| shared_area(flipped(s.frame(), main_height), game.rect);
            area(a).total_cmp(&area(b))
        })
        .ok_or("No screen found.")?;
    let work = flipped(screen.visibleFrame(), main_height);
    let now = own.frame();
    let (x, w, status) = beside(game.rect, now.size.width, work, left);
    let want = NSRect::new(NSPoint::new(x, main_height - game.rect.y - game.rect.h), NSSize::new(w, game.rect.h));
    let near = |a: f64, b: f64| (a - b).abs() < 1.0;
    if !(near(now.origin.x, want.origin.x) && near(now.origin.y, want.origin.y) && near(now.size.width, want.size.width) && near(now.size.height, want.size.height)) {
        own.setFrame_display(want, true);
    }
    if status == "docked" {
        Ok(status.into())
    } else {
        let (l, r) = (game.rect.x - work.x, work.x + work.w - game.rect.x - game.rect.w);
        Ok(format!("{status} (room left {l:.0}, right {r:.0}, window {:.0}, smallest {MIN_DOCK_WIDTH:.0})", now.size.width))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const WORK: Rect = Rect { x: 0.0, y: 25.0, w: 1440.0, h: 850.0 };

    #[test]
    fn beside_the_game() {
        let game = Rect { x: 400.0, y: 60.0, w: 800.0, h: 600.0 };
        assert_eq!(beside(game, 360.0, WORK, true), (40.0, 360.0, "docked"));
        assert_eq!(beside(game, 360.0, WORK, false), (40.0, 360.0, "flipped")); // only 240 on the right
        let wide = Rect { x: 100.0, w: 1040.0, ..game };
        assert_eq!(beside(wide, 360.0, WORK, false), (1140.0, 300.0, "docked")); // narrowed to fit
        let full = Rect { x: 0.0, w: 1440.0, ..game };
        assert_eq!(beside(full, 360.0, WORK, false), (1080.0, 360.0, "overlap"));
    }

    #[test]
    fn the_games_folder() {
        let at = |p: &str| game_root(Path::new(p));
        assert_eq!(at("/Applications/Puzzle Pirates.app/Contents/runtime/Contents/Home/bin/java"), Some("/Applications/Puzzle Pirates.app".into()));
        assert_eq!(at("/Users/me/Steam/steamapps/common/Puzzle Pirates/java/bin/java"), Some("/Users/me/Steam/steamapps/common/Puzzle Pirates".into()));
        assert_eq!(at("/usr/bin/java"), None);
    }

    #[test]
    fn asks_the_system_without_crashing() {
        let _ = (client_windows(), client_in_front(), idle_seconds(), game_folders());
        assert!(program_of(std::process::id() as i32).is_some());
    }
}
