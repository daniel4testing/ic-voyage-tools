mod discord;
mod dutyfile;
mod fix;
mod listfile;
mod live;
mod logpath;

use serde::Serialize;
use std::io::{Read, Seek, SeekFrom, Write};
use std::net::TcpListener;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};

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
    let mut file = logpath::open_log(&path)?;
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

#[derive(Serialize)]
struct ClientLogFile {
    path: String,
    modified_ms: u64,
    size: u64,
    /// When that game session started: the number in "yohoho_<number>.log" (milliseconds).
    /// Reliable, unlike the modified date, which Windows often doesn't update while the game
    /// has the file open, and which goes stale when the game is quiet (up to an hour).
    /// Older clients (and possibly Steam) write a plain "yohoho.log" instead: no number.
    started_ms: Option<u64>,
    /// Where it was found, for Settings: "standard", "older install", "Steam" or "chosen folder".
    place: String,
}

/// Where Steam is installed, from Windows' registry (where Steam records it).
#[cfg(windows)]
fn steam_path() -> Option<std::path::PathBuf> {
    use windows::core::{w, PCWSTR};
    use windows::Win32::System::Registry::{RegGetValueW, HKEY, HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, RRF_RT_REG_SZ};
    let read = |hkey: HKEY, subkey: PCWSTR, value: PCWSTR| -> Option<String> {
        let mut buf = vec![0u16; 1024];
        let mut size = (buf.len() * 2) as u32;
        let r = unsafe { RegGetValueW(hkey, subkey, value, RRF_RT_REG_SZ, None, Some(buf.as_mut_ptr() as *mut _), Some(&mut size)) };
        if r.is_err() {
            return None;
        }
        let len = (size as usize / 2).saturating_sub(1);
        Some(String::from_utf16_lossy(&buf[..len]))
    };
    read(HKEY_CURRENT_USER, w!("Software\\Valve\\Steam"), w!("SteamPath"))
        .or_else(|| read(HKEY_LOCAL_MACHINE, w!("SOFTWARE\\WOW6432Node\\Valve\\Steam"), w!("InstallPath")))
        .map(|s| std::path::PathBuf::from(s.replace('/', "\\")))
}

#[cfg(not(windows))]
fn steam_path() -> Option<std::path::PathBuf> {
    None
}

/// Every Steam library folder: Steam's own, plus those listed in steamapps\libraryfolders.vdf
/// (games can be installed on other drives).
fn steam_libraries(steam: &std::path::Path) -> Vec<std::path::PathBuf> {
    let mut libs = vec![steam.to_path_buf()];
    if let Ok(vdf) = std::fs::read_to_string(steam.join("steamapps").join("libraryfolders.vdf")) {
        for line in vdf.lines() {
            let parts: Vec<&str> = line.split('"').collect();
            // A line like:   "path"   "D:\\SteamLibrary"
            if parts.len() >= 4 && parts[1].eq_ignore_ascii_case("path") {
                let p = std::path::PathBuf::from(parts[3].replace("\\\\", "\\"));
                if !libs.contains(&p) {
                    libs.push(p);
                }
            }
        }
    }
    libs
}

/// The folders the game's own log can be in, with a label for each.
fn client_log_folders(extra: Option<&str>) -> Vec<(std::path::PathBuf, &'static str)> {
    let mut dirs = Vec::new();
    if let Ok(local) = std::env::var("LOCALAPPDATA") {
        dirs.push((std::path::Path::new(&local).join("Puzzle Pirates").join("app"), "standard"));
    }
    if let Ok(roaming) = std::env::var("APPDATA") {
        // Installed before November 2025
        dirs.push((std::path::Path::new(&roaming).join("Three Rings Design").join("Puzzle Pirates"), "older install"));
    }
    let mut steams: Vec<std::path::PathBuf> = steam_path().into_iter().collect();
    for guess in ["C:\\Program Files (x86)\\Steam", "C:\\Program Files\\Steam"] {
        let g = std::path::PathBuf::from(guess);
        if !steams.contains(&g) {
            steams.push(g);
        }
    }
    for steam in steams {
        for lib in steam_libraries(&steam) {
            let Ok(games) = std::fs::read_dir(lib.join("steamapps").join("common")) else { continue };
            for game in games.filter_map(Result::ok) {
                if game.file_name().to_string_lossy().to_lowercase().starts_with("puzzle pirates") {
                    dirs.push((game.path(), "Steam"));
                    dirs.push((game.path().join("app"), "Steam"));
                }
            }
        }
    }
    if let Some(extra) = extra {
        dirs.push((std::path::PathBuf::from(extra), "chosen folder"));
    }
    dirs
}

/// The game client's own log files ("yohoho_<number>.log", a new one each time the game starts, or a
/// plain "yohoho.log") in every folder the game can be installed in: the standard folder, an older
/// install, Steam (any library), and a folder the officer chose. Newest first. Only file names are
/// read here. Grey Havens' rules allow reading these logs.
#[tauri::command]
fn find_client_logs(extra: Option<String>) -> Vec<ClientLogFile> {
    let mut files: Vec<ClientLogFile> = Vec::new();
    for (folder, place) in client_log_folders(extra.as_deref().filter(|e| logpath::is_local(e))) {
        let Ok(entries) = std::fs::read_dir(&folder) else { continue };
        for e in entries.filter_map(Result::ok) {
            let name = e.file_name().to_string_lossy().to_lowercase();
            if !(name.starts_with("yohoho") && name.ends_with(".log")) {
                continue;
            }
            let Ok(meta) = e.metadata() else { continue };
            if !meta.is_file() {
                continue;
            }
            let modified_ms = meta
                .modified()
                .ok()
                .and_then(|m| m.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_millis() as u64)
                .unwrap_or(0);
            let started_ms = name.strip_prefix("yohoho_").and_then(|r| r.strip_suffix(".log")).and_then(|n| n.parse::<u64>().ok());
            let path = e.path().to_string_lossy().into_owned();
            if files.iter().any(|f| f.path == path) {
                continue;
            }
            files.push(ClientLogFile { path, modified_ms, size: meta.len(), started_ms, place: place.to_string() });
        }
    }
    // Newest game session first: the session number when there is one, otherwise the file's date
    // (a plain yohoho.log is rewritten when the game starts, so its date is at least that new).
    files.sort_by_key(|f| std::cmp::Reverse(f.started_ms.unwrap_or(0).max(f.modified_ms)));
    files.truncate(12);
    files
}

/// Oceans whose public Yoweb pages the app may read.
const OCEANS: [&str; 4] = ["cerulean", "emerald", "meridian", "obsidian"];

/// Downloads a pirate's public Yoweb page (https://<ocean>.puzzlepirates.com/yoweb/pirate.wm),
/// for the jobber skills in the Crew tab. Grey Havens' rules allow reading public ocean pages at a
/// normal, manual-like pace; the app looks each pirate up at most once a day.
#[tauri::command]
async fn fetch_pirate_page(ocean: String, pirate: String) -> Result<String, String> {
    let ocean = ocean.to_lowercase();
    if !OCEANS.contains(&ocean.as_str()) || !is_pirate_name(&pirate) {
        return Err("That isn't a pirate on a known ocean.".into());
    }
    yoweb_page(&format!("https://{ocean}.puzzlepirates.com/yoweb/pirate.wm?target={pirate}")).await
}

/// 2.0: downloads an ocean's public Tax Rates page (https://<ocean>.puzzlepirates.com/yoweb/econ/taxrates.wm), for
/// what things cost to make in Barnacle for Business. At most once an hour while you look at costs, or when you click for it. Nothing about you is sent.
#[tauri::command]
async fn fetch_tax_page(ocean: String) -> Result<String, String> {
    let ocean = ocean.to_lowercase();
    if !OCEANS.contains(&ocean.as_str()) {
        return Err("That isn't a known ocean.".into());
    }
    yoweb_page(&format!("https://{ocean}.puzzlepirates.com/yoweb/econ/taxrates.wm")).await
}

/// The longest market list the app takes. Emerald's was 2.5 MB in December 2026.
const MOST_MARKET: usize = 12_000_000;

/// 2.0: downloads an ocean's public market list (https://<ocean>.puzzlepirates.com/yoweb/econ/buysell.wm), for what
/// other shoppes on an island sell and buy things for in Barnacle for Business. At most once an hour while you look at
/// a shoppe's prices, for all your shoppes together, or when you click for it. Nothing about you is sent.
#[tauri::command]
async fn fetch_market_list(ocean: String) -> Result<String, String> {
    let ocean = ocean.to_lowercase();
    if !OCEANS.contains(&ocean.as_str()) {
        return Err("That isn't a known ocean.".into());
    }
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(60))
        .user_agent("Barnacle/2 (helper app for Puzzle Pirates; one look an hour at most)")
        .build()
        .map_err(|e| e.to_string())?;
    let res = client.get(format!("https://{ocean}.puzzlepirates.com/yoweb/econ/buysell.wm")).send().await.map_err(|e| e.to_string())?;
    if !res.status().is_success() {
        return Err(format!("Yoweb answered {}", res.status().as_u16()));
    }
    let body = res.text().await.map_err(|e| e.to_string())?;
    if body.len() > MOST_MARKET {
        return Err("That's too long for the list.".into());
    }
    Ok(body)
}

/// 2.0: which limited edition ships and paints can be ordered now, with their recipes, from our own server
/// (`/api/limited`), when Barnacle for Business opens. Without the sign-in, and nothing about you is sent.
#[tauri::command]
async fn fetch_limited() -> Result<String, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|e| e.to_string())?;
    let res = client.get(format!("{SERVER}/api/limited")).send().await.map_err(|e| e.to_string())?;
    if !res.status().is_success() {
        return Err(format!("The server answered {}", res.status().as_u16()));
    }
    let body = res.text().await.map_err(|e| e.to_string())?;
    if body.len() > 400_000 {
        return Err("That's too long for the list.".into());
    }
    Ok(body)
}

/// 1.8: downloads a pirate's public trophy page (https://<ocean>.puzzlepirates.com/yoweb/trophy/), for the kraken
/// trophies in the Crew tab. `group` is the number in the page's own "Show" link, for the trophies it folds away.
#[tauri::command]
async fn fetch_trophy_page(ocean: String, pirate: String, group: Option<u8>) -> Result<String, String> {
    let ocean = ocean.to_lowercase();
    if !OCEANS.contains(&ocean.as_str()) || !is_pirate_name(&pirate) {
        return Err("That isn't a pirate on a known ocean.".into());
    }
    let base = format!("https://{ocean}.puzzlepirates.com/yoweb/trophy/");
    yoweb_page(&match group {
        None => format!("{base}?pirate={pirate}"),
        Some(n) => format!("{base}index.wm?pirate={pirate}&expand={n}"),
    })
    .await
}

async fn yoweb_page(url: &str) -> Result<String, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .user_agent("Barnacle/1 (helper app for Puzzle Pirates; one lookup per pirate per day)")
        .build()
        .map_err(|e| e.to_string())?;
    let res = client.get(url).send().await.map_err(|e| e.to_string())?;
    if !res.status().is_success() {
        return Err(format!("Yoweb answered {}", res.status().as_u16()));
    }
    let body = res.text().await.map_err(|e| e.to_string())?;
    Ok(body.chars().take(400_000).collect())
}

