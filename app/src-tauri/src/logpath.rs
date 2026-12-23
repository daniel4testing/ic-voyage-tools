//! Which files the app may open (1.7). The window says which log to read, so this is checked here, in the
//! native part, and doesn't depend on the window's code: only the game's logs, and only on this PC. A network
//! address (\\server\...) is refused before Windows touches it: just opening one signs in to that server.
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};

#[cfg(target_os = "macos")]
const NOT_LOCAL: &str = "Barnacle only opens logs saved on this Mac (a folder like /Users/…).";
#[cfg(not(target_os = "macos"))]
const NOT_LOCAL: &str = "Barnacle only opens logs saved on this PC (a folder on a drive, like C:\\Users\\…).";
const NOT_A_LOG: &str = "That isn't a Puzzle Pirates log.";
/// How much of a file's start and end is checked for chat lines when its name doesn't say it's a log.
const SAMPLE: u64 = 64 * 1024;

/// A plain path on a drive: "C:\…". Not a network or device path, and nothing that points elsewhere.
#[cfg(not(target_os = "macos"))]
pub fn is_local(path: &str) -> bool {
    is_on_a_drive(path)
}

/// A plain path on this Mac: "/Users/…". Not another computer's folder, and nothing that points elsewhere.
#[cfg(target_os = "macos")]
pub fn is_local(path: &str) -> bool {
    is_on_this_mac(path)
}

#[cfg(any(test, target_os = "macos"))]
fn is_on_this_mac(path: &str) -> bool {
    path.starts_with('/')
        && !path.starts_with("//")
        && !path.contains('\0')
        && !path.split('/').any(|part| part == "..")
        // /Network and /net open folders on other computers just by being looked at; /dev isn't files
        && !["net", "network", "dev"].contains(&path[1..].split('/').next().unwrap_or("").to_lowercase().as_str())
}

#[cfg(any(test, not(target_os = "macos")))]
fn is_on_a_drive(path: &str) -> bool {
    let b = path.as_bytes();
    if b.len() < 2 || !b[0].is_ascii_alphabetic() || b[1] != b':' {
        return false;
    }
    let rest = &path[2..];
    (rest.is_empty() || rest.starts_with(['\\', '/']))
        && !rest.starts_with("\\\\")
        && !rest.starts_with("//")
        && !rest.contains([':', '\0'])
        && !rest.split(['\\', '/']).any(|part| part == "..")
}

/// "yohoho.log", "yohoho_<number>.log", or a chat log as the game names it: "<Pirate>_<ocean>_<anything>".
fn has_log_name(path: &str) -> bool {
    let name = path.rsplit(['\\', '/']).next().unwrap_or("").to_lowercase();
    if name.starts_with("yohoho") && name.ends_with(".log") {
        return true;
    }
    is_chat_log_name(&name)
}

/// A chat log as the game names it: "<Pirate>_<ocean>_<anything>".
pub fn is_chat_log_name(name: &str) -> bool {
    let name = name.to_lowercase();
    let mut parts = name.splitn(3, '_');
    let pirate = parts.next().unwrap_or("");
    let ocean = parts.next().unwrap_or("");
    let named = parts.next().is_some();
    named && !pirate.is_empty() && pirate.chars().all(|c| c.is_alphabetic() || c == '-') && crate::OCEANS.contains(&ocean)
}

/// A chat log line, "[21:04:12] …", or the date the game writes between days, "==== 2026/12/22 ====".
fn is_chat_line(line: &[u8]) -> bool {
    let time = line.len() >= 11
        && line[..11].iter().zip(b"[00:00:00] ").all(|(c, want)| if *want == b'0' { c.is_ascii_digit() } else { c == want });
    let date = line.starts_with(b"====") && {
        let rest = &line[line.iter().take_while(|c| **c == b'=').count()..];
        rest.len() >= 6 && rest[0] == b' ' && rest[1..5].iter().all(u8::is_ascii_digit) && rest[5] == b'/'
    };
    time || date
}

fn has_chat_lines(file: &mut File, size: u64) -> std::io::Result<bool> {
    for start in [0, size.saturating_sub(SAMPLE)] {
        let mut buf = Vec::new();
        file.seek(SeekFrom::Start(start))?;
        Read::by_ref(file).take(SAMPLE).read_to_end(&mut buf)?;
        // Starting mid-file, the first piece is only the end of a line
        let skip = usize::from(start > 0);
        if !buf.contains(&0) && buf.split(|b| *b == b'\n').skip(skip).any(is_chat_line) {
            return Ok(true);
        }
    }
    Ok(false)
}

