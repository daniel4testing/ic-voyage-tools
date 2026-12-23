//! The game's mute list (1.8): reading it on this PC, and saving it to and loading it from a file for another PC.
//! The game keeps its settings in Windows' registry, one mute list for each account and ocean, as
//! "<account>.<ocean>.mutelist". Its other settings are never read: values are listed by name only, and only those
//! ending in ".mutelist" are opened. Nothing is ever written there.
use serde::{Deserialize, Serialize};
use tauri_plugin_dialog::DialogExt;

/// Far more than a full list needs (the game warns from 750 names).
const MAX_PIRATES: usize = 5000;
const MAX_LISTS: usize = 20;
const MAX_FILE: u64 = 1 << 20;
const FORMAT: &str = "barnacle-mute-list";
const NOT_OURS: &str = "That isn't a mute list saved by Barnacle.";
const EXTENSION: &str = "json";

/// One mute list, as the window gets it.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct MuteList {
    /// "Emerald"
    ocean: String,
    pirates: Vec<String>,
    /// The game account, only when two accounts on this PC have a list for the same ocean and you have to
    /// tell them apart. It's a sign-in name, so it's never put in a file.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    account: Option<String>,
}

#[derive(Serialize, Deserialize)]
struct MuteFile {
    format: String,
    version: u32,
    lists: Vec<MuteList>,
}

/// Java's way of storing text in the registry: "/X" is a capital, "//" a backslash, "\" a slash, "/u0041" anything else.
fn decode(stored: &str) -> String {
    let mut out = String::new();
    let mut chars = stored.chars();
    while let Some(c) = chars.next() {
        match c {
            '\\' => out.push('/'),
            '/' => match chars.next() {
                Some('/') => out.push('\\'),
                Some('u') => {
                    let hex: String = chars.by_ref().take(4).collect();
                    out.extend(u32::from_str_radix(&hex, 16).ok().and_then(char::from_u32));
                }
                Some(c) => out.push(c),
                None => {}
            },
            c => out.push(c),
        }
    }
    out
}

/// "lonelyone" → "Lonelyone", "some-east" → "Some-East"; None if it isn't a pirate's name.
fn clean_pirate(name: &str) -> Option<String> {
    let name = name.trim();
    if !crate::is_pirate_name(name) {
        return None;
    }
    let capital = |part: &str| part[..1].to_ascii_uppercase() + &part[1..].to_ascii_lowercase();
    Some(name.split('-').map(capital).collect::<Vec<_>>().join("-"))
}

fn clean_pirates<'a>(names: impl Iterator<Item = &'a str>) -> Vec<String> {
    let mut pirates: Vec<String> = names.take(MAX_PIRATES).filter_map(clean_pirate).collect();
    pirates.sort();
    pirates.dedup();
    pirates
}

/// "Emerald", for an ocean Barnacle knows.
fn clean_ocean(ocean: &str) -> Option<String> {
    let ocean = ocean.to_ascii_lowercase();
    crate::OCEANS.contains(&ocean.as_str()).then(|| ocean[..1].to_ascii_uppercase() + &ocean[1..])
}

/// The account and ocean of a mute list, from its stored name; None for any other setting.
fn list_owner(stored_name: &str) -> Option<(String, String)> {
    let name = decode(stored_name);
    let (account, ocean) = name.strip_suffix(".mutelist")?.rsplit_once('.')?;
    Some((account.to_string(), clean_ocean(ocean)?))
}

/// The lists found on this PC, without empty ones, and with account names only where they're needed.
fn from_stored(stored: Vec<(String, String)>) -> Vec<MuteList> {
    let mut lists: Vec<MuteList> = stored
        .iter()
        .filter_map(|(name, value)| {
            let (account, ocean) = list_owner(name)?;
            Some(MuteList { ocean, pirates: clean_pirates(decode(value).split(',')), account: Some(account) })
        })
        .filter(|l| !l.pirates.is_empty())
        .collect();
    lists.sort_by(|a, b| (&a.ocean, &a.account).cmp(&(&b.ocean, &b.account)));
    let oceans: Vec<String> = lists.iter().map(|l| l.ocean.clone()).collect();
    for l in &mut lists {
        if oceans.iter().filter(|o| **o == l.ocean).count() == 1 {
            l.account = None;
        }
    }
    lists
}