/// The oceans that have blockades (Obsidian isn't active).
const BLOCKADE_OCEANS: [&str; 3] = ["emerald", "meridian", "cerulean"];

/// 1.6.5: downloads an ocean's public blockade list (https://<ocean>.puzzlepirates.com/yoweb/blockade/json.wm),
/// for the blockade warnings. That one page only, sending nothing about the player: a few times a day, and about every
/// minute while a blockade on the player's ocean is being played (for the rounds and score on the card).
#[tauri::command]
async fn fetch_blockades(ocean: String) -> Result<String, String> {
    let ocean = ocean.to_lowercase();
    if !BLOCKADE_OCEANS.contains(&ocean.as_str()) {
        return Err("No blockades on that ocean.".into());
    }
    let url = format!("https://{ocean}.puzzlepirates.com/yoweb/blockade/json.wm");
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .user_agent("Barnacle/1 (helper app for Puzzle Pirates; blockade times and scores)")
        .build()
        .map_err(|e| e.to_string())?;
    let res = client.get(&url).send().await.map_err(|e| e.to_string())?;
    if !res.status().is_success() {
        return Err(format!("Yoweb answered {}", res.status().as_u16()));
    }
    let body = res.text().await.map_err(|e| e.to_string())?;
    Ok(body.chars().take(400_000).collect())
}

/// The only server that ever gets the player's sign-in (security audit, second line of defence): the same address as
/// WORKER_URL in src/config.ts. Anything else the window asks for is refused, and redirects aren't followed.
const SERVER: &str = "https://lists.barnacle.here";

/// What the Worker answered: its HTTP status and body, for the app to read.
#[derive(Serialize)]
struct ChangeResponse {
    status: u16,
    body: String,
}

/// Sends a batch of chat lines the officer chose to forward to the Worker, which DMs them to the
/// officer on Discord (and stores nothing). Only our own server's /api/notify is accepted.
#[tauri::command]
async fn discord_notify(url: String, token: String, json: String) -> Result<ChangeResponse, String> {
    if url.strip_prefix(SERVER) != Some("/api/notify") {
        return Err("That isn't the forwarding address.".into());
    }
    if json.len() > 12_000 {
        return Err("That batch is too long.".into());
    }
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(20))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|e| e.to_string())?;
    let res = client
        .post(&url)
        .bearer_auth(token)
        .header("Content-Type", "application/json")
        .body(json)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    let status = res.status().as_u16();
    let body = res.text().await.map_err(|e| e.to_string())?;
    Ok(ChangeResponse { status, body })
}

#[derive(Serialize)]
struct ListsResponse {
    status: u16,
    body: String,
    etag: Option<String>,
}

/// Talks to the Worker's shared blocklists (`/api/lists…`): your lists, joining one by invitation,
/// and changes to lists you own or edit. Also hand-off codes, your pirate pages (2.0), shared shoppes (2.0), the
/// reminder for 2.0 (1.8), the Barnacle Bugle (1.8) and
/// "Sign out everywhere". Only our own server, and only those addresses on it.
#[tauri::command]
async fn lists_api(base: String, path: String, method: String, token: String, json: Option<String>, etag: Option<String>) -> Result<ListsResponse, String> {
    if base != SERVER {
        return Err("That isn't the lists address.".into());
    }
    let safe = |p: &str| p.chars().all(|c| c.is_ascii_alphanumeric() || "/_-".contains(c));
    let path_ok = path == "/api/lists"
        || (path.starts_with("/api/lists/") && safe(&path))
        || path == "/api/signout-everywhere"
        || path == "/api/handoff"
        || path == "/api/remind" // one Discord DM when 2.0 is out (1.8)
        || path == "/api/bugle" // the Barnacle Bugle: one web page about a pillage or hunt (1.8)
        || path == "/api/bugle/delete"
        || path == "/api/phone" // shoppe notifications on a phone (2.0)
        || (path.starts_with("/api/phone/") && safe(&path))
        || path == "/api/shoppes" // shoppes run together with other people (2.0)
        || (path.starts_with("/api/shoppes/") && safe(&path))
        || path == "/api/pages" // pirate pages (2.0)
        || (path.starts_with("/api/pages/") && safe(&path))
        || (path.starts_with("/api/handoff/") && safe(&path));
    if !path_ok {
        return Err("That isn't a lists address.".into());
    }
    if json.as_ref().is_some_and(|j| j.len() > 400_000) {
        return Err("That's too much to send at once.".into());
    }
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(20))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|e| e.to_string())?;
    let url = format!("{base}{path}");
    let mut req = match method.as_str() {
        "GET" => client.get(&url),
        "POST" => client.post(&url),
        "DELETE" => client.delete(&url),
        _ => return Err("GET, POST or DELETE only.".into()),
    }
    .bearer_auth(token);
    if let Some(tag) = etag {
        req = req.header("If-None-Match", tag);
    }
    if let Some(body) = json {
        req = req.header("Content-Type", "application/json").body(body);
    }
    let res = req.send().await.map_err(|e| e.to_string())?;
    let status = res.status().as_u16();
    let etag = res.headers().get("ETag").and_then(|v| v.to_str().ok()).map(str::to_string);
    let body = res.text().await.map_err(|e| e.to_string())?;
    Ok(ListsResponse { status, body, etag })
}

/// Finds another pirate's chat log in the same folder as the log you chose before.
/// Log files start with the pirate and ocean, e.g. "Pengybr_emerald_…". Only file names are read.
#[tauri::command]
fn find_chat_log(near: String, pirate: String, ocean: String) -> Option<String> {
    if !is_pirate_name(&pirate) || !ocean.chars().all(|c| c.is_ascii_alphabetic()) || !logpath::is_local(&near) {
        return None;
    }
    let folder = std::path::Path::new(&near).parent()?;
    let prefix = format!("{}_{}", pirate.to_lowercase(), ocean.to_lowercase());
    std::fs::read_dir(folder)
        .ok()?
        .filter_map(Result::ok)
        .filter(|e| e.file_type().map(|t| t.is_file()).unwrap_or(false))
        .filter(|e| e.file_name().to_string_lossy().to_lowercase().starts_with(&prefix))
        .filter(|e| !is_hearties_log(&e.path()))
        .max_by_key(|e| e.metadata().and_then(|m| m.modified()).ok())
        .map(|e| e.path().to_string_lossy().into_owned())
}

/// The game can keep a second file next to a chat log, with only the hearties chat: "<chat log>_hearties". It looks
/// like a chat log, but has no boardings or battles. (A log the player named "hearties" has no file it goes with.)
fn is_hearties_log(path: &std::path::Path) -> bool {
    let name = path.file_name().unwrap_or_default().to_string_lossy().into_owned();
    let cut = name.len().saturating_sub("_hearties".len());
    name.get(cut..).is_some_and(|end| end.eq_ignore_ascii_case("_hearties")) && path.with_file_name(&name[..cut]).is_file()
}

#[derive(Serialize)]
struct FoundChatLog {
    path: String,
    place: String,
    modified_ms: u64,
    size: u64,
}

/// At most this many folders are looked in inside each usual folder (some people keep hundreds there).
const MAX_SUBFOLDERS: usize = 200;

/// Where people usually save a chat log, with the words the app shows for each place: the folder of a chat log chosen
/// before, the Windows user folder, Documents, Desktop and Downloads (and their OneDrive versions), the folders
/// directly inside Documents and Desktop, and the game's own folders.
fn chat_log_folders(near: Option<&str>) -> Vec<(std::path::PathBuf, String)> {
    let mut folders: Vec<(std::path::PathBuf, String)> = Vec::new();
    if let Some(parent) = near.filter(|n| logpath::is_local(n)).and_then(|n| std::path::Path::new(n).parent()) {
        folders.push((parent.to_path_buf(), "the folder of your other chat log".into()));
    }
    let mut deeper: Vec<std::path::PathBuf> = Vec::new();
    if let Ok(home) = std::env::var("USERPROFILE") {
        let home = std::path::PathBuf::from(home);
        folders.push((home.clone(), "your user folder".into()));
        folders.push((home.join("Documents"), "Documents".into()));
        folders.push((home.join("Desktop"), "Desktop".into()));
        folders.push((home.join("Downloads"), "Downloads".into()));
        deeper.extend([home.join("Documents"), home.join("Desktop")]);
    }
    for var in ["OneDrive", "OneDriveConsumer", "OneDriveCommercial"] {
        if let Ok(od) = std::env::var(var) {
            let od = std::path::PathBuf::from(od);
            folders.push((od.join("Documents"), "OneDrive Documents".into()));
            folders.push((od.join("Desktop"), "OneDrive Desktop".into()));
            deeper.extend([od.join("Documents"), od.join("Desktop")]);
            folders.push((od, "OneDrive".into()));
        }
    }
    for (dir, _) in client_log_folders(None) {
        folders.push((dir, "the game's folder".into()));
    }
    for dir in deeper {
        folders.extend(subfolders(&dir));
    }
    folders
}

/// The folders directly inside one (not links to elsewhere).
fn subfolders(dir: &std::path::Path) -> Vec<(std::path::PathBuf, String)> {
    let Ok(entries) = std::fs::read_dir(dir) else { return Vec::new() };
    entries
        .filter_map(Result::ok)
        .filter(|e| e.file_type().is_ok_and(|t| t.is_dir()))
        .take(MAX_SUBFOLDERS)
        .map(|e| (e.path(), format!("the folder \"{}\"", e.file_name().to_string_lossy())))
        .collect()
}

/// The files directly inside these folders whose names pass, newest first.
fn chat_logs_in(folders: Vec<(std::path::PathBuf, String)>, wanted: impl Fn(&str) -> bool) -> Vec<FoundChatLog> {
    let mut found: Vec<FoundChatLog> = Vec::new();
    for (folder, place) in folders {
        let Ok(entries) = std::fs::read_dir(&folder) else { continue };
        for e in entries.filter_map(Result::ok) {
            if !wanted(&e.file_name().to_string_lossy()) {
                continue;
            }
            let Ok(meta) = e.metadata() else { continue };
            if !meta.is_file() || is_hearties_log(&e.path()) {
                continue;
            }
            let path = e.path().to_string_lossy().into_owned();
            if found.iter().any(|f| f.path.eq_ignore_ascii_case(&path)) {
                continue;
            }
            let modified_ms = meta
                .modified()
                .ok()
                .and_then(|m| m.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_millis() as u64)
                .unwrap_or(0);
            found.push(FoundChatLog { path, place: place.clone(), modified_ms, size: meta.len() });
        }
    }
    found.sort_by_key(|f| std::cmp::Reverse(f.modified_ms));
    found
}

/// Looks for a pirate's chat log where people usually save it, so nobody has to hunt for the file.
/// The game names chat logs "<Pirate>_<ocean>_<anything the player typed>", saved wherever they
/// chose: this looks at the file names in `chat_log_folders`. Newest first; the app then checks each
/// one really is a chat log.
#[tauri::command(async)]
fn search_chat_logs(pirate: String, ocean: String, near: Option<String>) -> Vec<FoundChatLog> {
    if !is_pirate_name(&pirate) || ocean.is_empty() || !ocean.chars().all(|c| c.is_ascii_alphabetic()) {
        return Vec::new();
    }
    let prefix = format!("{}_{}_", pirate.to_lowercase(), ocean.to_lowercase());
    let mut found = chat_logs_in(chat_log_folders(near.as_deref()), |name| name.to_lowercase().starts_with(&prefix));
    found.truncate(10);
    found
}

