use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use anahata_library::{Database, LibraryError};
use rusqlite::Connection;

fn temp_dir(label: &str) -> PathBuf {
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    let path = std::env::temp_dir().join(format!(
        "anahata_migration_{label}_{}_{}",
        std::process::id(),
        timestamp
    ));
    std::fs::create_dir_all(&path).unwrap();
    path
}

#[test]
fn upgrades_v1_transactionally_with_indexes_and_backup() {
    let dir = temp_dir("upgrade");
    let db_path = dir.join("library.db");
    {
        let conn = Connection::open(&db_path).unwrap();
        conn.execute_batch(anahata_library::db::migrations::SCHEMA_V1)
            .unwrap();
        conn.pragma_update(None, "user_version", 1).unwrap();
        conn.execute(
            "INSERT INTO library_folders (kind, location, display_name, added_at)
             VALUES ('path', '/music', 'Music', 1);",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO tracks (folder_id, rel_path, file_size, mtime_ms, format, title, title_sort, added_at, updated_at)
             VALUES (1, 'old.wav', 10, 20, 'wav', 'Old', 'old', 1, 1);",
            [],
        )
        .unwrap();
    }

    let db = Database::open(&db_path).unwrap();
    db.readers
        .with_connection(|conn| {
            let version: u32 = conn.query_row("PRAGMA user_version;", [], |row| row.get(0))?;
            assert_eq!(version, 3);
            let artwork_scanned: i64 = conn.query_row(
                "SELECT artwork_scanned FROM tracks WHERE rel_path = 'old.wav';",
                [],
                |row| row.get(0),
            )?;
            assert_eq!(artwork_scanned, 0, "pre-existing tracks must be backfilled once");

            for index in ["idx_track_genres_genre", "idx_tracks_duplicate_of"] {
                let exists: bool = conn.query_row(
                    "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type = 'index' AND name = ?1);",
                    [index],
                    |row| row.get(0),
                )?;
                assert!(exists, "missing migration index {index}");
            }
            Ok(())
        })
        .unwrap();

    let backup_path = std::fs::read_dir(&dir)
        .unwrap()
        .filter_map(Result::ok)
        .map(|entry| entry.path())
        .find(|path| {
            path.file_name()
                .and_then(|name| name.to_str())
                .is_some_and(|name| name.starts_with("library.db.pre-migration-"))
        })
        .expect("migration backup should exist");
    let backup = Connection::open(backup_path).unwrap();
    let version: u32 = backup
        .query_row("PRAGMA user_version;", [], |row| row.get(0))
        .unwrap();
    let folders: u32 = backup
        .query_row("SELECT COUNT(*) FROM library_folders;", [], |row| row.get(0))
        .unwrap();
    assert_eq!(version, 1);
    assert_eq!(folders, 1);

    drop(backup);
    drop(db);
    std::fs::remove_dir_all(dir).unwrap();
}

#[test]
fn refuses_newer_schema_without_modifying_it() {
    let dir = temp_dir("newer");
    let db_path = dir.join("library.db");
    let conn = Connection::open(&db_path).unwrap();
    conn.pragma_update(None, "user_version", 99).unwrap();
    drop(conn);

    let error = Database::open(&db_path).err().expect("newer schema must be rejected");
    assert!(matches!(
        error,
        LibraryError::UnsupportedDatabaseVersion {
            found: 99,
            supported: 3
        }
    ));

    let conn = Connection::open(&db_path).unwrap();
    let version: u32 = conn
        .query_row("PRAGMA user_version;", [], |row| row.get(0))
        .unwrap();
    assert_eq!(version, 99);
    drop(conn);
    std::fs::remove_dir_all(dir).unwrap();
}

#[test]
fn reports_corrupt_database_and_preserves_original_file() {
    let dir = temp_dir("corrupt");
    let db_path = dir.join("library.db");
    let contents = b"not a sqlite database";
    std::fs::write(&db_path, contents).unwrap();

    let error = Database::open(&db_path).err().expect("corrupt database must be rejected");
    assert!(matches!(error, LibraryError::DatabaseIntegrity { .. }));
    assert_eq!(std::fs::read(&db_path).unwrap(), contents);
    std::fs::remove_dir_all(dir).unwrap();
}

#[test]
fn migration_failure_preserves_v1_database_and_creates_backup() {
    let dir = temp_dir("migration_failure");
    let db_path = dir.join("library.db");
    {
        let conn = Connection::open(&db_path).unwrap();
        conn.execute_batch(anahata_library::db::migrations::SCHEMA_V1)
            .unwrap();
        conn.pragma_update(None, "user_version", 1).unwrap();
        conn.execute("DROP TABLE tracks;", []).unwrap();
    }

    let error = Database::open(&db_path).err().expect("broken v1 migration must fail");
    assert!(error.to_string().contains("no such table") || error.to_string().contains("tracks"));

    let conn = Connection::open(&db_path).unwrap();
    let version: u32 = conn
        .query_row("PRAGMA user_version;", [], |row| row.get(0))
        .unwrap();
    assert_eq!(version, 1);
    drop(conn);

    let backup_exists = std::fs::read_dir(&dir)
        .unwrap()
        .filter_map(Result::ok)
        .any(|entry| {
            entry
                .file_name()
                .to_str()
                .is_some_and(|name| name.starts_with("library.db.pre-migration-"))
        });
    assert!(backup_exists, "pre-migration backup must be created before DDL");
    std::fs::remove_dir_all(dir).unwrap();
}
