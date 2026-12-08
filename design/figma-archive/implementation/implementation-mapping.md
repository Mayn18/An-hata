# Anāhata — Resonance Redesign: Implementation Mapping

> **Partly superseded (2026-12-03):** statements here that surfaces are opaque with blur only on the Now Playing glow, and the plum/coral/mint theme names, come from stale Direction-page wording. The approved design uses translucent glass on the floating layer and graphite/orange, parchment/rust and teal/cyan themes. See `../README.md` and `../screens/additional-frame-specs.md`.

## 1. Executive summary

The redesign is a substantial visual refresh of a working desktop music player, not a greenfield application. The current app already has library browsing and FTS search, playlists, album listing, playback controls, queue editing, scan progress, and three selectable themes. The safest approach is to keep those services and their ownership boundaries, change the existing React views incrementally, and add narrowly scoped frontend/backend capabilities only where the screens require them.

The main implementation gaps are:

- The UI has four in-app views (`library`, `albums`, `settings`, `playlist`), but the Figma inventory also depicts album detail, artist results, and a full Now Playing view.
- There is no artwork retrieval pipeline or frontend artwork API. Artwork tables and foreign keys exist in SQLite, but the inspected scanner, queries, Tauri commands, and UI do not implement artwork extraction or delivery.
- Albums can be listed, but there is no album-track query/command. There is no artist browse/search query or view.
- Playlist CRUD and membership work, but playlist reordering is not exposed. The Figma screens do not establish that playlist reorder is required.
- Themes are already stored in `localStorage`; the database has a `settings` table, but there is no settings API or use of that table in the current frontend.
- The Rust player owns the live queue. Zustand holds the backend-emitted queue snapshot and sends queue-item IDs plus a queue revision for edits. This must remain the contract; the redesigned queue must not become frontend-owned state.

Archive coverage is partial: all 37 screen frames have metadata and frame-level runtime summaries; only three have structured design-context exports and only two have individual screenshots. The archive records 10 component families, 57 variant instances, 57 variables, five prototype starting points, and 17 top-level frame reactions. It does not provide complete visual or interaction specifications for most screens. Treat exact tokens and the first three screen exports as confirmed; treat the remaining screen-specific layouts and interactions as interpretations until reviewed.

**Recommended first implementation phase:** translate the Figma semantic color variables into the existing CSS custom-property/Tailwind color system and reconcile the scale conflicts before changing view markup. This is a bounded foundation that supports all later work without replacing the styling architecture.

This report is analysis only. No application, backend, test, asset, or dependency files were changed.

## 2. Existing architecture overview

### Frontend and navigation

- The UI is React 18 with TypeScript, built by Vite. `src/main.tsx` mounts `App`; there is no router dependency or route table.
- `src/App.tsx` owns the persistent shell and conditionally renders the current view from the Zustand `activeView` value. The current view union is in `src/stores/playerStore.ts`. `Sidebar` changes that value; `Header` is shared above the view; `PlayerBar` remains mounted below it.
- Existing view components are `TrackList`, `AlbumGrid`, `PlaylistView`, and `SettingsView`. Dialogs and the queue drawer are opened locally by their parent components.
- `src/services/api.ts` is the typed Tauri IPC boundary. It invokes Rust commands and subscribes to player and scan events. Components should continue to use it rather than calling Tauri directly.

### Styling, themes, and state

- Tailwind CSS 3 is layered over `src/index.css`. The stylesheet defines semantic CSS custom properties, reusable component classes, motion, focus rings, and reduced-motion behavior; `tailwind.config.js` maps semantic color names to those properties.
- Obsidian, Parchment, and Midnight already exist in `src/index.css` and `App.tsx`. Their current colors do not match the Figma palettes. The active theme is persisted under `anahata-theme` in `localStorage`.
- `usePlayerStore` is the frontend cache/controller for library lists, search, playlists, scan state, view selection, errors, and a mirror of the latest Rust `PlayerState`. It also interpolates playback position between backend events. The Rust player, not Zustand, decides what plays and owns queue ordering.
- Existing transitions use the View Transition API when available and honor reduced-motion preferences (`src/services/viewTransition.ts` and `src/index.css`).

### Rust/Tauri, library, and audio

- `src-tauri/src/lib.rs` is the Tauri shell and bridge. It registers commands, owns shared app state, opens the native folder picker, runs scans on a blocking worker, and emits player/scan events. The webview sends library IDs rather than file paths.
- `crates/anahata-library` owns SQLite access, migrations, scanning, metadata extraction, and queries. Current queries cover paged tracks, track count, FTS track search, albums, folders, playlists, playlist membership, and track lookup by ID.
- `crates/anahata-player` owns the queue and playback state machine on a dedicated manager thread. Queue changes are validated in Rust; reordering upcoming items checks `expected_revision`. `PlayerState.up_next` is the queue snapshot exposed to the UI.
- `crates/anahata-audio` owns decode/output and is called by the player. A playback device initialization error is emitted to the UI; the inspected manager startup path does not expose a UI retry/reinitialize command.
- SQLite schema version 2 already contains `artwork`, artwork foreign keys, `settings`, `playback_state`, and `queue_items` tables. Their presence does not mean the corresponding application flows are implemented: the inspected UI/API/commands do not expose artwork or settings persistence, and live playback queue ownership is in-memory Rust state.

