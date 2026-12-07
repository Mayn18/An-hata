//! Anāhata app shell: wires the library, player and audio crates to the React UI.
//!
//! The UI never passes file paths. Folders are chosen with a native dialog opened from Rust,
//! scanning is by folder id, and playback is requested by track id; paths are resolved here
//! from the database.

mod bridge;

use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use anahata_library::{
    AlbumRow, Database, FolderRow, PlaylistRow, Queries, ScanOptions, ScanSummary, Scanner, TrackRow,
};
use anahata_player::{
    PlaybackManager, PlayerCommand, PlayerEvent, PlayerObserver, PlayerState, QueueItem, RepeatMode,
};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_dialog::{DialogExt, MessageDialogKind};

use bridge::{clamp_limit, queue_from_rows};

/// Forwards player events to the webview.
struct TauriObserver {
    app: AppHandle,
}

impl PlayerObserver for TauriObserver {
    fn on_event(&self, event: &PlayerEvent) {
        let result = match event {
            PlayerEvent::StateChanged(state) => self.app.emit("player://state", state),
            PlayerEvent::TrackChanged(item) => self.app.emit("player://track", item),
            PlayerEvent::QueueChanged { revision, length } => self
                .app
                .emit("player://queue", serde_json::json!({ "revision": revision, "length": length })),
            PlayerEvent::PositionAnchor(pos) => self.app.emit("player://position", pos),
            PlayerEvent::Error(message) => self.app.emit("player://error", message),
            PlayerEvent::ErrorCleared => self.app.emit("player://error-cleared", ()),
        };
        if let Err(e) = result {
            log::warn!("Failed to emit player event: {e}");
        }
    }
}

pub struct AppState {
    player: PlaybackManager,
    db: Arc<Database>,
    /// Cancel flag of the scan in progress, if any. Only one scan runs at a time.
    active_scan: Mutex<Option<Arc<AtomicBool>>>,
}

type CmdResult<T> = Result<T, String>;

#[derive(Serialize)]
struct TrackView {
    id: i64,
    title: String,
    artist: String,
    album: String,
    duration_ms: u64,
    artwork_id: Option<i64>,
}

impl From<TrackRow> for TrackView {
    fn from(track: TrackRow) -> Self {
        Self {
            id: track.id,
            title: track.title,
            artist: track.artist,
            album: track.album,
            duration_ms: track.duration_ms,
            artwork_id: track.artwork_id,
        }
    }
}

fn err<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

// ---------------------------------------------------------------- library

#[tauri::command]
fn library_list_tracks(state: State<'_, AppState>, limit: usize, offset: usize) -> CmdResult<Vec<TrackView>> {
    Queries::list_tracks(&state.db, clamp_limit(limit), offset)
        .map(|tracks| tracks.into_iter().map(TrackView::from).collect())
        .map_err(err)
}

#[tauri::command]
fn library_count_tracks(state: State<'_, AppState>) -> CmdResult<u64> {
    Queries::count_tracks(&state.db).map_err(err)
}

#[tauri::command]
fn library_search_tracks(state: State<'_, AppState>, query: String, limit: usize) -> CmdResult<Vec<TrackView>> {
    Queries::search_tracks(&state.db, &query, clamp_limit(limit))
        .map(|tracks| tracks.into_iter().map(TrackView::from).collect())
        .map_err(err)
}

#[tauri::command]
fn library_list_albums(state: State<'_, AppState>, limit: usize, offset: usize) -> CmdResult<Vec<AlbumRow>> {
    Queries::list_albums(&state.db, clamp_limit(limit), offset).map_err(err)
}

#[tauri::command]
fn library_get_artwork(state: State<'_, AppState>, artwork_id: i64) -> CmdResult<Option<String>> {
    let Some(artwork) = Queries::artwork_by_id(&state.db, artwork_id).map_err(err)? else {
        return Ok(None);
    };
    let relative_path = std::path::Path::new(&artwork.file_name);
    if relative_path.as_os_str().is_empty()
        || !relative_path.components().all(|part| matches!(part, std::path::Component::Normal(_)))
    {
        log::warn!("Ignoring unsafe artwork cache file name");
        return Ok(None);
    }
    let artwork_path = state
        .db
        .path()
        .parent()
        .unwrap_or_else(|| std::path::Path::new("."))
        .join("artwork")
        .join(relative_path);
    let data = match std::fs::read(&artwork_path) {
        Ok(data) if !data.is_empty() && data.len() <= anahata_library::MAX_ARTWORK_BYTES => data,
        Ok(data) => {
            log::warn!("Ignoring artwork cache file with invalid size: {} bytes", data.len());
            return Ok(None);
        }
        Err(error) => {
            log::warn!("Could not read artwork cache file {}: {error}", artwork_path.display());
            return Ok(None);
        }
    };
    let mime_type = match artwork.mime_type.as_str() {
        "image/jpeg" | "image/png" | "image/gif" | "image/bmp" | "image/tiff" => artwork.mime_type,
        _ => {
            log::warn!("Ignoring artwork with unsupported MIME type {}", artwork.mime_type);
            return Ok(None);
        }
    };
    use base64::Engine;
    Ok(Some(format!(
        "data:{mime_type};base64,{}",
        base64::engine::general_purpose::STANDARD.encode(data)
    )))
}

