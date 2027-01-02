//! Small fixes (2.0): newer pages for exactly this version of the app, so a fix to what a window shows doesn't need a new
//! installer. A fix is one file with the pages in it, signed with the same key as the app's updates. This crate checks one,
//! keeps it, picks the one to use when the app starts, and drops one that doesn't work. It has no network and no window, so
//! its tests run anywhere. What a fix can't change is the app's native part: the commands it has and what each may do.
use base64::Engine;
use minisign_verify::{PublicKey, Signature};
use std::collections::HashMap;
use std::path::{Path, PathBuf};

/// The first line of every fix. Nothing else that's signed with the key (an installer) starts like this.
const FIRST: &[u8] = b"BARNACLE FIX 1\n";
/// The biggest fix that's accepted. The pages together are about 1.5 MB.
pub const MOST: usize = 20 * 1024 * 1024;
/// How often a fix may be started without its pages saying they work.
const TRIES: u8 = 2;

#[derive(serde::Deserialize)]
struct Head {
    /// The app's version it was made for. It's never used in another one.
    app: String,
    /// "github" or "store".
    edition: String,
    n: u32,
    files: Vec<(String, usize)>,
}

/// A fix that was checked: its number and its pages, by their path in the app ("/index.html").
pub struct Fix {
    pub n: u32,
    pub files: HashMap<String, Vec<u8>>,
}

fn plain(text: &str) -> Option<String> {
    String::from_utf8(base64::engine::general_purpose::STANDARD.decode(text.trim()).ok()?).ok()
}

/// Which app this is: only fixes made for it are used.
#[derive(Clone)]
pub struct App {
    pub version: String,
    pub edition: String,
    /// The updater's public key, as it is in tauri.conf.json.
    pub key: String,
}

/// Checks the signature first, and only then looks at what's inside.
pub fn open(app: &App, data: &[u8], signature: &str) -> Result<Fix, String> {
    if data.len() > MOST {
        return Err("The fix is too big.".into());
    }
    let key = plain(&app.key).and_then(|k| PublicKey::decode(&k).ok()).ok_or("The app's key can't be read.")?;
    let signature = plain(signature).and_then(|s| Signature::decode(&s).ok()).ok_or("The fix isn't signed.")?;
    key.verify(data, &signature, false).map_err(|_| "The fix isn't signed with Barnacle's key.")?;

    let rest = data.strip_prefix(FIRST).ok_or("That isn't a fix.")?;
    let end = rest.iter().position(|b| *b == b'\n').ok_or("The fix is cut off.")?;
    let head: Head = serde_json::from_slice(&rest[..end]).map_err(|e| format!("The fix can't be read: {e}"))?;
    if head.app != app.version || head.edition != app.edition {
        return Err(format!("The fix is for {} ({}).", head.app, head.edition));
    }
    let mut left = &rest[end + 1..];
    let mut files = HashMap::new();
    for (path, len) in head.files {
        if len > left.len() {
            return Err("The fix is cut off.".into());
        }
        let (file, after) = left.split_at(len);
        files.insert(format!("/{path}"), file.to_vec());
        left = after;
    }
    if !left.is_empty() || !files.contains_key("/index.html") {
        return Err("The fix isn't complete.".into());
    }
    Ok(Fix { n: head.n, files })
}

/// What's remembered between starts, for one version of the app.
#[derive(serde::Serialize, serde::Deserialize, Default, Clone)]
struct Memory {
    app: String,
    /// The fix that's being tried, and how often it was started without saying it works.
    trying: Option<(u32, u8)>,
    /// The newest one that said it works.
    good: u32,
    /// Those that didn't work. They're never used or downloaded again.
    bad: Vec<u32>,
}

/// The folder the fixes are kept in.
pub struct Shelf {
    dir: PathBuf,
    app: App,
}