/// Opens a log to read, or says why not. A log saved under another name is fine if it has chat lines in it; an
/// empty file too, since a brand-new chat log is empty until someone talks.
pub fn open_log(path: &str) -> Result<File, String> {
    if !is_local(path) {
        return Err(NOT_LOCAL.into());
    }
    open_checked(path)
}

fn open_checked(path: &str) -> Result<File, String> {
    let fail = |e: std::io::Error| format!("Can't open the chat log: {e}");
    let mut file = File::open(path).map_err(fail)?;
    let size = file.metadata().map_err(fail)?.len();
    if size > 0 && !has_log_name(path) && !has_chat_lines(&mut file, size).map_err(fail)? {
        return Err(NOT_A_LOG.into());
    }
    Ok(file)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_plain_paths_on_a_drive() {
        for ok in ["C:\\Users\\me\\Documents\\Pengybr_emerald_x", "d:/logs/a.txt", "E:\\Peng..s\\x", "D:"] {
            assert!(is_on_a_drive(ok), "{ok}");
        }
        for bad in [
            "", "C", "notes.txt", "\\\\evil.example\\share\\Pengybr_emerald_x", "//evil.example/share/yohoho.log",
            "\\\\?\\C:\\x", "\\\\.\\pipe\\x", "\\??\\UNC\\evil\\x", "\\Users\\me\\x", "C:x", "C:\\\\evil\\x",
            "C:\\logs\\..\\secret", "C:\\secret.txt:yohoho.log", "file://evil/x", "é:\\x",
        ] {
            assert!(!is_on_a_drive(bad), "{bad}");
            #[cfg(not(target_os = "macos"))]
            assert!(open_log(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn only_plain_paths_on_a_mac() {
        for ok in ["/Users/me/Documents/Pengybr_emerald_x", "/Applications/Puzzle Pirates.app/Contents/app/yohoho_1.log", "/Volumes/Stuff/a..b"] {
            assert!(is_on_this_mac(ok), "{ok}");
        }
        for bad in ["", "Users/me/x", "//server/share/x", "/Users/me/../you/x", "/net/evil/x", "/Network/Servers/x", "/dev/stdin", "C:\\x", "~/x", "/a\0b"] {
            assert!(!is_on_this_mac(bad), "{bad}");
        }
    }

    #[test]
    fn log_names() {
        for ok in ["C:\\a\\yohoho.log", "C:\\a\\YoHoHo_1796852243486.log", "C:\\a\\Pengybr_emerald_x", "C:\\a\\Tange_Meridian_my log.txt", "C:\\a\\Some-East_cerulean_"] {
            assert!(has_log_name(ok), "{ok}");
        }
        for bad in ["C:\\a\\passwords.txt", "C:\\a\\Pengybr_emerald", "C:\\yohoho.log\\key.pem", "C:\\a\\Pengybr_atlantis_x", "C:\\a\\_emerald_x", "C:\\Pengybr_emerald_x\\id_rsa"] {
            assert!(!has_log_name(bad), "{bad}");
        }
    }

    #[test]
    fn other_names_need_chat_lines() {
        let dir = std::env::temp_dir().join(format!("barnacle-logpath-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let opens = |name: &str, text: &[u8]| {
            let p = dir.join(name);
            std::fs::write(&p, text).unwrap();
            open_checked(p.to_str().unwrap()).is_ok()
        };
        assert!(opens("chat.txt", b"[21:04:12] Tbarry has come aboard.\r\n"));
        assert!(opens("chat2.txt", b"======= 2026/12/22 =======\r\n"));
        assert!(opens("new.txt", b""));
        assert!(opens("Pengybr_emerald_x", b"no lines yet"));
        let mut long = vec![b'a'; 300_000];
        long.extend(b"\n[21:04:12] Ahoy\n");
        assert!(opens("long.txt", &long));
        assert!(!opens("secrets.txt", b"password = hunter2\nat [21:04:12] noon\n"));
        assert!(!opens("binary.dat", b"\0\0\n[21:04:12] x\n"));
        assert!(!opens("short.txt", b"[21:04"));
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
