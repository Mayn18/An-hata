use std::sync::mpsc::{self, Receiver, Sender};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use anahata_audio::{AudioEngine, EngineEvent};

use crate::backend::AudioBackend;
use crate::queue::Queue;
use crate::types::{PlaybackPosition, PlaybackStatus, PlayerCommand, PlayerEvent, PlayerState, QueueItem, RepeatMode};

/// Pressing Previous after this much of a track has played restarts it instead of going back.
const RESTART_THRESHOLD_SECS: f64 = 3.0;

pub trait PlayerObserver: Send + Sync {
    fn on_event(&self, event: &PlayerEvent);
}

/// The playback state machine. It owns the queue and talks to an [`AudioBackend`].
///
/// Rules it keeps:
/// - Queue position only moves to a track once that track has actually started; if a
///   user-requested change fails, the previous position is restored and old audio is untouched.
/// - Tracks that cannot be played are reported and skipped, never silently ignored.
/// - When the engine reports a track ended, the queue advances according to repeat mode.
pub struct Player<B: AudioBackend> {
    backend: B,
    queue: Queue,
    status: PlaybackStatus,
    volume: f32,
    last_error: Option<String>,
    last_position_report: u64,
    observers: Vec<Arc<dyn PlayerObserver>>,
    snapshot: Arc<Mutex<PlayerState>>,
}

impl<B: AudioBackend> Player<B> {
    pub fn new(backend: B, observers: Vec<Arc<dyn PlayerObserver>>) -> Self {
        Self::with_snapshot(backend, observers, Arc::new(Mutex::new(PlayerState::idle())))
    }

    pub fn with_snapshot(
        backend: B,
        observers: Vec<Arc<dyn PlayerObserver>>,
        snapshot: Arc<Mutex<PlayerState>>,
    ) -> Self {
        Self {
            backend,
            queue: Queue::new(),
            status: PlaybackStatus::Stopped,
            volume: 1.0,
            last_error: None,
            last_position_report: 0,
            observers,
            snapshot,
        }
    }

    pub fn backend(&self) -> &B {
        &self.backend
    }

    pub fn backend_mut(&mut self) -> &mut B {
        &mut self.backend
    }

    pub fn queue(&self) -> &Queue {
        &self.queue
    }

    pub fn status(&self) -> PlaybackStatus {
        self.status
    }

    pub fn state(&self) -> PlayerState {
        PlayerState {
            status: self.status,
            queue_revision: self.queue.revision(),
            current_queue_index: self.queue.current_queue_index(),
            current_item: self.queue.current_item().cloned(),
            up_next: self.queue.upcoming_items(),
            position: self.position(),
            volume: self.volume,
            shuffle: self.queue.is_shuffle(),
            repeat: self.queue.repeat_mode(),
            error: self.last_error.clone(),
        }
    }

    fn position(&self) -> PlaybackPosition {
        PlaybackPosition {
            position_ms: (self.backend.position_secs() * 1000.0) as u64,
            duration_ms: self.backend.duration_secs().map(|d| (d * 1000.0) as u64),
            playing: self.status == PlaybackStatus::Playing,
        }
    }

    fn notify(&self, event: PlayerEvent) {
        for obs in &self.observers {
            obs.on_event(&event);
        }
    }

    fn emit_state(&self) {
        let state = self.state();
        if let Ok(mut snap) = self.snapshot.lock() {
            *snap = state.clone();
        }
        self.notify(PlayerEvent::StateChanged(state));
    }

    fn refresh_snapshot(&self) {
        if let Ok(mut snapshot) = self.snapshot.lock() {
            snapshot.position = self.position();
        }
    }

    fn report_error(&mut self, message: String) {
        log::error!("{message}");
        self.last_error = Some(message.clone());
        self.notify(PlayerEvent::Error(message));
    }

    fn report_control_error(&mut self, message: String) {
        self.report_error(message);
        self.emit_state();
    }

    /// Clears the last error and tells observers the banner can go away.
    fn clear_error(&mut self) {
        if self.last_error.take().is_some() {
            self.notify(PlayerEvent::ErrorCleared);
        }
    }

    /// Stops the backend and settles into `status`.
    fn halt(&mut self, status: PlaybackStatus) {
        if let Err(error) = self.backend.stop() {
            self.report_error(format!("Failed to stop playback: {error}"));
        }
        self.status = status;
        self.last_position_report = 0;
        self.emit_state();
    }