impl Shelf {
    pub fn new(dir: PathBuf, app: App) -> Self {
        Shelf { dir, app }
    }
    fn memory(&self) -> Memory {
        std::fs::read(self.dir.join("memory.json"))
            .ok()
            .and_then(|b| serde_json::from_slice::<Memory>(&b).ok())
            .filter(|m| m.app == self.app.version)
            .unwrap_or(Memory { app: self.app.version.clone(), ..Default::default() })
    }
    fn remember(&self, m: &Memory) -> Result<(), String> {
        std::fs::create_dir_all(&self.dir).map_err(|e| e.to_string())?;
        write_whole(&self.dir.join("memory.json"), &serde_json::to_vec(m).map_err(|e| e.to_string())?)
    }
    fn paths(&self, n: u32) -> (PathBuf, PathBuf) {
        let name = format!("{}-{n}", self.app.version);
        (self.dir.join(format!("{name}.fix")), self.dir.join(format!("{name}.sig")))
    }
    /// The numbers of this version's fixes that are kept, the newest first. Those of other versions aren't listed.
    fn kept(&self) -> Vec<u32> {
        let start = format!("{}-", self.app.version);
        let mut all: Vec<u32> = std::fs::read_dir(&self.dir)
            .into_iter()
            .flatten()
            .flatten()
            .filter_map(|f| f.file_name().to_str()?.strip_prefix(&start)?.strip_suffix(".fix")?.parse().ok())
            .collect();
        all.sort_unstable_by(|a, b| b.cmp(a));
        all
    }

    /// The fix to use now: the newest one that's whole, signed, and hasn't failed. None: the app's own pages.
    pub fn pick(&self) -> Option<Fix> {
        let m = self.memory();
        self.kept().into_iter().filter(|n| !m.bad.contains(n) && !matches!(m.trying, Some((t, tries)) if t == *n && tries >= TRIES && *n > m.good)).find_map(|n| {
            let (data, sig) = self.paths(n);
            // Checked again each time: another program could have changed the file
            open(&self.app, &std::fs::read(data).ok()?, &std::fs::read_to_string(sig).ok()?).ok().filter(|f| f.n == n)
        })
    }
    /// The app is starting with this one. Unless `ready` follows, a later start does without it.
    pub fn starting(&self, n: u32) {
        let mut m = self.memory();
        // One that was tried too often and given up on is bad for good
        if let Some((t, tries)) = m.trying {
            if t != n && tries >= TRIES && t > m.good && !m.bad.contains(&t) {
                m.bad.push(t);
            }
        }
        if n > m.good {
            m.trying = Some((n, match m.trying { Some((t, tries)) if t == n => tries.saturating_add(1), _ => 1 }));
        }
        let _ = self.remember(&m);
    }
    /// Its pages work. Older ones aren't needed any more.
    pub fn ready(&self, n: u32) {
        let mut m = self.memory();
        m.good = m.good.max(n);
        m.trying = None;
        if self.remember(&m).is_ok() {
            self.clear(n);
        }
    }
    /// It doesn't work: never again.
    pub fn failed(&self, n: u32) {
        let mut m = self.memory();
        if !m.bad.contains(&n) {
            m.bad.push(n);
        }
        m.trying = None;
        let _ = self.remember(&m);
    }
    /// The newest one that's kept and can be used at the next start.
    pub fn newest(&self) -> Option<u32> {
        let m = self.memory();
        self.kept().into_iter().find(|n| !m.bad.contains(n))
    }
    /// Whether a fix with this number is worth downloading.
    pub fn wants(&self, n: u32) -> bool {
        let m = self.memory();
        n > 0 && !m.bad.contains(&n) && n > m.good && self.newest().is_none_or(|k| n > k)
    }
    /// Keeps a downloaded one for the next start, if it's really ours.
    pub fn keep(&self, n: u32, data: &[u8], signature: &str) -> Result<(), String> {
        let fix = open(&self.app, data, signature)?;
        if fix.n != n || !self.wants(n) {
            return Err("That isn't a newer fix.".into());
        }
        std::fs::create_dir_all(&self.dir).map_err(|e| e.to_string())?;
        let (at, sig) = self.paths(n);
        write_whole(&sig, signature.as_bytes())?;
        write_whole(&at, data)
    }
    /// Deletes everything older than `n`, and what belonged to another version of the app.
    fn clear(&self, n: u32) {
        let mine: Vec<PathBuf> = self.kept().into_iter().filter(|k| *k >= n).flat_map(|k| { let (a, b) = self.paths(k); [a, b] }).collect();
        for f in std::fs::read_dir(&self.dir).into_iter().flatten().flatten() {
            let path = f.path();
            if matches!(path.extension().and_then(|e| e.to_str()), Some("fix" | "sig" | "new")) && !mine.contains(&path) {
                let _ = std::fs::remove_file(path);
            }
        }
    }
}

