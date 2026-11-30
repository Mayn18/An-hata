# An-hata: Full Repository Engineering Audit

- **Audited revision:** `main` @ `f805e6a` (fresh shallow clone, clean tree)
- **Date:** 2026-11-29
- **Scope:** all Rust crates, Tauri shell, React frontend, schema, tests, CI, configuration, design documents
- **Mode:** audit only. No source, configuration or dependency changes.

**Findings:** 54 (13 High, 25 Medium, 16 Low; no Critical). By primary confidence: 49 Confirmed, 3 Strong evidence, 2 Suspected. Some findings include a secondary part with lower confidence, marked in the finding.



Confidence labels: **Confirmed** = reproduced here, or follows directly from the code with no unverified assumption. **Strong evidence** = the code clearly allows it, but the trigger (usually hardware or timing) was not reproduced end to end. **Suspected** = plausible, needs a check.



Paths are abbreviated: `audio/` = `crates/anahata-audio/src/`, `player/` = `crates/anahata-player/src/`, `library/` = `crates/anahata-library/src/`.

---

## 1. Executive summary

The foundations are better than the product built on them. The crate split is sound, the real-time audio callback is disciplined, SQL is parameterised and the webview has a narrow permission set. Clippy (`-D warnings`), all 67 Rust tests, the TypeScript build and a Linux `.deb` build pass.



Those green checks hide serious defects:

1. **Stereo OGG Vorbis does not play at all.** The decoder wrapper panics on the first packet, and a second panic sits behind the first (AUD-001).
2. **There is no handling of the output device after startup**, and with no device the player reports "Playing" forever in silence, with nothing logged by default (AUD-002, AUD-003).
3. **After one cancelled scan, the Rescan button does nothing** until restart or another folder is added (FE-001).
4. **Only the first 200 tracks can be browsed or queued** (FE-002).
5. **The database does not scale:** a no-change rescan took 11.8 s and purging 2,000 rows took 28 s at 100k tracks. Two missing indexes account for it (DB-001, DB-002).

No finding is rated Critical: I found no remotely exploitable flaw and no path that damages the user's music files. The app never writes to them.



**Verdict:** keep the architecture. No rewrite is justified. Three areas need deliberate redesign before more features go on top: the playback command/event contract, the output-device lifecycle, and queue and library-view ownership across the IPC boundary.

---

## 2. Overall architecture assessment

**Appropriate.** `anahata-audio` → `anahata-player` → Tauri shell, with `anahata-library` beside them, is a clean dependency direction with no cycles. The engine and player build without Tauri. `AudioBackend` is a justified abstraction: it is what makes the state machine testable.



**Weak points are at the seams:**

| Seam            | Problem                                                                                                          |
| --------------- | ---------------------------------------------------------------------------------------------------------------- |
| UI → player     | Commands are fire-and-forget; success means "queued", not "done" (ARCH-001)                                      |
| Player ↔ engine | Engine reports only "finished" or "failed". No device, buffering or health events (AUD-002)                      |
| Library → queue | The UI builds the queue from whatever rows it has loaded; the queue is invisible to the UI afterwards (ARCH-002) |
| Library → UI    | No invalidation signal; each view fetches on its own schedule (ARCH-003)                                         |
| Docs → code     | Design documents describe a much larger system than exists, partly with different choices (ARCH-004)             |

**Complexity:** the code is mostly not over-engineered. The excess is in the schema (tables with no code), a few dead constructs (MNT-001) and design prose. The more common problem is under-engineering of failure paths.



**What you would regret in a year:** building queue UI, media keys, persistence and playlists on a command channel that cannot answer; adding gapless and crossfade to a mixer with one voice slot and a manager with no preload; and shipping user-owned data (playlists) on a database with one migration, no backup and no recovery.

---

## 3. Repository and subsystem map
```
React (src/)
  App ─ Sidebar · Header · TrackList · AlbumGrid · SettingsView · PlayerBar
  stores/playerStore.ts (one Zustand store)  ─  services/api.ts
        │ invoke (23 commands)      ▲ events player://* , library://*
src-tauri/  lib.rs (commands, TauriObserver)  bridge.rs (rows → queue items)
        │                                   │
anahata-player                        anahata-library
  PlaybackManager thread                Database: 1 writer thread + 4 readers
  Player state machine, Queue           Scanner · metadata (lofty) · Queries (FTS5)
        │ AudioBackend
anahata-audio
  AudioEngine → Voice (decode thread: Symphonia → downmix → resample) → rtrb ring
             → AudioOutput (runner thread) → Mixer in CPAL callback

```

| Part            | Approx. size | Tests                                                                         |
| --------------- | ------------ | ----------------------------------------------------------------------------- |
| anahata-audio   | 1,500 lines  | unit (resampler, channels), decode (WAV), mixer (WAV), allocation guard, ring |
| anahata-player  | 850 lines    | queue, state machine with fake backend                                        |
| anahata-library | 1,500 lines  | scanner (WAV + one junk MP3), pool                                            |
| src-tauri       | 380 lines    | 3 pure helper tests                                                           |
| frontend        | 950 lines    | none                                                                          |

**Traced workflows:** add folder → scan → list; search; double-click → `player_play_tracks` → queue → voice → mixer; seek; next/previous; end of track; cancel scan; startup; shutdown.

---

## 4. Critical fundamental issues

None is Critical in severity. These are the structural issues that matter most.

1. **Failure is not a first-class outcome in playback** (ARCH-001, AUD-002, AUD-003, REL-001). A dead player thread, a missing device and a lost device all look like success to the UI.
2. **The queue and library view have no clear owner** (ARCH-002, ARCH-003, FE-002). The 200-row page leaks into playback behaviour.
3. **Test fixtures are almost entirely synthetic WAV** (TEST-001). The suite cannot see format-specific failures, which is how AUD-001 ships.
4. **Data layer is not ready to hold user-created data** (DB-004, DB-006).

---

## 5. Complete findings

### 5.1 Architecture

#### ARCH-001: Player commands cannot report results

- **Severity:** High · **Confidence:** Confirmed · **Category:** Architecture
- **Location:** `src-tauri/src/lib.rs:143-225`; `player/manager.rs:335-389`
- **Evidence:** Every player command returns after `state.player.send(..)`. `send` discards the channel error (`manager.rs:351`). If `AudioEngine::new()` fails, the manager thread emits one `Error` event and returns (`:364-374`); it is started during `setup`, so the webview may not be listening yet.
- **Problem:** The caller cannot tell accepted from executed, or learn that nothing is executing at all.
- **Impact:** After an engine start failure every control silently does nothing. Future features (media keys, queue editing, persistence) inherit the ambiguity.
- **Recommendation:** Make `send` return an error when the thread is gone. Keep startup failure in the snapshot (`status: Error`) so `player_get_state` shows it, and keep the thread alive to answer or retry. Add reply channels only to commands that need a result.
- **Effort:** Medium · **Dependencies:** none

#### ARCH-002: Queue is built from the visible page and then hidden from the UI

