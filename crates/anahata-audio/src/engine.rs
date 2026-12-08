use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

use crate::error::{AudioError, AudioResult};
use crate::mixer::ActiveVoice;
use crate::output::{AudioOutput, AudioOutputCommand};
use crate::voice::Voice;

/// Sample rate used for decoding when no output device is available.
const HEADLESS_RATE: u32 = 48_000;
/// Minimum time between attempts to reopen the output after losing it. Reopening too
/// eagerly while the audio graph is still settling just fails again.
const OUTPUT_RECOVERY_INTERVAL: Duration = Duration::from_secs(1);

/// Something the player needs to react to. Poll with [`AudioEngine::poll_event`].
#[derive(Debug, Clone, PartialEq)]
pub enum EngineEvent {
    /// The current track played to its end.
    TrackFinished { voice_id: u64, path: PathBuf },
    /// The current track stopped early because it could not be decoded.
    TrackFailed { voice_id: u64, path: PathBuf, message: String },
    /// The output device/stream failed. The engine will keep trying to reopen it.
    OutputLost { message: String },
    /// The output device/stream was reopened and the current track reinstalled.
    OutputRecovered,
}

pub struct AudioEngine {
    output: Option<AudioOutput>,
    output_error: Option<String>,
    current_voice: Option<Voice>,
    current_path: Option<PathBuf>,
    volume: f32,
    paused: bool,
    voice_id_counter: AtomicU64,
    event_reported: bool,
    /// True after a previously working output failed, until it is rebuilt.
    output_lost: bool,
    output_lost_reported: bool,
    last_recovery_attempt: Option<Instant>,
}

impl AudioEngine {
    /// Initializes the audio engine. Tries to open the default CPAL output device.
    /// Output initialization errors are returned when playback is requested, allowing the
    /// playback manager to remain alive and report the failure through its normal state path.
    pub fn new() -> AudioResult<Self> {
        let (output, output_error) = match AudioOutput::start() {
            Ok(output) => (Some(output), None),
            Err(error) => {
                log::error!("Audio output initialization failed: {error}");
                (None, Some(error.to_string()))
            }
        };

        Ok(Self {
            output,
            output_error,
            current_voice: None,
            current_path: None,
            volume: 1.0,
            paused: false,
            voice_id_counter: AtomicU64::new(1),
            event_reported: false,
            output_lost: false,
            output_lost_reported: false,
            last_recovery_attempt: None,
        })
    }

    fn output_rate(&self) -> u32 {
        self.output.as_ref().map(|o| o.sample_rate()).unwrap_or(HEADLESS_RATE)
    }

    fn next_voice_id(&self) -> u64 {
        self.voice_id_counter.fetch_add(1, Ordering::Relaxed)
    }

    /// Sends a transport command to a healthy output. When the output is gone, the
    /// engine has already recorded the intended state and recovery will apply it, so
    /// these commands are a no-op rather than an error the user should see.
    fn send_control(&self, cmd: AudioOutputCommand) -> AudioResult<()> {
        match self.output.as_ref() {
            Some(output) if !output.is_stream_failed() => output.send_command(cmd),
            _ => Ok(()),
        }
    }

    /// Spawns a voice for `path` at `start_secs` and swaps it in. The previous voice is
    /// dropped only after the new one is installed. Paused/playing state is left alone.
    fn install_voice(&mut self, path: &Path, start_secs: f64) -> AudioResult<()> {
        let mut voice = Voice::spawn(self.next_voice_id(), path, self.output_rate(), start_secs)?;

        if let Some(consumer) = voice.consumer.take() {
            self.send_control(AudioOutputCommand::SetVoice(Some(ActiveVoice {
                id: voice.id,
                consumer,
                shared: Arc::clone(&voice.shared),
            })))?;
        }

        self.current_path = Some(path.to_path_buf());
        self.current_voice = Some(voice);
        self.event_reported = false;
        Ok(())
    }

    /// Plays a local audio file from the beginning.
    ///
    /// On error the previous track is left untouched, so the caller can decide what to do.
    pub fn play_file<P: AsRef<Path>>(&mut self, path: P) -> AudioResult<()> {
        self.ensure_output()?;
        self.install_voice(path.as_ref(), 0.0)?;
        self.paused = false;
        self.send_control(AudioOutputCommand::Resume)
    }

    /// Pauses playback.
    pub fn pause(&mut self) -> AudioResult<()> {
        self.paused = true;
        self.send_control(AudioOutputCommand::Pause)
    }