/// The same places, before the game is open (1.8): any pirate's chat log, so the setup guide can ask "Is this you?".
#[tauri::command(async)]
fn list_chat_logs() -> Vec<FoundChatLog> {
    let mut found = chat_logs_in(chat_log_folders(None), is_chat_log_name);
    found.truncate(30);
    found
}

/// "<Pirate>_<ocean>_<anything>", on one of the game's oceans.
fn is_chat_log_name(name: &str) -> bool {
    let mut parts = name.splitn(3, '_');
    let (Some(pirate), Some(ocean), Some(_)) = (parts.next(), parts.next(), parts.next()) else { return false };
    is_pirate_name(pirate) && OCEANS.contains(&ocean.to_ascii_lowercase().as_str())
}

/// The last part of the chat log (whole lines only), so the app can tell on start-up which vessel
/// you're aboard. Used only for that; warnings and pillage tracking start from the end of the file.
#[tauri::command]
fn read_log_tail(path: String, max_bytes: u64) -> Result<String, String> {
    let mut file = logpath::open_log(&path)?;
    let size = file.metadata().map_err(|e| e.to_string())?.len();
    let start = size.saturating_sub(max_bytes.min(4 << 20));
    let mut buf = Vec::with_capacity((size - start) as usize);
    file.seek(SeekFrom::Start(start)).map_err(|e| e.to_string())?;
    file.read_to_end(&mut buf).map_err(|e| e.to_string())?;
    // Drop the partial first line when starting mid-file.
    let from = if start > 0 { buf.iter().position(|&b| b == b'\n').map_or(buf.len(), |i| i + 1) } else { 0 };
    Ok(String::from_utf8_lossy(&buf[from..]).into_owned())
}

/// Titles of open Puzzle Pirates windows, e.g. "Puzzle Pirates - Pengybr on the Emerald ocean".
#[tauri::command]
fn find_client_windows() -> Vec<String> {
    win::client_windows().into_iter().map(|(_, title)| title).collect()
}

/// Seconds since the last keyboard or mouse input on this computer.
#[tauri::command]
fn idle_seconds() -> u64 {
    win::idle_seconds()
}

/// Whether the Puzzle Pirates window is the one in front right now.
#[tauri::command]
fn client_in_front() -> bool {
    win::client_in_front()
}

/// The title of the game window in front ("Puzzle Pirates - Pirate on the Emerald ocean"), if a
/// game window is in front. Lets the app follow the pirate being played.
#[tauri::command]
fn front_client() -> Option<String> {
    win::front_client()
}

/// The one line the app may type that is longer than other vessel messages (the same as in src/thanks.ts).
const THANKS_LINE: &str = "/vessel /shout Thanks for jobbing, mates! This pillage was powered by Barnacle, the definitive Voyage Tools for YPP. Get it here: https://barnacle.here/download";

/// A chat command the app may type into the game. Only these, and only in this shape.
#[derive(serde::Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
enum GameCommand {
    Plank { pirate: String },
    /// From 1.8: pirates on a blocklist, only when the player asks for it.
    Mute { pirate: String },
    Pay { pirate: String, amount: u64 },
    Vessel { text: String },
    /// From 1.9: who's aboard a ship. The game answers in its Ahoy panel, which `ship_list_picture` then reads.
    Vwho { ship: String },
    /// From 1.9: the player's own words from their phone or tablet, or a line they saved, in vessel chat.
    Say { text: String },
    /// The end-of-pillage thank-you: always THANKS_LINE, never text from the window.
    Thanks,
    /// The Barnacle Bugle's line (1.8), after the booty is divided: the captain's message, then always the issue's own
    /// address on barnacle.here, in crew or vessel chat.
    Bugle { channel: BugleChannel, text: String, code: String },
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
enum BugleChannel {
    Crew,
    Vessel,
}
/// The same as in src/bugle.ts.
const BUGLE_PAGE: &str = "https://barnacle.here/bugle/";
const BUGLE_MAX: usize = 175;

/// The captain's own words: plain characters, no slash (so no second command and no other link), and no dot
/// inside a word, so nothing in it works as a web address.
fn is_bugle_text(text: &str) -> bool {
    let c = text.as_bytes();
    text.len() <= BUGLE_MAX
        && text.chars().all(|c| c.is_ascii_alphanumeric() || " ,:;!?'\"%&.()+*-".contains(c))
        && !c.windows(2).any(|w| w[0] == b'.' && w[1].is_ascii_alphanumeric())
}
fn is_bugle_code(code: &str) -> bool {
    code.len() == 6 && code.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit())
}

impl GameCommand {
    fn to_chat(&self) -> Result<String, String> {
        match self {
            GameCommand::Plank { pirate } if is_pirate_name(pirate) => Ok(format!("/plank {pirate}")),
            GameCommand::Mute { pirate } if is_pirate_name(pirate) => Ok(format!("/mute {pirate}")),
            GameCommand::Pay { pirate, amount } if is_pirate_name(pirate) && (1..=50_000_000).contains(amount) => {
                Ok(format!("/pay {pirate} {amount}"))
            }
            GameCommand::Vwho { ship } if is_ship_name(ship) => Ok(format!("/vwho {ship}")),
            GameCommand::Vessel { text } if is_safe_message(text) => Ok(format!("/vessel {text}")),
            GameCommand::Say { text } if is_said_text(text) => Ok(format!("/vessel {text}")),
            GameCommand::Thanks => Ok(THANKS_LINE.into()),
            GameCommand::Bugle { channel, text, code } if is_bugle_text(text) && is_bugle_code(code) => {
                let channel = match channel {
                    BugleChannel::Crew => "crew",
                    BugleChannel::Vessel => "vessel",
                };
                let text = text.trim();
                let gap = if text.is_empty() { "" } else { " " };
                Ok(format!("/{channel} /shout {text}{gap}{BUGLE_PAGE}{code}"))
            }
            _ => Err("That command isn't allowed.".into()),
        }
    }
}

/// A ship's name as the game's log gives it: letters, digits and a few signs, starting with a letter or digit.
fn is_ship_name(name: &str) -> bool {
    (1..=40).contains(&name.len())
        && name.starts_with(|c: char| c.is_ascii_alphanumeric())
        && name.chars().all(|c| c.is_ascii_alphanumeric() || " '-.".contains(c))
}

/// Short messages of plain characters only (the damage report, greedy counts, kraken warnings and so on).
fn is_safe_message(text: &str) -> bool {
    !text.is_empty()
        && text.len() <= 120
        && text.chars().all(|c| c.is_ascii_alphanumeric() || " :,.-()/%!".contains(c))
}

/// What a player says in their own words: any plain character, but no slash first, which would make it another command.
fn is_said_text(text: &str) -> bool {
    (1..=120).contains(&text.len()) && !text.starts_with(['/', ' ']) && text.chars().all(|c| c.is_ascii_graphic() || c == ' ')
}

/// Types a chat command and Enter into the Puzzle Pirates client.
/// - bring_to_front true (the person clicked a button): brings the game forward first.
/// - bring_to_front false (automatic actions): only goes ahead if the game or one of this app's windows is the
///   window in front. If anything else is in front (Discord, a browser…), it refuses, so it never
///   types into another program.
#[tauri::command(async)]
fn game_command(window: tauri::WebviewWindow, command: GameCommand, bring_to_front: bool, pirate: Option<String>) -> Result<(), String> {
    let pirate = pirate.filter(|p| is_pirate_name(p));
    let own = window.hwnd().map_err(|e| e.to_string())?.0 as isize;
    // One message at a time: each sets the player's own text aside and gives it back
    let _typing = TYPING.lock().unwrap_or_else(|e| e.into_inner());
    let asked = matches!(command, GameCommand::Vwho { .. });
    win::type_into_client(own, &command.to_chat()?, bring_to_front, pirate.as_deref())?;
    if asked {
        *SHIP_ASKED.lock().unwrap_or_else(|e| e.into_inner()) = Some(Instant::now());
    }
    Ok(())
}

/// When /vwho was last typed for the player. Only for a short while after it can the main window see the game or scroll it.
static SHIP_ASKED: Mutex<Option<Instant>> = Mutex::new(None);
const SHIP_LIST_FOR: Duration = Duration::from_secs(120);
fn reading_ship_list(window: &tauri::WebviewWindow) -> bool {
    window.label() == "main"
        && SHIP_ASKED.lock().unwrap_or_else(|e| e.into_inner()).is_some_and(|t| t.elapsed() < SHIP_LIST_FOR)
        && win::idle_seconds() <= 120
}

/// A picture of the game's window, to read who's aboard after **Fill crew list** typed /vwho (1.9). Only for the main
/// window, only in the two minutes after that, and only of this pirate's game while it's the window in front: otherwise
/// the answer is empty. Like `game_picture`, it goes straight to the window's memory and nothing is written to disk.
#[tauri::command(async)]
fn ship_list_picture(window: tauri::WebviewWindow, pirate: Option<String>) -> Result<tauri::ipc::Response, String> {
    let pirate = pirate.filter(|p| is_pirate_name(p));
    let picture = if reading_ship_list(&window) && win::in_front_for(pirate.as_deref()) { win::front_picture()? } else { None };
    Ok(tauri::ipc::Response::new(picture.unwrap_or_default()))
}

/// Scrolls that same list, as the game's rules allow while you're not in a puzzle: with the wheel, or with one click on the
/// empty part of its scroll bar. `x` and `y` are in the picture. Before a click, the place is looked at again and has to
/// have the scroll bar's own colours, so it can't land on anything else. The pointer goes back to where it was.
#[tauri::command(async)]
fn ship_list_scroll(window: tauri::WebviewWindow, pirate: Option<String>, x: i32, y: i32, up: bool, bar: bool) -> Result<bool, String> {
    let pirate = pirate.filter(|p| is_pirate_name(p));
    let _typing = TYPING.lock().unwrap_or_else(|e| e.into_inner());
    if !reading_ship_list(&window) || !win::in_front_for(pirate.as_deref()) {
        return Ok(false);
    }
    let Some(picture) = win::front_picture()? else { return Ok(false) };
    if !(if bar { on_scroll_bar(&picture, x, y) } else { in_right_panel(&picture, x, y) }) {
        return Ok(false);
    }
    win::scroll_front(x, y, up, bar)
}

