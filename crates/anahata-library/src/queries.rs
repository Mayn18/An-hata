use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};

use crate::db::connection::Database;
use crate::error::LibraryResult;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrackRow {
    pub id: i64,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub duration_ms: u64,
    pub artwork_id: Option<i64>,
    pub album_artwork_id: Option<i64>,
    #[serde(skip)]
    pub rel_path: String,
    #[serde(skip)]
    pub folder_location: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AlbumRow {
    pub id: i64,
    pub title: String,
    pub artist: String,
    pub track_count: u32,
    pub year: Option<u32>,
    pub artwork_id: Option<i64>,
}

#[derive(Debug, Clone)]
pub struct ArtworkRow {
    pub file_name: String,
    pub mime_type: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlaylistRow {
    pub id: i64,
    pub name: String,
    pub track_count: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FolderRow {
    pub id: i64,
    pub location: String,
    pub display_name: String,
    pub availability: String,
    pub last_scan_at: Option<i64>,
    pub track_count: u64,
}

pub struct Queries;

fn map_track_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<TrackRow> {
    Ok(TrackRow {
        id: row.get(0)?,
        title: row.get(1)?,
        artist: row.get(2)?,
        album: row.get(3)?,
        duration_ms: row.get::<_, Option<i64>>(4)?.unwrap_or(0).max(0) as u64,
        rel_path: row.get(5)?,
        folder_location: row.get(6)?,
        artwork_id: row.get(7)?,
        album_artwork_id: row.get(8)?,
    })
}

impl Queries {
    pub fn list_playlists(db: &Database) -> LibraryResult<Vec<PlaylistRow>> {
        db.readers.with_connection(|conn| {
            let mut statement = conn.prepare_cached(
                "SELECT p.id, p.name, COUNT(t.id)
                 FROM playlists p
                 LEFT JOIN playlist_tracks pt ON pt.playlist_id = p.id
                 LEFT JOIN tracks t ON t.id = pt.track_id AND t.is_visible = 1
                 GROUP BY p.id
                 ORDER BY p.created_at ASC, p.id ASC;",
            )?;
            let rows = statement.query_map([], |row| {
                Ok(PlaylistRow {
                    id: row.get(0)?,
                    name: row.get(1)?,
                    track_count: row.get::<_, i64>(2)?.max(0) as u64,
                })
            })?;
            Ok(rows.collect::<Result<Vec<_>, _>>()?)
        })
    }

    pub fn list_playlist_tracks(db: &Database, playlist_id: i64) -> LibraryResult<Vec<TrackRow>> {
        db.readers.with_connection(|conn| {
            let mut statement = conn.prepare_cached(
                "SELECT t.id, t.title, COALESCE(t.artist_display, 'Unknown Artist'),
                        COALESCE(al.title, 'Unknown Album'), t.duration_ms, t.rel_path, f.location,
                        COALESCE(t.artwork_id, al.artwork_id), al.artwork_id
                 FROM playlist_tracks pt
                 JOIN tracks t ON t.id = pt.track_id AND t.is_visible = 1
                 JOIN library_folders f ON t.folder_id = f.id
                 LEFT JOIN albums al ON al.id = t.album_id
                 WHERE pt.playlist_id = ?1
                 ORDER BY pt.position ASC, pt.id ASC;",
            )?;
            let rows = statement.query_map([playlist_id], map_track_row)?;
            Ok(rows.collect::<Result<Vec<_>, _>>()?)
        })
    }

    pub fn create_playlist(db: &Database, name: &str) -> LibraryResult<i64> {
        let name = validated_playlist_name(name)?;
        let playlist_id = Arc::new(Mutex::new(None));
        let result_id = Arc::clone(&playlist_id);
        db.writer.execute(move |conn| {
            let now = current_timestamp();
            conn.execute(
                "INSERT INTO playlists (name, created_at, updated_at) VALUES (?1, ?2, ?2);",
                params![name, now],
            )?;
            *result_id.lock().map_err(|_| {
                crate::error::LibraryError::Internal("Playlist result lock was poisoned".into())
            })? = Some(conn.last_insert_rowid());
            Ok(())
        })?;
        let result = playlist_id
            .lock()
            .map_err(|_| {
                crate::error::LibraryError::Internal("Playlist result lock was poisoned".into())
            })?
            .ok_or_else(|| crate::error::LibraryError::Internal("Playlist was not created".into()));
        result
    }

    pub fn rename_playlist(db: &Database, playlist_id: i64, name: &str) -> LibraryResult<()> {
        let name = validated_playlist_name(name)?;
        db.writer.execute(move |conn| {
            let changed = conn.execute(
                "UPDATE playlists SET name = ?1, updated_at = ?2 WHERE id = ?3;",
                params![name, current_timestamp(), playlist_id],
            )?;
            if changed == 0 {
                return Err(crate::error::LibraryError::Internal(
                    "Playlist was not found".into(),
                ));
            }
            Ok(())
        })
    }

    pub fn delete_playlist(db: &Database, playlist_id: i64) -> LibraryResult<()> {
        db.writer.execute(move |conn| {
            let changed = conn.execute("DELETE FROM playlists WHERE id = ?1;", [playlist_id])?;
            if changed == 0 {
                return Err(crate::error::LibraryError::Internal(
                    "Playlist was not found".into(),
                ));
            }
            Ok(())
        })
    }

    pub fn add_track_to_playlist(
        db: &Database,
        playlist_id: i64,
        track_id: i64,
    ) -> LibraryResult<()> {
        db.writer.execute(move |conn| {
            let transaction = conn.transaction()?;
            let playlist_exists: bool = transaction.query_row(
                "SELECT EXISTS(SELECT 1 FROM playlists WHERE id = ?1);",
                [playlist_id],
                |row| row.get(0),
            )?;
            if !playlist_exists {
                return Err(crate::error::LibraryError::Internal("Playlist was not found".into()));
            }
            let track_exists: bool = transaction.query_row(
                "SELECT EXISTS(SELECT 1 FROM tracks WHERE id = ?1 AND is_visible = 1);",
                [track_id],
                |row| row.get(0),
            )?;
            if !track_exists {
                return Err(crate::error::LibraryError::Internal("Track is not available in the library".into()));
            }
            let already_added: bool = transaction.query_row(
                "SELECT EXISTS(SELECT 1 FROM playlist_tracks WHERE playlist_id = ?1 AND track_id = ?2);",
                params![playlist_id, track_id],
                |row| row.get(0),
            )?;
            if !already_added {
                let position: i64 = transaction.query_row(
                    "SELECT COALESCE(MAX(position), -1) + 1 FROM playlist_tracks WHERE playlist_id = ?1;",
                    [playlist_id],
                    |row| row.get(0),
                )?;
                transaction.execute(
                    "INSERT INTO playlist_tracks (playlist_id, track_id, position, added_at) VALUES (?1, ?2, ?3, ?4);",
                    params![playlist_id, track_id, position, current_timestamp()],
                )?;
                transaction.execute("UPDATE playlists SET updated_at = ?1 WHERE id = ?2;", params![current_timestamp(), playlist_id])?;
            }
            transaction.commit()?;
            Ok(())
        })
    }

    pub fn remove_track_from_playlist(
        db: &Database,
        playlist_id: i64,
        track_id: i64,
    ) -> LibraryResult<()> {
        db.writer.execute(move |conn| {
            let transaction = conn.transaction()?;
            transaction.execute(
                "DELETE FROM playlist_tracks WHERE playlist_id = ?1 AND track_id = ?2;",
                params![playlist_id, track_id],
            )?;
            transaction.execute(
                "UPDATE playlists SET updated_at = ?1 WHERE id = ?2;",
                params![current_timestamp(), playlist_id],
            )?;
            transaction.commit()?;
            Ok(())
        })
    }

    pub fn list_tracks(db: &Database, limit: usize, offset: usize) -> LibraryResult<Vec<TrackRow>> {
        db.readers.with_connection(|conn| {
            let mut stmt = conn.prepare_cached(
                "SELECT t.id, t.title, COALESCE(t.artist_display, 'Unknown Artist'),
                        COALESCE(al.title, 'Unknown Album'), t.duration_ms, t.rel_path, f.location,
                        COALESCE(t.artwork_id, al.artwork_id), al.artwork_id
                 FROM tracks t
                 JOIN library_folders f ON t.folder_id = f.id
                 LEFT JOIN albums al ON t.album_id = al.id
                 WHERE t.is_visible = 1
                 ORDER BY t.title_sort ASC, t.id ASC
                 LIMIT ?1 OFFSET ?2;",
            )?;

            let rows = stmt.query_map(params![limit as i64, offset as i64], |row| {
                Ok(TrackRow {
                    id: row.get(0)?,
                    title: row.get(1)?,
                    artist: row.get(2)?,
                    album: row.get(3)?,
                    duration_ms: row.get::<_, i64>(4).unwrap_or(0).max(0) as u64,
                    rel_path: row.get(5)?,
                    folder_location: row.get(6)?,
                    artwork_id: row.get(7)?,
                    album_artwork_id: row.get(8)?,
                })
            })?;

            let mut result = Vec::new();
            for r in rows {
                result.push(r?);
            }
            Ok(result)
        })
    }

    pub fn list_albums(db: &Database, limit: usize, offset: usize) -> LibraryResult<Vec<AlbumRow>> {
        db.readers.with_connection(|conn| {
            let mut stmt = conn.prepare_cached(
                "SELECT al.id, al.title, COALESCE(ar.name, 'Unknown Artist'),
                        al.track_count, al.year,
                        COALESCE(al.artwork_id, (SELECT t.artwork_id FROM tracks t
                          WHERE t.album_id = al.id
                            AND t.status = 'ok'
                            AND t.is_visible = 1
                            AND t.artwork_id IS NOT NULL
                          ORDER BY
                            CASE WHEN t.disc_no IS NULL THEN 1 ELSE 0 END,
                            t.disc_no,
                            CASE WHEN t.track_no IS NULL THEN 1 ELSE 0 END,
                            t.track_no,
                            t.id
                          LIMIT 1))
                 FROM albums al
                 LEFT JOIN artists ar ON al.album_artist_id = ar.id
                 WHERE al.track_count > 0
                 ORDER BY al.sort_key ASC, al.id ASC
                 LIMIT ?1 OFFSET ?2;",
            )?;

            let rows = stmt.query_map(params![limit as i64, offset as i64], |row| {
                Ok(AlbumRow {
                    id: row.get(0)?,
                    title: row.get(1)?,
                    artist: row.get(2)?,
                    track_count: row.get(3)?,
                    year: row.get(4)?,
                    artwork_id: row.get(5)?,
                })
            })?;

            let mut result = Vec::new();
            for r in rows {
                result.push(r?);
            }
            Ok(result)
        })
    }

    pub fn search_tracks(
        db: &Database,
        search_text: &str,
        limit: usize,
    ) -> LibraryResult<Vec<TrackRow>> {
        let tokens: Vec<String> = search_text
            .split_whitespace()
            .map(|tok| format!("\"{}\"*", tok.replace('"', "")))
            .collect();

        if tokens.is_empty() {
            return Ok(Vec::new());
        }

        let fts_query = tokens.join(" ");

        db.readers.with_connection(|conn| {
            let mut stmt = conn.prepare_cached(
                "SELECT t.id, t.title, COALESCE(t.artist_display, 'Unknown Artist'),
                        COALESCE(al.title, 'Unknown Album'), t.duration_ms, t.rel_path, f.location,
                        COALESCE(t.artwork_id, al.artwork_id), al.artwork_id
                 FROM fts_tracks fts
                 JOIN tracks t ON fts.rowid = t.id
                 JOIN library_folders f ON t.folder_id = f.id
                 LEFT JOIN albums al ON t.album_id = al.id
                 WHERE fts_tracks MATCH ?1 AND t.is_visible = 1
                 ORDER BY bm25(fts_tracks)
                 LIMIT ?2;",
            )?;

            let rows = stmt.query_map(params![fts_query, limit as i64], |row| {
                Ok(TrackRow {
                    id: row.get(0)?,
                    title: row.get(1)?,
                    artist: row.get(2)?,
                    album: row.get(3)?,
                    duration_ms: row.get::<_, i64>(4).unwrap_or(0).max(0) as u64,
                    rel_path: row.get(5)?,
                    folder_location: row.get(6)?,
                    artwork_id: row.get(7)?,
                    album_artwork_id: row.get(8)?,
                })
            })?;

            let mut result = Vec::new();
            for r in rows {
                result.push(r?);
            }
            Ok(result)
        })
    }

    pub fn count_tracks(db: &Database) -> LibraryResult<u64> {
        db.readers.with_connection(|conn| {
            Ok(conn
                .query_row(
                    "SELECT COUNT(*) FROM tracks WHERE is_visible = 1;",
                    [],
                    |r| r.get::<_, i64>(0),
                )?
                .max(0) as u64)
        })
    }

    pub fn artwork_by_id(db: &Database, artwork_id: i64) -> LibraryResult<Option<ArtworkRow>> {
        db.readers.with_connection(|conn| {
            Ok(conn
                .query_row(
                    "SELECT file_name, mime_type FROM artwork WHERE id = ?1;",
                    [artwork_id],
                    |row| {
                        Ok(ArtworkRow {
                            file_name: row.get(0)?,
                            mime_type: row.get(1)?,
                        })
                    },
                )
                .optional()?)
        })
    }

    pub fn list_folders(db: &Database) -> LibraryResult<Vec<FolderRow>> {
        db.readers.with_connection(|conn| {
            let mut stmt = conn.prepare_cached(
                "SELECT f.id, f.location, f.display_name, f.availability, f.last_scan_at,
                        (SELECT COUNT(*) FROM tracks t WHERE t.folder_id = f.id AND t.is_visible = 1)
                 FROM library_folders f WHERE f.is_enabled = 1 ORDER BY f.display_name ASC, f.id ASC;",
            )?;
            let rows = stmt.query_map([], |r| {
                Ok(FolderRow {
                    id: r.get(0)?,
                    location: r.get(1)?,
                    display_name: r.get(2)?,
                    availability: r.get(3)?,
                    last_scan_at: r.get(4)?,
                    track_count: r.get::<_, i64>(5)?.max(0) as u64,
                })
            })?;
            Ok(rows.collect::<Result<Vec<_>, _>>()?)
        })
    }

    /// Fetches tracks by id, in the order requested. Unknown or hidden ids are skipped.
    /// The UI refers to tracks by id only; paths are resolved here, never taken from the frontend.
    pub fn tracks_by_ids(db: &Database, ids: &[i64]) -> LibraryResult<Vec<TrackRow>> {
        db.readers.with_connection(|conn| {
            let mut stmt = conn.prepare_cached(
                "SELECT t.id, t.title, COALESCE(t.artist_display, 'Unknown Artist'),
                        COALESCE(al.title, 'Unknown Album'), t.duration_ms, t.rel_path, f.location,
                        COALESCE(t.artwork_id, al.artwork_id), al.artwork_id
                 FROM tracks t
                 JOIN library_folders f ON t.folder_id = f.id
                 LEFT JOIN albums al ON t.album_id = al.id
                 WHERE t.id = ?1 AND t.is_visible = 1;",
            )?;
            let mut out = Vec::with_capacity(ids.len());
            for id in ids {
                if let Some(row) = stmt.query_row(params![id], map_track_row).optional()? {
                    out.push(row);
                }
            }
            Ok(out)
        })
    }
}

fn validated_playlist_name(name: &str) -> LibraryResult<String> {
    let name = name.trim();
    if name.is_empty() {
        return Err(crate::error::LibraryError::Internal(
            "Playlist name cannot be empty".into(),
        ));
    }
    if name.chars().count() > 80 {
        return Err(crate::error::LibraryError::Internal(
            "Playlist name cannot exceed 80 characters".into(),
        ));
    }
    Ok(name.to_string())
}

fn current_timestamp() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs() as i64
}