### Existing behavior and verification assets

- Search is title/artist/album FTS via `library_search_tracks`, capped at 200 matching rows per request; the current UI does not page search results.
- Album browsing lists albums in pages of 200. Selecting an album currently sets its title as the global search query; it does not open an album-specific track page.
- Playlists support create, rename, delete, add/remove track, list, and play. Playlist track membership is ordered in SQLite; no playlist reorder operation is exposed.
- Scanning is explicitly initiated through add-folder or rescan actions. The backend emits progress and completion and supports cancellation; only one scan runs at a time.
- The current keyboard shortcut is Ctrl/Command+K to focus search. Escape closes the queue and dialogs. There is no general playback-shortcut handler.
- `npm run build` type-checks and bundles; `npm test` runs Vitest. `cargo test --workspace` and `cargo clippy --workspace --all-targets -- -D warnings` are the documented Rust checks. The frontend store tests already cover search races, queue revision forwarding, playlist flows, scan behavior, theme switching, errors, reduced motion, and seek interactions.

## 3. Screen-to-application mapping

The mapping below names all 37 inventory entries. “Visual change” describes the intended redesign at the level supported by the archive; where a screen has no individual export, it is not a pixel-accurate specification. “Backend” identifies required capability gaps, not a recommendation to replace existing services.

### Library, search, albums, and artists

| Figma screen (node) | Purpose and current match | Visual/frontend work | Backend / data dependency |
|---|---|---|---|
| **01 Songs** (`2:2`) | Main searchable library; current entry is `TrackList` under `App`. | Confirmed screenshot shows sidebar, search, loaded-count metadata, album art in each row, a selected/playing row, and a persistent player. Restyle `Sidebar`, `Header`, `TrackList`, and `PlayerBar`; preserve paging, play-shown behavior, active-row state, loading/empty states, and accessibility. Context menu is a separate screen below. | Existing list/search/play commands suffice for current behavior. Artwork thumbnails require new backend extraction/retrieval support; current track payload has no artwork URL/data. |
| **02 Songs · context menu** (`2:490`) | Track actions. `TrackList` currently shows inline Play next, Add to queue, and Add to playlist buttons; no context menu exists. | Add a keyboard-accessible row menu with the Figma actions and menu styling. Confirmed screenshot labels Play, Play next, Add to queue, Add to playlist, Search this artist, Search this album. | Play/queue/playlist actions already exist. Search actions can use current text search as a first approximation; accurate artist- or album-scoped results need explicit query semantics (album endpoint is needed for album detail; artist browse is absent). |
| **03 Add to playlist** (`2:1006`) | Add selected track to playlist; existing `AddTrackToPlaylistDialog`. | Restyle the dialog and list rows; preserve Escape, cancellation, loading, and successful close behavior. Screenshot is unavailable; only its structured context exists. | Existing `library_add_track_to_playlist` supports it; no new backend required. |
| **04 Added confirmation** (`2:1508`) | Success feedback after membership change; no success toast exists. | Add a success toast/confirmation and define its lifetime and dismissal. The screen name is confirmed; exact layout and trigger are not. | Existing add command returns success/failure. No backend change. Avoid duplicating the current global error banner for failures. |
| **05 Search results** (`2:1936`) | Track results after search; current `TrackList` renders results from `searchQuery`. | Restyle populated results and result count; preserve request-race protection and loading behavior. Exact content layout is not exported. | FTS search already covers track title, artist, and album. If this screen requires all results beyond 200, add search pagination in library query, Tauri command, and API. |
| **06 Search · no results** (`2:2253`) | Empty search state; current `TrackList` has “No tracks found”. | Restyle the empty state and retain the query/edit path. Individual visual reference is unavailable. | No backend change. |
| **07 Albums** (`2:2471`) | Album browse; current `AlbumGrid` is a table, not a cover-led album gallery. | Rework visual presentation to match the confirmed design language, add artwork where supported, and retain loading/error/empty/load-more states. No individual screen PNG/context exists. | `library_list_albums` exists and pages by 200. Artwork requires backend support. |
| **08 Album** (`2:2748`) | Album detail and its tracks; no corresponding view. Current album selection only searches by album title. | Add an album-detail view, navigation/back state, header and track list. Avoid treating title search as an album identity. Exact design is unavailable. | Add an album-track query and Tauri/API endpoint (using album ID, ordered by disc/track number). Existing album and track records support the data; endpoint is absent. Artwork remains a separate dependency. |
| **09 Artist results** (`2:3092`) | Artist-specific browse/results; no corresponding view. | Add an artist results/detail view and navigation/back behavior. Screen title does not prove whether this is an artist detail page or search result list; confirm before finalizing. | `artists` are stored and associated with tracks/albums, but there is no artist list/search query, artist result payload, or command. Add only the queries required by the approved interaction. |
| **26 Albums · load error** (`2:10199`) | Album fetch failure; current `AlbumGrid` already has an error and retry state. | Restyle error/ retry presentation; preserve explicit failure and retry. No screen export. | Existing album command and retry suffice. No new backend capability. |