/// The mute lists in the game's settings: (stored name, stored value).
#[cfg(windows)]
fn stored_lists() -> Vec<(String, String)> {
    use windows::core::{w, PCWSTR, PWSTR};
    use windows::Win32::System::Registry::{
        RegCloseKey, RegEnumValueW, RegGetValueW, RegOpenKeyExW, HKEY, HKEY_CURRENT_USER, KEY_QUERY_VALUE, RRF_RT_REG_SZ,
    };
    let mut found = Vec::new();
    let mut key = HKEY::default();
    let path = w!("Software\\JavaSoft\\Prefs\\rsrc\\config\\yohoho\\client");
    if unsafe { RegOpenKeyExW(HKEY_CURRENT_USER, path, 0, KEY_QUERY_VALUE, &mut key) }.is_err() {
        return found; // the game was never opened by this Windows user
    }
    let mut name = vec![0u16; 16_384]; // the longest name Windows allows
    for i in 0.. {
        let mut len = name.len() as u32;
        // The name only: no buffer is given for what's in it
        if unsafe { RegEnumValueW(key, i, PWSTR(name.as_mut_ptr()), &mut len, None, None, None, None) }.is_err() {
            break;
        }
        let stored_name = String::from_utf16_lossy(&name[..len as usize]);
        if list_owner(&stored_name).is_none() {
            continue;
        }
        let value_name = PCWSTR(name.as_ptr()); // Windows ends it with a 0
        let mut size = 0u32;
        if unsafe { RegGetValueW(key, None, value_name, RRF_RT_REG_SZ, None, None, Some(&mut size)) }.is_err() {
            continue;
        }
        let mut value = vec![0u16; size as usize / 2 + 1];
        size = (value.len() * 2) as u32;
        if unsafe { RegGetValueW(key, None, value_name, RRF_RT_REG_SZ, None, Some(value.as_mut_ptr() as *mut _), Some(&mut size)) }.is_ok() {
            let end = value.iter().position(|c| *c == 0).unwrap_or(value.len());
            found.push((stored_name, String::from_utf16_lossy(&value[..end])));
        }
    }
    let _ = unsafe { RegCloseKey(key) };
    found
}

#[cfg(not(windows))]
fn stored_lists() -> Vec<(String, String)> {
    Vec::new()
}

/// The mute lists the game has on this PC. Only when the player clicks for it.
#[tauri::command]
pub fn read_mute_lists() -> Vec<MuteList> {
    from_stored(stored_lists())
}

fn to_file(lists: &[MuteList]) -> Result<String, String> {
    let lists = checked(lists);
    if lists.is_empty() {
        return Err("There's nobody to save.".into());
    }
    serde_json::to_string_pretty(&MuteFile { format: FORMAT.into(), version: 1, lists }).map_err(|e| e.to_string())
}

fn from_file(text: &str) -> Result<Vec<MuteList>, String> {
    let file: MuteFile = serde_json::from_str(text.trim_start_matches('\u{feff}')).map_err(|_| NOT_OURS)?;
    if file.format != FORMAT {
        return Err(NOT_OURS.into());
    }
    if file.version != 1 {
        return Err("That file is from a newer Barnacle. Update this one first.".into());
    }
    let lists = checked(&file.lists);
    if lists.is_empty() {
        return Err("There are no pirates in that file.".into());
    }
    Ok(lists)
}

/// Only real oceans and pirate names, one list per ocean, and no account names.
fn checked(lists: &[MuteList]) -> Vec<MuteList> {
    let mut out: Vec<MuteList> = Vec::new();
    for l in lists.iter().take(MAX_LISTS) {
        let Some(ocean) = clean_ocean(&l.ocean) else { continue };
        let pirates = clean_pirates(l.pirates.iter().map(String::as_str));
        match out.iter_mut().find(|x| x.ocean == ocean) {
            Some(same) => {
                same.pirates.extend(pirates);
                same.pirates.sort();
                same.pirates.dedup();
            }
            None if !pirates.is_empty() => out.push(MuteList { ocean, pirates, account: None }),
            None => {}
        }
    }
    out
}

/// Saves mute lists to a file the player picks in Windows' own "Save as" box. The window can't choose the file, and
/// only oceans and pirate names go in it. Returns the file's name, or None if they cancelled.
#[tauri::command]
pub async fn save_mute_file(window: tauri::WebviewWindow, lists: Vec<MuteList>) -> Result<Option<String>, String> {
    let text = to_file(&lists)?;
    let picked = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Save the mute list")
        .set_file_name("Puzzle Pirates mute list.json")
        .add_filter("Barnacle mute list", &[EXTENSION])
        .blocking_save_file();
    let Some(picked) = picked else { return Ok(None) };
    let path = picked.into_path().map_err(|e| e.to_string())?;
    std::fs::write(&path, text).map_err(|e| format!("Couldn't save the file: {e}"))?;
    Ok(Some(path.file_name().unwrap_or_default().to_string_lossy().into_owned()))
}

