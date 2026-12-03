# Anāhata — Resonance Redesign: Phase 1 Implementation Plan

> **Partly superseded (2026-12-03):** statements here that surfaces are opaque with blur only on the Now Playing glow, and the plum/coral/mint theme names, come from stale Direction-page wording. The approved design uses translucent glass on the floating layer and graphite/orange, parchment/rust and teal/cyan themes. See `../README.md` and `../screens/additional-frame-specs.md`.

**Scope:** Design-system foundation only. This phase changes presentation and styling infrastructure, not playback, library, queue, scan, or settings behavior.

**Evidence reviewed:** [`implementation-mapping.md`](./implementation-mapping.md) and [`design-specification-verification.md`](./design-specification-verification.md), plus the checked-out React, CSS, Tailwind, Tauri, and test files on `agents/anahata-redesign-analysis-plan` at `c4ee102`.

**Source recovery:** `design/figma-archive/design-system/variables.json` was restored from the original archive and committed as `c311043`. Its SHA-256 matches the original file; JSON validation and a role-by-role comparison confirmed all 45 color values match the table below with no missing or conflicting values.

## 1. Current architecture findings

### Styling and themes

- [`src/index.css`](../../../src/index.css) is the global stylesheet and contains Tailwind layers, the three `[data-theme]` palettes, component-level CSS helpers, focus rings, motion, and the `prefers-reduced-motion` override.
- [`tailwind.config.js`](../../../tailwind.config.js) maps nine semantic CSS variables (`background`, `surface`, `surfaceHover`, `primary`, `secondary`, `border`, `ink`, `danger`, `warning`) to alpha-capable color utilities. Extend this existing bridge; do not introduce a second token or styling framework.
- [`src/App.tsx`](../../../src/App.tsx) owns theme state, sets the document and app `data-theme`, and persists it in `localStorage` under `anahata-theme`. IDs are `obsidian`, `parchment`, and `midnight`. The existing legacy value `light` resolves to Parchment; retain that compatibility. Storage read/write failures are caught and warned, and should remain visible as warnings rather than silently changing the persistence contract.
- [`src/components/SettingsView.tsx`](../../../src/components/SettingsView.tsx) renders the three theme buttons with `aria-pressed`; its callback is already covered by a component test in [`src/stores/playerStore.test.ts`](../../../src/stores/playerStore.test.ts). Theme state is not in Zustand and must not be moved there or persisted to SQLite.
- `usePlayerStore` owns app/library/player state but not appearance state. The Rust player remains authoritative for playback and queue behavior; Phase 1 must not change either.

### Current styling risks and existing conventions

- Current theme values differ from the Figma values. The global body uses Avenir/Segoe UI; `.view-title` uses a Georgia-like serif. Track durations and player timecodes currently use generic monospace classes.
- Theme-sensitive components contain literal `white`/`black` translucent fills and borders. They look intentionally dark-surface-oriented and must be audited for Parchment rather than assuming CSS variables alone make the UI theme-safe.
- Existing semantic roles have no distinct raised, selected, stronger edge, `ink2`, `onAccent`, or success token. Folder availability currently uses the primary accent for success. Filled controls use `text-background`, which is not the separately specified `onAccent` role.
- Existing CSS uses glass fills, bright glass edges, shadows, and ambient radial gradients on several surfaces. The verified direction favors opaque semantic surfaces and reserves blur for the Now Playing glow; do not reinterpret effect colors as additional palette tokens.
- There is one discovered frontend test file, `src/stores/playerStore.test.ts`. It tests SettingsView theme selection, but there is no App-level test for theme persistence/initialization and no dedicated CSS/contrast test suite.
- No font binaries, `@font-face` rules, `public/` folder, or `src/assets/` folder were found. Vite's normal local asset pipeline is available. No package/dependency change is needed for local font files.

### Tauri, browser, and window behavior

- [`src-tauri/tauri.conf.json`](../../../src-tauri/tauri.conf.json) allows `font-src 'self' data:` in both production and development CSP. Locally bundled Vite font assets are compatible; no remote font fetching or CSP relaxation is needed.
- The Tauri window minimum is 800×550. `src/index.css` also sets `min-width: 800px`; the UI remains usable outside Tauri, where the store explicitly reports that the desktop backend is unavailable. Keep appearance switching independent of backend availability.
- Reduced motion is implemented in both `src/index.css` and [`src/services/viewTransition.ts`](../../../src/services/viewTransition.ts). Preserve both paths and their current behavior.