/// Under its own name only once it's all there.
fn write_whole(path: &Path, data: &[u8]) -> Result<(), String> {
    let mut name = path.as_os_str().to_owned();
    name.push(".new");
    std::fs::write(&name, data).map_err(|e| e.to_string())?;
    std::fs::rename(&name, path).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    // Made with app/scripts/pack-fix.mjs and Tauri's own signer, with a key that was thrown away: tests/make.sh
    const KEY: &str = include_str!("../tests/key.pub");
    const TWO: (&[u8], &str) = (include_bytes!("../tests/2.fix"), include_str!("../tests/2.fix.sig"));
    const THREE: (&[u8], &str) = (include_bytes!("../tests/3.fix"), include_str!("../tests/3.fix.sig"));

    fn app() -> App {
        App { version: "9.9.9-beta.1".into(), edition: "github".into(), key: KEY.into() }
    }
    fn shelf(name: &str) -> Shelf {
        let dir = std::env::temp_dir().join(format!("barnacle-fixes-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        Shelf::new(dir, app())
    }
    fn using(s: &Shelf) -> Option<u32> {
        s.pick().map(|f| f.n)
    }

    #[test]
    fn a_signed_fix_opens() {
        let f = open(&app(), TWO.0, TWO.1).unwrap();
        assert_eq!(f.n, 2);
        assert_eq!(f.files["/index.html"], b"<p>two</p>\n");
        assert_eq!(f.files["/assets/a.js"], b"two()\n");
        assert_eq!(f.files.len(), 2);
    }
    #[test]
    fn anything_else_is_refused() {
        let mut changed = TWO.0.to_vec();
        *changed.last_mut().unwrap() ^= 1;
        assert!(open(&app(), &changed, TWO.1).is_err());
        assert!(open(&app(), TWO.0, THREE.1).is_err()); // another one's signature
        assert!(open(&app(), TWO.0, "").is_err());
        assert!(open(&app(), &TWO.0[..TWO.0.len() - 1], TWO.1).is_err());
        assert!(open(&App { version: "9.9.9".into(), ..app() }, TWO.0, TWO.1).is_err()); // for another version
        assert!(open(&App { edition: "store".into(), ..app() }, TWO.0, TWO.1).is_err());
        // Signed with another key: the app's real one doesn't know the test's
        let conf: serde_json::Value = serde_json::from_str(include_str!("../../tauri.conf.json")).unwrap();
        let real = conf["plugins"]["updater"]["pubkey"].as_str().unwrap().to_string();
        assert_eq!(open(&App { key: real, ..app() }, TWO.0, TWO.1).err().unwrap(), "The fix isn't signed with Barnacle's key.");
    }
    #[test]
    fn it_is_used_from_the_next_start_and_stays() {
        let s = shelf("stays");
        assert_eq!(using(&s), None);
        assert!(s.wants(2) && !s.wants(0));
        s.keep(2, TWO.0, TWO.1).unwrap();
        assert!(!s.wants(2));
        for _ in 0..4 {
            assert_eq!(using(&s), Some(2));
            s.starting(2);
            s.ready(2);
        }
        s.keep(3, THREE.0, THREE.1).unwrap();
        assert_eq!(using(&s), Some(3));
        s.starting(3);
        s.ready(3);
        assert_eq!(s.kept(), [3]);
        assert!(!s.wants(2)); // never back to an older one
        assert!(s.keep(2, TWO.0, TWO.1).is_err());
    }
    #[test]
    fn one_that_never_says_it_works_is_dropped() {
        let s = shelf("dropped");
        s.keep(2, TWO.0, TWO.1).unwrap();
        s.starting(2);
        s.ready(2);
        s.keep(3, THREE.0, THREE.1).unwrap();
        s.starting(3);
        assert_eq!(using(&s), Some(3)); // closed too early, or a crash: once more
        s.starting(3);
        assert_eq!(using(&s), Some(2)); // the last one that worked
        s.starting(2);
        assert!(!s.wants(3));
        s.failed(2);
        assert_eq!(using(&s), None); // the app's own pages
    }
    #[test]
    fn a_changed_file_or_another_version_isnt_used() {
        let s = shelf("changed");
        s.keep(2, TWO.0, TWO.1).unwrap();
        let newer = Shelf::new(s.dir.clone(), App { version: "9.9.9-beta.2".into(), ..app() });
        assert_eq!((using(&newer), newer.newest()), (None, None));
        std::fs::write(s.paths(2).0, b"BARNACLE FIX 1\n{}\n").unwrap();
        assert_eq!(using(&s), None);
    }
}