- **Severity:** High · **Confidence:** Confirmed · **Category:** Architecture
- **Location:** `src/stores/playerStore.ts:179-183`; `src-tauri/src/lib.rs:143-155`; `player/types.rs:20-47`; `src/services/api.ts:18-41`
- **Evidence:** The UI sends the ids of loaded rows. `PlayerState` carries only the current item. No command returns the queue. `player_play_item`, `player_remove_queue_item`, `player_clear_queue`, `player_play`, `player_pause`, `player_stop` have no caller in `src/`. `docs/TECHNICAL_DECISIONS.md` B3 says the opposite design (send source descriptors).
- **Problem:** Pagination decides what gets played, and queue state cannot be displayed or verified.
- **Impact:** FE-002; no queue screen is possible without new contracts; queue items copy paths, so a rescan that moves a file leaves the queue stale.
- **Recommendation:** Send a source (`AllSongs`, `Album{id}`, `Search{q}`, explicit ids) and resolve it in Rust. Add `queue_get_page`. Hold `track_id` in the queue and resolve the path at play time. Remove unused commands until there is UI for them.
- **Effort:** Large · **Dependencies:** blocks FE-002, saved queue

#### ARCH-003: Library data has no invalidation model

- **Severity:** Medium · **Confidence:** Confirmed · **Category:** Architecture
- **Location:** `src/stores/playerStore.ts:116-130, 217-229`; `src/components/AlbumGrid.tsx:10-19`; `src/App.tsx:38-45`
- **Evidence:** The store refetches tracks after a scan; `AlbumGrid` fetches once on mount and keeps local state; no `library:changed` event exists.
- **Problem:** Each view invents its own freshness rule.
- **Impact:** Albums open during a scan stay stale; more views multiply the problem (see also FE-003).
- **Recommendation:** Emit one `library://changed` event and have every list query depend on a library revision. A query library is optional, not required.
- **Effort:** Medium · **Dependencies:** none

#### ARCH-004: Design documents and code have drifted apart

- **Severity:** Medium · **Confidence:** Confirmed · **Category:** Maintainability
- **Location:** `docs/ARCHITECTURE.md`, `AUDIO_ENGINE.md`, `DATABASE_DESIGN.md`, `JULES_AUDIT.md`, `DEVELOPMENT_LOG.md`; `docs/KNOWN_LIMITATIONS.md:62-73`
- **Evidence:** Docs specify device recovery, preload, skip fade, paged queue commands, `spawn_blocking` readers, N metadata workers, pre-migration backups, `quick_check`, extra indexes and FTS tables. None exist. `JULES_AUDIT.md` says no source code exists. Docs say CPAL 0.18; code uses 0.15. `library/scanner.rs:1` says behaviour "follows" §6-7.
- **Problem:** A reader cannot tell intent from fact.
- **Impact:** Contributors and coding agents will assume protections that are absent.
- **Recommendation:** Mark each section Built / Not built; move the historical audit to an archive folder; correct `scanner.rs` header.
- **Effort:** Small · **Dependencies:** none

#### ARCH-005: Rust and TypeScript contracts are copied by hand

- **Severity:** Low · **Confidence:** Confirmed · **Category:** Maintainability
- **Location:** `src/types/index.ts`; `src/services/api.ts`; `src-tauri/build.rs:4-28`; `src-tauri/src/lib.rs:241-265`; `capabilities/default.json`
- **Evidence:** Types, event names and three separate command lists are maintained manually (they currently agree).
- **Problem:** Nothing checks that the two sides, or the three command lists, stay in step.
- **Impact:** Silent runtime mismatches as the surface grows.
- **Recommendation:** Add type generation, or at least a test that compares the command lists and serialised shapes.
- **Effort:** Medium · **Dependencies:** none

### 5.2 Audio engine and playback

#### AUD-001: Multichannel OGG Vorbis panics on decode

- **Severity:** High · **Confidence:** Confirmed (reproduced) · **Category:** Correctness
- **Location:** `audio/source.rs:191-212` (`convert_audio_buffer`), lines 199 and 207
- **Evidence:** Stereo files from both ffmpeg Vorbis encoders failed with `decoder panicked`, 0 frames played; mono played. Fault 1: the first Vorbis packet has 0 frames, so a zero-length `SampleBuffer` is created and `symphonia-core 0.5.5` panics slicing it from index 1. Fault 2: line 199 compares `capacity()` (in **samples**) with `num_frames` (in **frames**). With fault 1 bypassed in a scratch copy, the same files panicked on `assert!(self.capacity() >= n_samples)`.
- **Problem:** A listed format (`README.md:43`, `scanner.rs:28`) is unplayable for normal stereo files.
- **Impact:** Every such track is indexed, listed, then reported as failed and skipped. Fault 2 can affect any codec whose packet sizes vary.
- **Recommendation:** Return early (and clear output) for 0-frame buffers; compare `capacity()` with `num_frames * channels`. Add real Vorbis, MP3, FLAC and AAC fixtures. Both faults must be fixed together.
- **Effort:** Small · **Dependencies:** TEST-001

#### AUD-002: No handling of output-device loss or change

- **Severity:** High · **Confidence:** Strong evidence · **Category:** Reliability
- **Location:** `audio/output.rs:73-83, 86-145`; `audio/engine.rs:34-52`; `player/manager.rs:289-308`
- **Evidence:** The CPAL error callback only logs. The device is chosen once at startup. No engine event, rebuild or default-device tracking exists. The UI interpolates position while status is `Playing` (`playerStore.ts:233-239`).
- **Problem:** The engine assumes the output device chosen at startup lasts for the whole session.
- **Impact:** Unplugging headphones or a USB device can leave a frozen engine under a moving progress bar until restart. Switching the system default may not be followed.
- **Recommendation:** Signal stream errors to the manager, pause and save position, reopen on another thread, report status to the UI. Test on real hardware.
- **Effort:** Large · **Dependencies:** AUD-003, ARCH-001

#### AUD-003: With no output device the player claims to be playing, silently

- **Severity:** High · **Confidence:** Confirmed (reproduced) · **Category:** Reliability
- **Location:** `audio/engine.rs:34-52, 64-92`; `src-tauri/src/lib.rs:230`
- **Evidence:** On a machine without a sound card, `play_file` returned `Ok`, position was still 0 after 6 s of a 4 s file and no event arrived. The consumer is never taken, so the decode thread waits forever. The only message is `log::warn!`, and `env_logger` shows errors only unless `RUST_LOG` is set. Release Windows builds have no console.
- **Problem:** "Headless for CI" behaviour is the production fallback. Any stream build failure takes this path.
- **Impact:** Total silence with no explanation; no recovery without restart.
- **Recommendation:** Return an error from `play_file` when there is no output; show "No audio device" in the UI; retry opening on play. Keep headless behaviour behind a test-only backend. Add file logging.
- **Effort:** Medium · **Dependencies:** ARCH-001

#### AUD-004: Forced stereo output may fail on some devices

- **Severity:** Medium · **Confidence:** Suspected · **Category:** Compatibility
- **Location:** `audio/output.rs:101-108, 188-197`
- **Evidence:** Channel count is hard-coded to 2 while rate and format come from the device default. Only F32, I16, U16, I32 are accepted.
- **Problem:** The stream configuration is partly assumed rather than negotiated with the device.
- **Impact:** Mono-only or surround-configured devices (notably WASAPI shared mode) could refuse the stream and land in AUD-003.
- **Recommendation:** Open with a supported configuration and map the stereo mix to the device channels. Test on a 5.1 setup.
- **Effort:** Medium · **Dependencies:** AUD-003

#### AUD-005: Output thread can spin forever and block shutdown if the callback stops