## 2. Typography implementation plan

### Families and observed weights

| Purpose | Family | Verified styles/weights to support | Use |
|---|---|---|---|
| Headings and titles | Fredoka | 500 (Medium), 600 (SemiBold) | View titles, section headings, and other heading styles. The available title context is 32px/600; the heading context is 19px/500. |
| Interface text | Nunito | 500, 700, 800 | Body and small text (500), strong text (700), overlines/buttons (800). The available examples include 14px body, 12px captions, and 11px overlines. |
| Timecodes | IBM Plex Mono | 400 (Regular) | Playback elapsed/remaining time and track-duration values where a timecode is shown. The verified example is 12px/400; keep non-time numeric labels in the UI family unless a design context specifies otherwise. |

These are supported examples, not evidence of a complete global type scale. Keep existing line-height and component sizing decisions separate from selecting font families. Do not globally force 12px timecodes if a particular layout requires a compact size; check legibility in the 800×550 window.

### Packaging, licensing, fallback, and CSP

1. After approval of source revision, font format/axes, and subset, use locally bundled WOFF2 files imported from a new `src/assets/fonts/` directory and referenced by `@font-face` in `src/index.css`. Prefer subsets that cover the app's English UI and Latin Extended characters (including `ā` in Anāhata). The reports do not establish exact binaries, source revision, subset, or variable-versus-static file selection.
2. Package an unmodified SIL Open Font License 1.1 notice with each font family (or a combined notice that preserves each copyright/license text). The verification report confirms upstream OFL licensing for all three families; it does not supply the font files or notices.
3. Use `font-display: swap`, explicit supported weight ranges, and local fallback stacks: `Fredoka, "Trebuchet MS", sans-serif`; `Nunito, "Segoe UI", sans-serif`; and `"IBM Plex Mono", "SFMono-Regular", Consolas, monospace`.
4. Add matching font-family names to the existing Tailwind `fontFamily` extension only if component utilities need them; use the global body and heading rules in `src/index.css` as the defaults. Apply the mono family only to timecode/duration elements.
5. Keep all URLs local. Current Tauri production and development CSP already permits same-origin fonts. Change `tauri.conf.json` only if the final emitted asset path demonstrably requires a narrowly scoped adjustment; never add a remote font host.

**Implemented source selection:** Milestone A uses Google Fonts WOFF2 Latin and Latin Extended subsets: Fredoka v17 at 500–600, Nunito v32 at 500–800, and IBM Plex Mono v23 at 400. Source revisions, axes, weights, subset choices, and individual OFL notices are recorded in `public/fonts/ATTRIBUTION.txt`; Vite copies the notices into the production bundle.

## 3. Theme and token mapping

Keep the existing three selectors, identifiers, localStorage key, and alpha-capable CSS-variable-to-Tailwind pattern. Convert each hex value to its exact 8-bit RGB triplet for the current `rgb(var(--token) / <alpha-value>)` convention; do not sample colors from screenshots or round the palette.

| Semantic role | Obsidian | Parchment | Midnight | Existing CSS/Tailwind mapping |
|---|---|---|---|---|
| `bg` | `#0F1016` | `#F7F3EB` | `#0C1115` | `--color-background` / `background` |
| `surface` | `#18191F` | `#FDFAF4` | `#151A1F` | `--color-surface` / `surface` |
| `raised` | `#212229` | `#FFFEFD` | `#1E2428` | Add a distinct raised-surface property/utility |
| `hover` | `#2B2C33` | `#EAE6DD` | `#282D32` | `--color-surface-hover` / `surfaceHover` |
| `selected` | `#482C1B` | `#FFD9CE` | `#0A3B40` | Add a distinct selected-state property/utility |
| `line` | `#34363E` | `#DCD7CD` | `#31383E` | `--color-border` / `border` for subtle dividers |
| `strong` | `#6B6E7B` | `#908A7D` | `#65707A` | Add a stronger interactive edge property/utility |
| `ink` | `#F2F3F8` | `#1F1A10` | `#F0F4F7` | `--color-ink` / `ink` |
| `ink2` | `#DBDDE9` | `#312D25` | `#D6DFE8` | Add a distinct secondary-text property/utility |
| `ink3` | `#B4B7C2` | `#59554B` | `#AFB9C1` | `--color-secondary` / `secondary` (muted text) |
| `accent` | `#FA934E` | `#AA3606` | `#47C5D2` | `--color-primary` / `primary` (retain existing call sites) |
| `onAccent` | `#241004` | `#FFFFFF` | `#001B1E` | Add a distinct accent-foreground property/utility |
| `danger` | `#FE8A88` | `#A43A3D` | `#FE8A88` | `--color-danger` / `danger` |
| `warning` | `#EEC469` | `#7A5B01` | `#EEC469` | `--color-warning` / `warning` |
| `success` | `#72D699` | `#006F3D` | `#72D699` | Add a success property/utility |