    /// Stops and tells observers that nothing is playing any more.
    fn finish_queue(&mut self) {
        self.halt(PlaybackStatus::Stopped);
        self.notify(PlayerEvent::TrackChanged(None));
    }

    /// Tries to start the current queue item. Success is the only way status becomes Playing.
    fn try_play_current(&mut self) -> Result<(), String> {
        let item: QueueItem = self.queue.current_item().cloned().ok_or_else(|| "Queue is empty".to_string())?;
        match self.backend.play_file(&item.path) {
            Ok(()) => {
                self.status = PlaybackStatus::Playing;
                self.clear_error();
                self.last_position_report = 0;
                self.notify(PlayerEvent::TrackChanged(Some(item)));
                self.emit_state();
                Ok(())
            }
            Err(e) => {
                let msg = format!("Cannot play \"{}\": {e}", item.title);
                self.report_error(msg.clone());
                Err(msg)
            }
        }
    }

    /// Plays the current item; if it cannot be played, hops forward (without wrapping) until
    /// something starts. Returns whether anything is now playing.
    fn play_current_or_skip_forward(&mut self) -> bool {
        let attempts = self.queue.len();
        for attempt in 0..attempts {
            if self.try_play_current().is_ok() {
                return true;
            }
            if attempt + 1 == attempts {
                return false;
            }
            if self.queue.step_forward().is_none()
                && (self.queue.repeat_mode() != RepeatMode::All || self.queue.skip_next().is_none())
            {
                return false;
            }
        }
        false
    }

    fn play_after_failed_current(&mut self) -> bool {
        let remaining_items = self.queue.len().saturating_sub(1);
        for _ in 0..remaining_items {
            if self.queue.step_forward().is_none()
                && (self.queue.repeat_mode() != RepeatMode::All || self.queue.skip_next().is_none())
            {
                return false;
            }
            if self.try_play_current().is_ok() {
                return true;
            }
        }
        false
    }

    /// Starts the current item and, if nothing at all could be played, settles into Error.
    fn start_or_fail(&mut self) {
        if self.queue.current_item().is_some() && !self.play_current_or_skip_forward() {
            self.halt(PlaybackStatus::Error);
        }
    }

    fn restore_current(&mut self, id: Option<u64>) {
        if let Some(id) = id {
            self.queue.play_item(id);
        } else {
            self.queue.clear_current();
        }
    }