    /// Resumes playback.
    pub fn resume(&mut self) -> AudioResult<()> {
        self.paused = false;
        self.send_control(AudioOutputCommand::Resume)
    }

    /// Stops playback and clears the active voice.
    pub fn stop(&mut self) -> AudioResult<()> {
        let result = self.send_control(AudioOutputCommand::Stop);
        self.current_voice = None;
        self.current_path = None;
        self.event_reported = false;
        self.paused = false;
        result
    }

    /// Reopens the output only if it was lost after having worked before. A device that
    /// never opened is reported to the caller instead, matching the original behaviour.
    fn ensure_output(&mut self) -> AudioResult<()> {
        if let Some(output) = self.output.as_ref() {
            if !output.is_stream_failed() {
                return Ok(());
            }
            self.output_lost = true;
        }
        if !self.output_lost {
            return Err(AudioError::DeviceUnavailable(
                self.output_error
                    .clone()
                    .unwrap_or_else(|| "No audio output is available".to_string()),
            ));
        }
        // A dead output cannot be reused; release it before opening a fresh one.
        self.output = None;
        match AudioOutput::start() {
            Ok(output) => {
                self.output = Some(output);
                self.output_error = None;
                self.output_lost = false;
                self.output_lost_reported = false;
                // If this fresh stream dies immediately, wait out the retry interval
                // instead of reopening it on every tick.
                self.last_recovery_attempt = Some(Instant::now());
                Ok(())
            }
            Err(error) => {
                self.output_error = Some(error.to_string());
                Err(error)
            }
        }
    }

    /// Seeks by starting a fresh voice at the target time, so none of the old position's
    /// buffered audio can leak through. Keeps the current paused/playing state.
    pub fn seek(&mut self, time_seconds: f64) -> AudioResult<()> {
        let Some(path) = self.current_path.clone() else {
            return Ok(());
        };
        self.install_voice(&path, time_seconds)
    }

    /// Sets playback volume (0.0 to 1.0).
    pub fn set_volume(&mut self, volume: f32) -> AudioResult<()> {
        self.volume = volume.clamp(0.0, 1.0);
        self.send_control(AudioOutputCommand::SetVolume(self.volume))
    }

    /// Returns the next pending event, at most once per track.
    pub fn poll_event(&mut self) -> Option<EngineEvent> {
        if let Some(event) = self.maintain_output() {
            return Some(event);
        }
        if self.event_reported {
            return None;
        }
        let voice = self.current_voice.as_ref()?;
        if !voice.is_finished() {
            return None;
        }
        self.event_reported = true;
        let path = voice.path.clone();
        let voice_id = voice.id;
        if voice.is_failed() {
            let message = voice.shared.failure_message().unwrap_or_else(|| "decode failed".to_string());
            Some(EngineEvent::TrackFailed { voice_id, path, message })
        } else {
            Some(EngineEvent::TrackFinished { voice_id, path })
        }
    }

    /// Notices a dead output stream and rebuilds it. Recovery is deliberately throttled:
    /// a device that is still reconnecting should not be reopened on every tick.
    fn maintain_output(&mut self) -> Option<EngineEvent> {
        if let Some(output) = self.output.as_ref() {
            if !output.is_stream_failed() {
                return None;
            }
            self.output_lost = true;
            if !self.output_lost_reported {
                self.output_lost_reported = true;
                let message = output
                    .stream_error()
                    .unwrap_or_else(|| "the audio stream stopped unexpectedly".to_string());
                log::warn!("Audio output lost: {message}");
                return Some(EngineEvent::OutputLost { message });
            }
        } else if !self.output_lost {
            return None;
        }

        let path = self.current_path.clone()?;
        if let Some(last) = self.last_recovery_attempt {
            if last.elapsed() < OUTPUT_RECOVERY_INTERVAL {
                return None;
            }
        }
        self.last_recovery_attempt = Some(Instant::now());
        self.try_recover_output(path)
    }