/// Loads a file made by `save_mute_file`, picked by the player in Windows' own "Open" box. None if they cancelled.
#[tauri::command]
pub async fn open_mute_file(window: tauri::WebviewWindow) -> Result<Option<Vec<MuteList>>, String> {
    let picked = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Open a saved mute list")
        .add_filter("Barnacle mute list", &[EXTENSION])
        .blocking_pick_file();
    let Some(picked) = picked else { return Ok(None) };
    let path = picked.into_path().map_err(|e| e.to_string())?;
    let fail = |e: std::io::Error| format!("Couldn't open the file: {e}");
    if std::fs::metadata(&path).map_err(fail)?.len() > MAX_FILE {
        return Err(NOT_OURS.into());
    }
    let bytes = std::fs::read(&path).map_err(fail)?;
    from_file(&String::from_utf8_lossy(&bytes)).map(Some)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn stored(items: &[(&str, &str)]) -> Vec<(String, String)> {
        items.iter().map(|(n, v)| (n.to_string(), v.to_string())).collect()
    }

    #[test]
    fn reads_the_way_java_stores_it() {
        assert_eq!(decode("/Lonelyone, /Isabellex"), "Lonelyone, Isabellex");
        assert_eq!(decode("c:///Users\\x/u00e9"), "c:\\Users/x\u{e9}");
        assert_eq!(decode("odd/"), "odd");
    }

    #[test]
    fn only_mute_lists_are_opened() {
        assert_eq!(list_owner("someone.emerald.mutelist"), Some(("someone".into(), "Emerald".into())));
        assert_eq!(list_owner("/Some.one.cerulean.mutelist"), Some(("Some.one".into(), "Cerulean".into())));
        for other in ["chat_log", "last_login", "session/Token", "someone.emerald.mutelist.old", "someone.mutelist", "someone.atlantis.mutelist", "mutelist", ""] {
            assert_eq!(list_owner(other), None, "{other}");
        }
    }

    #[test]
    fn lists_from_this_pc() {
        let lists = from_stored(stored(&[
            ("someone.meridian.mutelist", "/Zed, /Abe, /Zed, not a name, /Yass-/East"),
            ("someone.emerald.mutelist", "/Lonelyone"),
            ("someone.cerulean.mutelist", ""),
        ]));
        assert_eq!(lists, vec![
            MuteList { ocean: "Emerald".into(), pirates: vec!["Lonelyone".into()], account: None },
            MuteList { ocean: "Meridian".into(), pirates: vec!["Abe".into(), "Yass-East".into(), "Zed".into()], account: None },
        ]);
    }

    #[test]
    fn accounts_are_named_only_to_tell_two_apart() {
        let lists = from_stored(stored(&[
            ("two.emerald.mutelist", "/Abe"), ("one.emerald.mutelist", "/Zed"), ("one.cerulean.mutelist", "/Cat"),
        ]));
        assert_eq!(lists.iter().map(|l| l.account.as_deref()).collect::<Vec<_>>(), [None, Some("one"), Some("two")]);
    }

    #[test]
    fn a_saved_file_loads_again_without_account_names() {
        let list = |ocean: &str, pirates: &[&str]| MuteList { ocean: ocean.into(), pirates: pirates.iter().map(|p| p.to_string()).collect(), account: Some("secretlogin".into()) };
        let text = to_file(&[list("Emerald", &["Abe", "Zed"]), list("emerald", &["Abe", "Cat"]), list("Nowhere", &["Dan"])]).unwrap();
        assert!(!text.contains("secretlogin") && !text.contains("account"));
        let back = from_file(&format!("\u{feff}{text}")).unwrap();
        assert_eq!(back, vec![MuteList { ocean: "Emerald".into(), pirates: vec!["Abe".into(), "Cat".into(), "Zed".into()], account: None }]);
        assert!(to_file(&[list("Emerald", &["/plank x"])]).is_err());
    }

    #[test]
    fn other_files_are_refused() {
        for bad in ["", "hello", "{}", r#"{"format":"x","version":1,"lists":[]}"#, r#"{"format":"barnacle-mute-list","version":2,"lists":[]}"#,
            r#"{"format":"barnacle-mute-list","version":1,"lists":[{"ocean":"Emerald","pirates":["<b>x</b>"]}]}"#] {
            assert!(from_file(bad).is_err(), "{bad}");
        }
    }
}