- **Severity:** Medium · **Confidence:** Strong evidence · **Category:** Reliability
- **Location:** `audio/output.rs:225-236, 244-250`
- **Evidence:** When the 64-slot command ring is full, the runner loops with 1 ms sleeps and never re-reads `cmd_rx`, so it cannot see `Shutdown`. `Drop` joins that thread.
- **Problem:** A retry loop has no exit path.
- **Impact:** After a stalled device and 64 further commands (about one scrubber drag, see FE-004), commands pile up and any drop of the engine hangs.
- **Recommendation:** Bound the retry, watch for shutdown, and treat a persistently full ring as device failure.
- **Effort:** Small · **Dependencies:** AUD-002

#### AUD-006: Seek lands early and reported position runs ahead

- **Severity:** Medium · **Confidence:** Confirmed (measured) · **Category:** Correctness
- **Location:** `audio/source.rs:129-141`; `audio/voice.rs:81-91`
- **Evidence:** The `SeekedTo` result is ignored and no samples are discarded up to the requested time, while `seek_base_frames` assumes the exact time. Seeking to 1.0 s landed early by about 7 ms (WAV), 19 ms (M4A), 59 ms (MP3), 60 ms (FLAC) on 4 s test files.
- **Problem:** The engine assumes a seek lands exactly where requested.
- **Impact:** Small position drift per seek; may be larger for coarse-packet files. Existing test tolerance (±2,048 frames, WAV only) hides it.
- **Recommendation:** Use `actual_ts`/`required_ts` and trim the difference.
- **Effort:** Small · **Dependencies:** none

#### AUD-007: Seeking to the end of a FLAC file is an error

- **Severity:** Low · **Confidence:** Confirmed (reproduced) · **Category:** Correctness
- **Location:** `audio/voice.rs:76-83`
- **Evidence:** Target is clamped to `duration`; `seek(duration)` returned "end of stream" for FLAC (other tested formats accepted it).
- **Problem:** A valid UI position produces an error.
- **Impact:** Dragging the scrubber fully right shows "Seek failed".
- **Recommendation:** Clamp slightly below the end, or treat as track finished.
- **Effort:** Small · **Dependencies:** none

#### AUD-008: Finish event can be lost around Pause, leaving a stuck "Playing" state

- **Severity:** Medium · **Confidence:** Confirmed for the state machine; real-engine timing not reproduced · **Category:** Concurrency
- **Location:** `player/manager.rs:290-299`; `audio/engine.rs:140-157`
- **Evidence:** `poll_event` marks the event reported; `tick` discards it if status is not `Playing`. With a fake backend: pause, deliver finish, play → status `Playing`, same track, no advance. The mixer can set `finished` during the 20 ms pause fade.
- **Problem:** A one-shot event is consumed by a state that ignores it.
- **Impact:** Pausing at the very end of a track can leave playback stuck until Next is pressed.
- **Recommendation:** Keep the event pending while paused, or have `Play` check for a finished voice.
- **Effort:** Small · **Dependencies:** none

#### AUD-009: Blocking file work runs on the playback thread

- **Severity:** Medium · **Confidence:** Strong evidence · **Category:** Reliability / performance
- **Location:** `audio/engine.rs:64-81`; `audio/voice.rs:66-83, 259-265`; `player/manager.rs:153-165`
- **Evidence:** Open, probe and seek run on the manager thread; dropping a voice joins its decode thread. Skip-forward retries every following item in a tight loop, emitting an error per item.
- **Problem:** Slow or failing I/O blocks the only thread that processes commands.
- **Impact:** A slow network share freezes all controls. An unplugged drive with a large queue produces a long stall and a flood of error events.
- **Recommendation:** Open in the new voice's worker and report asynchronously; stop after a few consecutive failures (as `AUDIO_ENGINE.md` §9 specifies).
- **Effort:** Medium · **Dependencies:** ARCH-001

#### AUD-010: Engine design has no room for gapless or crossfade

- **Severity:** Medium · **Confidence:** Confirmed · **Category:** Architecture (future)
- **Location:** `audio/mixer.rs:24-35, 116-186`; `audio/engine.rs:22-29`; `player/manager.rs:310-316`
- **Evidence:** One voice slot; next track is opened only after the finished event arrives via 50 ms polling.
- **Problem:** Current contracts allow only one track in flight.
- **Impact:** An audible gap between tracks; both planned features need changes to mixer, engine and manager contracts. Documented as open.
- **Recommendation:** Before building them, define a current/next voice contract. No change needed otherwise.
- **Effort:** Large · **Dependencies:** none

#### AUD-011: Hard cuts on stop, skip and seek; priming is never used

- **Severity:** Low · **Confidence:** Confirmed · **Category:** Audio quality
- **Location:** `audio/mixer.rs:70-99`; `audio/voice.rs:33, 194-199`
- **Evidence:** The old voice is removed immediately; only the new one fades in. `prime_ready` is written and never read, so a new voice is consumed before it has buffered.
- **Problem:** Transitions are not ramped on the outgoing side, and a readiness signal is ignored.
- **Impact:** Possible clicks; start-up underruns on slow storage. The comment "a swap never clicks" covers only fade-in.
- **Recommendation:** Add a short fade-out; either honour `prime_ready` or delete it.
- **Effort:** Medium · **Dependencies:** AUD-010

#### AUD-012: Audio runs and threads poll even when idle

- **Severity:** Low · **Confidence:** Confirmed (code; power use not measured) · **Category:** Performance
- **Location:** `audio/output.rs:207, 213-240`; `audio/voice.rs:170-180, 254`; `player/manager.rs:379`
- **Evidence:** The stream is never paused; manager and runner wake every 50 ms; a paused voice's decoder wakes every 5 ms.
- **Problem:** Idle playback does continuous work.
- **Impact:** Constant background wakeups, relevant for laptops and a future Android build.
- **Recommendation:** Pause the stream after a short idle; lengthen the worker back-off when full.
- **Effort:** Small · **Dependencies:** none

#### AUD-013: A zero-frame packet may repeat the previous block

- **Severity:** Low · **Confidence:** Suspected · **Category:** Correctness
- **Location:** `audio/channels.rs:12-14`; `audio/source.rs:174`
- **Evidence:** `downmix_to_stereo` returns before clearing its output on empty input (confirmed by call); the caller then returns the old buffer. Not observed in a full decode of the tested MP3.
- **Problem:** A stale buffer can be returned as new audio.
- **Impact:** A duplicated fragment where gapless trimming empties a packet.
- **Recommendation:** Clear first. Fix with AUD-001.
- **Effort:** Small · **Dependencies:** AUD-001

#### AUD-014: Downsampling has no anti-alias filter; damaged streams are handled loosely

- **Severity:** Low · **Confidence:** Confirmed (filter, skip loop); Suspected (chained Ogg) · **Category:** Quality
- **Location:** `audio/resample.rs:86-109`; `audio/source.rs:149-160, 176-183`
- **Evidence:** Cubic interpolation only (acknowledged in `KNOWN_LIMITATIONS.md`). Decode errors are skipped without limit. On `ResetRequired` the decoder is reset but tracks are not re-read.
- **Problem:** Quality and corruption cases lack safeguards.
- **Impact:** Aliasing for 88.2/96 kHz material on 44.1/48 kHz devices; a badly corrupt file can "finish" without any error; chained Ogg may stop early.
- **Recommendation:** Use a band-limited resampler; fail after N consecutive decode errors.
- **Effort:** Medium · **Dependencies:** none

### 5.3 Queue behaviour

#### PLY-001: With shuffle on, starting a track skips a random share of the queue