### Playlists

| Figma screen (node) | Purpose and current match | Visual/frontend work | Backend / data dependency |
|---|---|---|---|
| **10 Playlist** (`2:3451`) | Playlist detail; current `PlaylistView` and sidebar playlist selection. | Restyle heading/actions/track list; preserve loading, remove-from-playlist, and play-list behavior. Menu affordance may move from sidebar buttons into an overflow menu. | Existing playlist CRUD/membership/play commands suffice. No playlist reorder endpoint exists if the intended design makes tracks reorderable. |
| **11 Playlist · empty** (`2:4286`) | Empty playlist; current `PlaylistView` shows an empty state. | Restyle and retain a way to return to Songs/add tracks. Exact visual is unavailable. | No backend change. |
| **12 New playlist** (`2:4531`) | Create playlist; current `PlaylistNameDialog` and backend create command. | Restyle dialog and preserve validation, max length, save/loading, and Escape behavior. | Existing `library_create_playlist` suffices. |
| **13 Playlist menu** (`2:4978`) | Playlist actions; current `Sidebar` exposes inline rename/delete buttons, but no menu. | Add a reusable accessible menu and wire it to existing actions. Exact menu options/placement are unverified. | Existing rename/delete commands suffice. |
| **14 Rename playlist** (`2:5420`) | Rename flow; current `PlaylistNameDialog` supports `initialName`. | Restyle and retain validation and failure reporting. | Existing `library_rename_playlist` suffices. |
| **15 Delete playlist** (`2:5855`) | Delete confirmation; current `Sidebar` uses native `window.confirm`. | Replace native confirmation only if the intended custom Figma dialog is confirmed; implement focus handling and cancellation. Visual details are unavailable. | Existing delete command suffices. |

### Queue and playback

| Figma screen (node) | Purpose and current match | Visual/frontend work | Backend / data dependency |
|---|---|---|---|
| **16 Queue open** (`2:6292`) | Queue view; current `QueueDrawer` is a popover anchored to `PlayerBar`. | Restyle queue rows and overlay; preserve current item, loading, play, remove, drag/drop, and accessible up/down controls. The Figma also has compact-overlay and wide-docked variants below. | Existing Rust queue commands suffice. Render the `up_next` snapshot and send mutations with queue-item IDs and `queue_revision`; never locally own or authoritatively reorder the queue. |
| **17 Queue · clear confirm** (`2:6844`) | Confirm clearing queued tracks; the current Clear action is immediate. | Add a confirmation step if approved. Confirm exact wording and whether cancel/Escape returns focus. | Existing clear command clears *upcoming* entries while retaining the current item/history; do not label it as clearing playback/current track without an explicit backend change. |
| **18 Queue · empty** (`2:7345`) | Empty queue state; current `QueueDrawer` renders “Nothing queued”. | Restyle while preserving the distinction between queue-not-loaded and loaded-empty. | No backend change. |
| **19 Now Playing** (`2:8345`) | Expanded playback view; only compact `PlayerBar` exists and there is no Now Playing navigation/view. | Add a full view and route-state entry while retaining the persistent playback controls as intended. It may show cover, track metadata, progress, and queue affordances, but detailed content is unverified. | Playback state/control data exists. Artwork needs backend work; extended metadata beyond the current title/artist/album fields would need payload/query support. |
| **27 Playback error · skipped** (`2:10579`) | Error/recovery state; Rust reports failed tracks and can skip to playable tracks. `PlayerBar` shows a playback error and `App` has a dismissible error banner. | Restyle a non-modal error/skip notice; do not suppress the current error or interrupt playback with a success-shaped fallback. Exact copy and persistence are unavailable. | Existing error events and skip behavior exist. No new backend needed unless a new retry/diagnostic action is designed. |
| **28 No audio device** (`2:11008`) | Audio initialization/device failure; current UI can display the backend error, but has no dedicated screen or retry action. | Add a clear empty/error presentation without hiding the library. Determine whether the screen is modal or inline and what recovery it offers. | Player manager emits initialization failure but its startup path does not expose reinitialize/retry. A working retry action requires audio/player lifecycle work; do not promise it as UI-only. |

### Settings, onboarding, errors, layout, and themes