#[tauri::command]
fn library_list_folders(state: State<'_, AppState>) -> CmdResult<Vec<FolderRow>> {
    Queries::list_folders(&state.db).map_err(err)
}

#[tauri::command]
fn library_list_playlists(state: State<'_, AppState>) -> CmdResult<Vec<PlaylistRow>> {
    Queries::list_playlists(&state.db).map_err(err)
}

#[tauri::command]
fn library_list_playlist_tracks(state: State<'_, AppState>, playlist_id: i64) -> CmdResult<Vec<TrackView>> {
    Queries::list_playlist_tracks(&state.db, playlist_id)
        .map(|tracks| tracks.into_iter().map(TrackView::from).collect())
        .map_err(err)
}

#[tauri::command]
fn library_create_playlist(state: State<'_, AppState>, name: String) -> CmdResult<i64> {
    Queries::create_playlist(&state.db, &name).map_err(err)
}

#[tauri::command]
fn library_rename_playlist(state: State<'_, AppState>, playlist_id: i64, name: String) -> CmdResult<()> {
    Queries::rename_playlist(&state.db, playlist_id, &name).map_err(err)
}

#[tauri::command]
fn library_delete_playlist(state: State<'_, AppState>, playlist_id: i64) -> CmdResult<()> {
    Queries::delete_playlist(&state.db, playlist_id).map_err(err)
}

#[tauri::command]
fn library_add_track_to_playlist(state: State<'_, AppState>, playlist_id: i64, track_id: i64) -> CmdResult<()> {
    Queries::add_track_to_playlist(&state.db, playlist_id, track_id).map_err(err)
}

#[tauri::command]
fn library_remove_track_from_playlist(state: State<'_, AppState>, playlist_id: i64, track_id: i64) -> CmdResult<()> {
    Queries::remove_track_from_playlist(&state.db, playlist_id, track_id).map_err(err)
}

/// Opens the native folder picker and registers the chosen folder. Returns `None` if cancelled.
#[tauri::command]
async fn library_add_folder(app: AppHandle, state: State<'_, AppState>) -> CmdResult<Option<FolderRow>> {
    let Some(picked) = app.dialog().file().blocking_pick_folder() else {
        return Ok(None);
    };
    let path = picked.into_path().map_err(err)?;
    let id = Scanner::add_folder(&state.db, &path).map_err(err)?;
    let folders = Queries::list_folders(&state.db).map_err(err)?;
    Ok(folders.into_iter().find(|f| f.id == id))
}

/// Scans a registered folder. Emits `library://scan-progress` while running.
#[tauri::command]
async fn library_scan_folder(app: AppHandle, state: State<'_, AppState>, folder_id: i64) -> CmdResult<ScanSummary> {
    let cancel = Arc::new(AtomicBool::new(false));
    {
        let mut slot = state.active_scan.lock().map_err(err)?;
        if slot.is_some() {
            return Err("A scan is already running".to_string());
        }
        *slot = Some(Arc::clone(&cancel));
    }

    let db = Arc::clone(&state.db);
    let progress_app = app.clone();
    let opts = ScanOptions {
        cancel: Some(cancel),
        on_progress: Some(Arc::new(move |p| {
            if let Err(error) = progress_app.emit("library://scan-progress", p) {
                log::debug!("Failed to emit scan progress: {error}");
            }
        })),
    };

    let result = tauri::async_runtime::spawn_blocking(move || Scanner::scan_folder(&db, folder_id, &opts)).await;

    if let Ok(mut slot) = state.active_scan.lock() {
        *slot = None;
    }
    let summary = result.map_err(err)?.map_err(err)?;
    if let Err(error) = app.emit("library://scan-finished", &summary) {
        log::warn!("Failed to emit scan completion: {error}");
    }
    Ok(summary)
}

