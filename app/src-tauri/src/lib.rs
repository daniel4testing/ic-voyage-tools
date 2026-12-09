use serde::Serialize;
use std::fs::File;
use std::io::{Read, Seek, SeekFrom, Write};
use std::net::TcpListener;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

/// The most the app reads from the chat log in one go.
const MAX_CHUNK: u64 = 1 << 20;

#[derive(Serialize)]
struct LogChunk {
    /// Whole lines only; a half-written last line waits for the next read.
    text: String,
    /// Where to continue reading next time.
    offset: u64,
    size: u64,
}

/// Reads new lines from the chat log. With no offset, starts at the end of the file so old
/// history doesn't trigger warnings.
#[tauri::command]
fn read_log(path: String, offset: Option<u64>) -> Result<LogChunk, String> {
    let mut file = File::open(&path).map_err(|e| format!("Can't open the chat log: {e}"))?;
    let size = file.metadata().map_err(|e| e.to_string())?.len();
    let start = match offset {
        Some(o) if o <= size => o,
        _ => size, // first read, or the file got shorter: jump to the end
    };
    if start == size {
        return Ok(LogChunk { text: String::new(), offset: start, size });
    }

    let len = (size - start).min(MAX_CHUNK);
    let mut buf = vec![0u8; len as usize];
    file.seek(SeekFrom::Start(start)).map_err(|e| e.to_string())?;
    file.read_exact(&mut buf).map_err(|e| e.to_string())?;

    match buf.iter().rposition(|&b| b == b'\n') {
        Some(i) => buf.truncate(i + 1),
        None if len < MAX_CHUNK => return Ok(LogChunk { text: String::new(), offset: start, size }),
        None => {} // an absurdly long line: take it as is
    }
    let offset = start + buf.len() as u64;
    Ok(LogChunk { text: String::from_utf8_lossy(&buf).into_owned(), offset, size })
}

/// Titles of open Puzzle Pirates windows, e.g. "Puzzle Pirates - Pengybr on the Emerald ocean".
#[tauri::command]
fn find_client_windows() -> Vec<String> {
    client_window_titles()
}

#[cfg(windows)]
fn client_window_titles() -> Vec<String> {
    use windows::Win32::Foundation::{BOOL, HWND, LPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{EnumWindows, GetWindowTextLengthW, GetWindowTextW, IsWindowVisible};

    unsafe extern "system" fn visit(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let titles = &mut *(lparam.0 as *mut Vec<String>);
        if IsWindowVisible(hwnd).as_bool() {
            let len = GetWindowTextLengthW(hwnd);
            if len > 0 {
                let mut buf = vec![0u16; len as usize + 1];
                let n = GetWindowTextW(hwnd, &mut buf);
                let title = String::from_utf16_lossy(&buf[..n.max(0) as usize]);
                if title.starts_with("Puzzle Pirates") {
                    titles.push(title);
                }
            }
        }
        BOOL(1) // keep going
    }

    let mut titles: Vec<String> = Vec::new();
    unsafe {
        let _ = EnumWindows(Some(visit), LPARAM(&mut titles as *mut Vec<String> as isize));
    }
    titles
}

#[cfg(not(windows))]
fn client_window_titles() -> Vec<String> {
    Vec::new()
}

/// Starts a one-time local web address for the Discord sign-in to return to. Returns its port;
/// the result arrives as a "login-callback" event with the query string.
#[tauri::command]
fn start_login_listener(app: AppHandle) -> Result<u16, String> {
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;

    std::thread::spawn(move || {
        let deadline = Instant::now() + Duration::from_secs(300);
        while Instant::now() < deadline {
            let (mut stream, _) = match listener.accept() {
                Ok(conn) => conn,
                Err(_) => {
                    std::thread::sleep(Duration::from_millis(200));
                    continue;
                }
            };
            let _ = stream.set_nonblocking(false);
            let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
            let mut buf = [0u8; 8192];
            let n = stream.read(&mut buf).unwrap_or(0);
            let request = String::from_utf8_lossy(&buf[..n]);
            let path = request.lines().next().and_then(|l| l.split_whitespace().nth(1)).unwrap_or("");

            if let Some(query) = path.strip_prefix("/callback?") {
                let ok = !query.contains("error=");
                let message = if ok {
                    "You're signed in. You can close this tab and go back to IC's Voyage Tools."
                } else {
                    "Sign-in didn't finish. Go back to IC's Voyage Tools to see why."
                };
                let body = format!(
                    "<!doctype html><meta charset=utf-8><title>IC's Voyage Tools</title>\
                     <body style=\"background:#0f2129;color:#eadfc4;font:18px system-ui;padding:3rem\">\
                     <p>{message}</p></body>"
                );
                let _ = write!(
                    stream,
                    "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                    body.len(),
                    body
                );
                let _ = app.emit("login-callback", query.to_string());
                return;
            }
            let _ = write!(stream, "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
        }
    });
    Ok(port)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![read_log, find_client_windows, start_login_listener])
        .run(tauri::generate_context!())
        .expect("error while running IC's Voyage Tools");
}