`ink2` and `ink3` are distinct values; do not collapse them into one secondary role. Preserve `primary` as the utility alias for accent to avoid unnecessary call-site churn, but use `onAccent` on filled accent controls. Reuse raised/selected roles for surface/state semantics, not extra theme selectors. Keep effects such as shadows and the Now Playing glow outside these 45 color tokens.

### Contrast findings to address, not conceal

- Independent WCAG relative-luminance calculations on the opaque palette pairs show the `line` value at roughly **1.1–1.6:1** against the listed base/selected surfaces. It is suitable only as a subtle divider, not as the sole visible boundary for a control.
- The `strong` edge is roughly **2.4–2.8:1** against hover/selected surfaces in all themes, below the annotated **3:1 UI-edge target**. Faint opacity modifiers reduce it further. Select or treat an edge/focus pairing that meets the target; do not silently alter the verified 45 values.
- Opaque `ink`, `ink2`, and `ink3` against the listed opaque surfaces meet 4.5:1 in the base-pair calculations. Verify actual composited states, including alpha utilities, text on selected rows, disabled states, and focus rings before accepting the implementation.
- Parchment is particularly exposed to hard-coded `white/[alpha]` surfaces and borders. Replace theme-dependent literals with semantic tokens or deliberate per-theme treatment. Check danger, warning, success, and accent foregrounds in their real contexts rather than relying on a color swatch.
- Maintain visible `focus-visible` rings on all themes; evaluate the ring against both the control surface and its offset surface. The implementation uses an 80%-accent ring and the measured minimum on listed surfaces is 3.56:1.

### Milestone B implementation record

- The restored variables export was compared role by role with the verification table; all 45 semantic values are mapped exactly in `src/index.css`. No palette values were changed.
- Tailwind exposes the semantic roles and retains the existing `primary`, `secondary`, `border`, and `surfaceHover` utility names as aliases to accent, ink2, line, and hover. Theme IDs, the `anahata-theme` key, legacy `light` handling, and SettingsView switching remain unchanged.
- Opaque line values calculate at 1.03–1.60:1 against listed surfaces, so they remain subtle dividers/slider rails, not sole control boundaries. Strong edges against raised surfaces calculate at 3.10–3.41:1; strong against hover/selected remains 2.42–2.76:1, so hovered outlined controls use accent and are not paired with the failing strong edge.
- Opaque text/status foregrounds used on semantic surfaces calculate at least 4.81:1; the 80%-accent focus ring calculates at least 3.56:1 against the tested surfaces. Modal black scrims remain intentional dimming overlays, not theme surface fills.
- The App-level theme regression tests cover default and recognized theme initialization, legacy and unsupported stored values, switching, and persistence. Browser validation confirmed all three live palettes, persisted switching, visible keyboard focus, and the expected browser-only backend notice.

### Milestone C implementation record

- The verified spacing, radius, control, and row scale values are exposed as root CSS variables and Tailwind utilities; existing Tailwind spacing remains available.
- The screen row utility is 52px, distinct from the documented 64px reusable TrackRow family variant (the app has no reusable TrackRow component). Search/NavItem instances use the more specific 22px evidence; button, panel, and PlayerBar radii remain component-scoped.
- Compact icon actions and the browser-only error dismiss use 36px hitboxes, standard Button variants remain 40px, SearchField is 44px, QueueRow is at least 60px, and the PlayerBar keeps its 92px minimum with larger pointer hit areas on the ranges. The 36px hit-target choice follows the user's instruction to prefer the accessible larger target while preserving compact variants.

## 4. Spacing, sizing, radii, and interaction decisions

### Global scale versus component dimensions

Keep global scale tokens separate from component variants. The verified global scale is spacing **4/8/12/16/24/32/48px**, radii **6/8/12px**, `size/control=36px`, and `size/row=52px`. Add only those scale values to the existing CSS/Tailwind token bridge; do not make a 36px control or 52px row a universal component size.