| Figma screen (node) | Purpose and current match | Visual/frontend work | Backend / data dependency |
|---|---|---|---|
| **20 Settings** (`2:8618`) | Appearance and library management; current `SettingsView`. | Restyle existing theme controls, folder list, scan controls, scan summary, and empty state. Any additional settings shown in Figma are not confirmed by an individual export. | Existing theme state is localStorage-only. Folder management and scanning commands exist. Database settings table is not wired to frontend; persistent settings require new typed commands/storage policy. |
| **21 Settings · scanning** (`2:8909`) | Scan-in-progress state; current `SettingsView` and `Header` show progress and cancellation. | Restyle progress/status. Treat scan completion as backend-driven; the prototype’s 2.5-second transition is not evidence that a real scan should end after a timer. | Existing scan-progress/completion events and cancel command suffice. |
| **22 Settings · cancelled + folder unavailable** (`2:9176`) | Cancelled scan and unavailable folder; existing `ScanSummary`, folder availability and Settings list expose these states. | Restyle and ensure cancelled, unavailable, and last-scan counts remain distinguishable. | Existing scanner/status payloads appear sufficient. |
| **23 Keyboard shortcuts** (`2:9469`) | Shortcut reference/settings; no screen exists. | Add a shortcut reference if the displayed bindings are approved. Do not present Figma prototype keys as implemented shortcuts. | Ctrl/Command+K exists; Escape closes selected overlays/dialogs. Adding global `Q` queue toggle or Enter/Shift+Enter menu actions is frontend work, but requires conflict/focus behavior decisions; no backend change. |
| **24 First run** (`2:9810`) | First-run onboarding; current empty library offers Add music folder, but there is no dedicated onboarding view. | Add onboarding only if it improves the current empty-library flow; preserve native folder picker and allow returning users to bypass it. Exact first-run condition/copy are unavailable. | Existing folder list/add-folder commands can detect no configured folders. Persisting a completed/dismissed state would need local preference or settings API. |
| **25 First scan · loading** (`2:9996`) | Initial scan progress; current scan events and loading skeletons exist, but startup does not automatically scan folders. | Provide a dedicated first-scan state if approved, using actual progress and cancellation rather than the prototype’s 1.8-second transition as behavior. | Existing scan events/commands suffice for explicit scan. Automatic scan-on-launch would be a behavior change and is not implemented. |
| **29 Outside desktop shell** (`2:11411`) | Browser/dev mode without Tauri; `playerStore.init` already sets `backendAvailable=false` and an explanatory error. | Restyle the unavailable-backend state and make disabled controls clear. | No backend change; do not mock playback or library functionality. |
| **30 Database startup error (native)** (`2:11576`) | Startup DB failure; `src-tauri/src/lib.rs` already shows a native error dialog and preserves the original DB. | Treat the frame as a reference to the existing native failure path unless a webview-rendered recovery screen is explicitly requested. | Existing backend flow is authoritative. Replacing it with a webview screen would require a new startup/error handoff and should not weaken existing preservation behavior. |
| **31 Compact 800×550** (`2:11586`) | Minimum-size layout; Tauri window minimum is 800×550 and CSS currently sets `min-width:800px`. | Validate and adapt the shell, search, columns, and player controls at the exact minimum size. This is responsive frontend work, not a new platform. | None. |
| **32 Compact · queue overlay** (`2:11957`) | Compact queue presentation; current queue is already an overlay/popover. | Adapt its bounds, focus, scroll, and close behavior to 800×550. | Existing queue state/commands suffice. |
| **33 Wide 1440×900 · queue docked** (`2:12416`) | Wide queue presentation; current queue is always a popover. | Add a wide docked layout only if the intended responsive breakpoint/interaction is confirmed. Preserve the same queue component data contract. | No backend change. |
| **34 Keyboard focus** (`2:12975`) | Focus/keyboard state; current buttons have `.focus-ring`, and dialogs/queue handle Escape. | Validate visible focus across all new menus, dialogs, nav, sliders, and row actions; keep reduced-motion behavior. No individual export is present. | None. |
| **35 Parchment · Songs** (`2:13405`) | Songs view in Parchment; current theme option exists. | Apply Figma token values and validate contrast, selected, hover, danger, warning, and success states. | None unless theme persistence changes. |
| **36 Parchment · Now Playing** (`2:13827`) | Now Playing view in Parchment; the view is missing. | Implement alongside Now Playing, then verify the light palette and artwork fallback. | Same Now Playing/artwork dependencies as screen 19. |
| **37 Midnight · Songs** (`2:14097`) | Songs view in Midnight; current theme option exists. | Apply Figma token values and validate contrast and selection states. | None unless theme persistence changes. |

The five prototype starting points are Songs/play-queue-add, Albums/find-artist, Playlist management, First run/library setup, and Settings/rescan. They indicate subjects, not complete routes. The archive explicitly records that flow grouping is not proof of connected prototype edges.

## 4. Component mapping

