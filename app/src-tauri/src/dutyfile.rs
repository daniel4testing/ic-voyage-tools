//! 2.0: the game's own file of a pirate's duty reports, for the "On duty" part of a pirate page. The game writes it when the
//! player switches on "log duty performance" in its options: one line for each report, only their own. The window gives
//! a pirate and an ocean, never a path, so nothing else can be opened with this.
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;

/// About 15 years of playing every day. Of a longer file, only the end is read.
const MOST: u64 = 32 * 1024 * 1024;

/// The file for this pirate in one of the game's folders, whatever the capitals in its name.
fn in_folder(game: &Path, ocean: &str, pirate: &str) -> Option<std::path::PathBuf> {
    let want = format!("duty_reports_{pirate}.jsonl");
    std::fs::read_dir(game.join("exported_data").join(ocean)).ok()?.filter_map(Result::ok)
        .find(|e| e.file_name().to_string_lossy().eq_ignore_ascii_case(&want) && e.file_type().is_ok_and(|t| t.is_file()))
        .map(|e| e.path())
}

fn read_end(path: &Path, most: u64) -> std::io::Result<String> {
    let mut file = std::fs::File::open(path)?;
    let size = file.metadata()?.len();
    let mut buf = Vec::new();
    file.seek(SeekFrom::Start(size.saturating_sub(most)))?;
    file.take(most).read_to_end(&mut buf)?;
    Ok(String::from_utf8_lossy(&buf).into_owned())
}

/// Every report found for the pirate, from each place the game is installed. None: there's no such file.
fn read_all<'a>(games: impl Iterator<Item = &'a Path>, ocean: &str, pirate: &str) -> Result<Option<String>, String> {
    let mut all: Option<String> = None;
    for path in games.filter_map(|g| in_folder(g, ocean, pirate)) {
        let text = read_end(&path, MOST).map_err(|e| e.to_string())?;
        let out = all.get_or_insert_with(String::new);
        out.push_str(&text);
        out.push('\n');
    }
    Ok(all)
}

#[tauri::command]
pub async fn read_duty_reports(ocean: String, pirate: String, extra: Option<String>) -> Result<Option<String>, String> {
    let ocean = ocean.to_lowercase();
    if !crate::OCEANS.contains(&ocean.as_str()) || !crate::is_pirate_name(&pirate) {
        return Err("That isn't a pirate on a known ocean.".into());
    }
    let games = crate::client_log_folders(extra.as_deref().filter(|e| crate::logpath::is_local(e)));
    read_all(games.iter().map(|(p, _)| p.as_path()), &ocean, &pirate)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_only_that_pirates_file() {
        let game = std::env::temp_dir().join(format!("barnacle-duty-{}", std::process::id()));
        let dir = game.join("exported_data").join("emerald");
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("duty_reports_Testmate.jsonl"), "{\"timestamp\":1}\n").unwrap();
        std::fs::write(dir.join("duty_reports_Other.jsonl"), "other").unwrap();
        let read = |ocean: &str, pirate: &str| read_all([game.as_path()].into_iter(), ocean, pirate).unwrap();
        assert_eq!(read("emerald", "testmate").as_deref(), Some("{\"timestamp\":1}\n\n"));
        assert_eq!(read("emerald", "nobody"), None);
        assert_eq!(read("meridian", "testmate"), None);
        assert_eq!(read_end(&dir.join("duty_reports_Other.jsonl"), 3).unwrap(), "her");
        std::fs::remove_dir_all(&game).unwrap();
    }
}