#[tauri::command]
fn library_cancel_scan(state: State<'_, AppState>) -> CmdResult<bool> {
    let slot = state.active_scan.lock().map_err(err)?;
    match slot.as_ref() {
        Some(flag) => {
            flag.store(true, Ordering::Relaxed);
            Ok(true)
        }
        None => Ok(false),
    }
}

// ----------------------------------------------------------------- player

/// Replaces the queue with the given tracks (by id) and starts `start_track_id`.
#[tauri::command]
fn player_play_tracks(state: State<'_, AppState>, track_ids: Vec<i64>, start_track_id: Option<i64>) -> CmdResult<()> {
    if track_ids.len() > 10_000 {
        return Err("Too many tracks requested".to_string());
    }
    let rows = Queries::tracks_by_ids(&state.db, &track_ids).map_err(err)?;
    if rows.is_empty() {
        return Err("None of the requested tracks exist in the library".to_string());
    }
    let (items, start_index) = queue_from_rows(rows, start_track_id);
    state
        .player
        .send(PlayerCommand::LoadQueue { items, start_index })
}

fn queue_item_for_track(state: &AppState, track_id: i64) -> CmdResult<QueueItem> {
    let row = Queries::tracks_by_ids(&state.db, &[track_id])
        .map_err(err)?
        .into_iter()
        .next()
        .ok_or_else(|| format!("Track {track_id} is not available in the library"))?;
    let (mut items, _) = queue_from_rows(vec![row], None);
    Ok(items.remove(0))
}

#[tauri::command]
fn player_add_to_queue(state: State<'_, AppState>, track_id: i64) -> CmdResult<()> {
    let item = queue_item_for_track(&state, track_id)?;
    state.player.send(PlayerCommand::Enqueue(item))
}

#[tauri::command]
fn player_play_next(state: State<'_, AppState>, track_id: i64) -> CmdResult<()> {
    let item = queue_item_for_track(&state, track_id)?;
    state.player.send(PlayerCommand::PlayNext(item))
}

#[tauri::command]
fn player_reorder_queue(
    state: State<'_, AppState>,
    queue_item_ids: Vec<u64>,
    expected_revision: u64,
) -> CmdResult<()> {
    if queue_item_ids.len() > 10_000 {
        return Err("Too many queue items requested".to_string());
    }
    state.player.send(PlayerCommand::ReorderUpcoming {
        item_ids: queue_item_ids,
        expected_revision,
    })
}

#[tauri::command]
fn player_play(state: State<'_, AppState>) -> CmdResult<()> {
    state.player.send(PlayerCommand::Play)
}

#[tauri::command]
fn player_pause(state: State<'_, AppState>) -> CmdResult<()> {
    state.player.send(PlayerCommand::Pause)
}

#[tauri::command]
fn player_toggle(state: State<'_, AppState>) -> CmdResult<()> {
    state.player.send(PlayerCommand::Toggle)
}

#[tauri::command]
fn player_stop(state: State<'_, AppState>) -> CmdResult<()> {
    state.player.send(PlayerCommand::Stop)
}

#[tauri::command]
fn player_next(state: State<'_, AppState>) -> CmdResult<()> {
    state.player.send(PlayerCommand::Next)
}

#[tauri::command]
fn player_previous(state: State<'_, AppState>) -> CmdResult<()> {
    state.player.send(PlayerCommand::Previous)
}

#[tauri::command]
fn player_seek(state: State<'_, AppState>, position_ms: u64) -> CmdResult<()> {
    state.player.send(PlayerCommand::Seek(position_ms))
}

#[tauri::command]
fn player_set_volume(state: State<'_, AppState>, volume: f32) -> CmdResult<()> {
    state.player.send(PlayerCommand::SetVolume(volume))
}

#[tauri::command]
fn player_set_shuffle(state: State<'_, AppState>, enabled: bool) -> CmdResult<()> {
    state.player.send(PlayerCommand::SetShuffle(enabled))
}

#[tauri::command]
fn player_set_repeat(state: State<'_, AppState>, mode: RepeatMode) -> CmdResult<()> {
    state.player.send(PlayerCommand::SetRepeat(mode))
}

#[tauri::command]
fn player_play_item(state: State<'_, AppState>, queue_item_id: u64) -> CmdResult<()> {
    state.player.send(PlayerCommand::PlayItem(queue_item_id))
}

#[tauri::command]
fn player_remove_queue_item(state: State<'_, AppState>, queue_item_id: u64) -> CmdResult<()> {
    state.player.send(PlayerCommand::RemoveQueueItem(queue_item_id))
}

