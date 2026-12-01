use std::fs::File;
use std::io::Write;
use std::path::Path;

use anahata_library::{Database, Queries, Scanner};

fn create_dummy_wav<P: AsRef<Path>>(path: P, fill: u8) {
    let mut file = File::create(path).unwrap();
    let num_samples: usize = 4410;
    let sample_rate: u32 = 44100;
    let num_channels: u16 = 2;
    let bits_per_sample: u16 = 16;
    let byte_rate = sample_rate * num_channels as u32 * (bits_per_sample / 8) as u32;
    let block_align = num_channels * (bits_per_sample / 8);
    let subchunk2_size = (num_samples * num_channels as usize * (bits_per_sample / 8) as usize) as u32;
    let chunk_size = 36 + subchunk2_size;

    file.write_all(b"RIFF").unwrap();
    file.write_all(&chunk_size.to_le_bytes()).unwrap();
    file.write_all(b"WAVEfmt ").unwrap();
    file.write_all(&16u32.to_le_bytes()).unwrap();
    file.write_all(&1u16.to_le_bytes()).unwrap();
    file.write_all(&num_channels.to_le_bytes()).unwrap();
    file.write_all(&sample_rate.to_le_bytes()).unwrap();
    file.write_all(&byte_rate.to_le_bytes()).unwrap();
    file.write_all(&block_align.to_le_bytes()).unwrap();
    file.write_all(&bits_per_sample.to_le_bytes()).unwrap();
    file.write_all(b"data").unwrap();
    file.write_all(&subchunk2_size.to_le_bytes()).unwrap();

    // Different fill per file: identical files would (correctly) be treated as duplicates.
    let silence = vec![fill; subchunk2_size as usize];
    file.write_all(&silence).unwrap();
}

#[test]
fn test_database_migrations_and_scanner() {
    let temp_dir = std::env::temp_dir().join(format!("anahata_test_{}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
    std::fs::create_dir_all(&temp_dir).unwrap();

    let db_path = temp_dir.join("library.db");
    let music_dir = temp_dir.join("music");
    std::fs::create_dir_all(&music_dir).unwrap();

    let track1 = music_dir.join("song1.wav");
    let track2 = music_dir.join("song2.wav");
    create_dummy_wav(&track1, 0);
    create_dummy_wav(&track2, 1);

    let db = Database::open(&db_path).expect("Failed to open DB");

    // Scan directory
    let summary = Scanner::scan_directory(&db, &music_dir).expect("Scan failed");
    assert_eq!(summary.files_seen, 2);
    assert_eq!(summary.added, 2);

    // List tracks
    let tracks = Queries::list_tracks(&db, 10, 0).expect("Failed to list tracks");
    assert_eq!(tracks.len(), 2);

    // FTS search
    let search_results = Queries::search_tracks(&db, "song1", 10).expect("FTS search failed");
    assert_eq!(search_results.len(), 1);
    assert_eq!(search_results[0].title, "song1");

    let _ = std::fs::remove_dir_all(temp_dir);
}

#[test]
fn playlists_persist_and_keep_ordered_track_ids() {
    let temp_dir = std::env::temp_dir().join(format!(
        "anahata_playlist_test_{}",
        std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()
    ));
    std::fs::create_dir_all(&temp_dir).unwrap();
    let db_path = temp_dir.join("library.db");
    let db = Database::open(&db_path).unwrap();
    db.writer.execute(|conn| {
        conn.execute(
            "INSERT INTO library_folders (kind, location, display_name, added_at) VALUES ('path', '/music', 'Music', 1);",
            [],
        )?;
        for (id, title) in [(7, "Seven"), (19, "Nineteen")] {
            conn.execute(
                "INSERT INTO tracks (id, folder_id, rel_path, file_size, mtime_ms, format, title, title_sort, added_at, updated_at)
                 VALUES (?1, 1, ?2, 1, 1, 'flac', ?3, ?3, 1, 1);",
                rusqlite::params![id, format!("{title}.flac"), title],
            )?;
        }
        Ok(())
    }).unwrap();

    let playlist_id = Queries::create_playlist(&db, "  Road songs  ").unwrap();
    Queries::add_track_to_playlist(&db, playlist_id, 19).unwrap();
    Queries::add_track_to_playlist(&db, playlist_id, 7).unwrap();
    Queries::add_track_to_playlist(&db, playlist_id, 19).unwrap();
    let playlists = Queries::list_playlists(&db).unwrap();
    assert_eq!(playlists[0].name, "Road songs");
    assert_eq!(playlists[0].track_count, 2);
    assert_eq!(
        Queries::list_playlist_tracks(&db, playlist_id).unwrap().iter().map(|track| track.id).collect::<Vec<_>>(),
        vec![19, 7]
    );

    Queries::remove_track_from_playlist(&db, playlist_id, 19).unwrap();
    Queries::rename_playlist(&db, playlist_id, "Road trip").unwrap();
    drop(db);

    let db = Database::open(&db_path).unwrap();
    let playlists = Queries::list_playlists(&db).unwrap();
    assert_eq!(playlists[0].name, "Road trip");
    assert_eq!(playlists[0].track_count, 1);
    assert_eq!(Queries::list_playlist_tracks(&db, playlist_id).unwrap()[0].id, 7);

    Queries::delete_playlist(&db, playlist_id).unwrap();
    assert!(Queries::list_playlists(&db).unwrap().is_empty());
    assert!(Queries::list_playlist_tracks(&db, playlist_id).unwrap().is_empty());
    drop(db);
    std::fs::remove_dir_all(temp_dir).unwrap();
}
