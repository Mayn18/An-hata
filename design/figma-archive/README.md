# Anāhata Figma Design Archive

Source: [Anāhata — Resonance Redesign](https://www.figma.com/design/XjWeLfWNPwhvpm56pBiSxl/An%C4%81hata-%E2%80%94-Resonance-Redesign)

This is a local design reference, not an implementation. No application source or behavior was changed.

## Extraction summary

| Area | Result |
|---|---|
| Figma pages | All 3 pages inspected and page metadata preserved |
| Screen frames | All 37 top-level frames indexed; frame dimensions and frame-level reactions recorded for all 37 |
| Per-screen structured design context | 3 of 37 (`01 Songs`, `02 Songs · context menu`, `03 Add to playlist`) |
| Individual screen PNGs | 2 of 37 (`01 Songs`, `02 Songs · context menu`); the full Screens & Prototype page image is also retained |
| Design variables | 57 variables in 4 collections, including all 45 color values for Obsidian, Parchment and Midnight and 12 scale values |
| Components | 10 families, 35 icon symbols and 57 recorded variant instances |
| Prototype | All 5 starting points and 17 top-level frame reactions across 16 frames |
| Assets | 148 SVG files downloaded; no source raster fills were returned |

The archive remains **partial**. The Figma Starter-plan MCP call limit was reached during the next screen batch. Further MCP reads were stopped at that point. Per-frame statuses and exact failures are in [screens/extraction-status.json](./screens/extraction-status.json) and [metadata/extraction-attempts.json](./metadata/extraction-attempts.json).

## Navigating the archive

- [manifest.json](./manifest.json) is the generated file inventory and coverage overview.
- [screens/top-level-screens.json](./screens/top-level-screens.json) is the authoritative 37-frame list with Figma node IDs.
- [screens/extraction-status.json](./screens/extraction-status.json) records metadata, context and screenshot coverage frame by frame.
- [metadata/page-01-direction-system.xml](./metadata/page-01-direction-system.xml) and [metadata/page-03-screens-prototype.xml](./metadata/page-03-screens-prototype.xml) preserve the full returned page hierarchies.
- [metadata/page-03-runtime-details.json](./metadata/page-03-runtime-details.json) preserves runtime frame summaries, starting points, reactions and all variables retrieved in the same Figma read.
- [components/component-inventory.json](./components/component-inventory.json) records the component families, variants and IDs.
- [design-system/variables.json](./design-system/variables.json) contains the actual variable IDs, collections, modes, scopes and values. The `hex` and `rgb8` fields are computed from the exact normalized RGBA values returned by Figma.
- [design-system/design-system-summary.json](./design-system/design-system-summary.json) records source annotations for type, spacing, radii, effects and accessibility.
- [prototypes/](./prototypes/) contains five flow starting-point records and the full set of frame-level reactions.
- [assets/asset-inventory.json](./assets/asset-inventory.json) and [assets/context-assets.json](./assets/context-assets.json) index downloaded SVGs and their source contexts.
- [references/](./references/) contains available PNG references; only the 01 Songs and context-menu frames have individual exports.

## Screens and references

All 37 frames appear in `screens/top-level-screens.json`. The complete hierarchy, IDs, positions and dimensions returned by Figma are preserved in `metadata/page-03-screens-prototype.xml`. `metadata/page-03-runtime-details.json` adds the top-level frame dimensions, layout mode and direct reactions.

Detailed design-context text was retrieved for:

1. `01 Songs` — node `2:2`
2. `02 Songs · context menu` — node `2:490`
3. `03 Add to playlist` — node `2:1006`

Individual PNGs are available for nodes `2:2` and `2:490`. The screenshot for `2:1006` and the context/screenshot attempts for `2:1508`, `2:1936` and `2:2253` were blocked by the MCP limit. The remaining frames were not individually attempted after the limit. No frame has been marked complete without a corresponding file.

The browser check reached a Figma sign-in wall (“Get started for free to view this file”), so it could not provide alternate exports. To fill the screenshot gap manually, sign in to Figma with an account that can view this file, open each frame by its node ID, select the frame itself, use the right-sidebar **Export** section to export PNG at its natural size, and save it under `references/screens/` using the matching screen filename. Do not crop the full-page reference to fabricate individual exports.

## Design system

The retrieved Figma variables comprise four collections:

- `Color` — 15 Obsidian color variables.
- `Color · Parchment` — 15 Parchment color variables.
- `Color · Midnight` — 15 Midnight color variables.
- `Scale` — 12 spacing, radius and size variables.

The raw floating-point RGBA values and Figma identifiers are preserved. HEX and 8-bit RGB are derived representations of those values, not screenshot estimates. The `Scale` collection contains space tokens `4, 8, 12, 16, 24, 32, 48`, radius tokens `6, 8, 12`, `size/control=36` and `size/row=52`.

The Direction & System page describes Fredoka headings, Nunito UI text and IBM Plex Mono time codes; radius values `12, 20, 22, 28, 36`; 64 px rows; 40–44 px controls; Lucide icons with 1.75 px stroke; and accessibility targets. Its sizing notes say hit targets are at least 36 px; its accessibility note separately says targets are at least 32 px high. These descriptive annotations are retained separately from the retrieved scale variables above; the archive does not assume the two sets are interchangeable. The source annotations are not a complete export of Figma text styles or effect styles. The three screen-context files contain additional per-screen typography and layout details.

## Components and assets

The component inventory covers Cover, Button, IconButton, NavItem, TrackRow, SearchField, MenuItem, QueueRow, PlayerBar and Toast. It records 57 variant IDs and states. Standalone detailed component context was not retrieved: Code Connect requires a Dev or Full seat, which is not available on the current Starter plan. Screen-context files do show component usage in the first three screens.

There are 148 locally downloaded SVG files: 20 from the earlier node `2:2` asset export (which reported truncation) and 128 from URLs already present in the three successful screen-context outputs. Their original SVG format is retained. The successful `download_assets` result for node `2:2` returned no raw uploaded raster images. No other screen subtree could be exported for additional assets after the MCP limit.

## Prototype evidence

Figma returned five page starting points and 17 reactions attached directly to 16 top-level screen frames. This includes the `Q` and `Ctrl+K` key routes on `01 Songs`, Escape/back reactions on several frames, and timed dissolve transitions on loading/scanning states. Exact triggers, actions, destinations and timings are in [prototypes/screen-reactions.json](./prototypes/screen-reactions.json).

Each file in `prototypes/flows/` keeps its starting point and relevant frame-level observations separate. Related frames are grouped by their names and are explicitly not asserted to form a connected route. Hotspot, child-node and component reactions were not retrieved; therefore these flow files are not complete interaction maps.

## Failed operations and limitations

- `get_variable_defs` initially returned “You currently have nothing selected.” Actual variable data was subsequently retrieved with the Figma Plugin API and saved.
- Broad Figma Plugin API node serialization first encountered a type-specific property error, then exceeded its 48,000-byte response limit. A narrower read successfully captured all 37 top-level frame summaries, 57 variables, page starting points and frame-level reactions.
- `get_design_context` for page/canvas node IDs `0:1` and `1:2` returned “You currently have nothing selected.”
- Figma Starter-plan call limit prevented further per-screen context, screenshot, component and asset requests. Calls were not retried after the limit.
- Code Connect component metadata requires a Dev or Full seat.
- The browser interface was not authenticated and required sign-in; no credentials were entered.
- No comments were returned in the earlier file-comments read.
- Formal Figma text-style/effect-style definitions, all child-level prototype links, individual references for 35 frames, and assets outside the 3 successful context exports remain unavailable in this archive.

See [metadata/extraction-attempts.json](./metadata/extraction-attempts.json) for exact errors and [manifest.json](./manifest.json) for the complete file inventory and status counts.
