//! Where the game saves its chat log (1.8), from the game's own settings in Windows' registry. Read only, and only
//! the one entry named here: the window can't ask for another. Entries near it hold the player's login key and list
//! of accounts, which Barnacle must never read, so nothing here lists the entries or takes a name from outside.
use crate::logpath;

/// The game is a Java program: its settings are in Java's "Prefs" part of the registry.
#[cfg(windows)]
fn read_chat_log_setting() -> Option<String> {
    use windows::core::w;
    use windows::Win32::System::Registry::{RegGetValueW, HKEY_CURRENT_USER, RRF_RT_REG_SZ};
    let mut buf = vec![0u16; 8 * 1024 + 1]; // the longest value Java saves
    let mut size = (buf.len() * 2) as u32;
    let r = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            w!("Software\\JavaSoft\\Prefs\\rsrc\\config\\yohoho\\client"),
            w!("chat_log"),
            RRF_RT_REG_SZ,
            None,
            Some(buf.as_mut_ptr() as *mut _),
            Some(&mut size),
        )
    };
    if r.is_err() {
        return None;
    }
    let len = (size as usize / 2).saturating_sub(1);
    Some(String::from_utf16_lossy(&buf[..len]))
}

#[cfg(not(windows))]
fn read_chat_log_setting() -> Option<String> {
    None
}

/// Undoes the way Java writes text in the registry: "/X" is a capital X, "//" a backslash, "\" a slash, and
/// "/u00e9" any other character.
pub fn decode(raw: &str) -> String {
    let raw: Vec<u16> = raw.encode_utf16().collect();
    let mut out: Vec<u16> = Vec::with_capacity(raw.len());
    let is = |i: usize, c: char| raw.get(i) == Some(&(c as u16));
    let mut i = 0;
    while i < raw.len() {
        if is(i, '\\') {
            out.push('/' as u16);
        } else if is(i, '/') && is(i + 1, '/') {
            out.push('\\' as u16);
            i += 1;
        } else if is(i, '/') && raw.get(i + 1).is_some_and(|c| (b'A' as u16..=b'Z' as u16).contains(c)) {
            out.push(raw[i + 1]);
            i += 1;
        } else if let Some(code) = (is(i, '/') && is(i + 1, 'u'))
            .then(|| raw.get(i + 2..i + 6))
            .flatten()
            .and_then(|hex| u16::from_str_radix(&String::from_utf16_lossy(hex), 16).ok())
        {
            out.push(code);
            i += 5;
        } else {
            out.push(raw[i]);
        }
        i += 1;
    }
    String::from_utf16_lossy(&out)
}

/// The setting is a folder and the name the player typed, like "C:\Users\me\Documents\peng": the game puts the
/// pirate and ocean before the name, "C:\Users\me\Documents\Pengybr_emerald_peng". None if it isn't on this PC.
fn chat_log_path(setting: &str, pirate: &str, ocean: &str) -> Option<String> {
    let base = decode(setting).replace('/', "\\");
    if !logpath::is_local(&base) {
        return None;
    }
    let (folder, name) = base.rsplit_once('\\')?;
    Some(format!("{folder}\\{pirate}_{}_{name}", ocean.to_lowercase()))
}

/// The chat log the game is set to write for this pirate, if that file is there. The caller checks the names.
pub fn chat_log_file(pirate: &str, ocean: &str) -> Option<std::path::PathBuf> {
    let path = std::path::PathBuf::from(chat_log_path(&read_chat_log_setting()?, pirate, ocean)?);
    path.is_file().then_some(path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_java_text() {
        // As found in a real registry (Dec 23, 2026)
        assert_eq!(decode("/C:///Users//danie///Documents//peng"), "C:\\Users\\danie\\Documents\\peng");
        assert_eq!(decode("/C:\\/Users\\me\\x"), "C:/Users/me/x");
        assert_eq!(decode("/C:////Users//jo/u00e3o//my log"), "C:\\\\Users\\jo\u{e3}o\\my log");
        assert_eq!(decode("/ud83d/ude00"), "\u{1f600}");
        for odd in ["", "/", "/u", "/u00", "/u00zz", "a/b"] {
            assert_eq!(decode(odd), odd); // not something Java writes: left as it is
        }
    }

    #[test]
    fn names_the_file_like_the_game() {
        let file = |setting: &str| chat_log_path(setting, "Pengybr", "Emerald");
        assert_eq!(file("/C:///Users//danie///Documents//peng").as_deref(), Some("C:\\Users\\danie\\Documents\\Pengybr_emerald_peng"));
        assert_eq!(file("/D:\\logs\\my chat.txt").as_deref(), Some("D:\\logs\\Pengybr_emerald_my chat.txt"));
        assert_eq!(file("/C://peng").as_deref(), Some("C:\\Pengybr_emerald_peng"));
    }

    #[test]
    fn only_on_this_pc() {
        for bad in ["", "peng", "////server//share//peng", "\\\\server\\share\\peng", "/C:", "/C://logs//..//peng", "file:\\\\x\\peng"] {
            assert_eq!(chat_log_path(bad, "Pengybr", "emerald"), None, "{bad}");
        }
    }
}
