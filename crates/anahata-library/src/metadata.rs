use std::path::Path;
use lofty::file::{AudioFile, TaggedFileExt};
use lofty::picture::{MimeType, PictureType};
use lofty::probe::Probe;
use lofty::tag::Accessor;

use crate::error::{LibraryError, LibraryResult};

#[derive(Debug, Clone, Default)]
pub struct TrackMetadata {
    pub title: String,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub album_artist: Option<String>,
    pub genre: Option<String>,
    pub track_no: Option<u32>,
    pub track_total: Option<u32>,
    pub disc_no: Option<u32>,
    pub disc_total: Option<u32>,
    pub year: Option<u32>,
    pub duration_ms: u64,
    pub bitrate: Option<u32>,
    pub sample_rate: Option<u32>,
    pub channels: Option<u8>,
    pub format: String,
    pub codec: Option<String>,
    pub artwork: Option<EmbeddedArtwork>,
}

#[derive(Debug, Clone)]
pub struct EmbeddedArtwork {
    pub mime_type: String,
    pub data: Vec<u8>,
}

pub fn extract_metadata<P: AsRef<Path>>(path: P) -> LibraryResult<TrackMetadata> {
    let path_ref = path.as_ref();
    let tagged_file = Probe::open(path_ref)
        .map_err(|e| LibraryError::Metadata(format!("Probe open error: {e}")))?
        .guess_file_type()
        .map_err(|e| LibraryError::Metadata(format!("File type detection error: {e}")))?
        .read()
        .map_err(|e| LibraryError::Metadata(format!("Tag read error: {e}")))?;

    let properties = tagged_file.properties();
    let duration_ms = properties.duration().as_millis() as u64;
    let bitrate = properties.audio_bitrate();
    let sample_rate = properties.sample_rate();
    let channels = properties.channels();

    // Detected container/codec family (e.g. "mpeg", "flac", "opus"), independent of the file extension.
    let codec = Some(format!("{:?}", tagged_file.file_type()).to_lowercase());

    let format = path_ref
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("unknown")
        .to_lowercase();

    let tag = tagged_file.primary_tag().or_else(|| tagged_file.first_tag());
    let artwork = tag.and_then(extract_embedded_artwork);

    let default_title = path_ref
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("Unknown Title")
        .to_string();

    let (title, artist, album, album_artist, genre, track_no, track_total, disc_no, disc_total, year) =
        if let Some(t) = tag {
            (
                t.title().map(|s| s.to_string()).unwrap_or(default_title),
                t.artist().map(|s| s.to_string()),
                t.album().map(|s| s.to_string()),
                t.get_string(&lofty::tag::ItemKey::AlbumArtist).map(|s| s.to_string()),
                t.genre().map(|s| s.to_string()),
                t.track(),
                t.track_total(),
                t.disk(),
                t.disk_total(),
                t.year(),
            )
        } else {
            (default_title, None, None, None, None, None, None, None, None, None)
        };

    Ok(TrackMetadata {
        title,
        artist,
        album,
        album_artist,
        genre,
        track_no,
        track_total,
        disc_no,
        disc_total,
        year,
        duration_ms,
        bitrate,
        sample_rate,
        channels,
        format,
        codec,
        artwork,
    })
}

pub const MAX_ARTWORK_BYTES: usize = 4 * 1024 * 1024;

fn extract_embedded_artwork(tag: &lofty::tag::Tag) -> Option<EmbeddedArtwork> {
    let pictures = tag.pictures();
    let picture = pictures
        .iter()
        .find(|picture| picture.pic_type() == PictureType::CoverFront)
        .or_else(|| pictures.first())?;
    let data = picture.data();
    if data.is_empty() || data.len() > MAX_ARTWORK_BYTES {
        return None;
    }

    let mime_type = match picture.mime_type()? {
        MimeType::Jpeg => "image/jpeg",
        MimeType::Png => "image/png",
        MimeType::Gif => "image/gif",
        MimeType::Bmp => "image/bmp",
        MimeType::Tiff => "image/tiff",
        MimeType::Unknown(_) => return None,
        _ => return None,
    };

    Some(EmbeddedArtwork {
        mime_type: mime_type.to_string(),
        data: data.to_vec(),
    })
}

/// Codecs the playback engine (Symphonia 0.5.x) has no decoder for. Files in these
/// codecs are not indexed, so the library never lists tracks that cannot be played.
pub fn is_unsupported_codec(meta: &TrackMetadata) -> bool {
    matches!(meta.codec.as_deref(), Some("opus"))
}