| Component/context | Verified dimension to preserve | Application rule |
|---|---:|---|
| Screen-instance track rows | 52px | Use for screen list rows where matching the exported Songs contexts. |
| Reusable `TrackRow` family | 64px | Keep this as its distinct reusable variant. There is no reusable React `TrackRow` component in the current app; do not create one just to force this dimension into Phase 1. |
| Global control-size token | 36px | Keep as a scale reference, not a blanket override. |
| Button / IconButton variants | 40px high / 40×40px | Preserve as component variants. |
| NavItem | 44px family variant; 36px Songs-screen instance | Keep family and screen dimensions distinct. |
| SearchField | 44px | Component height, not the global control token. |
| MenuItem / QueueRow | 38px / 60px | Keep as separate component variants. |
| PlayerBar | 92px | Preserve regular and compact variants at this height. |
| Toast | 54px | Component dimension. |

Use the exported screen/component context where direct evidence exists; do not replace all dimensions with `h-control` or `h-row`. Add component-specific classes/values only where the corresponding screen or variant uses them.

### Radius assignment

- Preserve the retrieved global radius tokens at 6, 8, and 12px. They do not replace all component radii.
- Direct component/screen evidence supports 12px menu rows, 20px primary buttons/queue controls, 22px search/navigation/track-row/context-menu instances, 28px panels, and 36px PlayerBar pill.
- Where the Direction & System summary groups search/navigation at 20px, prefer the more specific 22px exported SearchField/NavItem screen evidence. Keep panel, player, menu, and button radii explicitly component-scoped.

### Minimum hit targets

The archive conflicts between a **36px** sizing minimum and a **32px** accessibility note. Use the larger, more conservative 36px minimum for compact pointer actions; preserve 40px Button/IconButton, 44px SearchField, and documented screen-specific variants. Expand existing 24–32px icon action hitboxes to 36px without enlarging their glyphs. Give the PlayerBar range inputs a 36px-high hit area while retaining the 4px visible track. This resolves the implementation policy without asserting that undocumented archived hitboxes were larger.

## 5. Ordered implementation tasks

Tasks are ordered to verify source evidence and implement semantic foundations before application-wide styling. They change no playback, data, navigation, or persistence behavior.

### Task 0 — Verify source and implementation inputs

- **Objective:** Verify implementation inputs and record unresolved sizing evidence without blocking the completed typography or theme work.
- **Exact files expected to change:** None. No application or archive edit.
- **Dependencies:** None.
- **Implementation details:** `variables.json` was restored from the original archive and committed as `c311043`; all 45 colors match the verification report. Milestone A selected and bundled licensed local WOFF2 assets (Fredoka v17 500–600, Nunito v32 500–800, IBM Plex Mono v23 400) with notices. For Task 4, use direct component evidence and the authorized least-disruptive accessible choice for unresolved hit targets; preserve the distinct component variants.
- **Risks/regressions:** Radius and hit-target conflicts can change interaction density if generalized beyond the evidence.
- **Relevant tests:** Source comparison and font build/loading checks are recorded in the corresponding milestone validation.
- **Acceptance criteria:** Source values and font package are verified; remaining sizing decisions are documented and handled only in Task 4.
- **Own Git commit:** No.

### Task 1 — Add the semantic theme palette and Tailwind roles

- **Objective:** Retune the existing theme CSS variables to the 45 verified values and make missing semantic roles available to existing Tailwind utilities.
- **Exact files expected to change:** [`src/index.css`](../../../src/index.css), [`tailwind.config.js`](../../../tailwind.config.js), and new `src/App.test.tsx`.
- **Dependencies:** Task 0 source reconciliation; no UI behavior changes.
- **Implementation details:** Keep the three existing selectors and variable-to-Tailwind `rgb(var(...) / <alpha-value>)` convention. Map `bg/surface/hover/line/ink/ink3/accent/danger/warning` to current properties; add only distinct `raised/selected/strong/ink2/onAccent/success` properties and semantic color entries. Keep the 45 values exact. Add App-level regression tests for default/recognized theme initialization, switching, the `anahata-theme` key, and legacy `light` compatibility; leave `src/App.tsx` behavior unchanged. Do not add themes or storage.
- **Risks/regressions:** Changed palette affects every component that already uses semantic utilities. `line` is too low-contrast for essential edges and `strong` misses 3:1 on some hover/selected pairings; adding a token does not itself solve those pairings.
- **Relevant tests:** The new App-level theme regression tests; `npm run build`; `npm test`; targeted contrast matrix for all themes and actual composited state pairs. No Rust tests.
- **Acceptance criteria:** All 45 source values map one-to-one; all existing semantic utilities compile; no duplicate styling system; visible required edges/focus combinations are separately verified against 3:1 and text against 4.5:1.
- **Own Git commit:** Combined with Task 2 as Milestone B — `feat(ui): implement Resonance semantic themes`.

