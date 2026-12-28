//! The music bar (2.0): what's playing on this PC and pausing or skipping it, through Windows' own media controls (the same ones as
//! the media keys and the volume pop-up). No sign-in, no internet. It sleeps until Windows says something changed; switched off, the
//! thread ends. The page (src/music.ts) gets a "music" event with what's playing, or null for nothing.

#[cfg(not(windows))]
mod win {
    pub fn watch(_: tauri::AppHandle, _: bool) {}
    pub fn press(_: String) {}
}

/// On: starts watching, or says again what's playing if it already was (the page was opened again).
#[tauri::command]
pub fn music_watch(app: tauri::AppHandle, on: bool) {
    win::watch(app, on);
}

/// "toggle", "next" or "previous", for the player in the bar.
#[tauri::command]
pub fn music_press(button: String) {
    win::press(button);
}

#[cfg(windows)]
mod win {
    use std::sync::mpsc::{channel, Receiver, Sender};
    use std::sync::Mutex;
    use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
    use tauri::{AppHandle, Emitter};
    use windows::core::{Error, Result, RuntimeType};
    use windows::Foundation::{AsyncStatus, EventRegistrationToken, IAsyncOperation, TypedEventHandler};
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSession as Session, GlobalSystemMediaTransportControlsSessionManager as Manager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
    };
    use windows::Win32::Foundation::E_FAIL;
    use windows::Win32::System::WinRT::{RoInitialize, RO_INIT_MULTITHREADED};

    #[derive(Clone, serde::Serialize)]
    struct Playing {
        title: String,
        artist: String,
        playing: bool,
        pos: f64,
        len: f64,
        toggle: bool,
        next: bool,
        previous: bool,
    }

    enum Msg {
        /// Something about the song changed, or the page wants to hear it again
        Changed,
        /// Another player is the one in front now
        Player,
        Press(String),
        Stop,
    }

    /// The watching thread's mailbox, while there is one
    static THREAD: Mutex<Option<Sender<Msg>>> = Mutex::new(None);

    pub fn watch(app: AppHandle, on: bool) {
        let mut thread = THREAD.lock().unwrap_or_else(|e| e.into_inner());
        if !on {
            if let Some(tx) = thread.take() {
                let _ = tx.send(Msg::Stop);
            }
            return;
        }
        // An old thread that ended (Windows couldn't say) doesn't take mail any more: start again
        if thread.as_ref().is_some_and(|tx| tx.send(Msg::Changed).is_ok()) {
            return;
        }
        let (tx, rx) = channel();
        *thread = Some(tx.clone());
        std::thread::spawn(move || {
            if run(&app, tx, rx).is_err() {
                let _ = app.emit_to("main", "music", None::<Playing>);
            }
        });
    }

    pub fn press(button: String) {
        if let Some(tx) = THREAD.lock().unwrap_or_else(|e| e.into_inner()).as_ref() {
            let _ = tx.send(Msg::Press(button));
        }
    }

    /// Waits for Windows' answer, but never longer than 3 seconds: a stuck player mustn't stop the bar for good.
    fn wait<T: RuntimeType + 'static>(op: IAsyncOperation<T>) -> Result<T> {
        let until = Instant::now() + Duration::from_secs(3);
        while op.Status()? == AsyncStatus::Started {
            if Instant::now() > until {
                let _ = op.Cancel();
                return Err(Error::from(E_FAIL));
            }
            std::thread::sleep(Duration::from_millis(10));
        }
        op.GetResults()
    }

    /// The player in front, with our listeners on it. They come off when it's let go.
    struct Player {
        session: Session,
        tokens: [EventRegistrationToken; 3],
    }
    impl Player {
        fn new(session: Session, tx: &Sender<Msg>) -> Result<Self> {
            let (a, b, c) = (tx.clone(), tx.clone(), tx.clone());
            let tokens = [
                session.PlaybackInfoChanged(&TypedEventHandler::new(move |_, _| { let _ = a.send(Msg::Changed); Ok(()) }))?,
                session.MediaPropertiesChanged(&TypedEventHandler::new(move |_, _| { let _ = b.send(Msg::Changed); Ok(()) }))?,
                session.TimelinePropertiesChanged(&TypedEventHandler::new(move |_, _| { let _ = c.send(Msg::Changed); Ok(()) }))?,
            ];
            Ok(Player { session, tokens })
        }

        fn read(&self) -> Result<Option<Playing>> {
            let info = self.session.GetPlaybackInfo()?;
            let status = info.PlaybackStatus()?;
            if status == Status::Closed || status == Status::Stopped {
                return Ok(None);
            }
            let playing = status == Status::Playing;
            let can = info.Controls()?;
            let song = wait(self.session.TryGetMediaPropertiesAsync()?)?;
            let time = self.session.GetTimelineProperties()?;
            let start = time.StartTime()?.Duration;
            let len = seconds(time.EndTime()?.Duration - start);
            let mut pos = seconds(time.Position()?.Duration - start);
            if playing && len > 0.0 {
                // Players say where they are only now and then: add the time since
                pos += since(time.LastUpdatedTime()?.UniversalTime);
            }
            Ok(Some(Playing {
                title: song.Title()?.to_string(),
                artist: song.Artist()?.to_string(),
                playing,
                pos: pos.min(len),
                len,
                toggle: can.IsPlayPauseToggleEnabled()? || if playing { can.IsPauseEnabled()? } else { can.IsPlayEnabled()? },
                next: can.IsNextEnabled()?,
                previous: can.IsPreviousEnabled()?,
            }))
        }

        fn press(&self, button: &str) -> Result<()> {
            let op = match button {
                "toggle" => {
                    let info = self.session.GetPlaybackInfo()?;
                    if info.PlaybackStatus()? == Status::Playing { self.session.TryPauseAsync()? } else { self.session.TryPlayAsync()? }
                }
                "next" => self.session.TrySkipNextAsync()?,
                "previous" => self.session.TrySkipPreviousAsync()?,
                _ => return Ok(()),
            };
            wait(op).map(|_| ())
        }
    }
    impl Drop for Player {
        fn drop(&mut self) {
            let _ = self.session.RemovePlaybackInfoChanged(self.tokens[0]);
            let _ = self.session.RemoveMediaPropertiesChanged(self.tokens[1]);
            let _ = self.session.RemoveTimelinePropertiesChanged(self.tokens[2]);
        }
    }

    fn seconds(ticks: i64) -> f64 {
        (ticks as f64 / 1e7).max(0.0)
    }

    /// Seconds since a Windows time (100 ns steps from 1601). Players that never set it give 0 or nonsense: then nothing is added.
    fn since(ticks: i64) -> f64 {
        let now = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs_f64()).unwrap_or(0.0) + 11_644_473_600.0;
        let gone = now - ticks as f64 / 1e7;
        if (0.0..86_400.0).contains(&gone) { gone } else { 0.0 }
    }

    fn run(app: &AppHandle, tx: Sender<Msg>, rx: Receiver<Msg>) -> Result<()> {
        // Fails only if this thread was set up already, which is fine too
        let _ = unsafe { RoInitialize(RO_INIT_MULTITHREADED) };
        let manager = wait(Manager::RequestAsync()?)?;
        let front = tx.clone();
        let token = manager.CurrentSessionChanged(&TypedEventHandler::new(move |_, _| { let _ = front.send(Msg::Player); Ok(()) }))?;
        let mut player = manager.GetCurrentSession().ok().and_then(|s| Player::new(s, &tx).ok());
        loop {
            let now = player.as_ref().and_then(|p| p.read().ok().flatten());
            let _ = app.emit_to("main", "music", now);
            // Asleep until something happens. Changes come in bunches, so they're taken together.
            let mut next = rx.recv().ok();
            let mut other = false;
            let bunch = Instant::now();
            while let Some(msg) = next {
                match msg {
                    Msg::Stop => {
                        let _ = manager.RemoveCurrentSessionChanged(token);
                        return Ok(());
                    }
                    Msg::Player => other = true,
                    Msg::Press(button) => {
                        if let Some(p) = &player {
                            let _ = p.press(&button);
                        }
                    }
                    Msg::Changed => {}
                }
                // (but a player that never stops talking doesn't keep the bar waiting)
                next = if bunch.elapsed() < Duration::from_millis(600) { rx.recv_timeout(Duration::from_millis(120)).ok() } else { None };
            }
            if other {
                player = manager.GetCurrentSession().ok().and_then(|s| Player::new(s, &tx).ok());
            }
        }
    }
}