- **Severity:** High · **Confidence:** Confirmed (reproduced) · **Category:** Correctness
- **Location:** `player/queue.rs:122-153, 278-297`
- **Evidence:** `load` shuffles all indices and sets `current_index` to wherever the chosen track landed. `set_shuffle` moves it to the front; `load` does not. Over 2,000 runs, a 20-track queue played 10.4 tracks on average, sometimes only 1.
- **Problem:** The chosen start track is not placed first in the shuffled order.
- **Impact:** With repeat off, playback stops early and unpredictably.
- **Recommendation:** In `load`, swap the start item to position 0 of the shuffled order.
- **Effort:** Small · **Dependencies:** none

#### PLY-002: Next after the queue ends plays the second track

- **Severity:** Low · **Confidence:** Confirmed (reproduced) · **Category:** Correctness
- **Location:** `player/queue.rs:193-208, 222-234`
- **Evidence:** `current_index == None` is treated as 0, so `skip_next` moves to 1.
- **Problem:** "No current item" is confused with "first item".
- **Impact:** Pressing Next after the queue finishes silently skips the first track.
- **Recommendation:** Treat `None` as "before the first item" or ignore Next.
- **Effort:** Small · **Dependencies:** none

#### PLY-003: Repeat All does not wrap past unplayable tracks

- **Severity:** Low · **Confidence:** Confirmed (code) · **Category:** Correctness
- **Location:** `player/manager.rs:153-165, 318-325`
- **Evidence:** Skipping uses `step_forward`, which never wraps.
- **Problem:** Repeat All is not applied on the skip-on-error path.
- **Impact:** A bad last track ends Repeat All in `Error`.
- **Recommendation:** Wrap once, stopping after one full pass.
- **Effort:** Small · **Dependencies:** none

### 5.4 Frontend

#### FE-001: A cancelled scan disables Rescan

- **Severity:** High · **Confidence:** Confirmed (reproduced in the built UI with a stub backend) · **Category:** Correctness
- **Location:** `src/stores/playerStore.ts:157-167` (line 161), `:103, :222`
- **Evidence:** `rescanAll` breaks on `get().lastScan?.cancelled`, which is never reset. Two further clicks issued no scan command.
- **Problem:** State from a finished run blocks every later run.
- **Impact:** The button does nothing, with no message, until restart or Add Folder.
- **Recommendation:** Track cancellation in a variable local to the current run.
- **Effort:** Small · **Dependencies:** none

#### FE-002: Library, albums and search are capped at one page

- **Severity:** High · **Confidence:** Confirmed · **Category:** UX / correctness
- **Location:** `src/stores/playerStore.ts:15, 120-125, 137, 179-183`; `src/services/api.ts:23`; `src/components/TrackList.tsx:22`
- **Evidence:** Offset is always 0. No load-more, scroll paging or virtualisation. Albums stop at 200. The subtitle admits "showing first 200".
- **Problem:** A page size has become a hard limit on the library.
- **Impact:** Track 201 onward is reachable only by search; playback stops after 200 tracks.
- **Recommendation:** Virtualised, paged list, with playback resolved in Rust (ARCH-002).
- **Effort:** Large · **Dependencies:** ARCH-002

#### FE-003: Scan completion overwrites search results; loading flag can stick

- **Severity:** Medium · **Confidence:** Confirmed (overwrite reproduced; flag by code) · **Category:** State
- **Location:** `src/stores/playerStore.ts:116-142, 227`
- **Evidence:** With "two" in the box, a finished scan replaced one result with all rows, labelled "3 results". `setSearchQuery` bumps `requestSeq` without clearing `isLoading`, so a superseded fetch never resets it. Search errors are not sequence-checked.
- **Problem:** Two writers update the list under different rules.
- **Impact:** UI contradicts its own search box; empty-state message may be suppressed.
- **Recommendation:** One `refresh()` that respects the query and owns loading state; debounce typing.
- **Effort:** Small · **Dependencies:** ARCH-003

#### FE-004: One scrubber drag sends dozens of seeks

- **Severity:** High · **Confidence:** Confirmed (59 `player_seek` calls from one drag) · **Category:** Performance
- **Location:** `src/components/PlayerBar.tsx:53-57, 130-138`; `audio/engine.rs:123-128`
- **Evidence:** Seek is sent on every `onChange`; each one reopens the file, seeks, starts a thread and joins the previous one. None are coalesced.
- **Problem:** A continuous input drives an expensive operation without coalescing.
- **Impact:** Lag and stutter while dragging, audio continuing to jump after release, worst on large VBR or network files.
- **Recommendation:** Update locally while dragging; send once on release. Coalesce queued seeks in the manager.
- **Effort:** Small · **Dependencies:** none

#### FE-005: Unknown duration breaks the scrubber

- **Severity:** Medium · **Confidence:** Confirmed (code) · **Category:** Correctness
- **Location:** `src/components/PlayerBar.tsx:34, 44, 53-57`
- **Evidence:** `duration_ms || 1` means any drag seeks to at most 1 ms. The library's own duration is not used as a fallback.
- **Problem:** A placeholder value is used as a real duration.
- **Impact:** For a file with no container duration, touching the bar restarts the track.
- **Recommendation:** Disable the scrubber when unknown, or fall back to the library value.
- **Effort:** Small · **Dependencies:** none

#### FE-006: Whole-store subscriptions rerender the whole app

- **Severity:** Medium · **Confidence:** Confirmed (code; cost not profiled) · **Category:** Performance
- **Location:** `src/App.tsx:11`; `Header.tsx:6`, `Sidebar.tsx:6`, `TrackList.tsx:7`, `PlayerBar.tsx:17`, `SettingsView.tsx:5`
- **Evidence:** All call `usePlayerStore()` without a selector.
- **Problem:** Components subscribe to far more state than they use.
- **Impact:** Each position anchor, volume step and progress update rerenders every row.
- **Recommendation:** Use selectors; separate playback, library and UI slices.
- **Effort:** Small · **Dependencies:** none

#### FE-007: Albums and Playlists screens are dead ends; no folder management

- **Severity:** Medium · **Confidence:** Confirmed · **Category:** UX
- **Location:** `src/components/AlbumGrid.tsx:28-40`; `src/App.tsx:40-44`; `SettingsView.tsx`; `src-tauri/src/lib.rs:241-265`
- **Evidence:** Albums cannot be opened or played. No command removes a folder.
- **Problem:** Visible features and basic library management are incomplete.
- **Impact:** A wrongly added folder (say, a whole home directory) stays forever unless the database is deleted.
- **Recommendation:** Add `library_remove_folder` with confirmation (and clean FTS rows); make albums playable or hide them; hide Playlists.
- **Effort:** Medium · **Dependencies:** ARCH-002

#### FE-008: Keyboard and screen-reader support is largely absent

- **Severity:** Medium · **Confidence:** Confirmed · **Category:** Accessibility
- **Location:** `PlayerBar.tsx:130-162`; `TrackList.tsx:56-83`; `Header.tsx:13-19`
- **Evidence:** No `aria-*` or key handlers anywhere in `src/`; sliders and mute button unnamed (4 unnamed controls detected); sliders remove the focus outline; no media or transport shortcuts.
- **Problem:** Controls rely on sight and a pointer.
- **Impact:** Not usable by many keyboard or assistive-technology users.
- **Recommendation:** Label controls, restore focus rings, add Space/arrow shortcuts.
- **Effort:** Small · **Dependencies:** none