### Task 2 — Apply theme-aware surface, state, and foreground roles

- **Objective:** Make hover, selected/playing, raised, muted, border, accent, and status states render correctly in all three themes without altering component behavior.
- **Exact files expected to change:** [`src/index.css`](../../../src/index.css), [`src/components/AddTrackToPlaylistDialog.tsx`](../../../src/components/AddTrackToPlaylistDialog.tsx), [`src/components/AlbumGrid.tsx`](../../../src/components/AlbumGrid.tsx), [`src/components/Header.tsx`](../../../src/components/Header.tsx), [`src/components/PlayerBar.tsx`](../../../src/components/PlayerBar.tsx), [`src/components/PlaylistNameDialog.tsx`](../../../src/components/PlaylistNameDialog.tsx), [`src/components/PlaylistView.tsx`](../../../src/components/PlaylistView.tsx), [`src/components/QueueDrawer.tsx`](../../../src/components/QueueDrawer.tsx), [`src/components/SettingsView.tsx`](../../../src/components/SettingsView.tsx), [`src/components/Sidebar.tsx`](../../../src/components/Sidebar.tsx), [`src/components/TrackList.tsx`](../../../src/components/TrackList.tsx).
- **Dependencies:** Task 1. Task 0 for any radius/hit-area changes; do not bundle those unresolved changes into this task.
- **Implementation details:** Replace hard-coded white/black surface, border, divider, hover, and selected fills in the listed files with semantic equivalents. Use `onAccent` for accent-filled controls; map folder availability to success and retain warning/danger meanings. Keep opacity only where intentional and recheck composited contrast. Rework glass/ambient helper styles to opaque semantic surfaces, reserving blur for the documented Now Playing glow; do not turn glass colors into theme tokens.
- **Risks/regressions:** A surface token that works in dark themes can disappear or become overly bright in Parchment; alpha changes may affect hover/focus discoverability. Removing broad glass treatments changes appearance but must not change click targets, stacking, or overlays.
- **Relevant tests:** Existing SettingsView theme-switch test in `src/stores/playerStore.test.ts`; `npm run build`; `npm test`; manual all-theme checks for hover, selected/playing, disabled, raised, dialog/queue surfaces, danger/warning/success, and focus.
- **Acceptance criteria:** No theme-dependent white/black styling remains where a semantic role is required; switching among all three themes updates every listed state; no functionality, focusability, error messaging, or disabled behavior changes; contrast criteria pass for actual state combinations.
- **Own Git commit:** Combined with Task 1 as Milestone B — `feat(ui): implement Resonance semantic themes`.

### Task 3 — Bundle and apply the verified typography

- **Objective:** Apply Fredoka, Nunito, and IBM Plex Mono with local fallbacks and compliant license notices.
- **Exact files expected to change:** [`src/index.css`](../../../src/index.css), [`tailwind.config.js`](../../../tailwind.config.js), [`src/components/PlayerBar.tsx`](../../../src/components/PlayerBar.tsx), [`src/components/TrackList.tsx`](../../../src/components/TrackList.tsx), [`src/components/PlaylistView.tsx`](../../../src/components/PlaylistView.tsx); six WOFF2 subsets under `src/assets/fonts/`, plus `public/fonts/ATTRIBUTION.txt` and three OFL notices.
- **Dependencies:** Task 0 font evidence; completed in Milestone A. Does not depend on Task 2.
- **Implementation details:** Add local `@font-face` entries and clear family/weight declarations. Use Fredoka for heading styles; Nunito for interface text; IBM Plex Mono for elapsed/remaining and track-duration timecodes. Use variable-font weight ranges only if the approved files support them. Preserve tabular digits where already used. Avoid unrelated type-size or copy changes.
- **Risks/regressions:** Font metrics can reflow headings, buttons, tables, queue, and compact layouts. Missing Latin Extended glyphs can fallback mid-word; incomplete OFL notices or unsupported weight declarations can create packaging/licensing defects.
- **Relevant tests:** `npm run build`; `npm test`; inspect Vite production asset output and Tauri packaged font loading; visual/fallback checks including `ā`, all required weights, timecode legibility, and 800×550.
- **Acceptance criteria:** All three families load from local bundled assets in browser and Tauri builds; approved weights/subsets render; fallbacks work; notices ship; no external font request or CSP widening; no unintended layout overflow.
- **Own Git commit:** Yes — `feat(ui): add local Resonance typography` (completed as `2215adc`).

