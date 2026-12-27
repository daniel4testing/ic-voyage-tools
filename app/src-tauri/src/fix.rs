//! 2.0: small fixes. Barnacle's windows are pages that come with the app. A fix to them can be downloaded and used from the
//! next start, without a new installer or a wait for the Microsoft Store. The checking and keeping is in ../fixes; here is
//! where they come from and how the windows get them. The native part (this program) is never changed by a fix.
use barnacle_fixes::{App, Shelf, MOST};
use std::borrow::Cow;
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::utils::assets::{AssetKey, AssetsIter, CspHash};
use tauri::{Assets, Context, Manager, Wry};

/// The release of this version of the app: its fixes are beside its installer.
const RELEASES: &str = "https://github.com/daniel4testing/ic-voyage-tools/releases/download";
/// The Store edition's pages are built a little differently (src/edition.ts), so it has fixes of its own.
const EDITION: &str = if option_env!("VITE_STORE").is_some() { "store" } else { "github" };
/// How long the pages may take to say they work before Barnacle goes back to the ones before.
const PATIENCE: std::time::Duration = std::time::Duration::from_secs(60);

pub struct Fixes {
    shelf: Shelf,
    version: String,
    /// The fix in use. 0: the app's own pages.
    using: u32,
    ready: AtomicBool,
}

/// The app's pages, with the fixed ones in front. What a fix doesn't have comes from the app.
struct Pages {
    fixed: HashMap<String, Vec<u8>>,
    own: Box<dyn Assets<Wry>>,
}
impl Assets<Wry> for Pages {
    fn get(&self, key: &AssetKey) -> Option<Cow<'_, [u8]>> {
        self.fixed.get(key.as_ref()).map(|f| Cow::Borrowed(f.as_slice())).or_else(|| self.own.get(key))
    }
    fn iter(&self) -> Box<AssetsIter<'_>> {
        self.own.iter()
    }
    fn csp_hashes(&self, html_path: &AssetKey) -> Box<dyn Iterator<Item = CspHash<'_>> + '_> {
        self.own.csp_hashes(html_path)
    }
}

/// Before any window opens: takes the newest fix that's good, if there's one.
pub fn load(context: &mut Context<Wry>) -> Fixes {
    let version = context.package_info().version.to_string();
    let key = context.config().plugins.0.get("updater").and_then(|u| u["pubkey"].as_str()).unwrap_or_default().to_string();
    // Beside the app's other data (settings, history), which stays when a new version is installed
    let dir = std::env::var_os("LOCALAPPDATA").map(std::path::PathBuf::from).unwrap_or_else(std::env::temp_dir).join(&context.config().identifier).join("fixes");
    let shelf = Shelf::new(dir, App { version: version.clone(), edition: EDITION.into(), key });
    let mut using = 0;
    if !tauri::is_dev() {
        if let Some(fix) = shelf.pick() {
            using = fix.n;
            let own = context.set_assets(Box::new(Nothing));
            context.set_assets(Box::new(Pages { fixed: fix.files, own }));
        }
    }
    Fixes { shelf, version, using, ready: AtomicBool::new(false) }
}
/// Holds the place for a moment while the pages are put together.
struct Nothing;
impl Assets<Wry> for Nothing {
    fn get(&self, _: &AssetKey) -> Option<Cow<'_, [u8]>> {
        None
    }
    fn iter(&self) -> Box<AssetsIter<'_>> {
        Box::new(std::iter::empty())
    }
    fn csp_hashes(&self, _: &AssetKey) -> Box<dyn Iterator<Item = CspHash<'_>> + '_> {
        Box::new(std::iter::empty())
    }
}

/// Once this is the only copy that's running: counts the start, and goes back by itself when the pages never get going.
pub fn watch(app: &tauri::AppHandle) {
    let fixes = app.state::<Fixes>();
    if fixes.using == 0 {
        return;
    }
    fixes.shelf.starting(fixes.using);
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(PATIENCE);
        let fixes = app.state::<Fixes>();
        if !fixes.ready.load(Ordering::SeqCst) {
            fixes.shelf.failed(fixes.using);
            app.restart();
        }
    });
}

#[derive(serde::Serialize)]
pub struct Info {
    /// The fix in use. 0: none.
    using: u32,
    /// One that's here and is used from the next start.
    waiting: Option<u32>,
    /// What it changes, in a few words.
    notes: String,
}

/// Which fix is in use.
#[tauri::command]
pub fn fix_info(fixes: tauri::State<'_, Fixes>) -> Info {
    Info { using: fixes.using, waiting: fixes.shelf.newest().filter(|n| *n > fixes.using), notes: String::new() }
}

/// The main window started and works, so this fix is good.
#[tauri::command]
pub fn fix_ready(window: tauri::WebviewWindow, fixes: tauri::State<'_, Fixes>) {
    if window.label() == "main" && !fixes.ready.swap(true, Ordering::SeqCst) && fixes.using > 0 {
        fixes.shelf.ready(fixes.using);
    }
}

#[derive(serde::Deserialize)]
struct Newest {
    n: u32,
    #[serde(default)]
    notes: String,
}

/// Looks for a newer fix for exactly this version and keeps it for the next start. Sends nothing about you: it's a plain
/// download from this repository's releases on GitHub. The window can't choose the address or what's downloaded.
#[tauri::command]
pub async fn fix_check(window: tauri::WebviewWindow, fixes: tauri::State<'_, Fixes>) -> Result<Info, String> {
    if window.label() != "main" || tauri::is_dev() {
        return Err("Only Barnacle's main window looks for fixes.".into());
    }
    let client = reqwest::Client::builder().timeout(std::time::Duration::from_secs(60)).https_only(true).build().map_err(|e| e.to_string())?;
    let at = format!("{RELEASES}/app-v{}", fixes.version);
    let Some(list) = download(&client, &format!("{at}/fix-{EDITION}.json"), 20_000).await? else {
        return Ok(fix_info(fixes)); // none was made for this version
    };
    let newest: Newest = serde_json::from_slice(&list).map_err(|e| e.to_string())?;
    if fixes.shelf.wants(newest.n) {
        let file = format!("{at}/fix-{EDITION}-{}.bin", newest.n);
        let (Some(data), Some(sig)) = (download(&client, &file, MOST).await?, download(&client, &format!("{file}.sig"), 2_000).await?) else {
            return Err("The fix isn't there.".into());
        };
        fixes.shelf.keep(newest.n, &data, &String::from_utf8_lossy(&sig))?;
    }
    let info = fix_info(fixes);
    Ok(Info { notes: if info.waiting == Some(newest.n) { newest.notes.chars().take(1500).collect() } else { String::new() }, ..info })
}

/// None when there's no such file.
async fn download(client: &reqwest::Client, url: &str, most: usize) -> Result<Option<Vec<u8>>, String> {
    let mut res = client.get(url).send().await.map_err(|e| e.to_string())?;
    if res.status().as_u16() == 404 {
        return Ok(None);
    }
    if !res.status().is_success() {
        return Err(format!("GitHub answered {}", res.status().as_u16()));
    }
    let mut data = Vec::new();
    while let Some(part) = res.chunk().await.map_err(|e| e.to_string())? {
        if data.len() + part.len() > most {
            return Err("The download is too big.".into());
        }
        data.extend_from_slice(&part);
    }
    Ok(Some(data))
}