| Figma family / variants | Existing application mapping | Recommendation and functionality to preserve |
|---|---|---|
| **Cover** (no variants recorded) | No reusable cover component. `PlayerBar` uses a decorative `Disc3`; `AlbumGrid` also uses `Disc3`. | Create a shared cover presentation with a meaningful missing-art fallback. Real covers require artwork support; do not mistake the archive’s SVG illustrations/sample cover graphics for extracted library art. |
| **Button** (Primary, Secondary, Ghost, Danger × Default/Hover/Focus/Disabled/Loading) | Button styling is repeated as Tailwind class strings across views. | Extract a small shared button primitive or class helper during shell/component work. Preserve disabled/loading semantics, focus-visible rings, and button types. Avoid a new component library. |
| **IconButton** (Default/Hover/Focus/On/Disabled) | Repeated inline icon buttons in `Sidebar`, `TrackList`, `PlayerBar`, and dialogs. | Standardize sizing, accessible labels, hover/focus/pressed/disabled states. Keep established `lucide-react` icons unless a visual match requires an approved replacement. |
| **NavItem** (Default/Hover/Selected/Focus) | Inline navigation in `Sidebar`; active state is derived from store view and selected playlist. | Restyle/extract while retaining `aria-current`, selected playlist identity, keyboard access, and view-transition behavior. Extend navigation only for approved Album/Artist/Now Playing views. |
| **TrackRow** (Default/Hover/Selected/Playing/Focus) | Table rows in `TrackList` and `PlaylistView`; queue rows are separate. | Refactor shared row presentation only after preserving differing row actions/columns. Retain play selection, current-track state, 200-row paging, keyboard semantics, and add-to-queue/playlist actions. Confirm 52px token vs 64px annotation before choosing height. |
| **SearchField** (Empty/Focus/Filled/Loading) | Inline search in `Header`; store handles async requests and stale responses. | Restyle as a shared search field if Album/Artist pages use it. Preserve Ctrl/Command+K, accessible label, search loading indicator, cancellation/clear semantics, and the search limit unless pagination is added. |
| **MenuItem** (Default/Hover/Danger/Disabled) | No reusable menu; playlist edit buttons are inline and track actions are inline. | Create menu primitives for track and playlist menus. Implement focus movement, dismissal, Escape, pointer positioning, and action-to-command mapping. Figma shows shortcut hints, but the specific keyboard bindings need approval. |
| **QueueRow** (Default/Hover/Dragging/Focus) | `QueueDrawer` renders Rust `up_next`; it supports drag/drop and explicit up/down controls. | Restyle/reuse without frontend ownership. Keep queue item IDs, backend revision checks, and server-confirmed state; surface stale revision failures instead of locally committing an authoritative reorder. |
| **PlayerBar** (Regular/Compact × Playing/Paused/Idle/Error) | Existing persistent `PlayerBar` supports those playback states, but is one fixed three-column layout. | Restyle and add a compact variant if needed for narrow windows. Preserve seek interpolation/commit behavior, volume, shuffle, repeat, next/previous, error messages, queue trigger, and disabled states. |
| **Toast** (Success/Info/Error) | No toast system; errors use a global dismissible banner and player errors also appear in `PlayerBar`. | Add only for transient success/info feedback such as “Added to playlist”; keep durable/actionable backend errors visible in the existing error path unless product design explicitly changes it. Avoid double-reporting. |

Existing behaviors that are not visual details and must survive the component work: native folder picking; scan progress/cancel; persistent playlist CRUD; queue edit validation; play by library ID; error reporting; accessible focus; and reduced-motion transitions.

## 5. Design-system integration strategy

### Color and semantic roles

Use the retrieved Figma variables as the source for CSS custom-property values and keep semantic names as the interface between styles and components. Suggested mapping:

| Figma role | Existing/style role to map |
|---|---|
| `bg`, `surface`, `raised`, `hover`, `selected` | background, surface, raised surface, surface hover, selection |
| `line`, `strong` | subtle border/divider and strong border/focus edge |
| `ink`, `ink2`, `ink3` | primary text, secondary text, muted text |
| `accent`, `onAccent` | primary/accent control fill and its foreground |
| `danger`, `warning`, `success` | semantic feedback colors |

Confirmed palette anchors from `variables.json`:

| Theme | Background | Surface | Selected | Accent | Accent foreground |
|---|---|---|---|---|---|
| Obsidian | `#0F1016` | `#18191F` | `#482C1B` | `#FA934E` | `#241004` |
| Parchment | `#F7F3EB` | `#FDFAF4` | `#FFD9CE` | `#AA3606` | `#FFFFFF` |
| Midnight | `#0C1115` | `#151A1F` | `#0A3B40` | `#47C5D2` | `#001B1E` |

The full 15 semantic values per palette and exact normalized RGBA are in the archive’s `design-system/variables.json`; do not recreate or sample them from screenshots. Map the roles to the current variables in `src/index.css` and `tailwind.config.js` rather than adding a parallel token framework. Add missing semantic roles such as raised, selected, muted text, strong border, on-accent, and success as required. Keep alpha-based Tailwind use consistent with the existing `rgb(var(--token) / <alpha-value>)` pattern. Verify the archive’s stated contrast targets (text ≥4.5:1; UI edges ≥3:1) against actual component combinations, not just palette swatches.

The three themes already exist as IDs. The choice is whether to update their current values to match Figma (recommended) while preserving the names and selector, or to add a compatibility alias for existing user preferences. `localStorage` persistence is current behavior; do not silently migrate it to SQLite.

### Typography

The direction notes specify Fredoka headings, Nunito UI text, and IBM Plex Mono time codes. The first three screen contexts additionally contain style examples (e.g. 32px title, 14px body, 12px caption, 12px timecode). The current app instead uses Avenir/Segoe UI for body, Georgia-like view titles, and inline monospace time. Introduce the Figma families through the existing global CSS/font-face layer and retain sensible local fallbacks. Font binaries/licensing are not supplied by the archive; identify a permitted source/bundling plan before implementation. Do not add a remote font dependency without approval; the Tauri CSP currently allows local/data font sources, not arbitrary remote fetching.

### Spacing, sizing, radii, and effects