/// One pixel of a picture from `front_picture`.
fn pixel(picture: &[u8], x: i32, y: i32) -> Option<[i32; 3]> {
    let size = |at: usize| Some(u32::from_le_bytes(picture.get(at..at + 4)?.try_into().ok()?) as i32);
    let (w, h) = (size(0)?, size(4)?);
    if !(0..w).contains(&x) || !(0..h).contains(&y) {
        return None;
    }
    let at = 8 + (y as usize * w as usize + x as usize) * 4;
    picture.get(at..at + 3).map(|p| [p[0] as i32, p[1] as i32, p[2] as i32])
}
fn near(pixel: Option<[i32; 3]>, colour: [i32; 3]) -> bool {
    pixel.is_some_and(|p| (0..3).map(|i| (p[i] - colour[i]).abs()).sum::<i32>() <= 18)
}
/// The empty part of the game's scroll bar: its own colour, with the bar's dark edge just left of it.
fn on_scroll_bar(picture: &[u8], x: i32, y: i32) -> bool {
    in_right_panel(picture, x, y)
        && (-2..=2).all(|d| near(pixel(picture, x, y + d), [0x7d, 0x90, 0x94]) && near(pixel(picture, x - 1, y + d), [0x47, 0x5a, 0x5e]))
}
/// The game's panel on the right, where /vwho's answer is.
fn in_right_panel(picture: &[u8], x: i32, y: i32) -> bool {
    let width = picture.get(..4).and_then(|b| b.try_into().ok()).map_or(0, u32::from_le_bytes) as i32;
    x > width - 420 && x > width / 2 && pixel(picture, x, y).is_some()
}

/// Held while a message is being typed into the game.
static TYPING: std::sync::Mutex<()> = std::sync::Mutex::new(());

/// Moves this window to sit against the game window's left or right edge, matching its height.
/// Returns "docked", "flipped" (no room on that side, so the other side was used), "overlap"
/// (no room on either side, so it overlaps the game's edge) or "none" (game not open or minimised).
/// While docked the window isn't always on top (1.7): it sits just above the game window, so other
/// programs cover both, and it minimises and comes back with the game.
#[tauri::command]
fn dock_to_client(window: tauri::WebviewWindow, follows: tauri::State<DockFollows>, side: String, pirate: Option<String>) -> Result<String, String> {
    let own = window.hwnd().map_err(|e| e.to_string())?;
    let pirate = pirate.filter(|p| is_pirate_name(p));
    let mut follows = follows.0.lock().unwrap_or_else(|e| e.into_inner());
    let follow = follows.entry(window.label().to_string()).or_insert_with(|| DockFollow {
        // Docking the main window (or starting the app) while the game is already minimised leaves
        // it open; the enemy window opens by itself, so it joins the game right away.
        game_minimised: window.label() == "main",
        ..Default::default()
    });
    win::dock(own.0 as isize, side == "left", pirate.as_deref(), follow)
}

/// Docking was switched off: the window goes back to staying on top.
#[tauri::command]
fn undock(window: tauri::WebviewWindow, follows: tauri::State<DockFollows>) -> Result<(), String> {
    let own = window.hwnd().map_err(|e| e.to_string())?;
    follows.0.lock().unwrap_or_else(|e| e.into_inner()).remove(window.label());
    win::set_topmost(own.0 as isize, true);
    Ok(())
}

/// What a docked window remembers between checks, to minimise and come back with the game.
#[derive(Default)]
struct DockFollow {
    /// The game was minimised at the last check.
    game_minimised: bool,
    /// This window was minimised at the last check with the game open: the player's own choice.
    own_minimised: bool,
    /// This window went down with the game, so it comes back with it.
    went_with_game: bool,
    /// With no room beside the game, put it small in the game's corner once, where it can be dragged away from,
    /// instead of keeping it over the game's edge.
    corner: bool,
    /// It's in that corner, or wherever it was dragged to from there.
    in_corner: bool,
    /// The game window it's beside, when no pirate is named: the one used last.
    client: isize,
    /// Barnacle's main window was minimised at the last check.
    main_minimised: bool,
    /// This window went down with the main window, so it comes back with it.
    went_with_main: bool,
}

/// One per docked window, by its label.
#[derive(Default)]
struct DockFollows(Mutex<std::collections::HashMap<String, DockFollow>>);

/// Where the business window was before it went beside the game: position, inner size, and whether it was maximised.
type Place = (tauri::PhysicalPosition<i32>, tauri::PhysicalSize<u32>, bool);
#[derive(Default)]
struct WatchPlace(Mutex<Option<Place>>);

/// While the business window watches the game (2.0): makes it narrow and keeps it beside the game, like the Split window,
/// so you can see what it's reading. Which game: the one you used last. Same answers as dock_to_client, or "corner".
#[tauri::command]
fn watch_beside(window: tauri::WebviewWindow, follows: tauri::State<DockFollows>, place: tauri::State<WatchPlace>, side: String) -> Result<String, String> {
    if window.label() != "business" || win::client_windows().is_empty() {
        return Ok("none".into());
    }
    let own = window.hwnd().map_err(|e| e.to_string())?;
    let main_minimised = window.app_handle().get_webview_window("main").is_some_and(|w| w.is_minimized().unwrap_or(false));
    let mut follows = follows.0.lock().unwrap_or_else(|e| e.into_inner());
    let follow = follows.entry("business".into()).or_insert_with(|| DockFollow { game_minimised: true, corner: true, main_minimised, ..Default::default() });
    // It goes down with Barnacle's main window too, which goes down with the game it follows. Only at that moment: if the
    // player opens this window from the taskbar meanwhile, it stays open.
    if main_minimised != follow.main_minimised {
        follow.main_minimised = main_minimised;
        if main_minimised {
            follow.went_with_main = win::minimise(own.0 as isize);
        } else if std::mem::take(&mut follow.went_with_main) {
            win::reopen(own.0 as isize);
        }
    }
    if follow.went_with_main {
        if window.is_minimized().unwrap_or(false) {
            return Ok("none".into());
        }
        follow.went_with_main = false;
    }
    let mut place = place.0.lock().unwrap_or_else(|e| e.into_inner());
    if place.is_none() {
        let maximised = window.is_maximized().unwrap_or(false);
        if maximised {
            let _ = window.unmaximize();
        }
        let at = window.outer_position().map_err(|e| e.to_string())?;
        let size = window.inner_size().map_err(|e| e.to_string())?;
        *place = Some((at, size, maximised));
        let _ = window.set_min_size(Some(tauri::LogicalSize::new(260.0, 150.0)));
        let _ = window.set_size(tauri::LogicalSize::new(340.0, 640.0));
    }
    win::dock(own.0 as isize, side == "left", None, follow)
}

/// Back to a normal window, where it was before.
#[tauri::command]
fn watch_full(window: tauri::WebviewWindow, follows: tauri::State<DockFollows>, place: tauri::State<WatchPlace>) -> Result<(), String> {
    if window.label() != "business" {
        return Ok(());
    }
    follows.0.lock().unwrap_or_else(|e| e.into_inner()).remove("business");
    let Some((at, size, maximised)) = place.0.lock().unwrap_or_else(|e| e.into_inner()).take() else { return Ok(()) };
    let own = window.hwnd().map_err(|e| e.to_string())?;
    win::set_topmost(own.0 as isize, false);
    // Twice: moving to a screen with another scale makes Windows resize the window
    for _ in 0..2 {
        let _ = window.set_position(at);
        let _ = window.set_size(size);
    }
    let _ = window.set_min_size(Some(tauri::LogicalSize::new(480.0, 400.0)));
    if maximised {
        let _ = window.maximize();
    }
    Ok(())
}

const BROWSER_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --autoplay-policy=no-user-gesture-required";

/// The latest damage-counter state from the main window, kept here so the enemy window can ask for
/// it when it loads (rather than relying on both windows being ready to exchange messages).
#[derive(Default)]
struct SharedDamage(Mutex<Option<String>>);
/// Set while the enemy window is being created, so a second one can never be started meanwhile.
static ENEMY_OPENING: AtomicBool = AtomicBool::new(false);

/// The main window stores the damage state and passes it to the enemy window.
#[tauri::command]
fn set_damage_state(app: AppHandle, state: tauri::State<SharedDamage>, json: String) {
    *state.0.lock().unwrap() = Some(json.clone());
    let _ = app.emit_to("enemy", "damage-state", json);
}

/// The enemy window asks for the current state when it loads.
#[tauri::command]
fn get_damage_state(state: tauri::State<SharedDamage>) -> Option<String> {
    state.0.lock().unwrap().clone()
}

/// A click in the enemy window, passed to the main window to apply.
#[tauri::command]
fn enemy_action(app: AppHandle, json: String) {
    let _ = app.emit_to("main", "damage-action-json", json);
}

/// Opens (or shows) the enemy damage window used by the Split layout. Never more than one.
/// Must be async: on Windows, creating a window from a synchronous command deadlocks
/// (see the WebView2 note on `WebviewWindowBuilder::new`), which froze the app in 0.9.1.
#[tauri::command]
async fn open_enemy_window(app: AppHandle) -> Result<(), String> {
    if let Some(w) = app.get_webview_window("enemy") {
        let _ = w.show();
        return Ok(());
    }
    if ENEMY_OPENING.swap(true, Ordering::SeqCst) {
        return Ok(()); // already being created
    }
    let result = build_enemy_window(&app);
    ENEMY_OPENING.store(false, Ordering::SeqCst);
    result
}