### Task 4 — Apply verified scale values and component variants

- **Objective:** Represent global spacing/radius scales while preserving distinct screen and reusable component dimensions.
- **Exact files expected to change:** [`src/index.css`](../../../src/index.css), [`tailwind.config.js`](../../../tailwind.config.js), [`src/App.tsx`](../../../src/App.tsx), [`src/components/Header.tsx`](../../../src/components/Header.tsx), [`src/components/Sidebar.tsx`](../../../src/components/Sidebar.tsx), [`src/components/TrackList.tsx`](../../../src/components/TrackList.tsx), [`src/components/PlaylistView.tsx`](../../../src/components/PlaylistView.tsx), [`src/components/SettingsView.tsx`](../../../src/components/SettingsView.tsx), [`src/components/PlayerBar.tsx`](../../../src/components/PlayerBar.tsx), [`src/components/QueueDrawer.tsx`](../../../src/components/QueueDrawer.tsx), [`src/components/AddTrackToPlaylistDialog.tsx`](../../../src/components/AddTrackToPlaylistDialog.tsx), [`src/components/PlaylistNameDialog.tsx`](../../../src/components/PlaylistNameDialog.tsx).
- **Dependencies:** Tasks 0–3. Font metrics from Task 3 should be available before final compact-layout tuning.
- **Implementation details:** Add the 4/8/12/16/24/32/48 spacing scale and 6/8/12 radius scale to existing Tailwind/CSS conventions. Keep component dimensions explicit: 52px screen track rows and 64px reusable family variant; 36px global control token versus 40px Button/IconButton and 44px SearchField/NavItem variants/instances as specified. Preserve MenuItem 38px, QueueRow 60px, PlayerBar 92px, Toast 54px. Use direct screen evidence for radii and a 36px minimum for compact pointer targets. Do not create a React TrackRow abstraction or globally override button/row sizes.
- **Risks/regressions:** Row and control density can cause clipping or overflow at 800×550; larger hit areas can collide in compact toolbars; one shared Tailwind dimension utility could erase intended variants.
- **Relevant tests:** `npm run build`; `npm test`; visual interaction/focus checks at 800×550 and standard width. Check every compact icon hitbox against the approved policy.
- **Acceptance criteria:** Global scale values are discoverable and exact; distinct variants remain distinguishable in code; screen track rows use 52px without changing a 64px reusable family spec; approved radii/hit areas are used consistently; no control is clipped or unreachable at minimum window size.
- **Own Git commit:** Yes — `feat(ui): add Resonance spacing and component tokens`.

### Task 5 — Complete cross-mode validation and close the phase

- **Objective:** Verify visual foundations in browser and Tauri contexts and ensure Phase 1 introduced no application functionality changes.
- **Exact files expected to change:** None unless validation exposes a defect; fix it in the owning task/milestone and re-review that diff.
- **Dependencies:** Tasks 1–4.
- **Implementation details:** Run the checks in Section 7; record any platform/build limitation explicitly. Rust code and Rust tests are out of scope unless an actual Rust file is changed (which requires a separate scope review).
- **Risks/regressions:** A successful Vite build does not prove packaged font loading, contrast, or minimum-window usability.
- **Relevant tests:** `npm run build`, `npm test`, browser-only checks, contrast/focus review, reduced-motion check, 800×550 visual check, and the applicable Tauri production build.
- **Acceptance criteria:** The final checklist in Section 10 passes; application actions and theme persistence remain unchanged; no unrelated files are staged.
- **Own Git commit:** No standalone commit; any fixes belong in their task commit or a narrowly scoped follow-up commit.

## 6. Exact implementation file inventory