#[tauri::command]
fn player_clear_queue(state: State<'_, AppState>) -> CmdResult<()> {
    state.player.send(PlayerCommand::ClearQueue)
}

#[tauri::command]
fn player_get_state(state: State<'_, AppState>) -> PlayerState {
    state.player.state()
}

// -------------------------------------------------------------------- app

fn startup_database_error_message(path: &std::path::Path, error: &anahata_library::LibraryError) -> String {
    format!(
        "Anāhata could not open or validate the library database.\n\n\
         Database: {}\n\n\
         {error}\n\n\
         The original database file has not been deleted or replaced.",
        path.display()
    )
}

pub fn run() {
    let _ = env_logger::try_init();

    let result = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let data_dir = match app.path().app_data_dir() {
                Ok(path) => path,
                Err(error) => {
                    let message = format!(
                        "Anāhata could not locate a safe application data directory.\n\n\
                         {error}\n\n\
                         No library database was created or modified."
                    );
                    log::error!("{message}");
                    let app_handle = app.handle().clone();
                    app.dialog()
                        .message(message)
                        .title("Anāhata - Startup error")
                        .kind(MessageDialogKind::Error)
                        .show(move |_| app_handle.exit(1));
                    return Err(Box::new(error));
                }
            };
            let db_path = data_dir.join("library.db");
            let db = match Database::open(&db_path) {
                Ok(db) => Arc::new(db),
                Err(error) => {
                    let message = startup_database_error_message(&db_path, &error);
                    log::error!("{message}");
                    let app_handle = app.handle().clone();
                    app.dialog()
                        .message(message)
                        .title("Anāhata - Database error")
                        .kind(MessageDialogKind::Error)
                        .show(move |_| app_handle.exit(1));
                    return Err(Box::new(error));
                }
            };
            let player = PlaybackManager::start(vec![Arc::new(TauriObserver { app: app.handle().clone() })]);
            app.manage(AppState { player, db, active_scan: Mutex::new(None) });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            library_list_tracks,
            library_count_tracks,
            library_search_tracks,
            library_list_albums,
            library_get_artwork,
            library_list_folders,
            library_list_playlists,
            library_list_playlist_tracks,
            library_create_playlist,
            library_rename_playlist,
            library_delete_playlist,
            library_add_track_to_playlist,
            library_remove_track_from_playlist,
            library_add_folder,
            library_scan_folder,
            library_cancel_scan,
            player_play_tracks,
            player_add_to_queue,
            player_play_next,
            player_reorder_queue,
            player_play,
            player_pause,
            player_toggle,
            player_stop,
            player_next,
            player_previous,
            player_seek,
            player_set_volume,
            player_set_shuffle,
            player_set_repeat,
            player_play_item,
            player_remove_queue_item,
            player_clear_queue,
            player_get_state,
        ])
        .run(tauri::generate_context!());

    if let Err(error) = result {
        log::error!("Anāhata exited because of a startup or runtime error: {error}");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn startup_database_error_message_identifies_preservation() {
        let path = std::path::Path::new("/home/user/.local/share/Anahata/library.db");
        let error = anahata_library::LibraryError::DatabaseIntegrity {
            path: path.to_path_buf(),
            detail: "corruption".to_string(),
        };
        let message = startup_database_error_message(path, &error);
        assert!(message.contains("could not open or validate"));
        assert!(message.contains("library.db"));
        assert!(message.contains("has not been deleted or replaced"));
    }

    #[test]
    fn serialized_track_and_queue_state_do_not_expose_file_paths() {
        let track = TrackRow {
            id: 1,
            title: "Song".to_string(),
            artist: "Artist".to_string(),
            album: "Album".to_string(),
            duration_ms: 1000,
            artwork_id: None,
            rel_path: "private/song.flac".to_string(),
            folder_location: "/home/user/Music".to_string(),
        };
        let row_json = serde_json::to_value(&track).unwrap();
        assert!(row_json.get("rel_path").is_none());
        assert!(row_json.get("folder_location").is_none());

        let track_json = serde_json::to_value(TrackView::from(track)).unwrap();
        assert!(track_json.get("rel_path").is_none());
        assert!(track_json.get("folder_location").is_none());

        let queue_item = anahata_player::QueueItem {
            id: 1,
            track_id: 1,
            path: "/home/user/Music/private/song.flac".into(),
            title: "Song".to_string(),
            artist: "Artist".to_string(),
            album: "Album".to_string(),
            artwork_id: None,
        };
        let queue_json = serde_json::to_value(queue_item).unwrap();
        assert!(queue_json.get("path").is_none());
    }
}