- The retrieved `Scale` variables provide spacing 4/8/12/16/24/32/48, radii 6/8/12, control size 36, and row size 52.
- Direction annotations separately cite 40–44px controls and 64px rows, with radii 12/20/22/28/36. The annotation also conflicts with itself on minimum hit target (at least 36px in sizing notes vs at least 32px in accessibility notes).
- Treat these as conflicting sources, not interchangeable tokens. Use exact retrieved scale variables where the design demonstrably uses them; resolve the row/control/radius differences with design-owner review before setting global component sizes.
- The archive documents one overlay shadow and blur for the Now Playing glow, but no formal Figma effect styles. Existing `index.css` already has glass fills, backdrop blur, shadows, and ambient radial gradients. Reuse these selectively; do not extend glass/shadows to every surface based on the archive’s incomplete effect data.
- Keep current motion and reduced-motion implementation. Prototype dissolve durations are evidence of a prototype transition, not a mandate to replace or add behavior to all app navigation.

## 6. Frontend and backend dependencies

### Frontend work

- Restyle current shell and views in `src/App.tsx`, `src/components/Sidebar.tsx`, `Header.tsx`, `TrackList.tsx`, `AlbumGrid.tsx`, `PlaylistView.tsx`, `SettingsView.tsx`, `PlayerBar.tsx`, and `QueueDrawer.tsx`.
- Update theme token definitions in `src/index.css` and Tailwind mappings in `tailwind.config.js`; retain `App`’s established theme IDs and persistence unless a separate persistence decision is approved.
- Add view-state/navigation for Now Playing, Album detail, and Artist browse if those screens are in scope. `activeView` is a simple union, not a router; do not introduce a router solely for visual styling.
- Add accessible cover, menu, toast, confirmation, and possibly shared button/row primitives. Put them alongside the existing component organization unless implementation scale justifies a deliberate feature split.
- Preserve `playerStore` request sequencing, error handling, queue mirrors, scan state, and API calls. Do not set frontend optimistic queue order as the source of truth.

### Backend work (only where product behavior requires it)

- **Album detail:** add a query for tracks by album ID, expose it through `src-tauri/src/lib.rs`, then add a typed wrapper and view state. Existing database albums/tracks are sufficient; the command is missing.
- **Artist browse/search:** add only the required query/commands using the existing artist/track associations. No artist list/detail API exists.
- **Artwork:** implement extraction/cache lookup and safe delivery from Rust/SQLite before rendering real covers. Existing artwork schema is storage scaffolding only; there are no artwork query/command/API paths and current `Track`/`Album` view types carry no artwork reference. Any delivery scheme must respect the current rule that the webview does not receive file paths and the Tauri CSP.
- **Search pagination or exact facet filtering:** extend query/command/API only if the approved design requires more than the current 200 results or exact artist/album scope. Current FTS search already searches title, artist, and album text.
- **Settings persistence:** decide whether current local theme preference remains localStorage or should use typed Rust-backed settings. A settings table exists but no commands/typed settings contract is implemented.
- **Playlist reorder:** only if approved; membership has `position` in SQLite, but there is no transaction/command/API for moving entries.
- **Audio device retry:** requires a player/audio lifecycle capability; the view cannot reinitialize the currently failed manager by styling alone.

Keep all changes behind existing layers: React → `services/api.ts` → Tauri command → library/player crate. Do not move SQL or playback decisions into React or broaden Tauri webview permissions to access filesystem paths.

## 7. Phased implementation roadmap

The following order limits the number of simultaneous behavioral changes. Existing file paths are verified; proposed new components are named by purpose, not represented as existing files.