    pub fn handle(&mut self, cmd: PlayerCommand) {
        match cmd {
            PlayerCommand::Shutdown => {
                if let Err(error) = self.backend.stop() {
                    log::error!("Failed to stop playback during shutdown: {error}");
                }
            }
            PlayerCommand::Play => {
                if self.status == PlaybackStatus::Paused && self.backend.has_current_file() {
                    while let Some(event) = self.backend.poll_event() {
                        self.handle_backend_event(event);
                    }
                    if self.status == PlaybackStatus::Paused {
                        match self.backend.resume() {
                            Ok(()) => {
                                self.status = PlaybackStatus::Playing;
                                self.emit_state();
                            }
                            Err(error) => {
                                self.report_control_error(format!(
                                    "Failed to resume playback: {error}"
                                ));
                            }
                        }
                    }
                } else {
                    if self.queue.current_item().is_none()
                        && !self.queue.is_exhausted()
                        && self.queue.skip_next().is_none()
                    {
                        return;
                    }
                    self.start_or_fail();
                }
            }
            PlayerCommand::Pause => {
                if self.status == PlaybackStatus::Playing {
                    match self.backend.pause() {
                        Ok(()) => {
                            self.status = PlaybackStatus::Paused;
                            self.emit_state();
                        }
                        Err(error) => {
                            self.report_control_error(format!("Failed to pause playback: {error}"));
                        }
                    }
                }
            }
            PlayerCommand::Toggle => match self.status {
                PlaybackStatus::Playing => self.handle(PlayerCommand::Pause),
                _ => self.handle(PlayerCommand::Play),
            },
            PlayerCommand::Stop => self.halt(PlaybackStatus::Stopped),
            PlayerCommand::Next => {
                let saved = self.queue.current_item_id();
                if self.queue.skip_next().is_none() {
                    self.finish_queue();
                } else if !self.play_current_or_skip_forward() {
                    // Nothing further could be played: keep the old track current and playing.
                    self.restore_current(saved);
                    self.emit_state();
                }
            }
            PlayerCommand::Previous => {
                if self.backend.has_current_file() && self.backend.position_secs() > RESTART_THRESHOLD_SECS {
                    self.handle(PlayerCommand::Seek(0));
                    return;
                }
                let saved = self.queue.current_item_id();
                if self.queue.previous().is_some() && self.try_play_current().is_err() {
                    self.restore_current(saved);
                    self.emit_state();
                }
            }
            PlayerCommand::Seek(pos_ms) => {
                if self.backend.has_current_file() {
                    if let Err(e) = self.backend.seek(pos_ms as f64 / 1000.0) {
                        self.report_error(format!("Seek failed: {e}"));
                    }
                    self.last_position_report = pos_ms;
                    self.notify(PlayerEvent::PositionAnchor(self.position()));
                }
            }
            PlayerCommand::SetVolume(vol) => {
                self.volume = vol.clamp(0.0, 1.0);
                if let Err(error) = self.backend.set_volume(self.volume) {
                    self.report_error(format!("Failed to set volume: {error}"));
                }
                self.emit_state();
            }
            PlayerCommand::SetShuffle(shuffle) => {
                self.queue.set_shuffle(shuffle);
                self.emit_state();
            }
            PlayerCommand::SetRepeat(mode) => {
                self.queue.set_repeat(mode);
                self.emit_state();
            }
            PlayerCommand::PlayItem(id) => {
                let saved = self.queue.current_item_id();
                if self.queue.play_item(id).is_some() && self.try_play_current().is_err() {
                    self.restore_current(saved);
                    self.emit_state();
                }
            }
            PlayerCommand::LoadQueue { items, start_index } => {
                let len = items.len();
                self.queue.load(items, start_index);
                self.notify(PlayerEvent::QueueChanged { revision: self.queue.revision(), length: len });
                if self.queue.current_item().is_some() {
                    self.start_or_fail();
                } else {
                    self.finish_queue();
                }
            }
            PlayerCommand::Enqueue(item) => {
                self.queue.enqueue(item);
                self.notify(PlayerEvent::QueueChanged {
                    revision: self.queue.revision(),
                    length: self.queue.len(),
                });
                self.emit_state();
            }
            PlayerCommand::PlayNext(item) => {
                self.queue.play_next(item);
                self.notify(PlayerEvent::QueueChanged {
                    revision: self.queue.revision(),
                    length: self.queue.len(),
                });
                self.emit_state();
            }
            PlayerCommand::ReorderUpcoming { item_ids, expected_revision } => {
                match self.queue.reorder_upcoming(&item_ids, expected_revision) {
                    Ok(()) => {
                        self.notify(PlayerEvent::QueueChanged {
                            revision: self.queue.revision(),
                            length: self.queue.len(),
                        });
                        self.emit_state();
                    }
                    Err(message) => self.report_control_error(message),
                }
            }
            PlayerCommand::ClearQueue => {
                if self.queue.clear_upcoming() > 0 {
                    self.notify(PlayerEvent::QueueChanged {
                        revision: self.queue.revision(),
                        length: self.queue.len(),
                    });
                    self.emit_state();
                }
            }
            PlayerCommand::RemoveQueueItem(id) => {
                let outcome = self.queue.remove_item(id);
                if !outcome.removed {
                    return;
                }
                self.notify(PlayerEvent::QueueChanged { revision: self.queue.revision(), length: self.queue.len() });
                if !outcome.removed_current {
                    self.emit_state();
                } else if self.status == PlaybackStatus::Playing && self.queue.current_item().is_some() {
                    // The playing track was removed: move on to the one that followed it.
                    self.start_or_fail();
                } else {
                    self.finish_queue();
                }
            }
        }
    }

    /// Periodic maintenance: reacts to engine events and reports position. Call about every 50 ms.
    pub fn tick(&mut self) {
        if self.status == PlaybackStatus::Playing {
            while self.status == PlaybackStatus::Playing {
                let Some(event) = self.backend.poll_event() else {
                    break;
                };
                self.handle_backend_event(event);
            }
        }

        if self.status == PlaybackStatus::Playing {
            let pos = (self.backend.position_secs() * 1000.0) as u64;
            if pos.abs_diff(self.last_position_report) >= 1000 {
                self.last_position_report = pos;
                self.notify(PlayerEvent::PositionAnchor(self.position()));
            }
        }
        self.refresh_snapshot();
    }