fn build_enemy_window(app: &AppHandle) -> Result<(), String> {
    app.state::<DockFollows>().0.lock().unwrap_or_else(|e| e.into_inner()).remove("enemy"); // a new window starts afresh
    tauri::WebviewWindowBuilder::new(app, "enemy", tauri::WebviewUrl::App("enemy.html".into()))
        .title("Barnacle - Enemy")
        .inner_size(340.0, 640.0)
        .min_inner_size(280.0, 380.0)
        .always_on_top(false) // always docked, so it sits just above the game (win::dock)
        .resizable(true)
        .focused(false)
        .additional_browser_args(BROWSER_ARGS)
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
async fn close_enemy_window(app: AppHandle) {
    if let Some(w) = app.get_webview_window("enemy") {
        let _ = w.close();
    }
}

/// Set while the history window is being created, so a second one can never be started meanwhile.
static HISTORY_OPENING: AtomicBool = AtomicBool::new(false);

/// Opens the full history window, or brings the open one to the front. Async for the same reason as the enemy window.
#[tauri::command]
async fn open_history_window(app: AppHandle) -> Result<(), String> {
    if let Some(w) = app.get_webview_window("history") {
        let _ = w.unminimize();
        let _ = w.show();
        return w.set_focus().map_err(|e| e.to_string());
    }
    if HISTORY_OPENING.swap(true, Ordering::SeqCst) {
        return Ok(()); // already being created
    }
    let result = build_page_window(&app, "history", "history.html", "Barnacle - History");
    HISTORY_OPENING.store(false, Ordering::SeqCst);
    result
}

static PAGE_OPENING: AtomicBool = AtomicBool::new(false);

/// Opens "My page" (2.0), where you make your pirate's page, or brings it to the front.
#[tauri::command]
async fn open_page_window(app: AppHandle) -> Result<(), String> {
    if let Some(w) = app.get_webview_window("mypage") {
        let _ = w.unminimize();
        let _ = w.show();
        return w.set_focus().map_err(|e| e.to_string());
    }
    if PAGE_OPENING.swap(true, Ordering::SeqCst) {
        return Ok(()); // already being created
    }
    let result = build_page_window(&app, "mypage", "mypage.html", "Barnacle - My page");
    PAGE_OPENING.store(false, Ordering::SeqCst);
    result
}

/// A normal window: never docked, never always on top, and it doesn't minimise with the game. It isn't in
/// capabilities/default.json, so its page can't use any of Tauri's plugins.
fn build_page_window(app: &AppHandle, label: &str, page: &str, title: &str) -> Result<(), String> {
    let w = tauri::WebviewWindowBuilder::new(app, label, tauri::WebviewUrl::App(page.into()))
        .title(title)
        .inner_size(1180.0, 800.0)
        .min_inner_size(480.0, 400.0)
        .background_color(tauri::window::Color(0x14, 0x2f, 0x3d, 0xff)) // no white flash while the page loads
        .visible(false) // shown once it's in its place
        .additional_browser_args(BROWSER_ARGS)
        .build()
        .map_err(|e| e.to_string())?;
    // On the screen Barnacle is on, and beside Barnacle when there's room
    if let Some(main) = app.get_webview_window("main") {
        if let (Ok(Some(m)), Ok(at), Ok(size)) = (main.current_monitor(), main.outer_position(), main.outer_size()) {
            let work = m.work_area();
            let (x, y, wide, tall) = history_place(
                (work.position.x, work.position.y, work.size.width as i32, work.size.height as i32),
                (at.x, size.width as i32),
                m.scale_factor(),
            );
            // Twice: moving to a screen with another scale makes Windows resize the window
            for _ in 0..2 {
                let _ = w.set_position(tauri::PhysicalPosition::new(x, y));
                let _ = w.set_size(tauri::PhysicalSize::new(wide as u32, tall as u32));
            }
        }
    }
    w.show().map_err(|e| e.to_string())?;
    w.set_focus().map_err(|e| e.to_string())
}

/// Where the history window goes: (x, y, width, height) in real pixels. `work` is the screen without the taskbar, `main`
/// is Barnacle's left edge and width. Barnacle may be always on top, so the window takes the bigger space beside it if
/// that's wide enough, or else the middle of the screen. Never larger than the screen.
fn history_place(work: (i32, i32, i32, i32), main: (i32, i32), scale: f64) -> (i32, i32, i32, i32) {
    let px = |v: f64| (v * scale).round() as i32;
    let (wx, wy, ww, wh) = work;
    let left = (main.0 - wx).clamp(0, ww);
    let right = (wx + ww - main.0 - main.1).clamp(0, ww);
    let (from, room) = if left.max(right) < px(760.0) { (wx, ww) } else if right >= left { (wx + ww - right, right) } else { (wx, left) };
    let frame = px(40.0); // the title bar and edges, outside the size being set
    let width = px(1180.0).min(room - px(16.0)).max(1);
    let height = px(800.0).min(wh - frame).max(1);
    (from + (room - width) / 2, wy + (wh - frame - height) / 2, width, height)
}

/// Set while the Barnacle for Business window is being created, so a second one can never be started meanwhile.
static BUSINESS_OPENING: AtomicBool = AtomicBool::new(false);

/// Opens Barnacle for Business (2.0), or brings the open one to the front. The same kind of window as the full history.
#[tauri::command]
async fn open_business_window(app: AppHandle) -> Result<(), String> {
    // A 1.x version is made without it (app/edition.mjs). No other window gets a picture or a copy from the game.
    if env!("CARGO_PKG_VERSION").starts_with("1.") {
        return Err("Barnacle for Business comes with 2.0.".into());
    }
    if let Some(w) = app.get_webview_window("business") {
        let _ = w.unminimize();
        let _ = w.show();
        return w.set_focus().map_err(|e| e.to_string());
    }
    if BUSINESS_OPENING.swap(true, Ordering::SeqCst) {
        return Ok(()); // already being created
    }
    // A new window starts afresh
    app.state::<DockFollows>().0.lock().unwrap_or_else(|e| e.into_inner()).remove("business");
    *app.state::<WatchPlace>().0.lock().unwrap_or_else(|e| e.into_inner()) = None;
    let result = build_page_window(&app, "business", "business.html", "Barnacle for Business");
    BUSINESS_OPENING.store(false, Ordering::SeqCst);
    result
}

/// A picture of the game's window, for reading shoppe pages while the player has "Watch the game" switched on.
/// Only the game's own window, only while it's the window being used and a key or the mouse was touched in the last two
/// minutes, and only for the business window: anywhere else the answer is empty. The picture goes straight to that
/// window's memory; nothing is written to disk. The answer is the width and height (4 bytes each) and then the pixels.
#[tauri::command(async)]
fn game_picture(window: tauri::WebviewWindow) -> Result<tauri::ipc::Response, String> {
    if window.label() != "business" || win::idle_seconds() > 120 {
        return Ok(tauri::ipc::Response::new(Vec::new()));
    }
    Ok(tauri::ipc::Response::new(win::front_picture()?.unwrap_or_default()))
}

/// What was copied, and Windows' own number for that copy: a higher one next time means something new was copied.
#[derive(serde::Serialize)]
struct Copied {
    mark: u32,
    text: Option<String>,
}

/// The table or the records the player just copied in the game, while "Watch the game" is on in the business window.
/// Windows says which program made a copy. Only the game's own copies are opened, and only while the game or
/// Barnacle is in front: anything copied anywhere else, like a password, is never looked at. `after` is the last copy that was seen;
/// without it, nothing is read and the answer only says which one is newest.
#[tauri::command(async)]
fn game_copy(window: tauri::WebviewWindow, after: Option<u32>) -> Result<Copied, String> {
    if window.label() != "business" {
        return Ok(Copied { mark: 0, text: None });
    }
    // The player's half-written chat line may be on the clipboard for a moment while a message is typed: that isn't a copy
    let quiet = TYPING.try_lock();
    if let (Err(_), Some(mark)) = (&quiet, after) {
        return Ok(Copied { mark, text: None });
    }
    let (mark, text) = win::front_copy(after)?;
    Ok(Copied { mark, text })
}

/// Where Barney's pop-up goes, in pixels from the top left corner of the game's window.
#[derive(serde::Deserialize, Clone, Copy)]
struct TipPlace {
    x: i32,
    y: i32,
    w: i32,
    h: i32,
}

impl TipPlace {
    fn is_sane(&self) -> bool {
        (0..=8000).contains(&self.x) && (0..=8000).contains(&self.y) && (40..=2000).contains(&self.w) && (30..=600).contains(&self.h)
    }
}

/// The pop-up that's showing: over which game window, where, and when the business window last asked for it.
struct TipNow {
    client: isize,
    place: TipPlace,
    asked: std::time::Instant,
}

/// The pop-up, and whether something is keeping it in its place.
#[derive(Default)]
struct TipState {
    now: Option<TipNow>,
    kept: bool,
}
static TIP: Mutex<TipState> = Mutex::new(TipState { now: None, kept: false });
/// Without news from the business window for this long, the pop-up goes away by itself.
const TIP_FOR: std::time::Duration = std::time::Duration::from_secs(15);

/// Barney's pop-up over the game (2.0), while the business window watches it: a small window of our own that says what to
/// copy next. It lies over the game but isn't part of it: it takes no clicks and no keys, both go to the game, and it's
/// hidden whenever the game isn't the window in front. `place` null takes it away. What it says comes from tip.html.
/// Async for the same reason as the enemy window.
#[tauri::command]
async fn game_tip(window: tauri::WebviewWindow, place: Option<TipPlace>) -> Result<(), String> {
    if window.label() != "business" {
        return Ok(());
    }
    let app = window.app_handle().clone();
    let Some(place) = place.filter(TipPlace::is_sane) else {
        TIP.lock().unwrap_or_else(|e| e.into_inner()).now = None;
        hide_tip(&app);
        return Ok(());
    };
    if app.get_webview_window("tip").is_none() {
        build_tip_window(&app)?;
    }
    let keep = {
        let mut tip = TIP.lock().unwrap_or_else(|e| e.into_inner());
        // The game in front is the one that was looked at. Clicked away meanwhile: the one from before
        let Some(client) = win::front_game().or(tip.now.as_ref().map(|t| t.client)) else { return Ok(()) };
        tip.now = Some(TipNow { client, place, asked: std::time::Instant::now() });
        !std::mem::replace(&mut tip.kept, true)
    };
    if keep {
        std::thread::spawn(move || keep_tip(&app));
    }
    Ok(())
}

/// Keeps the pop-up in its place while the game is moved, and hides it when you go to another program.
fn keep_tip(app: &AppHandle) {
    loop {
        let now = {
            let mut tip = TIP.lock().unwrap_or_else(|e| e.into_inner());
            if tip.now.as_ref().is_some_and(|t| t.asked.elapsed() > TIP_FOR) {
                tip.now = None;
            }
            let Some(t) = &tip.now else {
                tip.kept = false;
                break;
            };
            (t.client, t.place)
        };
        let Some(own) = app.get_webview_window("tip").and_then(|w| w.hwnd().ok()) else {
            TIP.lock().unwrap_or_else(|e| e.into_inner()).kept = false;
            return;
        };
        win::lay_over(own.0 as isize, now.0, (now.1.x, now.1.y, now.1.w, now.1.h));
        std::thread::sleep(std::time::Duration::from_millis(100));
    }
    hide_tip(app);
}

fn hide_tip(app: &AppHandle) {
    if let Some(own) = app.get_webview_window("tip").and_then(|w| w.hwnd().ok()) {
        win::hide(own.0 as isize);
    }
}

/// See-through, without a frame or a place on the taskbar, and never the window being used. Like the other page windows it
/// isn't in capabilities/default.json.
fn build_tip_window(app: &AppHandle) -> Result<(), String> {
    let w = tauri::WebviewWindowBuilder::new(app, "tip", tauri::WebviewUrl::App("tip.html".into()))
        .title("Barnacle - Barney")
        .inner_size(300.0, 84.0)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .resizable(false)
        .skip_taskbar(true)
        .focused(false)
        .focusable(false)
        .visible(false) // shown by lay_over, without taking the keyboard from the game
        .additional_browser_args(BROWSER_ARGS)
        .build()
        .map_err(|e| e.to_string())?;
    w.set_ignore_cursor_events(true).map_err(|e| e.to_string())
}

/// One word of letters, optionally ending in -East or -West.
fn is_pirate_name(name: &str) -> bool {
    let base = name.strip_suffix("-East").or_else(|| name.strip_suffix("-West")).unwrap_or(name);
    !base.is_empty() && base.len() <= 30 && base.chars().all(|c| c.is_ascii_alphabetic())
}

#[cfg(windows)]
mod win {
    use std::thread::sleep;
    use std::time::Duration;
    use windows::Win32::Foundation::{BOOL, HGLOBAL, HWND, LPARAM, RECT};
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_EXTENDED_FRAME_BOUNDS};
    use windows::Win32::Graphics::Gdi::{
        CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject, GetDC, GetDIBits, GetMonitorInfoW, MonitorFromWindow, ReleaseDC,
        SelectObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, MONITORINFO, MONITOR_DEFAULTTONEAREST,
    };
    use windows::Win32::Storage::Xps::{PrintWindow, PRINT_WINDOW_FLAGS};
    use windows::Win32::UI::HiDpi::GetDpiForWindow;
    use windows::Win32::System::DataExchange::{CloseClipboard, GetClipboardData, GetClipboardOwner, GetClipboardSequenceNumber, OpenClipboard};
    use windows::Win32::System::Memory::{GlobalLock, GlobalSize, GlobalUnlock};
    use windows::Win32::System::SystemInformation::GetTickCount;
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetForegroundWindow, GetWindow, GetWindowLongW, GetWindowRect, GetWindowTextLengthW, GetWindowTextW,
        GetWindowThreadProcessId, IsIconic, IsWindowVisible, SetForegroundWindow, SetWindowPos, ShowWindow,
        GWL_EXSTYLE, GW_HWNDPREV, PW_RENDERFULLCONTENT, HWND_NOTOPMOST, HWND_TOPMOST, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
        SWP_NOZORDER, SWP_SHOWWINDOW, SW_HIDE, SW_RESTORE, SW_SHOWMINNOACTIVE, SW_SHOWNOACTIVATE, WS_EX_TOPMOST,
    };

    const PREFIX: &str = "Puzzle Pirates - ";

    unsafe fn title_of(hwnd: HWND) -> Option<String> {
        let len = GetWindowTextLengthW(hwnd);
        if len <= 0 {
            return None;
        }
        let mut buf = vec![0u16; len as usize + 1];
        let n = GetWindowTextW(hwnd, &mut buf);
        Some(String::from_utf16_lossy(&buf[..n.max(0) as usize]))
    }

    pub fn client_windows() -> Vec<(HWND, String)> {
        unsafe extern "system" fn visit(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let found = &mut *(lparam.0 as *mut Vec<(HWND, String)>);
            if IsWindowVisible(hwnd).as_bool() {
                if let Some(title) = title_of(hwnd) {
                    if title.starts_with(PREFIX) {
                        found.push((hwnd, title));
                    }
                }
            }
            BOOL(1)
        }
        let mut found: Vec<(HWND, String)> = Vec::new();
        unsafe {
            let _ = EnumWindows(Some(visit), LPARAM(&mut found as *mut Vec<(HWND, String)> as isize));
        }
        found
    }

    /// The game window for this pirate ("Puzzle Pirates - Pengybr on the …"), or the first game
    /// window when no pirate is given. With a pirate given, never falls back to another pirate's window.
    fn client_for(pirate: Option<&str>) -> Option<HWND> {
        let windows = client_windows();
        match pirate {
            Some(p) => {
                let want = format!("{PREFIX}{p} on the ");
                windows.into_iter().find(|(_, t)| t.starts_with(&want)).map(|(h, _)| h)
            }
            None => windows.into_iter().next().map(|(h, _)| h),
        }
    }

    pub fn client_in_front() -> bool {
        unsafe {
            let front = GetForegroundWindow();
            title_of(front).is_some_and(|t| t.starts_with(PREFIX))
        }
    }

    pub fn front_client() -> Option<String> {
        unsafe { title_of(GetForegroundWindow()).filter(|t| t.starts_with(PREFIX)) }
    }

    /// The game's window, if it's the one in front.
    pub fn front_game() -> Option<isize> {
        client_in_front().then(|| unsafe { GetForegroundWindow() }.0 as isize)
    }

    pub fn hide(own_raw: isize) {
        let own = HWND(own_raw as *mut _);
        unsafe {
            if IsWindowVisible(own).as_bool() {
                let _ = ShowWindow(own, SW_HIDE);
            }
        }
    }

    /// Puts a window of ours over a part of the game's window, or hides it when the game isn't in front. The active
    /// window and the game's own window never change.
    pub fn lay_over(own_raw: isize, client_raw: isize, (x, y, w, h): (i32, i32, i32, i32)) {
        let (own, client) = (HWND(own_raw as *mut _), HWND(client_raw as *mut _));
        unsafe {
            let mut r = RECT::default();
            if GetForegroundWindow() != client || IsIconic(client).as_bool() || GetWindowRect(client, &mut r).is_err() {
                return hide(own_raw);
            }
            let (left, top) = (r.left + x, r.top + y);
            let mut at = RECT::default();
            let there = GetWindowRect(own, &mut at).is_ok() && (at.left, at.top, at.right - at.left, at.bottom - at.top) == (left, top, w, h);
            if !there || !is_topmost(own) || !IsWindowVisible(own).as_bool() {
                let _ = SetWindowPos(own, HWND_TOPMOST, left, top, w, h, SWP_NOACTIVATE | SWP_SHOWWINDOW);
            }
        }
    }

    /// This pirate's game (any game, when no pirate is known) is the window in front.
    pub fn in_front_for(pirate: Option<&str>) -> bool {
        unsafe {
            let front = GetForegroundWindow();
            match pirate {
                Some(_) => client_for(pirate) == Some(front),
                None => title_of(front).is_some_and(|t| t.starts_with(PREFIX)),
            }
        }
    }

    /// One turn of the wheel, or one click, at a place in the game's window, which has to be in front. The pointer goes
    /// back unless the player moved it meanwhile. False: not now, a mouse button is held or something lies over the game.
    pub fn scroll_front(x: i32, y: i32, up: bool, click: bool) -> Result<bool, String> {
        use windows::Win32::UI::Input::KeyboardAndMouse::{
            GetAsyncKeyState, SendInput, INPUT, INPUT_0, INPUT_MOUSE, MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP, MOUSEEVENTF_WHEEL,
            MOUSEINPUT, MOUSE_EVENT_FLAGS, VK_LBUTTON, VK_MBUTTON, VK_RBUTTON,
        };
        use windows::Win32::Foundation::POINT;
        use windows::Win32::UI::WindowsAndMessaging::{GetAncestor, GetCursorPos, SetCursorPos, WindowFromPoint, GA_ROOT};
        unsafe {
            let game = GetForegroundWindow();
            if !title_of(game).is_some_and(|t| t.starts_with(PREFIX))
                || [VK_LBUTTON, VK_RBUTTON, VK_MBUTTON].into_iter().any(|k| GetAsyncKeyState(k.0 as i32) < 0)
            {
                return Ok(false);
            }
            let mut r = RECT::default();
            GetWindowRect(game, &mut r).map_err(|e| e.to_string())?;
            let (mut before, to) = (POINT::default(), POINT { x: r.left + x, y: r.top + y });
            GetCursorPos(&mut before).map_err(|e| e.to_string())?;
            if GetAncestor(WindowFromPoint(to), GA_ROOT) != game {
                return Ok(false);
            }
            SetCursorPos(to.x, to.y).map_err(|e| e.to_string())?;
            sleep(Duration::from_millis(30));
            let mouse = |flags: MOUSE_EVENT_FLAGS, data: i32| INPUT {
                r#type: INPUT_MOUSE,
                Anonymous: INPUT_0 { mi: MOUSEINPUT { dx: 0, dy: 0, mouseData: data as u32, dwFlags: flags, time: 0, dwExtraInfo: 0 } },
            };
            let moves = if click {
                vec![mouse(MOUSEEVENTF_LEFTDOWN, 0), mouse(MOUSEEVENTF_LEFTUP, 0)]
            } else {
                vec![mouse(MOUSEEVENTF_WHEEL, if up { 120 } else { -120 })]
            };
            // Moved in that moment: nothing is clicked anywhere else
            let mut now = POINT::default();
            let there = GetCursorPos(&mut now).is_ok() && now == to && GetForegroundWindow() == game;
            let sent = there && SendInput(&moves, std::mem::size_of::<INPUT>() as i32) as usize == moves.len();
            sleep(Duration::from_millis(60));
            if GetCursorPos(&mut now).is_ok() && now == to {
                let _ = SetCursorPos(before.x, before.y);
            }
            Ok(sent)
        }
    }

    /// The game's window as a picture, if the player is using it: width, height, then red, green, blue and alpha.
    /// PrintWindow draws that one window, so nothing lying over it (or beside it) can end up in the picture.
    pub fn front_picture() -> Result<Option<Vec<u8>>, String> {
        unsafe {
            let hwnd = GetForegroundWindow();
            if !title_of(hwnd).is_some_and(|t| t.starts_with(PREFIX)) || IsIconic(hwnd).as_bool() {
                return Ok(None);
            }
            let mut r = RECT::default();
            GetWindowRect(hwnd, &mut r).map_err(|e| e.to_string())?;
            let (w, h) = (r.right - r.left, r.bottom - r.top);
            if !(200..=8000).contains(&w) || !(200..=8000).contains(&h) {
                return Ok(None);
            }
            let screen = GetDC(None);
            let dc = CreateCompatibleDC(screen);
            let bitmap = CreateCompatibleBitmap(screen, w, h);
            let before = SelectObject(dc, bitmap);
            let drawn = PrintWindow(hwnd, dc, PRINT_WINDOW_FLAGS(PW_RENDERFULLCONTENT)).as_bool();
            SelectObject(dc, before);
            let mut info = BITMAPINFO::default();
            info.bmiHeader = BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: w,
                biHeight: -h, // from the top down
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            };
            let mut out = vec![0u8; 8 + (w * h * 4) as usize];
            let lines = if drawn { GetDIBits(dc, bitmap, 0, h as u32, Some(out[8..].as_mut_ptr() as *mut _), &mut info, DIB_RGB_COLORS) } else { 0 };
            let _ = DeleteObject(bitmap);
            let _ = DeleteDC(dc);
            ReleaseDC(None, screen);
            if lines != h {
                return Err("Windows didn't give a picture of the game.".into());
            }
            out[..4].copy_from_slice(&(w as u32).to_le_bytes());
            out[4..8].copy_from_slice(&(h as u32).to_le_bytes());
            for p in out[8..].chunks_exact_mut(4) {
                p.swap(0, 2); // Windows keeps blue first
                p[3] = 255;
            }
            Ok(Some(out))
        }
    }

    unsafe fn program_of(hwnd: HWND) -> u32 {
        let mut program = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut program));
        program
    }

    const PLAIN_TEXT: u32 = 13; // CF_UNICODETEXT
    const LONGEST_COPY: usize = 4_000_000; // letters

    /// The newest copy's number, and its text if the game made it after the one numbered `after`.
    pub fn front_copy(after: Option<u32>) -> Result<(u32, Option<String>), String> {
        unsafe {
            let mark = GetClipboardSequenceNumber();
            let Some(after) = after else { return Ok((mark, None)) };
            if mark == after {
                return Ok((mark, None));
            }
            // Which program copied it. Not the game, or Windows doesn't say: it stays closed.
            let owner = GetClipboardOwner().map(|w| program_of(w)).unwrap_or(0);
            if owner == 0 || !client_windows().iter().any(|(w, _)| program_of(*w) == owner) {
                return Ok((mark, None));
            }
            // Another program is in front: it's looked at when the player is back in that game. Barnacle's own window
            // counts too, because that's where you look right after copying.
            let front = GetForegroundWindow();
            let game = program_of(front) == owner && title_of(front).is_some_and(|t| t.starts_with(PREFIX));
            if !game && program_of(front) != std::process::id() {
                return Ok((after, None));
            }
            OpenClipboard(HWND::default()).map_err(|e| e.to_string())?;
            // Something else may have been copied just now
            let text = if GetClipboardSequenceNumber() == mark { Some(plain_text()) } else { None };
            let _ = CloseClipboard();
            Ok(match text {
                Some(text) => (mark, text),
                None => (after, None),
            })
        }
    }

    /// The text on the clipboard, which has to be open.
    unsafe fn plain_text() -> Option<String> {
        let data = HGLOBAL(GetClipboardData(PLAIN_TEXT).ok()?.0);
        let start = GlobalLock(data) as *const u16;
        if start.is_null() {
            return None;
        }
        let all = std::slice::from_raw_parts(start, GlobalSize(data) / 2);
        let end = all.iter().position(|c| *c == 0).unwrap_or(all.len());
        let text = (end > 0 && end <= LONGEST_COPY).then(|| String::from_utf16_lossy(&all[..end]));
        let _ = GlobalUnlock(data);
        text
    }

    pub fn idle_seconds() -> u64 {
        unsafe {
            let mut info = LASTINPUTINFO { cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
            if !GetLastInputInfo(&mut info).as_bool() {
                return 0;
            }
            (GetTickCount().wrapping_sub(info.dwTime) / 1000) as u64
        }
    }

    /// The visible edges of a window (without the invisible resize border Windows adds).
    fn visible_rect(hwnd: HWND) -> Option<RECT> {
        let mut r = RECT::default();
        unsafe {
            DwmGetWindowAttribute(hwnd, DWMWA_EXTENDED_FRAME_BOUNDS, &mut r as *mut RECT as *mut _, std::mem::size_of::<RECT>() as u32)
                .ok()?;
        }
        Some(r)
    }

    /// Narrowest a docked window may get when squeezing it into the space beside the game (logical px).
    const MIN_DOCK_WIDTH: f64 = 280.0;

    unsafe fn is_topmost(hwnd: HWND) -> bool {
        GetWindowLongW(hwnd, GWL_EXSTYLE) as u32 & WS_EX_TOPMOST.0 != 0
    }

    unsafe fn is_ours(hwnd: HWND) -> bool {
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        pid == std::process::id()
    }

    /// Changes only what's in front of what, never the active window.
    unsafe fn restack(own: HWND, after: HWND) {
        let _ = SetWindowPos(own, after, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
    }

    pub fn set_topmost(own_raw: isize, on: bool) {
        let own = HWND(own_raw as *mut _);
        unsafe {
            if is_topmost(own) != on {
                restack(own, if on { HWND_TOPMOST } else { HWND_NOTOPMOST });
            }
        }
    }

    /// Minimises a window without taking the keyboard from anything. Says whether it was open.
    pub fn minimise(own_raw: isize) -> bool {
        let own = HWND(own_raw as *mut _);
        unsafe {
            let open = !IsIconic(own).as_bool();
            if open {
                let _ = ShowWindow(own, SW_SHOWMINNOACTIVE);
            }
            open
        }
    }

    /// The game window to stay beside when no pirate is named: the one used last. With two games open, minimising one
    /// must not send the window to the other.
    fn client_used(follow: &mut super::DockFollow) -> Option<HWND> {
        let windows = client_windows();
        let front = unsafe { GetForegroundWindow() };
        let at = |raw: isize| windows.iter().map(|(h, _)| *h).find(|h| h.0 as isize == raw);
        let client = at(front.0 as isize).or_else(|| at(follow.client)).or_else(|| windows.first().map(|(h, _)| *h))?;
        follow.client = client.0 as isize;
        Some(client)
    }

    /// Opens a minimised window without taking the keyboard from the game.
    pub fn reopen(own_raw: isize) {
        let own = HWND(own_raw as *mut _);
        unsafe {
            if IsIconic(own).as_bool() {
                let _ = ShowWindow(own, SW_SHOWNOACTIVATE);
            }
        }
    }

    /// Keeps a docked window just above the game window, below any program in front of the game.
    unsafe fn sit_above(own: HWND, client: HWND) {
        // Something made the game itself always on top: only another always-on-top window can be above it
        if is_topmost(client) {
            return set_topmost(own.0 as isize, true);
        }
        set_topmost(own.0 as isize, false);

        // Walk up from the game: is this window above it, and is another program in between?
        let mut above = false;
        let mut other: Option<HWND> = None; // the nearest other program's window above the game
        let mut at = client;
        for _ in 0..2000 { // the order can change while walking it, so never walk forever
            let Ok(prev) = GetWindow(at, GW_HWNDPREV) else { break };
            if prev == own {
                above = true;
                break;
            }
            if other.is_none() && IsWindowVisible(prev).as_bool() && !IsIconic(prev).as_bool() && !is_ours(prev) {
                other = Some(prev);
            }
            at = prev;
        }
        let front = GetForegroundWindow();
        // While the player uses the game or this app, being anywhere above the game is right
        if above && (other.is_none() || front == client || is_ours(front)) {
            return;
        }
        match other {
            // Under the other program, above the game. (Placing a window under an always-on-top one
            // would make it always on top too.)
            Some(o) if front != client && !is_topmost(o) => restack(own, o),
            // The game is the front program. Windows ignores HWND_TOP from a program in the
            // background, but on top and off again puts it above every normal window.
            _ => {
                restack(own, HWND_TOPMOST);
                restack(own, HWND_NOTOPMOST);
            }
        }
    }

    pub fn dock(own_raw: isize, left: bool, pirate: Option<&str>, follow: &mut super::DockFollow) -> Result<String, String> {
        let own = HWND(own_raw as *mut _);
        let Some(client) = (if pirate.is_none() && follow.corner { client_used(follow) } else { client_for(pirate) }) else {
            set_topmost(own_raw, false);
            return Ok("none".into());
        };
        unsafe {
            if IsIconic(client).as_bool() {
                // Only at the moment the game goes down: if the player opens this window from the
                // taskbar meanwhile, it stays open.
                if !follow.game_minimised {
                    follow.game_minimised = true;
                    follow.went_with_game = !follow.own_minimised;
                    if !IsIconic(own).as_bool() {
                        let _ = ShowWindow(own, SW_SHOWMINNOACTIVE);
                    }
                }
                return Ok("none".into());
            }
            follow.game_minimised = false;
            if std::mem::take(&mut follow.went_with_game) {
                reopen(own_raw);
            }
            follow.own_minimised = IsIconic(own).as_bool();
            if follow.own_minimised {
                return Ok("none".into());
            }
            sit_above(own, client);
            let c = visible_rect(client).ok_or("Can't read the game window's position.")?;
            let mut full = RECT::default();
            GetWindowRect(own, &mut full).map_err(|e| e.to_string())?;
            let vis = visible_rect(own).unwrap_or(full);

            // Invisible borders around our own window, so the visible edges line up exactly.
            let (bl, bt, br, bb) = (vis.left - full.left, vis.top - full.top, full.right - vis.right, full.bottom - vis.bottom);
            let width = vis.right - vis.left;

            // Stay on the game's screen: use the other side, or overlap the game's edge, if there's no room.
            let mut info = MONITORINFO { cbSize: std::mem::size_of::<MONITORINFO>() as u32, ..Default::default() };
            let _ = GetMonitorInfoW(MonitorFromWindow(client, MONITOR_DEFAULTTONEAREST), &mut info);
            let work = info.rcWork;
            // If the space beside the game is a little narrower than the window, narrow the window
            // (down to MIN_DOCK_WIDTH) rather than giving up on that side.
            let dpi = GetDpiForWindow(own);
            let min_w = (MIN_DOCK_WIDTH * if dpi == 0 { 1.0 } else { dpi as f64 / 96.0 }).round() as i32;
            let room_left = c.left - work.left;
            let room_right = work.right - c.right;
            let fit = |room: i32| if room >= width { Some(width) } else if room >= min_w { Some(room) } else { None };
            let (x, w, status) = match (left, fit(room_left), fit(room_right)) {
                (true, Some(w), _) => (c.left - w, w, "docked"),
                (false, _, Some(w)) => (c.right, w, "docked"),
                (false, Some(w), None) => (c.left - w, w, "flipped"),
                (true, None, Some(w)) => (c.right, w, "flipped"),
                (true, None, None) => (c.left, width, "overlap"),
                (false, None, None) => (c.right - width, width, "overlap"),
            };

            if follow.corner && status == "overlap" {
                if !follow.in_corner {
                    follow.in_corner = true;
                    let scale = if dpi == 0 { 1.0 } else { dpi as f64 / 96.0 };
                    let (cw, ch, gap) = ((320.0 * scale) as i32, (230.0 * scale) as i32, (10.0 * scale) as i32);
                    SetWindowPos(own, HWND::default(), c.left + gap, c.bottom - ch - gap, cw, ch, SWP_NOZORDER | SWP_NOACTIVATE).map_err(|e| e.to_string())?;
                }
                return Ok("corner".into());
            }
            follow.in_corner = false;

            let (nx, ny, nw, nh) = (x - bl, c.top - bt, w + bl + br, (c.bottom - c.top) + bt + bb);
            if (full.left, full.top, full.right - full.left, full.bottom - full.top) != (nx, ny, nw, nh) {
                SetWindowPos(own, HWND::default(), nx, ny, nw, nh, SWP_NOZORDER | SWP_NOACTIVATE).map_err(|e| e.to_string())?;
            }
            if status == "docked" {
                Ok(status.into())
            } else {
                // The numbers go into Copy diagnostics, to tell why a side didn't fit.
                Ok(format!("{status} (room left {room_left}, right {room_right}, window {width}, smallest {min_w}, dpi {dpi})"))
            }
        }
    }

    /// Puts the game in front. A second click on this app while it's coming forward takes the front back, so it
    /// tries a few times (1.7: a double click on Post used to fail here).
    unsafe fn bring_to_front(hwnd: HWND) -> Result<(), String> {
        for _ in 0..4 {
            if IsIconic(hwnd).as_bool() {
                let _ = ShowWindow(hwnd, SW_RESTORE);
            }
            let _ = SetForegroundWindow(hwnd);
            sleep(Duration::from_millis(200));
            let front = GetForegroundWindow();
            if front == hwnd {
                return Ok(());
            }
            if !is_ours(front) {
                break;
            }
        }
        Err("Windows didn't let the app bring Puzzle Pirates to the front.".into())
    }

    /// Types it in one go, with what the player is writing in the chat box set aside meanwhile (typing/src/lib.rs).
    /// `own`: a window of ours.
    pub fn type_into_client(own: isize, text: &str, bring_forward: bool, pirate: Option<&str>) -> Result<(), String> {
        let hwnd = client_for(pirate).ok_or_else(|| match pirate {
            Some(p) => format!("{p}'s game window isn't open."),
            None => "Puzzle Pirates isn't open.".to_string(),
        })?;
        unsafe {
            let front = GetForegroundWindow();
            if front != hwnd {
                // One of our own windows in front means the officer is using this app, not typing elsewhere.
                if !bring_forward && !is_ours(front) {
                    return Err("not_in_front".into());
                }
                bring_to_front(hwnd)?;
            }
        }
        barnacle_typing::type_line(hwnd, HWND(own as *mut _), text)
    }
}

#[cfg(not(windows))]
mod win {
    pub fn set_topmost(_own: isize, _on: bool) {}
    pub fn reopen(_own: isize) {}
    pub fn hide(_own: isize) {}
    pub fn front_game() -> Option<isize> {
        None
    }
    pub fn lay_over(_own: isize, _client: isize, _place: (i32, i32, i32, i32)) {}
    pub fn minimise(_own: isize) -> bool {
        false
    }
    pub fn dock(_own: isize, _left: bool, _pirate: Option<&str>, _follow: &mut super::DockFollow) -> Result<String, String> {
        Ok("none".into())
    }
    pub fn client_windows() -> Vec<((), String)> {
        Vec::new()
    }
    /// The game window for this pirate ("Puzzle Pirates - Pengybr on the …"), or the first game
    /// window when no pirate is given. With a pirate given, never falls back to another pirate's window.
    fn client_for(pirate: Option<&str>) -> Option<HWND> {
        let windows = client_windows();
        match pirate {
            Some(p) => {
                let want = format!("{PREFIX}{p} on the ");
                windows.into_iter().find(|(_, t)| t.starts_with(&want)).map(|(h, _)| h)
            }
            None => windows.into_iter().next().map(|(h, _)| h),
        }
    }

    pub fn front_client() -> Option<String> {
        None
    }

    pub fn client_in_front() -> bool {
        false
    }
    pub fn front_picture() -> Result<Option<Vec<u8>>, String> {
        Ok(None)
    }
    pub fn in_front_for(_pirate: Option<&str>) -> bool {
        false
    }
    pub fn scroll_front(_x: i32, _y: i32, _up: bool, _click: bool) -> Result<bool, String> {
        Ok(false)
    }
    pub fn front_copy(_after: Option<u32>) -> Result<(u32, Option<String>), String> {
        Ok((0, None))
    }
    pub fn idle_seconds() -> u64 {
        0
    }
    pub fn type_into_client(_own: isize, _text: &str, _bring_to_front: bool, _pirate: Option<&str>) -> Result<(), String> {
        Err("Only works on Windows.".into())
    }
}

/// What to show on the player's Discord profile (see discord.rs).
#[tauri::command]
fn set_discord_activity(sender: tauri::State<DiscordSender>, activity: discord::Activity) -> Result<(), String> {
    let activity = activity.checked(discord::IS_BETA).ok_or("Not a valid activity.")?;
    let mut sender = sender.0.lock().map_err(|e| e.to_string())?;
    let tx = sender.get_or_insert_with(|| {
        let (tx, rx) = std::sync::mpsc::channel();
        std::thread::spawn(move || discord::run(rx, discord::connect));
        tx
    });
    tx.send(activity).map_err(|e| e.to_string())
}

/// The way to the Discord thread, started the first time there's something to show.
#[derive(Default)]
struct DiscordSender(Mutex<Option<std::sync::mpsc::Sender<discord::Activity>>>);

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
                    "You're signed in. You can close this tab and go back to Barnacle."
                } else {
                    "Sign-in didn't finish. Go back to Barnacle to see why."
                };
                let body = format!(
                    "<!doctype html><meta charset=utf-8><title>Barnacle</title>\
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

/// Brings the app's own main window to the front.
fn bring_forward(app: &tauri::AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        // Minimised along with the game (win::dock), which Tauri doesn't know about
        if let Ok(own) = w.hwnd() {
            win::reopen(own.0 as isize);
        }
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// 1.8: the "Look up a pirate" shortcut, pressed in the game: the app comes forward so you can type the name.
#[tauri::command]
fn show_app(app: tauri::AppHandle) {
    bring_forward(&app);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut context = tauri::generate_context!();
    let fixes = fix::load(&mut context);
    tauri::Builder::default()
        // Only one copy of the app: starting it again just brings the running one to the front.
        // (Must be the first plugin.)
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            bring_forward(app);
        }))
        .manage(SharedDamage::default())
        .manage(DiscordSender::default())
        .manage(live::Live::default())
        .manage(DockFollows::default())
        .manage(WatchPlace::default())
        .manage(fixes)
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            fix::watch(app.handle());
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing the main window closes the whole app, including the enemy window.
            if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                window.app_handle().exit(0);
            }
            // Nobody is watching the game any more
            if window.label() == "business" && matches!(event, tauri::WindowEvent::Destroyed) {
                TIP.lock().unwrap_or_else(|e| e.into_inner()).now = None;
            }
            // Let the main window know the enemy window was closed (e.g. with its ✕).
            if window.label() == "enemy" && matches!(event, tauri::WindowEvent::Destroyed) {
                let _ = window.app_handle().emit("enemy-closed", ());
            }
        })
        .invoke_handler(tauri::generate_handler![
            read_log,
            dutyfile::read_duty_reports,
            find_client_windows,
            start_login_listener,
            idle_seconds,
            live::live_open,
            live::live_send,
            live::live_close,
            client_in_front,
            front_client,
            game_command,
            ship_list_picture,
            ship_list_scroll,
            dock_to_client,
            undock,
            watch_beside,
            watch_full,
            open_enemy_window,
            close_enemy_window,
            open_history_window,
            open_business_window,
            open_page_window,
            game_picture,
            game_copy,
            game_tip,
            find_chat_log,
            search_chat_logs,
            list_chat_logs,
            read_log_tail,
            set_damage_state,
            get_damage_state,
            enemy_action,
            find_client_logs,
            fetch_pirate_page,
            fetch_tax_page,
            fetch_market_list,
            fetch_limited,
            fetch_trophy_page,
            show_app,
            fetch_blockades,
            discord_notify,
            lists_api,
            set_discord_activity,
            fix::fix_info,
            fix::fix_ready,
            fix::fix_check,
            listfile::save_list_file,
            listfile::open_list_file
        ])
        .run(context)
        .expect("error while running Barnacle");
}

