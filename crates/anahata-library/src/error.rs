use std::path::PathBuf;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum LibraryError {
    #[error("Database error: {0}")]
    Database(#[from] rusqlite::Error),

    #[error("Database integrity check failed for {path}: {detail}")]
    DatabaseIntegrity { path: PathBuf, detail: String },

    #[error("Database schema version {found} is newer than the supported version {supported}")]
    UnsupportedDatabaseVersion { found: u32, supported: u32 },

    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),

    #[error("Metadata parse error: {0}")]
    Metadata(String),

    #[error("File unavailable: {0}")]
    FileUnavailable(PathBuf),

    #[error("Internal library error: {0}")]
    Internal(String),
}

pub type LibraryResult<T> = Result<T, LibraryError>;