| Phase | Scope and likely existing files / new components | Backend dependency | Regression risks | Verification and dependency |
|---|---|---|---|---|
| **1. Design-system foundation** | Reconcile tokens and implement theme variables in `src/index.css`, `tailwind.config.js`, and `App.tsx`/`SettingsView.tsx`. Decide font source and scale conflicts before adding font assets. | None for color-only changes. Theme persistence remains localStorage. | Theme value compatibility; contrast regression; hidden hard-coded colors in components; font loading and layout shifts. | Theme-focused Vitest checks or visual checks for all three themes, focus/disabled/error states, and contrast; `npm run build`. This is the prerequisite for every visual phase. |
| **2. Shared components and shell/navigation** | Refactor `Sidebar`, `Header`, and `App`; introduce button/icon-button, menu-item, toast, confirmation, and cover presentation as needed. Expand the view union only for approved new views. | None for shell work. | Broken navigation/selected states, keyboard focus loss, modal focus return, incorrect `aria-current`, duplicate error feedback. | Component tests for navigation, menu/dialog dismissal and focus; regression tests for existing Ctrl/Command+K and reduced motion; `npm test` and `npm run build`. Depends on phase 1. |
| **3. Songs/search experience** | Restyle `TrackList` and `Header`; introduce row/context-menu patterns and screen states. Preserve existing pagination and query flow. | None for current 200-result search; backend change only for search pagination or exact facets. | Lost search race protection, accidental queue replacement/incorrect play-shown semantics, track action loss, empty/loading mismatch. | Extend `playerStore.test.ts` for search/menu action wiring and paged results if implemented; verify add-to-playlist and play behavior; `npm test`, `npm run build`. Depends on 1–2. |
| **4. Player and Now Playing** | Restyle `PlayerBar`; add a Now Playing view and navigation only after scope is confirmed. Add compact/regular presentation without duplicating playback logic. | Existing playback controls suffice. Artwork and additional metadata require the backend work described above. Device retry is separate player/audio work. | Scrub timing, pause/playing/idle/error state, volume, shuffle/repeat, next/previous, queue trigger, focus, unavailable backend. | Existing player tests plus visual checks across all player states and window sizes; add targeted tests for Now Playing controls. `npm test`, `npm run build`; Rust tests only if backend changed. Depends on 1–2. |
| **5. Queue and playlist experiences** | Restyle `QueueDrawer`, `PlaylistView`, `Sidebar`, `PlaylistNameDialog`, and `AddTrackToPlaylistDialog`; add menu/confirmation presentation. Add wide docked queue only if approved. | Existing queue and playlist operations suffice except playlist reorder, if selected. Queue remains Rust-authoritative and reorder requires IDs plus expected revision. | Stale queue snapshots, revision conflicts, semantics of clear-upcoming vs clear-all, playlist deletion, duplicate membership behavior, dialog focus. | Retain/extend tests for queue ordering/removal and CRUD; test stale revision/error path and clear confirmation; exercise keyboard and pointer reorder. `npm test`, `npm run build`, `cargo test --workspace` if backend changes. Depends on 1–2. |
| **6. Albums, artists, and contextual navigation** | Rework `AlbumGrid`; add album and artist views plus back/navigation state; update context-menu actions. | Album tracks endpoint required. Artist query/endpoint required for artist-specific results. Artwork endpoint only if covers are real. | Current album-title search is not an album identity; artist grouping may differ from raw artist display; ambiguous back-stack and query interactions. | Add query tests for album ID ordering and artist semantics; UI tests for navigation/back, load/empty/error states; check album artist vs track artist. `cargo test --workspace`, `npm test`, `npm run build`. Depends on 1–3 and phase 2 navigation. |
| **7. Settings, scanning, and first run** | Restyle `SettingsView` and existing scan controls; add first-run and first-scan presentation if approved; add keyboard-shortcut reference. | Existing scan/folder operations suffice. Settings persistence, auto-rescan, or retry require explicitly approved new backend behavior. | Treating prototype timers as scan completion; cancellation/unavailable-folder ambiguity; theme storage migration; unintended auto-scan. | Test progress, cancel, cancelled summary, unavailable folders, no-folder first run, persistence behavior, and browser-without-Tauri state. `npm test`, `npm run build`; Rust tests for new commands. Depends on 1–2. |
| **8. Responsive, errors, accessibility, and polish** | Validate all views at 800×550 and 1440×900, plus all themes/states. Revisit `src/index.css`, shell and relevant components. Native database dialog remains native unless explicitly redesigned. | Only if an approved device-recovery behavior or other missing capability is included. | Overflow at minimum width, docked queue overlap, hit-target/contrast issues, loss of reduced-motion support, backend error masking. | Manual visual sweep against available refs, keyboard-only/focus checks, reduced motion, all empty/loading/error variants, `npm run build`, `npm test`, `cargo test --workspace`, and clippy for backend changes. Depends on the relevant earlier phases. |

## 8. Risks and unresolved questions

### Confirmed archive limitations

- `screens/top-level-screens.json` and `screens/extraction-status.json` list all 37 frame names/IDs and dimensions. Only 3/37 have design-context exports; 3 context attempts failed and 31 were not retrieved. Only 2/37 have individual PNGs; 4 screenshot attempts failed and 31 were not retrieved.
- The first two screenshots are the only direct visual references for Songs and its track context menu. Add-to-playlist has context text but no screenshot. Most screen-specific visual notes in this report are therefore purpose-based interpretation from frame names, metadata, components, and navigation labels.
- There are 148 SVG exports, but the README says no source raster fills were returned. They include design/export graphics and should not be treated as real user-library artwork. No replacement assets were generated for this report.
- Prototype evidence is incomplete: only frame-level reactions for 16 frames (17 total) and five start points are preserved. Child/hotspot/component reactions are missing. `go:*` layer labels are annotations, not proof of navigation. The recorded `Q`, Ctrl+K, Escape, timeout, Enter, and Shift+Enter hints do not by themselves define production behavior.
- Formal Figma text/effect styles were not retrieved. The available font/spacing/effect descriptions are annotations, not a complete style export.

### Architecture and product risks