#[cfg(test)]
mod tests {
    #[test]
    fn only_a_ships_name_goes_with_vwho() {
        use super::GameCommand;
        let ask = |ship: &str| GameCommand::Vwho { ship: ship.into() }.to_chat();
        assert_eq!(ask("Imperial Barnacle").unwrap(), "/vwho Imperial Barnacle");
        assert!(ask("Davy's Half-Moon").is_ok());
        for bad in ["", " Sloop", "/pay Someone 5", "Sloop\n/pay Someone 5", "Caf\u{e9}", &"x".repeat(41)] {
            assert!(ask(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn a_click_only_lands_on_the_scroll_bar() {
        let (w, h) = (1000i32, 100i32);
        let mut p = vec![0u8; 8 + (w * h * 4) as usize];
        p[..4].copy_from_slice(&(w as u32).to_le_bytes());
        p[4..8].copy_from_slice(&(h as u32).to_le_bytes());
        for y in 20..60 {
            for (x, c) in [(989, [0x47, 0x5a, 0x5e]), (990, [0x7d, 0x90, 0x94])] {
                let at = 8 + ((y * w + x) * 4) as usize;
                p[at..at + 3].copy_from_slice(&c);
            }
        }
        assert!(super::on_scroll_bar(&p, 990, 40));
        for (x, y) in [(990, 10), (990, 59), (980, 40), (991, 40), (-1, 40), (990, 500)] {
            assert!(!super::on_scroll_bar(&p, x, y), "{x} {y}");
        }
        assert!(super::in_right_panel(&p, 800, 40) && !super::in_right_panel(&p, 400, 40));
        assert!(!super::on_scroll_bar(&[], 0, 0));
    }

    #[test]
    fn said_lines_stay_in_vessel_chat() {
        use super::GameCommand;
        let say = |text: &str| GameCommand::Say { text: text.into() }.to_chat();
        assert_eq!(say("Don't board yet, 50% dmg?").unwrap(), "/vessel Don't board yet, 50% dmg?");
        for bad in ["", "/pay Someone 1000", " /shout hi", "two\nlines", "caf\u{e9}", &"x".repeat(121)] {
            assert!(say(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn bugle_lines_always_end_with_an_issue_of_ours() {
        use super::{BugleChannel, GameCommand};
        let line = |text: &str, code: &str| GameCommand::Bugle { channel: BugleChannel::Crew, text: text.into(), code: code.into() }.to_chat();
        assert_eq!(line("Extra, extra! We won. Read it:", "abc234").unwrap(), "/crew /shout Extra, extra! We won. Read it: https://barnacle.here/bugle/abc234");
        assert_eq!(line("", "abc234").unwrap(), "/crew /shout https://barnacle.here/bugle/abc234");
        for bad in ["/pay Tangbarrel 5000", "see evil.example", "http://x", "two\nlines", &"a".repeat(176)] {
            assert!(line(bad, "abc234").is_err(), "{bad}");
        }
        for bad in ["", "abc23", "ABC234", "abc/34", "abc2345"] {
            assert!(line("Hi", bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn history_window_stays_on_barnacles_screen() {
        let place = super::history_place;
        // Barnacle docked left of the game: the bigger space is on its right
        assert_eq!(place((0, 0, 1920, 1040), (0, 360), 1.0), (550, 100, 1180, 800));
        // A second screen to the left has negative positions; the window goes there with Barnacle
        let (x, _, w, _) = place((-1920, 0, 1920, 1040), (-360, 360), 1.0);
        assert!(x >= -1920 && x + w <= -360, "{x} {w}");
        // A small laptop, at 150%, with no room beside Barnacle: the middle, no larger than the screen
        let (x, y, w, h) = place((0, 0, 1366, 728), (900, 540), 1.5);
        assert!(x >= 0 && x + w <= 1366 && y >= 0 && y + h <= 728, "{x} {y} {w} {h}");
        // Barnacle partly off the screen
        let (x, _, w, _) = place((0, 0, 1920, 1040), (-200, 360), 1.0);
        assert!(x >= 160 && x + w <= 1920, "{x} {w}");
    }

    #[test]
    fn chat_log_names() {
        for ok in ["Pengybr_emerald_peng", "Tangbarrel_Meridian_my log.txt", "Some-East_cerulean_"] {
            assert!(super::is_chat_log_name(ok), "{ok}");
        }
        for bad in ["Pengybr_emerald", "notes_for_work", "tax_2026_emerald", "_emerald_x", "Peng ybr_emerald_x"] {
            assert!(!super::is_chat_log_name(bad), "{bad}");
        }
    }

    #[test]
    fn finds_chat_logs_one_folder_down() {
        let dir = std::env::temp_dir().join(format!("barnacle-find-{}", std::process::id()));
        std::fs::create_dir_all(dir.join("YPP").join("old")).unwrap();
        for name in ["Pengybr_emerald_peng", "Pengybr_emerald_peng_hearties", "notes.txt"] {
            std::fs::write(dir.join("YPP").join(name), "x").unwrap();
        }
        std::fs::write(dir.join("YPP").join("old").join("Tangbarrel_emerald_t"), "x").unwrap();
        let found = super::chat_logs_in(super::subfolders(&dir), super::is_chat_log_name);
        assert_eq!(found.len(), 1);
        assert!(found[0].path.ends_with("Pengybr_emerald_peng"));
        assert_eq!(found[0].place, "the folder \"YPP\"");
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn hearties_logs_are_told_apart() {
        let dir = std::env::temp_dir().join(format!("barnacle-hearties-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        for name in ["Pengybr_emerald_peng", "Pengybr_emerald_peng_hearties", "Tangbarrel_emerald_hearties"] {
            std::fs::write(dir.join(name), "").unwrap();
        }
        assert!(super::is_hearties_log(&dir.join("Pengybr_emerald_peng_hearties")));
        assert!(!super::is_hearties_log(&dir.join("Pengybr_emerald_peng")));
        assert!(!super::is_hearties_log(&dir.join("Tangbarrel_emerald_hearties")));
        assert!(!super::is_hearties_log(&dir.join("é_x")));
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
