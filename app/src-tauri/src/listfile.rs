//! Blocklists as a file (1.8), to take one to another PC. The window never chooses the file: the player does, in
//! Windows' own box. What goes in and what comes out is checked here: oceans, pirate names, reasons and end dates only.
use serde::{Deserialize, Serialize};
use tauri_plugin_dialog::DialogExt;

/// The most pirates a list can hold is 2,000 when it's shared; your own has no limit.
const MAX_PIRATES: usize = 10_000;
const MAX_FILE: u64 = 4 << 20;
const MAX_REASON: usize = 200;
const FORMAT: &str = "barnacle-blocklist";
const NOT_OURS: &str = "That isn't a blocklist saved by Barnacle.";
const EXTENSION: &str = "json";

/// One pirate on a list.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pirate: String,
    ocean: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    reason: Option<String>,
    /// When a temporary entry ends (milliseconds); none: until removed.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    expires_at: Option<u64>,
}

#[derive(Serialize, Deserialize)]
struct ListFile {
    format: String,
    version: u32,
    pirates: Vec<Entry>,
}

/// "lonelykeel" → "Lonelykeel", "Some-East" → "Some-East"; None if it isn't a pirate's name.
fn clean_pirate(name: &str) -> Option<String> {
    let name = name.trim();
    if !crate::is_pirate_name(name) {
        return None;
    }
    let capital = |part: &str| part[..1].to_ascii_uppercase() + &part[1..].to_ascii_lowercase();
    Some(name.split('-').map(capital).collect::<Vec<_>>().join("-"))
}

/// "Emerald", for an ocean Barnacle knows.
fn clean_ocean(ocean: &str) -> Option<String> {
    let ocean = ocean.to_ascii_lowercase();
    crate::OCEANS.contains(&ocean.as_str()).then(|| ocean[..1].to_ascii_uppercase() + &ocean[1..])
}

/// One line of plain text, or None when there's nothing in it.
fn clean_reason(reason: &str) -> Option<String> {
    let line: String = reason.chars().map(|c| if c.is_control() { ' ' } else { c }).take(MAX_REASON).collect();
    let line = line.trim();
    (!line.is_empty()).then(|| line.to_string())
}

/// Only real oceans and pirate names, each pirate once per ocean, in order.
fn checked(entries: &[Entry]) -> Vec<Entry> {
    let mut out: Vec<Entry> = entries
        .iter()
        .take(MAX_PIRATES)
        .filter_map(|e| {
            Some(Entry {
                pirate: clean_pirate(&e.pirate)?,
                ocean: clean_ocean(&e.ocean)?,
                reason: e.reason.as_deref().and_then(clean_reason),
                expires_at: e.expires_at,
            })
        })
        .collect();
    out.sort_by(|a, b| (&a.ocean, &a.pirate).cmp(&(&b.ocean, &b.pirate)));
    out.dedup_by(|a, b| (&a.ocean, &a.pirate) == (&b.ocean, &b.pirate));
    out
}

fn to_file(entries: &[Entry]) -> Result<String, String> {
    let pirates = checked(entries);
    if pirates.is_empty() {
        return Err("There's nobody to save.".into());
    }
    serde_json::to_string_pretty(&ListFile { format: FORMAT.into(), version: 1, pirates }).map_err(|e| e.to_string())
}

fn from_file(text: &str) -> Result<Vec<Entry>, String> {
    let file: ListFile = serde_json::from_str(text.trim_start_matches('\u{feff}')).map_err(|_| NOT_OURS)?;
    if file.format != FORMAT {
        return Err(NOT_OURS.into());
    }
    if file.version != 1 {
        return Err("That file is from a newer Barnacle. Update this one first.".into());
    }
    let pirates = checked(&file.pirates);
    if pirates.is_empty() {
        return Err("There are no pirates in that file.".into());
    }
    Ok(pirates)
}

/// Saves pirates from a blocklist to a file the player picks in Windows' "Save as" box. Returns the file's name, or
/// None if they cancelled.
#[tauri::command]
pub async fn save_list_file(window: tauri::WebviewWindow, entries: Vec<Entry>) -> Result<Option<String>, String> {
    let text = to_file(&entries)?;
    let picked = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Save the blocklist")
        .set_file_name("Barnacle blocklist.json")
        .add_filter("Barnacle blocklist", &[EXTENSION])
        .blocking_save_file();
    let Some(picked) = picked else { return Ok(None) };
    let path = picked.into_path().map_err(|e| e.to_string())?;
    std::fs::write(&path, text).map_err(|e| format!("Couldn't save the file: {e}"))?;
    Ok(Some(path.file_name().unwrap_or_default().to_string_lossy().into_owned()))
}

/// Opens a file made by `save_list_file`, picked by the player in Windows' "Open" box. None if they cancelled.
#[tauri::command]
pub async fn open_list_file(window: tauri::WebviewWindow) -> Result<Option<Vec<Entry>>, String> {
    let picked = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Open a saved blocklist")
        .add_filter("Barnacle blocklist", &[EXTENSION])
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

    fn entry(pirate: &str, ocean: &str, reason: Option<&str>, expires_at: Option<u64>) -> Entry {
        Entry { pirate: pirate.into(), ocean: ocean.into(), reason: reason.map(Into::into), expires_at }
    }

    #[test]
    fn a_saved_list_opens_again_the_same() {
        let list = [entry("Abe", "Cerulean", Some("Left mid-pillage"), None), entry("Yass-East", "Emerald", None, Some(1_800_000_000_000))];
        let text = to_file(&list).unwrap();
        assert_eq!(from_file(&format!("\u{feff}{text}")).unwrap(), list);
    }

    #[test]
    fn only_oceans_names_and_plain_reasons_get_through() {
        let long = "x".repeat(500);
        let got = checked(&[
            entry("zed", "EMERALD", Some(" two\r\nlines "), None),
            entry("Zed", "Emerald", Some("again"), None),
            entry("/plank Abe", "Emerald", None, None),
            entry("Abe", "Atlantis", None, None),
            entry("Cat", "Emerald", Some(&long), None),
            entry("Dan", "Emerald", Some("  "), None),
        ]);
        assert_eq!(got.iter().map(|e| e.pirate.as_str()).collect::<Vec<_>>(), ["Cat", "Dan", "Zed"]);
        assert_eq!(got[0].reason.as_ref().unwrap().len(), MAX_REASON);
        assert_eq!(got[1].reason, None);
        assert_eq!(got[2], entry("Zed", "Emerald", Some("two  lines"), None));
        assert!(to_file(&[entry("not a name", "Emerald", None, None)]).is_err());
    }

    #[test]
    fn other_files_are_refused() {
        for bad in ["", "hello", "{}", r#"{"format":"x","version":1,"pirates":[]}"#, r#"{"format":"barnacle-blocklist","version":2,"pirates":[]}"#,
            r#"{"format":"barnacle-blocklist","version":1,"pirates":[{"ocean":"Emerald","pirate":"<b>x</b>"}]}"#] {
            assert!(from_file(bad).is_err(), "{bad}");
        }
    }
}
