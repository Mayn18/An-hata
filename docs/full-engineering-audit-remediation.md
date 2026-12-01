# Full Engineering Audit Remediation Status

Status reflects the current uncommitted worktree and the findings in
[full-engineering-audit.md](./full-engineering-audit.md). AUD-001 / TEST-001
work was present before this continuation and has been preserved.

## Finding checklist

| Finding | Status | Outcome / remaining work |
| --- | --- | --- |
| ARCH-001 | Partially fixed | `PlaybackManager::send` now returns channel-closure errors to Tauri callers, and commands surface them to the UI. A successful response still means “enqueued,” not “executed”; command acknowledgements and a durable startup-health state remain open. |
| ARCH-002 | Deferred | Source-owned, paged queues change the IPC and playback contract. Decide queue-source semantics before implementing; FE-002 remains blocked on this decision. |
| ARCH-003 | Partially fixed | Scan refreshes now preserve search; the incomplete Albums view is hidden. A shared library revision/invalidation event is not implemented. |
| ARCH-004 | Deferred | Broad documentation/code reconciliation is not required for the fixes completed so far; audit each design document against implemented behavior in a dedicated documentation pass. |
| ARCH-005 | Deferred | No generated IPC contract or command-list consistency test was added. |
| AUD-001 | Fixed | Zero-frame packets clear and return without constructing/slicing a zero-sized sample buffer; capacity is checked in samples (`frames × channels`). Stereo Vorbis fixture decode/ordering and empty-packet tests pass. |
| AUD-002 | Deferred | Runtime device-loss/default-device recovery is a larger lifecycle change and needs real hardware testing. |
| AUD-003 | Partially fixed | Missing output is retained as an explicit error; `play_file` returns it without creating a voice, and the player error is shown in the UI. Retrying device initialization on a later Play command is not implemented. |
| AUD-004 | Needs investigation | Mono/surround output negotiation cannot be confirmed without suitable devices. |
| AUD-005 | Deferred | Output-runner saturation and device-failure lifecycle need to be designed and tested together with AUD-002. |
| AUD-006 | Fixed | Accurate seek now discards decoded frames preceding Symphonia’s required timestamp. A real FLAC fixture checks post-seek frame count. |
| AUD-007 | Fixed | Voice start time is clamped to the last source frame rather than exact EOF; the FLAC end-position regression passes. |
| AUD-008 | Fixed | Paused playback no longer consumes one-shot finish events; resume handles a pending finish/failure. Covered by a fake-backend regression. |
| AUD-009 | Deferred | Moving open/probe/seek work off the manager thread requires asynchronous voice-start state and queue failure policy changes. |
| AUD-010 | Deferred | No gapless/crossfade product work is in scope; define a current/next-voice contract before either feature is started. |
| AUD-011 | Deferred | Fade-out/priming changes are audio-quality work, not required for current playback correctness. |
| AUD-012 | Deferred | Idle polling/power impact has not been measured; no speculative scheduling change made. |
| AUD-013 | Fixed | Empty decoded packets clear the stereo output, preventing stale samples from being returned; covered by the zero-frame unit test. |
| AUD-014 | Deferred | Anti-alias resampling and bounded corrupt-packet recovery need separate quality/compatibility work. |
| PLY-001 | Fixed | Shuffle load keeps the requested starting item first; queue regression added. |
| PLY-002 | Fixed | Next after an ended queue begins at the first track; queue regression added. |
| PLY-003 | Fixed | Repeat All now wraps while skipping unplayable tracks; manager regression added. |
| FE-001 | Fixed | Rescan cancellation is local to the current run; store regression covers a subsequent rescan. |
| FE-002 | Deferred | Full-library browsing/playback depends on the source-owned queue and paging decision in ARCH-002. |
| FE-003 | Fixed | Scan refresh respects the active query and stale search responses cannot overwrite newer results; store tests added. |
| FE-004 | Fixed | Scrubber changes are local during drag and commit once on pointer/recognized keyboard release. Tests cover a single seek and ignore unrelated key releases. |
| FE-005 | Fixed | Seeking is disabled without a known duration; a DOM regression checks the disabled state. |
| FE-006 | Fixed | App components subscribe to specific Zustand selectors rather than the whole store. |
| FE-007 | Partially fixed | Folder removal is not implemented: deletion/confirmation semantics need a data-safety decision. Albums remain out of the main navigation, while Playlists now provide create, rename, delete, open, add, remove, and playback views. Playlist-track reordering remains open. |
| FE-008 | Partially fixed | Player, search, scan, navigation, track, and slider controls have accessible names/state and visible focus styling. Keyboard shortcuts and real assistive-technology testing remain open. |
| FE-009 | Fixed | The false “Lossless & Gapless” claim was removed. |
| FE-010 | Deferred | Persisting volume/shuffle/repeat requires defining settings migration/default and startup semantics; no persistence behavior was guessed. |
| IPC-001 | Deferred | Moving all database commands to blocking workers is a cross-command execution change; no partial conversion was made. |
| IPC-002 | Deferred | The blocking folder-picker flow needs an async dialog/lifecycle decision. |
| IPC-003 | Partially fixed | `PlayerState` snapshots now refresh on ticks, including current position; the test now reads the actual shared snapshot. The initialization race and unused events remain. |
| DB-001 | Fixed | Migration v2 adds `track_genres(genre_id, track_id)`; covered by transactional migration tests. |
| DB-002 | Fixed | Migration v2 adds a partial `tracks(duplicate_of)` index; covered by migration tests. |
| DB-003 | Fixed | Duplicate rows are reconciled when an original’s fingerprint changes or it disappears; scanner regressions added. |
| DB-004 | Partially fixed | Startup performs integrity/schema checks, backs up before upgrading, refuses newer schemas, preserves corrupt databases, and reports initialization errors without replacing them. The remaining work is a richer user-facing recovery UI and recovery actions; safe startup error propagation is implemented. |
| DB-005 | Fixed | Unreadable records are retried, and deleted unreadable files can become missing; scanner regressions added. |
| DB-006 | Fixed | A previously populated but now empty root is treated as unavailable instead of marking all tracks missing; regression added. |
| DB-007 | Fixed | Metadata format detection uses file contents rather than only the extension; scanner regression added. |
| DB-008 | Partially fixed | Walk cancellation is checked and writer panics are isolated; scanner tests cover both. Per-file parser panic isolation, progress cadence, interrupted scan cleanup, and history retention remain. |
| DB-009 | Deferred | Symlink/hidden-file policy and scan throughput need separate product/performance validation. |
| DB-010 | Deferred | Unused schema, unknown-album representation, and FTS cascade cleanup remain; no schema/data cleanup was attempted. |
| REL-001 | Partially fixed | Closed playback channels and backend control failures are reported; dropped Tauri scan-event emissions are logged. Typed error codes, durable file logging, and all error paths are not complete. |
| SEC-001 | Partially fixed | Patched `cookie`, `url`, and the `rusqlite`/`libsqlite3-sys` path; `cargo audit` now reports no vulnerable crates. Four warnings remain: unmaintained `chrono`, `paste`, and `proc-macro-error`, plus unsound `glib`. |
| SEC-002 | Fixed | Track list and queue serialization omit filesystem paths; a Tauri serialization regression verifies both payloads. |
| SEC-003 | Deferred | Tag/search size limits and request-size limits were not introduced; define compatible limits and rejection behavior first. |
| TEST-001 | Fixed | Real stereo Vorbis decoding, zero-frame/capacity cases, and an asserted left/right ordering check use actual fixture coverage; FLAC seek/end regressions remain covered. |
| TEST-002 | Partially fixed | Vitest, player-manager, migration/recovery, and serialization tests were added. Output-device hardware tests and broader temporary-file cleanup remain. |
| INF-001 | Deferred | CI/toolchain/permissions/locked-build changes were not part of a remediation batch. Repository-wide formatting currently fails on pre-existing drift. |
| INF-002 | Deferred | Release signing, platform builds, and single-instance behavior require release/product decisions and platform validation. |
| MNT-001 | Partially fixed | Vite/Vitest were updated/added for the frontend test suite and `npm audit` is clean. Unused dependencies, dead code, and other dependency upgrades remain. |