    fn try_recover_output(&mut self, path: PathBuf) -> Option<EngineEvent> {
        let position = self.position_secs();
        let paused = self.paused;
        let volume = self.volume;

        // Dropping the old output stops its runner and releases the dead stream.
        self.output = None;

        let output = match AudioOutput::start() {
            Ok(output) => output,
            Err(error) => {
                self.output_error = Some(error.to_string());
                log::warn!("Audio output recovery failed, will retry: {error}");
                return None;
            }
        };

        let mut voice = match Voice::spawn(self.next_voice_id(), &path, output.sample_rate(), position) {
            Ok(voice) => voice,
            Err(error) => {
                // The device is usable again; only this file cannot be restarted. Keep the
                // fresh output so the player can skip to the next track on it.
                let message = error.to_string();
                self.output = Some(output);
                self.output_error = None;
                self.output_lost = false;
                self.output_lost_reported = false;
                self.last_recovery_attempt = Some(Instant::now());
                self.event_reported = true;
                log::warn!("Audio output recovered but the track could not be restarted: {message}");
                let voice_id = self.current_voice.as_ref().map(|v| v.id).unwrap_or(0);
                return Some(EngineEvent::TrackFailed { voice_id, path, message });
            }
        };
        if let Some(consumer) = voice.consumer.take() {
            let active = ActiveVoice { id: voice.id, consumer, shared: Arc::clone(&voice.shared) };
            if let Err(error) = output.send_command(AudioOutputCommand::SetVoice(Some(active))) {
                self.output_error = Some(error.to_string());
                return None;
            }
        }
        self.current_voice = Some(voice);
        // The reinstalled voice is a fresh decoder, so its end/failure must be reported
        // even if the voice it replaced had already reported one.
        self.event_reported = false;

        let transport = if paused { AudioOutputCommand::Pause } else { AudioOutputCommand::Resume };
        if let Err(error) = output
            .send_command(AudioOutputCommand::SetVolume(volume))
            .and_then(|()| output.send_command(transport))
        {
            self.output_error = Some(error.to_string());
            return None;
        }

        self.output = Some(output);
        self.output_error = None;
        self.output_lost = false;
        self.output_lost_reported = false;
        // Keep the timestamp so an immediately failing new stream is retried on the
        // throttled schedule rather than in a tight loop.
        self.last_recovery_attempt = Some(Instant::now());
        log::info!(
            "Audio output recovered on \"{}\" at {:.1}s",
            self.device_name().unwrap_or("unknown device"),
            position
        );
        Some(EngineEvent::OutputRecovered)
    }

    /// Returns the currently playing file path, if any.
    pub fn current_file(&self) -> Option<&Path> {
        self.current_path.as_deref()
    }

    /// Returns current playback position in seconds.
    pub fn position_secs(&self) -> f64 {
        match self.current_voice {
            Some(ref voice) => {
                let base = voice.shared.seek_base_frames.load(Ordering::Relaxed);
                let played = voice.frames_played();
                let rate = voice.shared.sample_rate.max(1);
                let pos = (base + played) as f64 / rate as f64;
                match voice.shared.duration_secs {
                    Some(d) => pos.min(d),
                    None => pos,
                }
            }
            None => 0.0,
        }
    }

    /// Returns total track duration in seconds if known.
    pub fn duration_secs(&self) -> Option<f64> {
        self.current_voice.as_ref().and_then(|v| v.shared.duration_secs)
    }

    /// Returns true if currently playing.
    pub fn is_playing(&self) -> bool {
        self.output.as_ref().map(|o| o.is_playing()).unwrap_or(false)
    }

    /// Returns true when an output device is open (false in headless mode).
    pub fn has_output(&self) -> bool {
        self.output.is_some()
    }

    /// Returns total count of buffer underruns.
    pub fn underruns(&self) -> u32 {
        self.output.as_ref().map(|o| o.underruns()).unwrap_or(0)
    }

    /// Returns output device name if active.
    pub fn device_name(&self) -> Option<&str> {
        self.output.as_ref().map(|o| o.device_name())
    }

    /// Returns the output sample rate decoded audio is converted to.
    pub fn sample_rate(&self) -> u32 {
        self.output_rate()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn playback_without_an_output_device_returns_an_error_without_spawning_a_voice() {
        let mut engine = AudioEngine {
            output: None,
            output_error: Some("no output device".to_string()),
            current_voice: None,
            current_path: None,
            volume: 1.0,
            paused: false,
            voice_id_counter: AtomicU64::new(1),
            event_reported: false,
            output_lost: false,
            output_lost_reported: false,
            last_recovery_attempt: None,
        };

        let error = engine.play_file("missing.wav").unwrap_err();

        assert!(
            matches!(error, AudioError::DeviceUnavailable(message) if message == "no output device")
        );
        assert!(engine.current_voice.is_none());
        assert!(engine.current_path.is_none());
    }
}
