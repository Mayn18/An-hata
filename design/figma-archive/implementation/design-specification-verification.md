# Anāhata — Resonance Redesign: Design Specification Verification

> **Partly superseded (2026-12-03):** statements here that surfaces are opaque with blur only on the Now Playing glow, and the plum/coral/mint theme names, come from stale Direction-page wording. The approved design uses translucent glass on the floating layer and graphite/orange, parchment/rust and teal/cyan themes. See `../README.md` and `../screens/additional-frame-specs.md`.

## Scope and evidence labels

This report verifies the extracted archive and the existing app styling contract. It does not implement Phase 1 or modify the previous [implementation mapping](implementation-mapping.md).

**Confidence labels**

- **Confirmed** — stated in an archived source file or explicit Figma-exported value.
- **Strongly supported** — repeated across independent archive sources, or directly represented in exported screen context.
- **Inferred** — a practical interpretation of incomplete or conflicting evidence.
- **Unverified** — the archive does not establish the fact, or sources conflict without enough evidence to resolve them.

The archive is not present in the active redesign worktree. It was inspected read-only from the existing sibling worktree at `C:\Users\Mayuresh\Documents\Repo\An-hata\design\figma-archive`; no archive files were copied or changed. The report is created in the current worktree.

## 1. Verified typography specification

| Use | Verified family and archive evidence | Confidence |
|---|---|---|
| Titles and headings | **Fredoka**. The Direction & System annotation explicitly says “Fredoka for titles and headings.” All three available screen-context exports use Fredoka, including a 19px Medium heading and a 32px SemiBold title. | **Confirmed** |
| UI text | **Nunito**. The Direction & System annotation explicitly says Nunito for UI text. Screen contexts use Nunito for body, strong body, captions, overlines, buttons, and small text. | **Confirmed** |
| Time codes | **IBM Plex Mono**. The Direction & System annotation explicitly names it; screen contexts show 12px Regular timecode text. | **Confirmed** |

The available screen contexts include these concrete style examples (not a complete global text-style export):

| Context style name | Family | Size / weight / line height | Confidence |
|---|---|---|---|
| Title / 30 | Fredoka | 32px / 600 / 38px; letter spacing about -0.3px | **Strongly supported** |
| Heading / 18 | Fredoka | 19px / 500 / 26px | **Strongly supported** |
| Body strong / 14 | Nunito | 14px / 700 / 20px | **Strongly supported** |
| Body / 14 | Nunito | 14px / 500 / 20px | **Strongly supported** |
| Caption / 12 | Nunito | 12px / 500 / 16px | **Strongly supported** |
| Overline / 11 | Nunito | 11px / 800 / 16px; 1px letter spacing | **Strongly supported** |
| Button / 13 | Nunito | 13px / 800 / 18px | **Strongly supported** |
| Small / 13 | Nunito | 13px / 500 / 18px | **Strongly supported** |
| Timecode / 12 | IBM Plex Mono | 12px / 400 / 16px | **Strongly supported** |

**Newsreader / Instrument Sans / IBM Plex Mono** is not supported by the archive: searches of the archive text, XML, and JSON found no Newsreader or Instrument Sans reference. IBM Plex Mono is supported. **Fredoka / Nunito / IBM Plex Mono** is the specification supported by both the design annotation and every available screen-context export. The “actual” families here mean the named design intent; formal Figma text styles were not retrieved, and the rendered font binaries are not included.

### Font files, licensing, and packaging

- **Confirmed:** the archive contains no `.woff`, `.woff2`, `.ttf`, or `.otf` files and no font license files. The Direction & System page calls Fredoka and Nunito Google Fonts and explicitly says they must be bundled with the app.
- **Confirmed from the font projects’ upstream license files:** Fredoka, Nunito, and IBM Plex Mono are distributed under SIL Open Font License 1.1. OFL permits embedding and bundling with software, provided the copyright notice and license accompany the font. IBM Plex declares “Plex” as a reserved font name; do not rename a modified font to use a reserved name.
- **Strongly supported:** local bundling is practical. The app builds a local Vite bundle, and the current Tauri CSP permits fonts from `'self'` and `data:`. A later implementation can add local font files and their notices without adding a remote font dependency. The archive itself does not select exact font files, axes, subsets, or a revision.