| Concern | Existing files | New files only if approved |
|---|---|---|
| Palette, semantic CSS roles, surfaces, focus, reduced motion | `src/index.css`, `tailwind.config.js` | None |
| Theme identity and persistence regression coverage | `src/App.tsx`, `src/components/SettingsView.tsx`, `src/stores/playerStore.test.ts` | `src/App.test.tsx` for App-level initialization/switch/persistence coverage |
| Theme-dependent surface/state call sites | `src/components/AddTrackToPlaylistDialog.tsx`, `AlbumGrid.tsx`, `Header.tsx`, `PlayerBar.tsx`, `PlaylistNameDialog.tsx`, `PlaylistView.tsx`, `QueueDrawer.tsx`, `SettingsView.tsx`, `Sidebar.tsx`, `TrackList.tsx` | None |
| Typography | `src/index.css`, `tailwind.config.js`, `src/components/PlayerBar.tsx`, `TrackList.tsx`, `PlaylistView.tsx` | Licensed WOFF2 subsets under `src/assets/fonts/`; attribution and OFL notices under `public/fonts/` |
| Sizing/radii | `src/index.css`, `tailwind.config.js`, `src/components/Header.tsx`, `Sidebar.tsx`, `TrackList.tsx`, `PlaylistView.tsx`, `SettingsView.tsx`, `PlayerBar.tsx`, `QueueDrawer.tsx`, `AddTrackToPlaylistDialog.tsx`, `PlaylistNameDialog.tsx` | None |
| Tauri config | `src-tauri/tauri.conf.json` | No change expected; same-origin fonts are already allowed |
| Browser entry/build config | `index.html`, `src/main.tsx`, `vite.config.ts` | No change expected |
| Backend/Rust | No files | No files |

The two existing reports and the design archive are read-only inputs. Do not modify them during implementation. Do not add dependencies or Rust changes for this phase.

## 7. Testing and validation strategy

### Automated frontend validation

1. Run `npm run build` (TypeScript check plus Vite production bundle).
2. Run `npm test` (Vitest).
3. Add focused App-level tests in `src/App.test.tsx`: default/recognized theme initialization, switching theme via SettingsView, persistence under the unchanged `anahata-theme` key, and legacy `light` → Parchment compatibility. Keep existing SettingsView callback test. Do not test by changing Zustand ownership.
4. Do not add Rust tests for CSS/theme-only work. If a Rust source file becomes affected, stop and scope the change; then run the relevant Rust test target and `cargo test --workspace` only if the change warrants it.

### Manual appearance/accessibility validation

- Cycle Obsidian, Parchment, and Midnight; verify selector `aria-pressed`, `document.documentElement.dataset.theme`, app rendering, reload persistence, and browser-only operation.
- Check foreground/background contrast for text (≥4.5:1) and meaningful UI boundaries/focus indicators (≥3:1) across base, raised, hover, selected/playing, accent-filled, disabled, danger, warning, and success states. Calculate composited colors where alpha is used; decorative dividers may be subtler only when they are not the sole control boundary.
- Keyboard-tab through the theme chooser, search, track actions, player, queue, dialogs, and settings. Verify a visible `:focus-visible` ring on all themes and no focus obscured by overlays.
- With `prefers-reduced-motion: reduce`, confirm CSS animations/transitions remain suppressed and `updateWithViewTransition` bypasses the native transition. Do not regress motion behavior while editing theme CSS.
- In Tauri at the declared minimum **800×550**, check sidebar/nav, search, track lists, player, queue overlay, dialogs, and Settings for clipping, scrolling, collisions, and accessible hit areas. Repeat at a normal desktop size.
- Browser-only: run Vite in a browser and confirm theme selection/persistence works without a Tauri backend; existing explicit backend-unavailable messaging remains intact.

### Tauri production build considerations

- Run the repository's Tauri production build (`npm run tauri -- build`) on a supported build host after the frontend checks. It runs the configured `npm run build` first.
- Confirm generated local font URLs load under production `font-src 'self' data:`; check the packaged app, not only Vite dev mode. Do not fetch fonts at runtime or loosen CSP to accommodate a remote host.
- Platform packaging may require native toolchains and OS libraries; record missing environment prerequisites rather than changing app code to bypass them.

### Phase 1 validation results

- `npm run build` passed after the final sizing change. Vite emitted all six local WOFF2 subset assets and the production CSS/JS bundle.
- `npm test` passed: 2 files, 28 tests.
- Browser checks passed at 800×550 and 1280×800: no layout overflow; theme changes persist across reloads; all three themes render; local fonts load without external requests; focus visibility and reduced-motion behavior are preserved. The minimum viewport also has no rendered buttons under 36px; SearchField is 44px, PlayerBar is 92px, and the browser-only alert Dismiss control is 36px.
- `npm run tauri -- build --no-bundle` passed and produced the optimized Windows release executable.
- `npm run tauri -- build` compiled the optimized executable but MSI bundling failed in WiX with `LGHT0311`: the branded product name contains `ā`, which is not representable in the configured Windows Installer code page 1252. The product name and installer encoding were not changed because that is outside the visual-foundation scope; packaged Tauri runtime behavior remains unverified.
- No Rust source changed, so Rust tests were not run.