#### FE-009: The UI advertises a feature that does not exist

- **Severity:** Medium · **Confidence:** Confirmed · **Category:** Product correctness
- **Location:** `src/components/Sidebar.tsx:50-53`
- **Evidence:** "Lossless & Gapless Engine"; README and limitations say gapless is not built; playback is also resampled to the device rate.
- **Problem:** The claim is false.
- **Impact:** Users are misled about playback behaviour.
- **Recommendation:** Remove the claim.
- **Effort:** Small · **Dependencies:** none

#### FE-010: Settings and volume are not remembered

- **Severity:** Low · **Confidence:** Confirmed · **Category:** UX
- **Location:** `player/manager.rs:48-56`; `src/stores/playerStore.ts:56`; `PlayerBar.tsx:149`
- **Evidence:** Volume, shuffle, repeat and queue reset on launch. Unmute restores a fixed 0.8. Volume is linear amplitude. Unbuilt persistence is documented.
- **Problem:** Listening preferences are session-only.
- **Impact:** Users must reset volume and modes at every launch.
- **Recommendation:** Persist the three settings first; they need no queue work.
- **Effort:** Small · **Dependencies:** DB-006

### 5.5 Tauri and IPC

#### IPC-001: Database commands run on the UI main thread

- **Severity:** Medium · **Confidence:** Confirmed (code plus [Tauri documentation](https://v2.tauri.app/develop/calling-rust/)) · **Category:** Performance
- **Location:** `src-tauri/src/lib.rs:60-83, 128-155`
- **Evidence:** Non-`async` commands run on the main thread. Search took 82 ms and fetching 10k ids 27 ms at 100k tracks. `with_connection` also blocks if all readers are busy.
- **Problem:** Potentially slow work runs on the thread that drives the window.
- **Impact:** Window hitches while typing or starting playback; longer on slow disks.
- **Recommendation:** Mark database commands `async` and use `spawn_blocking`.
- **Effort:** Small · **Dependencies:** none

#### IPC-002: Blocking calls inside async commands

- **Severity:** Low · **Confidence:** Confirmed (code) · **Category:** Reliability
- **Location:** `src-tauri/src/lib.rs:86-95`
- **Evidence:** `blocking_pick_folder` and a synchronous writer round-trip occupy a runtime worker.
- **Problem:** Async worker threads are blocked.
- **Impact:** Other async work can be delayed while the folder dialog is open.
- **Recommendation:** Move to `spawn_blocking`.
- **Effort:** Small · **Dependencies:** none

#### IPC-003: Stale snapshot and unused events

- **Severity:** Low · **Confidence:** Confirmed · **Category:** Synchronisation
- **Location:** `player/manager.rs:103-109, 227-235, 301-307`; `src-tauri/src/lib.rs:33-35`; `src/services/api.ts:52-60`
- **Evidence:** The snapshot is updated only by `emit_state`, so `player_get_state` returns an old position. `player://track`, `player://queue` and `queue_revision` have no consumer. `init` applies the fetched snapshot after subscribing, so it can overwrite a newer event.
- **Problem:** The snapshot and event contract are partly stale or unused.
- **Impact:** Wrong position after a webview reload; noise in the contract.
- **Recommendation:** Update the snapshot each tick; remove or consume the events.
- **Effort:** Small · **Dependencies:** ARCH-002

### 5.6 Database and library

#### DB-001: Missing genre index makes every scan slow at scale

- **Severity:** High · **Confidence:** Confirmed (measured) · **Category:** Performance
- **Location:** `library/scanner.rs:806-827` (822-824); `library/db/migrations.rs:111-115, 155-171`
- **Evidence:** `track_genres` is keyed `(track_id, genre_id)` only, yet counted per genre. At 100k tracks and 500 genres, rescanning a 2-file folder took **11.8 s**; with `track_genres(genre_id, track_id)` it took 0.14-0.18 s. The design document lists this index. Aggregates are recomputed for the whole library after every scan.
- **Problem:** A per-genre count has no supporting index.
- **Impact:** Every rescan stalls and holds the single writer; cost grows with tracks × genres.
- **Recommendation:** Add the index in a v2 migration; later recompute only touched rows.
- **Effort:** Small · **Dependencies:** DB-004

#### DB-002: Purging tracks is quadratic

- **Severity:** High · **Confidence:** Confirmed (measured) · **Category:** Performance
- **Location:** `library/db/migrations.rs:103`; `library/scanner.rs:785-803`
- **Evidence:** `duplicate_of` is a self-referencing foreign key with no index. Deleting 500 of 100k rows took 7.6 s and 2,000 took 28 s; with an index, 19 ms and 35 ms. `artwork_id` and `last_seen_scan_id` are in a similar position but have no deletes today.
- **Problem:** Each delete must search an unindexed child key.
- **Impact:** A month after removing a large folder of files, one scan can appear hung for minutes, with cancel ineffective.
- **Recommendation:** Add `tracks(duplicate_of) WHERE duplicate_of IS NOT NULL`; check other child keys.
- **Effort:** Small · **Dependencies:** DB-004

#### DB-003: Copies stay hidden after their original changes

- **Severity:** Medium · **Confidence:** Confirmed (reproduced) · **Category:** Data integrity
- **Location:** `library/scanner.rs:666-678, 757-782`
- **Evidence:** Original and copy indexed; original overwritten with different audio; rescan. The copy still had `duplicate_of=1, is_visible=0`.
- **Problem:** Duplicate status is not re-evaluated when the original changes.
- **Impact:** A real, unique file vanishes from the library. Re-tagging an original triggers it.
- **Recommendation:** When a track's fingerprint changes, re-evaluate the rows that point to it.
- **Effort:** Small · **Dependencies:** none

#### DB-004: Migration, backup and corruption handling are minimal

- **Severity:** High · **Confidence:** Confirmed (reproduced) · **Category:** Reliability
- **Location:** `library/db/migrations.rs:181-194`; `db/connection.rs:112-138, 157-175`; `src-tauri/src/lib.rs:234-240, 266-267`
- **Evidence:** A corrupt `library.db` makes the built app panic at startup (exit code 101); the real cause is replaced by "Database writer dropped response". A database with `user_version = 99` opens without complaint. Only `if current_version == 0` exists. No backup, `quick_check` or recovery.
- **Problem:** There is no defined behaviour for a damaged, newer or upgraded database.
- **Impact:** One bad file means the app never opens (silently on Windows). The first schema change has no tested path.
- **Recommendation:** Numbered migrations with upgrade tests, refuse newer versions, back up before migrating, rename a corrupt file aside and start fresh with a message.
- **Effort:** Medium · **Dependencies:** none

#### DB-005: A transient read error hides a file permanently

- **Severity:** Medium · **Confidence:** Confirmed (reproduced by restoring content with unchanged size and mtime) · **Category:** Reliability
- **Location:** `library/scanner.rs:387-397, 440-456, 483-488`
- **Evidence:** Any extraction error records `unreadable`; unchanged size and mtime are then skipped forever. Permission or lock fixes do not change mtime. Also, a **deleted** unreadable file stays in the table indefinitely (reproduced), since only `ok` rows become `missing`.
- **Problem:** Temporary and permanent failures are treated the same.
- **Impact:** Files stay invisible with no "force rescan"; stale rows accumulate.
- **Recommendation:** Retry I/O errors next scan, offer a full rescan, and age out unseen unreadable rows.
- **Effort:** Small · **Dependencies:** none

#### DB-006: Empty mount points mark everything missing; deletion is later permanent

- **Severity:** Medium · **Confidence:** Confirmed (marking reproduced; purge by code) · **Category:** Data safety
- **Location:** `library/scanner.rs:279, 483-492, 785-803`; `db/migrations.rs:124-153`
- **Evidence:** An existing but empty root passes `is_dir()` and all tracks become missing. After 30 days a scan deletes them; `playlist_tracks` and `queue_items` cascade.
- **Problem:** An empty root is taken as proof that files were deleted.
- **Impact:** Today the library is rebuildable. Once playlists ship, an unmounted drive could erase playlist entries.
- **Recommendation:** If a previously non-empty root is now empty, treat it as unavailable. Do not cascade-delete user data without confirmation.
- **Effort:** Small · **Dependencies:** none; resolve before playlists

#### DB-007: Metadata type is guessed from the extension

- **Severity:** Medium · **Confidence:** Confirmed (reproduced) · **Category:** Correctness
- **Location:** `library/metadata.rs:28-42, 96-100`; `library/scanner.rs:400`
- **Evidence:** `Probe::open` uses the extension. Opus-in-`.ogg` and FLAC-in-`.ogg` both fail with "Vorbis: File missing magic signature". The comment at line 41 says detection is independent of the extension.
- **Problem:** File content is not what decides the parser.
- **Impact:** Playable FLAC-in-Ogg is rejected; Opus is counted as an error, not "unsupported"; mislabelled files may fail.
- **Recommendation:** Call `guess_file_type()` before reading.
- **Effort:** Small · **Dependencies:** none

#### DB-008: Scan lifecycle gaps

- **Severity:** Medium · **Confidence:** Confirmed (code); Suspected (parser panic occurrence) · **Category:** Reliability
- **Location:** `library/scanner.rs:225-244, 283-332, 380-399, 539-544`; `db/connection.rs:133-137`
- **Evidence:** Cancel is not checked while walking; progress is reported every 200 files only. Metadata parsing has no `catch_unwind`, so a parser panic would abort the folder scan each time and leave history `running`. A panic in any write job ends the writer thread for the session. Interrupted rows are cleared only on a later scan. Quitting mid-scan has no cancel step. `scan_history` grows without limit.
- **Problem:** Cancellation and failure isolation are incomplete.
- **Impact:** Unresponsive cancel on large or network folders; one bad file could block a folder.
- **Recommendation:** Check cancel in the walk, isolate per-file parsing and writer jobs from panics, report progress by time.
- **Effort:** Small · **Dependencies:** none

#### DB-009: Scanning is single-threaded and skips some entries silently

- **Severity:** Low · **Confidence:** Confirmed · **Category:** Performance / UX
- **Location:** `library/scanner.rs:287-307, 398-399`
- **Evidence:** One thread fingerprints then parses. Symlinked files are skipped without counting. Hidden files such as macOS `._*` are not excluded. Unindexed Opus files are re-parsed every scan.
- **Problem:** Throughput is limited and some entries are ignored without explanation.
- **Impact:** Slow first import; users with symlinked libraries see nothing and get no reason.
- **Recommendation:** Count skipped links, ignore hidden files, add bounded parallel parsing after DB-001/002.
- **Effort:** Medium · **Dependencies:** DB-001

#### DB-010: Schema is ahead of, and unlike, its use

- **Severity:** Low · **Confidence:** Confirmed · **Category:** Maintainability
- **Location:** `library/db/migrations.rs:35-153`; `scanner.rs:649-664`
- **Evidence:** `artwork`, `playlists`, `playlist_tracks`, `settings`, `playback_state`, `queue_items`, and several columns are unused. Untagged tracks get a real "Unknown Album" row although the design says `NULL`. FTS rows are removed only by purge, not by cascades.
- **Problem:** The schema promises behaviour the code does not have.
- **Impact:** Untested tables will probably need changes before first use; fake albums in the grid.
- **Recommendation:** Treat unused tables as provisional; fix the album rule.
- **Effort:** Small · **Dependencies:** DB-004

### 5.7 Reliability and errors

#### REL-001: Errors are lost or collapsed between layers

- **Severity:** Medium · **Confidence:** Confirmed · **Category:** Reliability
- **Location:** `player/manager.rs:111-115, 119, 187, 196, 238`; `src-tauri/src/lib.rs:54-56, 230`; `src/stores/playerStore.ts:30, 66`; `db/connection.rs:121-126`
- **Evidence:** Backend control errors are discarded with `let _`; all errors become strings; the UI holds one message, so later errors replace earlier ones; writer PRAGMA failures are ignored; no log file.
- **Problem:** Failures cannot be classified, traced or reliably shown.
- **Impact:** Field problems cannot be diagnosed.
- **Recommendation:** A small error enum with a code and message, a rotating log file, and no `let _` on state-changing calls.
- **Effort:** Medium · **Dependencies:** ARCH-001

### 5.8 Security and privacy

#### SEC-001: Vulnerable dependencies

- **Severity:** Medium · **Confidence:** Confirmed (advisory match); exploitability low as used · **Category:** Security
- **Location:** `Cargo.lock`, `package-lock.json`
- **Evidence:** `cargo audit`: RUSTSEC-2026-0459 (`libsqlite3-sys 0.28`, bundled SQLite 3.45.0, memory disclosure with a crafted database and WAL pair), 0592 (`url 2.5.8`, stack overflow), 0594 (`cookie 0.18.2`), plus 4 unmaintained/unsound warnings (`chrono`, `paste`, `proc-macro-error`, `glib`). `npm audit`: 1 high (Vite) and 1 moderate (esbuild), development server only.
- **Problem and attack scenario:** The SQLite issue needs an attacker who can already write into the app data directory. `url` and `cookie` come through Tauri and I found no app path feeding them untrusted input.
- **Impact:** Known flaws ship in the binary; Vite findings affect developer machines only.
- **Recommendation:** `cargo update` for `url` and `cookie`; move to `rusqlite >= 0.41` (needs Rust 1.89); plan a Vite upgrade; run both audits in CI.
- **Effort:** Medium · **Dependencies:** INF-001

#### SEC-002: Absolute paths reach the webview

- **Severity:** Low · **Confidence:** Confirmed · **Category:** Security / privacy
- **Location:** `library/queries.rs:7-16`; `player/types.rs:20-27`; `src-tauri/src/lib.rs:31-33`
- **Evidence:** Rows include `folder_location` and `rel_path`; queue items serialise `path`. The TypeScript `QueueItem` omits it and the track list uses neither.
- **Problem:** The webview receives data it does not need.
- **Impact:** A script injection (none found) would learn the user name and layout. Contradicts the stated boundary.
- **Recommendation:** Use separate wire types without paths.
- **Effort:** Small · **Dependencies:** none

#### SEC-003: Untrusted input has no size limits

- **Severity:** Low · **Confidence:** Confirmed (code) · **Category:** Security / robustness
- **Location:** `library/scanner.rs:648-680`; `src-tauri/src/lib.rs:71-73, 144-147`
- **Evidence:** Tag strings are stored and displayed at any length; search text is unbounded; the 10,000-id check runs after deserialisation. `ARCHITECTURE.md` §9 requires tag length limits.
- **Problem:** Input sizes are trusted.
- **Impact:** A crafted file can bloat the database and UI.
- **Recommendation:** Truncate tags and query text.
- **Effort:** Small · **Dependencies:** none

### 5.9 Testing, build and maintenance

#### TEST-001: Tests give false confidence about real media

- **Severity:** High · **Confidence:** Confirmed · **Category:** Testing
- **Location:** `crates/*/tests/`
- **Evidence:** Playback tests use generated WAV only. No MP3, FLAC, Vorbis, AAC or AIFF is decoded. The queue is never tested with shuffle on at load time.
- **Problem:** Passing tests are read as proof that playback works.
- **Impact:** AUD-001 and PLY-001 pass CI.
- **Recommendation:** Commit tiny generated fixtures per format and rate/channel combination; assert frame counts and seek position.
- **Effort:** Small · **Dependencies:** none

#### TEST-002: No frontend, IPC, output or migration tests; some test hygiene problems

- **Severity:** Medium · **Confidence:** Confirmed · **Category:** Testing
- **Location:** `package.json:6-11`; `audio/output.rs`; `crates/anahata-audio/tests/decode_tests.rs:46, 74, 82, 92`
- **Evidence:** Zero JS tests. `PlaybackManager`, `AudioOutput`, commands and upgrades are untested. `snapshot_tracks_latest_state` reads `p.state()`, not the snapshot. `decode_tests` uses fixed temp file names. Mixer tests depend on thread timing with sleeps. Several tests leave temp files on failure.
- **Problem:** Whole layers have no automated check.
- **Impact:** FE-001 and FE-003 are ordinary store logic that a unit test would catch.
- **Recommendation:** Add Vitest for the store, a manager-thread test, a migration test; use unique temp directories.
- **Effort:** Medium · **Dependencies:** none

#### INF-001: CI checks too little and builds are not pinned

- **Severity:** Medium · **Confidence:** Confirmed · **Category:** Infrastructure
- **Location:** `.github/workflows/ci.yml`; repository root
- **Evidence:** Linux only; no `cargo fmt --check` (it currently fails, 162 hunks), no `--locked`, no audits, no lint for TypeScript, no package build. Actions pinned by tag, no `permissions:` block. No `rust-toolchain.toml` or `.nvmrc`.
- **Problem:** The pipeline cannot detect several classes of regression.
- **Impact:** Windows/macOS breakage and vulnerable dependencies go unnoticed.
- **Recommendation:** Add those steps and an OS matrix; pin the toolchain.
- **Effort:** Small · **Dependencies:** none

#### INF-002: Release and platform infrastructure is missing

- **Severity:** Medium · **Confidence:** Confirmed (absence); Suspected (non-Linux behaviour) · **Category:** Release
- **Location:** `src-tauri/tauri.conf.json:30-40`; `src-tauri/Cargo.toml:81-85`; `src-tauri/src/lib.rs:229`
- **Evidence:** A Linux `.deb` builds (`Anāhata_0.1.0_amd64.deb`). No release workflow, signing or LICENSE file. The package claims "Desktop and Android" but `run` lacks `mobile_entry_point`. No single-instance guard on a shared database. The non-ASCII product name is untested on Windows installers.
- **Problem:** The project is not ready to ship beyond a local Linux build.
- **Impact:** No repeatable or trusted release can be produced.
- **Recommendation:** Add a licence, a release workflow when shipping, a single-instance plugin; drop the Android claim until built.
- **Effort:** Medium · **Dependencies:** INF-001

#### MNT-001: Dead code, unused dependencies, old versions

- **Severity:** Low · **Confidence:** Confirmed · **Category:** Maintainability
- **Location:** `package.json:14, 18`; `crates/anahata-library/Cargo.toml:13`; `src-tauri/Cargo.toml:25`; `crates/anahata-player/Cargo.toml:11`; `audio/ring.rs`; `audio/error.rs:21-22`; `player/types.rs:7`; `library/queries.rs:39-81, 141-149`
- **Evidence:** Unused: `clsx`, `tailwind-merge`, `serde_json` (library), `thiserror` (shell, player). Never produced or read: `StreamError`, `PlaybackStatus::Loading`, `underruns`/`device_name` (only in the CLI or nowhere), `prime_ready`, `Resampler::reset` (tests only). `ring.rs` is an empty wrapper. Track-row mapping is written three times with differing error handling. `symphonia` enables `all` features. Behind latest: cpal 0.15 → 0.18, symphonia 0.5 → 0.6, lofty 0.21 → 0.25, rusqlite 0.31 → 0.43.
- **Problem:** Unused code and dependencies obscure what is real.
- **Impact:** Higher maintenance effort and a growing upgrade gap.
- **Recommendation:** Delete dead items; upgrade one dependency at a time after TEST-001.
- **Effort:** Small · **Dependencies:** TEST-001

---

## 6. Security assessment

**Posture: good for a local desktop app.** No remotely reachable attack surface was found.

| Area              | Result                                                                          |
| ----------------- | ------------------------------------------------------------------------------- |
| Capabilities      | Narrow: `core:event:default` and the app's own commands; no fs, shell or opener |
| CSP               | Restrictive; no remote scripts. `style-src 'unsafe-inline'` only                |
| SQL injection     | None found; all values bound; FTS tokens quoted. Punctuation queries behaved    |
| Path traversal    | UI sends ids only; paths come from the database                                 |
| XSS               | No `dangerouslySetInnerHTML`; React escaping applies to tags                    |
| `unsafe`          | Only in a test allocator                                                        |
| Secrets           | None found by pattern search of tracked files                                   |
| Network / privacy | No network feature in app code; no telemetry. Paths appear in local logs        |
| Dependencies      | SEC-001                                                                         |
| Input limits      | SEC-003; trust boundary SEC-002                                                 |

The largest realistic exposure is **malformed media** parsed by Symphonia and Lofty. Playback decoding is panic-isolated; open/probe (`voice.rs:73`, on the manager thread) and library parsing are not. A panic there would kill playback or the scan. No fuzzing was done.

---

## 7. Performance assessment

Release build, cloud VM, synthetic data: 100k tracks, 10k artists, 10k albums, 500 genres. Treat as relative, not absolute.

| Operation                        | Time                           | Note                     |
| -------------------------------- | ------------------------------ | ------------------------ |
| List page, offset 0              | 0.4 ms                         | fine                     |
| List page, offset 99,000         | 21 ms                          | fine                     |
| Count visible                    | 1.8 ms                         | fine                     |
| Search matching everything       | 82 ms                          | on main thread (IPC-001) |
| 10k `tracks_by_ids`              | 27 ms                          | on main thread           |
| No-change rescan (2-file folder) | **11.8 s** → 0.14 s with index | DB-001                   |
| Purge 2,000 rows                 | **28 s** → 35 ms with index    | DB-002                   |

Not measured: CPU and memory during playback, startup time, real-library scan rate, frontend render cost, long-running stability. By design, one voice holds about 2 s of audio (under 1 MB at 48 kHz), and four readers plus one writer bound database connections.



Main frontend costs: FE-004, FE-006. Idle cost: AUD-012.

---

## 8. Testing and quality assessment

| Check                                                   | Result                           |
| ------------------------------------------------------- | -------------------------------- |
| `cargo test --workspace --locked`                       | pass (67 tests)                  |
| `cargo clippy --workspace --all-targets -- -D warnings` | pass                             |
| `cargo fmt --all -- --check`                            | **fail** (162 hunks)             |
| `npm ci && npm run build` (tsc + Vite)                  | pass                             |
| `tauri build --bundles deb`                             | pass                             |
| `cargo audit`                                           | 3 vulnerabilities, 4 warnings    |
| `npm audit`                                             | 1 high, 1 moderate (dev tooling) |

**What the tests do prove:** mixer ramps, pause freeze, no callback allocation, resampler length and pitch, scanner move/missing/duplicate basics, state-machine skip and restore rules. These are meaningful behaviour tests.



**What they do not prove:** that any compressed format plays, that audio reaches a device, that the manager thread or IPC works, anything about the UI, or performance. The fake backend is reasonable but assumes `play_file` fully reports failure, which the real engine does not (AUD-003).

---

## 9. Technical debt assessment

| Debt                               | Cost of leaving it                            |
| ---------------------------------- | --------------------------------------------- |
| Fire-and-forget playback contract  | Rises with every new control surface          |
| Page-built, hidden queue           | Blocks queue UI, persistence, large libraries |
| Single migration, no recovery      | Becomes dangerous at the first schema change  |
| Unused schema and design drift     | Misleads future work                          |
| WAV-only fixtures                  | Keeps format bugs invisible                   |
| Single-voice mixer                 | Gapless/crossfade require rework              |
| Formatting drift, no frontend lint | Noisy diffs                                   |

Overall: **moderate and still cheap to pay**. The code base is small: about 6,700 lines of tracked Rust and TypeScript, tests included.

---

## 10. Positive engineering decisions worth preserving

- Crate boundaries that keep audio and player free of Tauri and SQLite.
- Audio callback discipline: lock-free queues, retire queue so voices are freed off-thread, and a counting-allocator test that enforces it.
- Seek by fresh voice, which rules out stale buffered audio.
- Single owner thread for playback state instead of shared mutexes.
- `AudioBackend` trait enabling device-free state-machine tests.
- Queue position moves only after a track actually starts; failed changes restore it.
- Decode panics are caught per voice (this contained AUD-001 to a skipped track).
- Single writer plus read-only pool; batched transactions; connection guard that survives panics.
- Incremental scanner with stable ids, move detection, and "unreachable root never deletes".
- UI refers to tracks and folders by id; folder picker opened from Rust; explicit capabilities.
- `KNOWN_LIMITATIONS.md` candidly states what was not tested on hardware.

---

## 11. Recommended architectural improvements

No new frameworks are needed.

1. **Playback health as state.** Add device status and startup failure to `PlayerState`; engine emits device-lost events.
2. **Source-based queue owned by Rust**, with a paged queue read and path resolution at play time.
3. **Asynchronous track opening** inside the voice worker, with coalesced seeks.
4. **One library revision/changed event** that all lists observe.
5. **Real migration framework** before any user-created data.
6. **Current/next voice contract** only when gapless work starts.
7. **Generated or contract-tested IPC types.**

---

## 12. Prioritised remediation roadmap

Type: **D** defect · **R** design refactor · **S** scalability · **P** polish.

### P0: severe reliability, do first

| Item               | Type | Why here                                                                     |
| ------------------ | ---- | ---------------------------------------------------------------------------- |
| AUD-001 + TEST-001 | D    | A whole advertised format fails; small fix, and the fixtures stop recurrence |

No security or data-loss item reaches P0.

### P1: high, fundamental correctness

| Item                            | Type | Why here                                                                      |
| ------------------------------- | ---- | ----------------------------------------------------------------------------- |
| FE-001, PLY-001, FE-004         | D    | Everyday controls misbehave; each is small                                    |
| DB-001, DB-002                  | D/S  | Two indexes remove multi-second stalls (ship with DB-004's migration path)    |
| DB-004                          | D/R  | Needed to deliver those indexes safely; corrupt file currently bricks the app |
| AUD-003, then AUD-002, ARCH-001 | R    | Silent failure is the worst failure for a player                              |
| ARCH-002 → FE-002               | R/S  | Libraries over 200 tracks are not usable; decide before queue features        |

### P2: medium

| Item                                      | Type       | Why here                                                       |
| ----------------------------------------- | ---------- | -------------------------------------------------------------- |
| DB-006                                    | D          | Must precede playlists                                         |
| DB-003, DB-005, DB-007, DB-008            | D          | Files silently missing from the library                        |
| AUD-005, AUD-006, AUD-008, FE-003, FE-005 | D          | Real but narrower defects                                      |
| AUD-009, IPC-001, FE-006                  | S          | Responsiveness                                                 |
| AUD-004                                   | D (verify) | Needs hardware first                                           |
| ARCH-003, ARCH-004, REL-001               | R          | Maintainability and diagnosis                                  |
| FE-007, FE-008, FE-009                    | D/P        | Product completeness and honesty (FE-009 is a one-line change) |
| SEC-001, TEST-002, INF-001, INF-002       | D/S        | Hygiene that protects everything else                          |
| AUD-010                                   | R          | Only before gapless work                                       |

### P3: low

| Item                                                          | Type | Why here                                             |
| ------------------------------------------------------------- | ---- | ---------------------------------------------------- |
| PLY-002, PLY-003, AUD-007, AUD-013                            | D    | Edge cases with limited effect                       |
| AUD-011, AUD-014, FE-010                                      | P    | Quality and convenience; playback works without them |
| AUD-012, DB-009                                               | S    | Efficiency, no incorrect results in normal use       |
| ARCH-005, IPC-002, IPC-003, DB-010, SEC-002, SEC-003, MNT-001 | R/P  | Hardening and tidiness; low present risk             |

---

## 13. Questions and areas needing further investigation

1. Does stream loss behave as AUD-002 predicts on PipeWire/PulseAudio, WASAPI and CoreAudio?
2. Do surround or mono devices accept the forced stereo stream (AUD-004)?
3. Do HE-AAC files play at the right speed when decoder output rate differs from the container rate? (Not examined.)
4. How does seeking perform on long VBR MP3 and on network shares?
5. Is Android still a goal for the next year? It affects the engine lifecycle and the CPAL version.
6. Is bit-exact or "lossless" output a product goal? Today audio is resampled and stereo-only.
7. Should duplicate hiding be automatic at all, or a view the user controls?

---

## 14. Audit coverage and limitations

**Read in full:** all Rust sources and tests, Tauri configuration and capabilities (generated permission files were not reviewed individually), all frontend sources, build and CI configuration, README and `docs/` except that some long documents were read once without line-by-line verification of every claim. Lockfiles were analysed with tools. Icons were not inspected.



**Method for "reproduced":** temporary probe tests, a temporary two-line experiment in `source.rs` (AUD-001), temporary indexes, a stubbed-backend browser script and ffmpeg-generated media, all in a **scratch copy outside the repository**. Probe tests were not added to the repository.



**Not done:**

- No audio was heard: the environment has no sound device.
- No Windows, macOS or Android build or run.
- The UI was exercised in Chromium with a stub backend, not WebKitGTK/WebView2 with the real one. The real app was only launched headlessly to check startup.
- No fuzzing, profiling, soak test or screen-reader test.
- Only the latest commit was cloned; history was not reviewed. GitHub CI results and issues were not checked.
- Uncommitted work on the owner's machine is not visible and not covered.
- As the brief required, the current audio playback issue was set aside and not investigated. AUD-001 was found independently; whether it is related is unknown.

**Repository changes:** one new file, `docs/audit/FULL_ENGINEERING_AUDIT.md`. Nothing committed or pushed.