Upstream license references checked for this report: [Fredoka OFL](https://raw.githubusercontent.com/google/fonts/main/ofl/fredoka/OFL.txt), [Nunito OFL](https://raw.githubusercontent.com/google/fonts/main/ofl/nunito/OFL.txt), and [IBM Plex Mono OFL](https://raw.githubusercontent.com/google/fonts/main/ofl/ibmplexmono/OFL.txt).

## 2. Verified spacing, sizing, radii, and layout

### Actual scale variables

The `Scale` collection in `variables.json` contains exactly these 12 retrieved variables. These are scale tokens, not proof that every component uses the corresponding value.

| Token | Value | Confidence |
|---|---:|---|
| `space/1`–`space/7` | 4, 8, 12, 16, 24, 32, 48px | **Confirmed** |
| `radius/s`, `radius/m`, `radius/l` | 6, 8, 12px | **Confirmed** |
| `size/control` | 36px | **Confirmed** |
| `size/row` | 52px | **Confirmed** |

### Component measurements versus tokens and annotations

The component page XML records variant bounds; the three screen-context exports also contain concrete component instance dimensions. They show that a token, a reusable component variant, and an instance in a particular screen are not always the same size.

| Family / element | Component-page variant bounds | Screen-context or direction evidence | Interpretation |
|---|---|---|---|
| Cover | 160×160px family symbol | Sample cover instances include 26px and 44px thumbnails. | **Confirmed:** symbol and example sizes differ by use. |
| Button | 40px high. Default variant widths are 107px (Primary/Danger/Ghost) and 109px (Secondary); loading variants are 128px or 130px. | A shown primary “Play loaded” action is 36px high with a 20px radius. | **Confirmed:** the variant family is 40px high; a screen instance is 36px. |
| IconButton | 40×40px for Default, Hover, Focus, On, Disabled. | The archive also uses smaller icon glyphs/affordances; those do not establish the clickable hitbox. | **Confirmed** for component variants. |
| NavItem | 192×44px for Default, Hover, Selected, Focus. | Songs-screen sidebar nav instances are 36px high; their code uses 22px rounding. | **Confirmed:** family variant and screen instance differ. |
| TrackRow | 820×64px for Default, Hover, Selected, Playing, Focus. | `size/row=52px`; Songs and Add-to-playlist screen contexts render 52px-high rows. The Direction & System annotation also says “Row height 64.” | **Unverified as a single canonical row height:** 52px is the scale token and concrete screen-instance height; 64px is the reusable component variant and an annotation. |
| SearchField | 360×44px for Empty, Focus, Filled, Loading. | Screen-context code shows a 360×44px field with 22px radius. | **Confirmed** |
| MenuItem | 232×38px for Default, Hover, Danger, Disabled. | Screen-context code shows menu rows at 38px with 12px radius. | **Confirmed** |
| QueueRow | 296×60px for Default, Hover, Dragging, Focus. | Direction annotation describes a 320px docked queue panel, with overlay behavior in narrow windows. | **Confirmed** for row variant; 320px is panel guidance, not row width. |
| PlayerBar | Regular 1100×92px and Compact 800×92px; each size has Playing, Paused, Idle, Error. | Screen contexts show 92px height and a 36px pill radius. | **Confirmed** |
| Toast | 440×54px for Success, Info, Error. | Direction annotation specifies one overlay shadow for menus, dialogs, and toasts. | **Confirmed** |

### Radius values and their status

Only **6px, 8px, and 12px** are retrieved as Scale variables. The other requested radii are not variables in that collection.

| Value | Evidence and applicable use | Confidence |
|---:|---|---|
| 6px | `radius/s` Scale token. | **Confirmed token** |
| 8px | `radius/m` Scale token. | **Confirmed token** |
| 12px | `radius/l` Scale token; Direction & System assigns it to menu rows; MenuItem screen/component context uses it. | **Confirmed token and menu-row use** |
| 20px | Direction annotation assigns it to buttons/search/nav; screen context directly uses it on a primary button and queue control. | **Confirmed component/annotation value**, but not a Scale token. |
| 22px | Screen contexts directly use it on SearchField, sidebar navigation, TrackRow, and the context-menu surface. Direction annotation instead groups search/nav under 20px. | **Confirmed in exported screen instances; conflict with summary annotation**. |
| 28px | Direction annotation assigns it to panels/dialogs; screen contexts use it on the sidebar and main content panels. | **Confirmed component/annotation value**, not a Scale token. |
| 36px | Direction annotation assigns it to the player pill; screen-context PlayerBar uses it. | **Confirmed component value**, not a Scale token. |

The screen contexts also contain some localized radii outside this list. Do not infer that the five annotated component radii are exhaustive.

### Hit targets and responsive layout

- **Unverified/conflicting:** the sizing annotation requires hit targets of at least 36px, while the accessibility note says targets are at least 32px high. Screen code includes a 28×28px playlist-add affordance; the archive does not establish whether its visible shape sits inside a larger hit area. Icon glyph dimensions are not hitbox dimensions.
- **Strongly supported recommendation:** use 36px as the minimum implementation hit area unless you approve a smaller exception, then check every compact icon action. This follows the larger sizing annotation but requires confirming the 28px affordance.
- **Confirmed as intended layout guidance:** minimum window 800×550; at 800 the sidebar becomes a 64px icon rail, Album column is removed, and the queue overlays the right 320px; at 1100 the sidebar is full and the queue docks; at 1440+ the table gains room and the queue remains docked.
- The screen inventory independently includes 800×550 and 1440×900 frames. These are design targets, not evidence that responsive behavior has been implemented or user-tested.

## 3. Complete semantic color mapping

`variables.json` contains 45 exact color variables (15 per theme). `hex` values below are the archive’s derived 8-bit representations of the retrieved normalized RGBA values. The `Color` collection has the Obsidian mode; Parchment and Midnight are parallel collections because the Starter-plan extraction allowed one mode per collection.

| Semantic role | Obsidian | Parchment | Midnight | Proposed CSS role |
|---|---|---|---|---|
| `bg` | `#0F1016` | `#F7F3EB` | `#0C1115` | Existing `--color-background` |
| `surface` | `#18191F` | `#FDFAF4` | `#151A1F` | Existing `--color-surface` |
| `raised` | `#212229` | `#FFFEFD` | `#1E2428` | Add a raised-surface custom property |
| `hover` | `#2B2C33` | `#EAE6DD` | `#282D32` | Existing `--color-surface-hover` |
| `selected` | `#482C1B` | `#FFD9CE` | `#0A3B40` | Add a selected-state custom property |
| `line` | `#34363E` | `#DCD7CD` | `#31383E` | Existing `--color-border` / divider role |
| `strong` | `#6B6E7B` | `#908A7D` | `#65707A` | Add a stronger border/control-edge role |
| `ink` | `#F2F3F8` | `#1F1A10` | `#F0F4F7` | Existing `--color-ink` |
| `ink2` | `#DBDDE9` | `#312D25` | `#D6DFE8` | Add/retain a distinct secondary-text role |
| `ink3` | `#B4B7C2` | `#59554B` | `#AFB9C1` | Existing `--color-secondary` can map here as muted text |
| `accent` | `#FA934E` | `#AA3606` | `#47C5D2` | Existing `--color-primary` / Tailwind `primary` |
| `onAccent` | `#241004` | `#FFFFFF` | `#001B1E` | Add an accent-foreground role; do not assume background is always equivalent |
| `danger` | `#FE8A88` | `#A43A3D` | `#FE8A88` | Existing `--color-danger` |
| `warning` | `#EEC469` | `#7A5B01` | `#EEC469` | Existing `--color-warning` |
| `success` | `#72D699` | `#006F3D` | `#72D699` | Add a success role |

### Relationship to the app’s current styling

The app already defines Obsidian, Parchment, and Midnight selectors in `src/index.css`, and `App.tsx` already uses theme IDs `obsidian`, `parchment`, and `midnight` with the `anahata-theme` localStorage key. Preserve those IDs and that key. The current CSS palette values differ from the Figma values; the redesign is a retuning of an existing theme architecture, not a reason to add another styling system.

Map Figma roles onto the existing semantic CSS custom-property/Tailwind pattern in `src/index.css` and `tailwind.config.js`. Keep `accent` mapped to the existing `primary` utility if that avoids call-site churn, but use Figma’s separate `onAccent` value for accent-filled controls. Add only the missing semantic roles (`raised`, `selected`, stronger edge, distinct `ink2`, `onAccent`, `success`) where required. `ink2` and `ink3` are distinct values; collapsing both into the current single secondary color loses design information.

The current `glass-fill`, `glass-edge`, and ambient-gradient properties do not correspond to named semantic Figma variables. Direction notes say surfaces are opaque for predictable contrast and that the only blur is the Now Playing glow. Keep these effects separate from the 45 color tokens and treat them as explicit surface/effect decisions, not alternate theme colors.

**Contrast evidence:** the Direction & System page states text ≥4.5:1 and UI edges ≥3:1. It records lowest text contrast figures per palette (Obsidian: ink2 7.5:1, ink3 4.9:1; Parchment: ink2 7.2:1, ink3 5.4:1; Midnight: ink2 5.8:1, ink3 4.9:1) and other selected color-pair results. These are **Confirmed as Figma annotations**, not independently recomputed measurements in this report. Recheck actual text/edge combinations during implementation.

## 4. Component families and variants

The archive confirms **10 component families, 57 variant instances, and 35 icon symbols**. The list and states below come from `component-inventory.json`; dimensions come from `page-02-components.xml`. Standalone detailed component context was not retrieved, so state names are verified but behavior beyond the screen-context examples should not be invented.

| Family | Variants / states | Recorded size |
|---|---|---|
| **Cover** | No variants recorded. | Family symbol 160×160px; screen examples use 26px and 44px instances. |
| **Button** | Primary, Secondary, Ghost, Danger × Default, Hover, Focus, Disabled, Loading. | 40px high; content-dependent width 107/109px, loading 128/130px. |
| **IconButton** | Default, Hover, Focus, On, Disabled. | 40×40px. |
| **NavItem** | Default, Hover, Selected, Focus. | 192×44px variant; screen instance is 36px high. |
| **TrackRow** | Default, Hover, Selected, Playing, Focus. | 820×64px family variant; screen instances are 52px high. |
| **SearchField** | Empty, Focus, Filled, Loading. | 360×44px. |
| **MenuItem** | Default, Hover, Danger, Disabled. | 232×38px. |
| **QueueRow** | Default, Hover, Dragging, Focus. | 296×60px. |
| **PlayerBar** | Regular/Compact × Playing, Paused, Idle, Error. | Regular 1100×92px; Compact 800×92px. |
| **Toast** | Success, Info, Error. | 440×54px. |

The 35 symbols are Lucide-style icons (24×24 symbols in the component metadata) and include navigation, library, player, queue, playlist, keyboard, and artist actions. The Direction & System annotation specifies Lucide at 1.75px stroke.

**Cover specification requires a product decision:** the Design direction says each album receives a colorful cover generated from its name, and Now Playing glow matches that cover. The same page’s “Needs backend work” list separately includes artwork. The SVG inventory contains exported design SVGs (including colorful sample cover shapes), not user-library raster covers or a documented generation algorithm. Thus name-derived cover art is **Strongly supported as the intended visual direction**, but whether implementation should generate covers entirely in the UI or retrieve/cache real embedded artwork is **Unverified**. Do not assume a backend artwork pipeline solely because artwork tables or the annotation exist.

## 5. Confirmed versus inferred design decisions

### Confirmed or strongly supported

- The intended visual direction is a rounded, warm, content-first local music player with three named themes, colored album-cover graphics, and accessible keyboard-reachable controls.
- The two individually exported PNGs are `01 Songs` and `02 Songs · context menu`; all 37 top-level frame names, dimensions, hierarchy summaries, and frame-level reactions are recorded.
- Three screens (`01 Songs`, `02 Songs · context menu`, `03 Add to playlist`) have structured context exports. The Add-to-playlist screenshot itself is unavailable.
- Track actions in the direction page are one ellipsis menu per row (also right-click and Shift+F10), with Play, Play next, Add to queue, and Add to playlist; queue-add remains visible on hover. Search-this-artist/album actions appear in the context-menu screen export.
- The prototype/direction page proposes shortcuts: Space play/pause; Ctrl+Left/Right previous/next; Ctrl+Up/Down volume; M mute; S shuffle; R repeat; Q queue; Ctrl+K or `/` search; Enter play; Shift+Enter play next; Shift+F10 track menu; Alt+Up/Down queue movement; Ctrl+N new playlist; Escape close/back. It says shortcuts are suspended while typing in a field. **These are proposals, not existing behavior:** the archive says only Ctrl/Cmd+K exists in the app; prototype evidence wires only Q, Ctrl+K, Escape, and clickable paths and does not test audio.
- The queue design proposes a 320px docked panel, overlay in narrow windows, current/now-playing item pinned, drag handles plus arrow buttons and Alt+Up/Down, and clear confirmation. `anahata-player` remains queue owner; no redesign of that ownership is proposed here.
- The Songs list explicitly discloses the 200-row cap and labels the action “Play loaded (200).” The archive calls full-library playback beyond 200 a backend change.
- The direction page explicitly labels which interactions are UI over existing commands and which require backend work; details are summarized below.

### Inferred, incomplete, or conflicting

- The `TrackRow` 52/64 discrepancy is not safely reducible to one value: the retrieved scale token and concrete screen rows say 52px; the reusable family variants and direction annotation say 64px. Use 52px for the screen layout if matching the exported Songs contexts; ask whether the reusable component’s 64px variant is deliberate or stale before creating a global row-height rule.
- The scale’s 36px control token, 36px screen nav/primary-action instances, 40px Button/IconButton variants, 44px SearchField/NavItem variants, and 40–44px direction annotation represent different levels/uses. Do not force all controls to one height.
- The radius annotation says 20px for buttons/search/nav, while screen contexts show 20px on primary buttons and queue controls but 22px on SearchField, sidebar NavItems, TrackRows, and a context-menu surface. For exact displayed screens, the exported context is the more specific evidence; whether these overrides are intentional is still unverified.
- The ≥36px and ≥32px hit-target notes conflict, and some icon affordances appear smaller. The archive does not expose a complete hit-area map.
- The archive’s page-level hierarchy has no proof for every child-node interaction. `go:*` labels and grouped flow names are not evidence of connected routes; frame-level reactions cover only 17 reactions across 16 frames.
- Some planned states are proposals rather than current implementation requirements; do not treat prototype timeouts as real scan completion. The native database-error/folder-picker drawings are references only; the OS controls those dialogs.

### Backend dependencies explicitly identified in the Figma direction page

**Marked as requiring backend work:** full-library playback beyond the first 200 tracks; queue paging; queue persistence; removing a library folder; playlist reordering; artwork; and saved volume/shuffle/repeat.

**Marked as UI over existing commands:** Now Playing; album and artist views using existing search; clear-queue confirmation; remove-track undo by re-adding to the end; scan status in the sidebar. This wording exposes tradeoffs: the designed album/artist pages accept what existing text search returns, not exact album/artist identity. Ask before adding stronger data semantics than the Figma proposal specifies.

These are archive claims, not proof that those capabilities now exist in the app. Preserve the Rust-owned queue even if queue paging or queue persistence is later added. Queue persistence is a player/backend change; a frontend-only queue cache would not satisfy it.

## 6. Unresolved questions requiring approval

1. **Track rows:** should the actual library screen use the 52px instance height while retaining a 64px reusable variant, or should the shared TrackRow family be normalized to 64px?
2. **Hit targets:** should 36px be the hard minimum, or are 32px/28px controls permitted where Figma shows a compact affordance? If an affordance is visually 28px, should its clickable area extend beyond that visual?
3. **Radii:** should exported 22px SearchField/NavItem/TrackRow/context-menu radii override the 20px Direction & System summary for those components?
4. **Covers/artwork:** are deterministic covers generated from album names the intended product behavior, are real embedded/local artwork and a Rust delivery path required, or should generated covers be a fallback for real artwork? The archive gives evidence for both generated cover direction and “artwork” backend work but no retrieval contract.
5. **Album/artist views:** accept the Figma’s “existing search under the hood” behavior, or require exact album-ID/artist-ID results and corresponding backend queries?
6. **Queue scope:** should full-library playback exceed 200 tracks, should the queue be paged, and should queue state persist across app restarts? Confirm the desired semantics; Rust remains authoritative in all cases.
7. **Library/playlist capabilities:** include folder removal and playlist-track reordering? Both are explicitly called backend work in the Figma direction, but are not current APIs.
8. **Saved playback settings:** persist volume, shuffle, and repeat as proposed, or retain current startup defaults/in-memory behavior?
9. **Shortcuts:** approve the proposed bindings and input-field suspension as written, including potentially conflicting global volume, navigation, and playback keys?
10. **Fonts:** approve locally bundling the three OFL fonts, including source revision, weight/axis subset, license notices, and any static versus variable font choice?
11. **Cover generation:** if generated rather than retrieved, what stable mapping should album names use to choose pattern/color, and how should theme changes affect the cover and matching Now Playing glow? No algorithm is present in the archive.

## 7. Recommended final specification for Phase 1

For the design-system foundation only:

1. **Preserve existing identifiers:** `obsidian`, `parchment`, `midnight`, and `anahata-theme`. Retune values without introducing a second theming system or changing preference persistence.
2. **Use the 45 retrieved Figma colors exactly** from the table above. Add semantic CSS properties only for roles not represented distinctly today; maintain alpha-capable Tailwind color mappings. Do not infer semantic colors from the screenshots.
3. **Keep the retrieved Scale collection exact:** spacing 4/8/12/16/24/32/48; radius tokens 6/8/12; `size/control=36`; `size/row=52`. Do not silently relabel these values as every component’s physical bounds.
4. **Keep component dimensions explicit and component-scoped:** Button 40px, IconButton 40px, SearchField 44px, NavItem 44px family/36px Songs-screen instance, TrackRow 64px family/52px screen instance, MenuItem 38px, QueueRow 60px, PlayerBar 92px, Toast 54px. Confirm the row and radius decisions before standardizing shared classes.
5. **Use screen-specific radii where the archive provides direct code:** primary CTA/queue control 20px; search/nav/track-row instances 22px; menu rows 12px; panels 28px; player pill 36px. Keep the 6/8/12 variables as actual scale tokens. The 20-vs-22 discrepancy remains an owner decision, not a license to rewrite the archive’s values.
6. **Set 36px as the provisional interactive minimum** because it is the larger explicit sizing target, but do not claim all current Figma hitboxes satisfy it until the 28px affordances and ≥32px note are reconciled.
7. **Typography:** Fredoka headings, Nunito UI, IBM Plex Mono timecodes; bundle locally from upstream OFL-licensed distributions with notices if approved. No remote font fetching.
8. **Use opaque semantic surfaces and the existing CSS/Tailwind architecture.** Reserve blur for the Now Playing glow per the direction note; do not map glass/ambient effects as extra theme colors.
9. **Keep phase 1 visual-only:** no artwork API, queue behavior, settings persistence, or new screen/backend behavior is part of the token foundation. For cover implementation later, get the generated-versus-retrieved-artwork decision first.
10. **Validate in all themes and at component states:** verify text ≥4.5:1 and UI edges ≥3:1 against actual background/surface/selected combinations. Figma’s documented ratios are reference assertions, not a substitute for checking the implemented CSS.

## 8. Archive limits and exact supporting references

### Coverage limitations

- The archive records 37/37 top-level metadata/runtime summaries, but only 3/37 structured design-context exports and 2/37 individual screen PNGs. Three context requests failed and 31 were not retrieved; four screenshot requests failed and 31 were not retrieved.
- The page XML retains hierarchy, text labels, frame bounds, and the retrieved reactions; it does not provide equivalent computed fill/text/effect styles for every node.
- Standalone component context, formal global text styles, formal effect styles, and child-node prototype reactions were not retrieved. Code Connect component metadata was unavailable on the extraction plan.
- There are 148 SVG files but no retrieved source raster fills or font binaries. The exported SVG covers are sample design assets, not evidence of library artwork retrieval.
- The direction page says the design was not user-tested or screen-reader-tested; hover/smart-animate interactions were not run in Present mode.
- The checked upstream font license files establish licensing terms, not the exact font binaries/versions intended by the archive.

### Archive files supporting this report

- [Archive README](../README.md) — extraction status, coverage, documented scale, font, component, and limitation summary.
- [Manifest](../manifest.json) — overall screen, variable, component, asset, and prototype coverage.
- [Direction & System page XML](../metadata/page-01-direction-system.xml) — typography/layout/color/contrast/interaction annotations, backend gaps, responsive notes, shortcuts, and confidence caveats.
- [Component page XML](../metadata/page-02-components.xml) — icon symbol and component-family dimensions/variant bounds.
- [Screen/prototype page XML](../metadata/page-03-screens-prototype.xml) — returned frame hierarchy, labels, dimensions, and frame-level reactions.
- [Figma variables](../design-system/variables.json) — exact RGBA values, collections, modes, and scale variables.
- [Design-system summary](../design-system/design-system-summary.json) — summarized type, dimension, contrast, radius, and effect annotations.
- [Component inventory](../components/component-inventory.json) — all 10 families, 57 variants, and 35 icons.
- [Screen inventory](../screens/top-level-screens.json) and [extraction status](../screens/extraction-status.json) — all 37 frame IDs/names and per-screen coverage.
- [Songs context](../screens/01-songs-node-2-2.design-context.txt), [context-menu context](../screens/02-songs-context-menu-node-2-490.design-context.txt), and [Add-to-playlist context](../screens/03-add-to-playlist-node-2-1006.design-context.txt) — generated layout/style code and concrete component instance sizes.
- [Songs PNG](../references/screens/01-songs.png) and [context-menu PNG](../references/screens/02-songs-context-menu.png) — the only individual screen images available.
- [Asset inventory](../assets/asset-inventory.json) and [context asset index](../assets/context-assets.json) — downloaded SVG and screenshot coverage.
- [Prototype README](../prototypes/README.md), [starting points](../prototypes/flow-starting-points.json), [reactions](../prototypes/screen-reactions.json), and [navigation labels](../prototypes/navigation-labels.json) — evidence limits and observed top-level interactions.
- [Extraction attempts](../metadata/extraction-attempts.json) — exact failed-operation and plan-limit record.

### App files checked for the existing styling contract

- [App.tsx](../../../src/App.tsx) — theme identifiers, storage key, and current shell.
- [index.css](../../../src/index.css) — existing CSS custom properties, theme selectors, surfaces, focus, and motion.
- [tailwind.config.js](../../../tailwind.config.js) — current semantic CSS-variable color mapping.
- [tauri.conf.json](../../../src-tauri/tauri.conf.json) — local font CSP allowance.

**Git checkpoint:** the prior implementation mapping was committed separately as `403caff` (`docs: add Resonance redesign implementation mapping`). This verification report is intended for its own commit; no application code or archive content has been changed.