## 8. Risks and unresolved decisions

1. **Source and fonts — resolved:** `variables.json` is restored and its 45 values match the verification report. The chosen font revisions, weights, WOFF2 subsets, fallbacks, and license notices are bundled locally.
2. **Contrast:** semantic `line` values are intentionally subtle but fail 3:1 as control boundaries. The `strong` role also misses 3:1 against hover/selected combinations. Keep the verified palette exact and use pairings/treatments that pass in actual states.
3. **Compact hit targets — resolved for implementation:** use 36px minimum pointer targets for compact icon actions and range inputs; retain larger component variants and documented visual dimensions.
4. **Search/navigation radius — resolved:** use 22px for the directly evidenced SearchField/NavItem instances rather than the generalized 20px summary note.
5. **Hard-coded colors:** white/black alpha utilities and white borders can fail to express Parchment states. Convert only presentation styles and verify each theme; avoid changing overlays' behavior or stacking.
6. **Font metrics and responsive layout:** new families can change wrapping and vertical rhythm; verify 800×550 after all font and size work.
7. **Current localStorage semantics:** retain theme IDs, the `anahata-theme` key, legacy `light` handling, effect timing, and warning behavior. No Zustand/database migration.
8. **Reduced motion/focus:** existing focus ring and reduced-motion behavior are regressions to preserve, not new features to replace.
9. **Scope boundary:** no artwork, screen/navigation redesign, auto-scan, queue/player behavior, persisted playback preferences, Rust API, dependency, remote font, or backend change.

## 9. Git checkpoints and commit procedure

Commit each completed implementation milestone independently, after its relevant validation:

1. `docs: restore original Figma design variables` — completed as `c311043`.
2. `feat(ui): add local Resonance typography` — completed as `2215adc`.
3. `feat(ui): implement Resonance semantic themes` — completed as `c4b5743`.
4. `feat(ui): add Resonance spacing and component tokens`.

Before **every** future implementation commit:

1. Inspect `git status` and confirm only intended milestone files are changed.
2. Review the complete diff (including untracked files).
3. Run validation relevant to that milestone and review the results.
4. Stage only that milestone's files by explicit path; never stage unrelated changes.
5. Commit with the descriptive message above (or a more precise equivalent).
6. Verify the new commit and inspect the remaining working-tree status.

The plan itself is committed as `989a080`. Do not amend, push, create a PR, or merge implementation commits without explicit approval.

## 10. Phase 1 acceptance checklist

- [x] Existing theme IDs (`obsidian`, `parchment`, `midnight`), `anahata-theme` key, legacy `light` behavior, and SettingsView switching remain intact.
- [x] All 45 palette values are reconciled to the raw variables export and mapped into the existing CSS/Tailwind architecture without a parallel token system.
- [x] Raised, muted, selected, hover, border, accent/on-accent, and danger/warning/success roles are distinct and correctly used.
- [x] Contrast is checked on actual composed component states: text ≥4.5:1; meaningful UI edges and focus visibility ≥3:1.
- [x] Fredoka, Nunito, and IBM Plex Mono use approved local licensed files, weight ranges, subsets, fallbacks, and notices; no runtime remote font fetching.
- [x] Spacing/radius scale values remain distinct from component variants; screen TrackRows stay 52px and reusable TrackRow variants 64px.
- [x] 36px global control token is not forced onto 40–44px component variants; compact action and range hit targets use the resolved 36px minimum.
- [x] Search/NavItem radius conflict is explicitly resolved using the more specific 22px screen evidence; component radii remain specific rather than forced into one global radius.
- [x] Theme behavior works in all three themes in browser-only mode; the production release executable builds and no CSP widening is needed for local fonts.
- [ ] Packaged Tauri runtime behavior is checked; MSI packaging is currently blocked by WiX code-page 1252 rejecting `ā` in the existing branded product name.
- [x] Keyboard focus remains visible; reduced-motion behavior remains intact.
- [x] `npm run build` and `npm test` pass; relevant Rust tests are run only if Rust source is actually affected.
- [x] 800×550 and normal-size layouts are visually checked; no clipping, overflow, or inaccessible controls.
- [x] No functionality, backend, queue, scan, or persistence behavior changed; only approved design-system presentation changed.
- [x] Each milestone has a separate commit checkpoint and was reviewed, validated, selectively staged, committed, and verified; no unrelated changes were committed.