## Changes and tests by batch

- Audio: [engine.rs](../crates/anahata-audio/src/engine.rs),
  [source.rs](../crates/anahata-audio/src/source.rs),
  [voice.rs](../crates/anahata-audio/src/voice.rs),
  [decode_tests.rs](../crates/anahata-audio/tests/decode_tests.rs), and
  [fixtures](../crates/anahata-audio/tests/fixtures/). Tests cover stereo
  Vorbis, zero-frame packets, sample capacity, FLAC seek accuracy, EOF seek,
  and missing output.
- Playback: [queue.rs](../crates/anahata-player/src/queue.rs),
  [manager.rs](../crates/anahata-player/src/manager.rs),
  [queue_tests.rs](../crates/anahata-player/tests/queue_tests.rs), and
  [manager_tests.rs](../crates/anahata-player/tests/manager_tests.rs). Tests
  cover shuffle start, navigation, repeat wrapping, paused finish events,
  stopped-manager sends, control errors, and live snapshots.
- Library/database: migration, scanner, metadata, connection, and recovery
  tests are in `crates/anahata-library/tests/`. `rusqlite` was updated to
  0.41.1, the earliest reviewed release using patched `libsqlite3-sys` 0.39;
  default features were disabled while retaining the existing bundled SQLite
  and statement-cache features. This dependency requires Rust 1.89 or newer.
- Frontend/Tauri: [playerStore.test.ts](../src/stores/playerStore.test.ts)
  covers scan/search races, scrubber behavior, playback errors, unknown
  duration, and hidden dead-end views. Tauri serialization tests ensure paths
  are not sent to the webview.

## Validation

- `cargo test --workspace` — passed after the rusqlite upgrade and these
  scanner/startup/fixture fixes.
- `cargo check --workspace` — passed.
- `cargo audit` — passed with no vulnerable crates; four warnings remain as
  listed under SEC-001.
- `npm test` — passed (7 tests).
- `npm run build` — passed (TypeScript check and Vite production build).
- `npm audit --audit-level=moderate` — passed (0 vulnerabilities).
- `cargo clippy --all-targets --all-features -- -D warnings` — failed on four
  existing `chunks_exact_to_as_chunks` lints in unchanged `channels.rs` and
  `mixer.rs`. The same command with
  `-A clippy::chunks-exact-to-as-chunks` passed.
- `cargo fmt --check` — failed due widespread formatting drift across Rust
  sources, tests, and examples, including edited files. No broad formatting
  pass was applied to avoid unrelated churn.
- `git diff --check` — passed.