    fn handle_backend_event(&mut self, event: EngineEvent) {
        match event {
            EngineEvent::TrackFinished { .. } => self.on_track_finished(),
            EngineEvent::TrackFailed { message, .. } => self.on_track_failed(message),
            EngineEvent::OutputLost { message } => self.on_output_lost(message),
            EngineEvent::OutputRecovered => self.on_output_recovered(),
        }
    }

    fn on_output_lost(&mut self, message: String) {
        // The engine keeps retrying in the background, so playback state stays as-is;
        // only the error is surfaced so the UI can explain the silence.
        self.report_error(format!("Audio output lost: {message}"));
        self.emit_state();
    }

    fn on_output_recovered(&mut self) {
        if self.last_error.is_some() {
            self.clear_error();
            self.emit_state();
        }
    }

    fn on_track_finished(&mut self) {
        if self.queue.next().is_none() {
            self.finish_queue();
        } else if !self.play_current_or_skip_forward() {
            self.halt(PlaybackStatus::Error);
        }
    }

    fn on_track_failed(&mut self, message: String) {
        let title = self.queue.current_item().map(|i| i.title.clone()).unwrap_or_default();
        self.report_error(format!("Playback of \"{title}\" failed: {message}"));
        if self.play_after_failed_current() {
            return;
        }
        self.halt(PlaybackStatus::Error);
    }
}

pub struct PlaybackManager {
    cmd_tx: Sender<PlayerCommand>,
    snapshot: Arc<Mutex<PlayerState>>,
    worker_handle: Option<JoinHandle<()>>,
}

impl PlaybackManager {
    pub fn start(observers: Vec<Arc<dyn PlayerObserver>>) -> Self {
        let (cmd_tx, cmd_rx) = mpsc::channel();
        let snapshot = Arc::new(Mutex::new(PlayerState::idle()));
        let thread_snapshot = Arc::clone(&snapshot);

        let worker_handle = thread::Builder::new()
            .name("playback-manager".to_string())
            .spawn(move || {
                Self::manager_loop(cmd_rx, observers, thread_snapshot);
            })
            .expect("Failed to spawn playback manager thread");

        Self { cmd_tx, snapshot, worker_handle: Some(worker_handle) }
    }

    pub fn send(&self, cmd: PlayerCommand) -> Result<(), String> {
        self.cmd_tx
            .send(cmd)
            .map_err(|_| "Playback manager is unavailable".to_string())
    }

    /// The most recently published player state (updated on every state change).
    pub fn state(&self) -> PlayerState {
        self.snapshot.lock().map(|s| s.clone()).unwrap_or_else(|_| PlayerState::idle())
    }

    fn manager_loop(
        cmd_rx: Receiver<PlayerCommand>,
        observers: Vec<Arc<dyn PlayerObserver>>,
        snapshot: Arc<Mutex<PlayerState>>,
    ) {
        let engine = match AudioEngine::new() {
            Ok(e) => e,
            Err(err) => {
                let err_msg = format!("Failed to initialize audio engine: {err}");
                log::error!("{err_msg}");
                for obs in &observers {
                    obs.on_event(&PlayerEvent::Error(err_msg.clone()));
                }
                return;
            }
        };

        let mut player = Player::with_snapshot(engine, observers, snapshot);

        loop {
            match cmd_rx.recv_timeout(Duration::from_millis(50)) {
                Ok(PlayerCommand::Shutdown) | Err(mpsc::RecvTimeoutError::Disconnected) => {
                    player.handle(PlayerCommand::Shutdown);
                    break;
                }
                Ok(cmd) => player.handle(cmd),
                Err(mpsc::RecvTimeoutError::Timeout) => {}
            }
            player.tick();
        }
    }
}

impl Drop for PlaybackManager {
    fn drop(&mut self) {
        if self.cmd_tx.send(PlayerCommand::Shutdown).is_err() {
            log::debug!("Playback manager already stopped during shutdown");
        }
        if let Some(h) = self.worker_handle.take() {
            if h.join().is_err() {
                log::error!("Playback manager thread panicked during shutdown");
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn send_reports_a_stopped_manager_thread() {
        let (cmd_tx, cmd_rx) = mpsc::channel();
        drop(cmd_rx);
        let manager = PlaybackManager {
            cmd_tx,
            snapshot: Arc::new(Mutex::new(PlayerState::idle())),
            worker_handle: None,
        };

        assert_eq!(
            manager.send(PlayerCommand::Play),
            Err("Playback manager is unavailable".to_string())
        );
    }
}
