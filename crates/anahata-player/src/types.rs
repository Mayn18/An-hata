use serde::{Deserialize, Serialize};
use std::path::PathBuf;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum PlaybackStatus {
    Stopped,
    Loading,
    Playing,
    Paused,
    Error,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum RepeatMode {
    Off,
    All,
    One,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct QueueItem {
    pub id: u64,
    pub track_id: i64,
    #[serde(skip)]
    pub path: PathBuf,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub artwork_id: Option<i64>,
    pub album_artwork_id: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlaybackPosition {
    pub position_ms: u64,
    pub duration_ms: Option<u64>,
    pub playing: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlayerState {
    pub status: PlaybackStatus,
    pub queue_revision: u64,
    pub current_queue_index: Option<usize>,
    pub current_item: Option<QueueItem>,
    pub up_next: Vec<QueueItem>,
    pub position: PlaybackPosition,
    pub volume: f32,
    pub shuffle: bool,
    pub repeat: RepeatMode,
    pub error: Option<String>,
}

impl PlayerState {
    /// State of a player that has nothing loaded.
    pub fn idle() -> Self {
        Self {
            status: PlaybackStatus::Stopped,
            queue_revision: 0,
            current_queue_index: None,
            current_item: None,
            up_next: Vec::new(),
            position: PlaybackPosition {
                position_ms: 0,
                duration_ms: None,
                playing: false,
            },
            volume: 1.0,
            shuffle: false,
            repeat: RepeatMode::Off,
            error: None,
        }
    }
}

#[derive(Debug, Clone)]
pub enum PlayerCommand {
    Play,
    Pause,
    Toggle,
    Stop,
    Next,
    Previous,
    Seek(u64), // position in milliseconds
    SetVolume(f32),
    SetShuffle(bool),
    SetRepeat(RepeatMode),
    PlayItem(u64), // queue item id
    LoadQueue {
        items: Vec<QueueItem>,
        start_index: Option<usize>,
    },
    Enqueue(QueueItem),
    PlayNext(QueueItem),
    ReorderUpcoming {
        item_ids: Vec<u64>,
        expected_revision: u64,
    },
    ClearQueue,
    RemoveQueueItem(u64),
    Shutdown,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum PlayerEvent {
    StateChanged(PlayerState),
    TrackChanged(Option<QueueItem>),
    QueueChanged {
        revision: u64,
        length: usize,
    },
    PositionAnchor(PlaybackPosition),
    Error(String),
    /// The last reported error no longer applies (for example, output recovered).
    ErrorCleared,
}