- **Queue source of truth:** Rust remains authoritative. Queue rows are a snapshot; current item and queue revision can change while the UI is open. Do not optimistically make frontend state authoritative or send track IDs where Rust expects queue-item IDs.
- **Clear semantics:** current Rust clear operation removes upcoming items, not the current item/history. Figma’s clear-confirm title does not resolve what “clear queue” means.
- **Playback failure:** the manager initialization error is surfaced, but an actionable retry path is not exposed. A no-device screen must not imply a recovery the backend cannot perform.
- **Artwork:** schema scaffolding exists, but no extraction/retrieval pipeline was found. New covers cannot be implemented as only a React restyle.
- **Album/artist navigation:** album list exists but album detail does not; artist rows exist in DB but no browse API exists. Existing search by text is not an exact album/artist filter.
- **Settings:** theme is localStorage-only despite a database settings table. Do not migrate settings or add auto-rescan behavior without a persistence/product decision.
- **Playlist behavior:** create/rename/delete/add/remove are implemented; playlist-track reorder is not. Current membership add avoids duplicates. Whether these behaviors match the intended Figma interactions needs confirmation.
- **Responsive layout:** 800×550 matches the declared Tauri minimum, but global `min-width:800px` and a fixed three-column player layout need actual visual validation at that size.
- **Stateful loading/error UI:** preserve existing loading skeletons, empty states, scan cancellation, explicit failures, playback errors, browser-only mode, and native DB error. Do not replace these with static prototype timers or success-like fallbacks.

### Decisions to confirm before implementation

1. Are Album detail, Artist results, and Now Playing real product screens in scope, or visual concepts only?
2. Should the Songs “Play loaded (200)” action continue to replace the Rust queue with the currently loaded page, as the existing `Play shown` action does, or should it enqueue the whole library?
3. Should track context-menu “Search this artist/album” be text FTS, or an exact artist/album facet with new backend endpoints?
4. Should real embedded/local artwork be in scope for the redesign, with backend extraction/cache/delivery work, or should covers use a neutral fallback?
5. Should clearing the queue retain the currently playing item and history (current behavior), and should the confirmation dialog be added?
6. Should playlist tracks be reorderable? If yes, add a transactional backend operation; if not, retain current ordered membership without drag controls.
7. Should the theme preference remain in `localStorage`, or be persisted through the existing-but-unused database settings table?
8. Does first run mean “no folders configured,” “no tracks indexed,” or a one-time completed onboarding state? Should scanning start automatically after folder selection or remain explicit?
9. Which shortcuts should ship? Specifically, should `Q` toggle queue, and should Enter/Shift+Enter trigger the track-menu actions indicated by the screenshot? Define text-input/focus conflicts and platform modifier behavior.
10. Should the wide queue dock at a breakpoint, and what is the intended behavior at compact width? The archive shows both layouts but no connected transition or breakpoint.
11. For no audio device, should the screen be informational only, or must the backend gain a retry/reinitialize action?
12. Confirm the conflicting row heights, control sizes, corner radii, and minimum hit-target annotations before standardizing component dimensions.
13. Confirm font distribution/licensing and whether the native database startup dialog should stay native.

## 9. Recommended first implementation phase

Start with **Design-system foundation and theme infrastructure**, after resolving the token conflicts and font sourcing. The current code already has three theme selectors, semantic CSS variables, Tailwind semantic colors, focus styles, motion, and reduced-motion support; replacing any of that with a second styling system would add risk without benefit.

Recommended phase-1 boundaries:

1. Map the archive’s 15 color roles for each theme onto CSS custom properties in `src/index.css`; extend `tailwind.config.js` only for missing semantic roles.
2. Keep the existing theme IDs and `localStorage` key. Do not change settings persistence as part of a color pass.
3. Agree on whether the annotated 64px row/40–44px control values or retrieved 52px/36px scale values are authoritative before setting shared dimensions.
4. Confirm font source and licensing before adding font files. Keep local fallback stacks available.
5. Verify representative screens in Obsidian, Parchment, and Midnight, including selected/playing, hover/focus, disabled, danger/warning/success, and both light/dark contrast.

This gives later shell, library, player, queue, and settings work one consistent token foundation while leaving backend behavior untouched. The first implementation PR should not include album/artist APIs, artwork, settings persistence, or a queue behavior change.

## Sources inspected

- Figma archive: `README.md`, `manifest.json`, `screens/top-level-screens.json`, `screens/extraction-status.json`, three available design-context exports, `design-system/variables.json`, `design-system/design-system-summary.json`, `components/component-inventory.json`, `assets/asset-inventory.json`, prototype starting points/reactions/navigation labels/flow records, and available screenshot references.
- Application: `README.md`, `package.json`, `src/App.tsx`, `src/main.tsx`, `src/index.css`, `tailwind.config.js`, all current React components, `src/stores/playerStore.ts` and its tests, `src/services/api.ts`, `src/services/viewTransition.ts`, `src/types/index.ts`, `src-tauri/src/lib.rs`, `src-tauri/src/bridge.rs`, `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`, and the player/library implementation and database migrations.
- Architecture documentation reviewed as supporting context: `docs/ARCHITECTURE.md`, `docs/AUDIO_ENGINE.md`, `docs/DATABASE_DESIGN.md`, and `docs/KNOWN_LIMITATIONS.md`. The implementation mapping prioritizes inspected code where draft documentation and actual implementation differ.

**Archive/worktree note:** the current worktree did not contain `design/figma-archive/`. The archive was read from the already-existing `feat/figma-design-archive` sibling worktree, where it is untracked. No branch was changed and no archive files were copied or modified; this report is the only file created in the current worktree.
