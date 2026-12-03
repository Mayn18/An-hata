# Additional frame specifications

Concise specifications for frames that have no per-screen design context or full-size PNG in this archive. They supplement, and do not replace, `01-songs-node-2-2.design-context.txt` and the metadata in `metadata/`.

**Evidence labels**

- **[M]** geometry and text recorded in `metadata/page-03-screens-prototype.xml`
- **[C]** CSS values in `01-songs-node-2-2.design-context.txt`
- **[B]** build parameters from the design-generation session, not re-exported from Figma
- **[P]** a screenshot in `references/screens/`

Hidden-layer flags, instance text overrides and per-frame effects are not in the XML. A statement without a label should be read as [M].

## Approved direction

| Theme | Description | Accent (on-accent) | Source |
|---|---|---|---|
| Obsidian (default) | Graphite, blue-black surfaces, orange accent | `#FA934E` (`#241004`) | `design-system/variables.json` |
| Parchment | Warm cream surfaces, rust accent | `#AA3606` (`#FFFFFF`) | same |
| Midnight | Deep teal-black surfaces, cyan accent | `#47C5D2` (`#001B1E`) | same |

The sidebar, player bar, menus, dialogs, toasts and compact queue overlay are translucent glass. The content layer (table, rows, covers, docked queue) is solid.

## Glass recipe

| Surface | Fill (token, alpha) | Background blur, Figma / CSS |
|---|---|---|
| Sidebar, 216 px, radius 28 | surface, 0.55 | 30 / 15 px [C] |
| Player bar, 92 px, radius 36 | surface, 0.58 | 32 / 16 px [C] |
| Compact queue overlay | surface, 0.68 | 40 [B] |
| Context menu, dialogs | raised, 0.70 | 40 [B] |
| Toast | raised, 0.70 | 36 [B] |

- **Edge:** 1 px inside stroke, a linear gradient. Dark themes run white 0.34, then 0.07 at 45%, then 0.16. Parchment runs white 0.95, then 0.5, then brown 0.10 [B]. The design context flattens this to a plain `rgba(255,255,255,0.34)` border [C].
- **Inner highlight:** 1 px at the top, white 0.16 on dark and 0.80 on Parchment [B].
- **Shadow:** `0 10 blur 32` black 0.32 on dark. On Parchment it is warm brown 0.16 [B]. The design context reports `0 10 16 0.32` [C].
- **Ambient glow:** three accent-bound ellipses behind the window, 520, 560 and 420 px, at alpha 0.20, 0.16 and 0.10 with layer blur 160 [B]. Frame-level position of the first is `-160, 5% of frame height`, for example 36 at 720 px, 45 at 900 px and 27.5 at 550 px [M].
- **Contrast:** text over the worst-case glass (glass over glow) was computed at 6.1:1 or better for the faint text colour and 11:1 or better for the secondary text colour in all three themes [B]. It was computed, not measured on a render.

## Shared shell (1100×720 frames)

- **Window:** body 1068×688 at 16,16. Sidebar 216 wide. Main starts at x=232 and is 836 wide, or 500 wide beside a docked queue.
- **Queue panel:** 320×688 at x=748.
- **Player bar:** 1068×92 at 16,612.
- **Sidebar contents:** brand, Songs, Albums and Now Playing (190×36), the playlist group (4 items), Settings and a library status line.

## Frames

**07 Albums** (`2:2471`). Page head "Albums · 96 albums". Cover grid of 194×258 cards (194×194 cover) in 3 columns at x = 24, 238 and 452, with row pitch 276. Card text is album, then "artist year · N tracks", for example "Ember Court · Sable & Fen 2023 · 9 tracks". The last card is "Unknown Album" by "Unknown Artist", 23 tracks.

**16 Queue open** (`2:6292`). Main narrows to 500, with a 320 queue panel on the right. Panel: "Queue / 12 up next · saved until you quit", NOW PLAYING card (Copper Tide, Juno Abara), UP NEXT list with "Clear", and the hint "Drag, use arrows, or Alt + ↑ ↓ to reorder". The table drops the Album column (# TITLE ARTIST TIME) and keeps "Showing 200 of 1,248 · more load as you scroll".

**19 Now Playing** (`2:8345`). Main holds a 536 pane and a 300 pane. Left pane: 340×340 cover at 98,62 over three blurred glow ellipses (300, 380 and 420), then an artist chip (`go:artist`, 100×26) and three text and control rows. Text recorded: "Copper Tide", "Juno Abara", "1:48", "4:17" and volume "80%". Right pane: seven 275×48 queue rows and a link "Edit queue (Q)", under "UP NEXT · 12".

**20 Settings** (`2:8618`). Page head "Settings / Appearance, music folders and shortcuts" with a "Keyboard shortcuts" button (163×36). Sections: Appearance (3 theme cards), Music folders (2 folders: "Music /home/you/Music Available 1,206 tracks · scanned 30 Nov", "Field Recordings /media/nas/field-recordings 42 tracks · scanned 28 Nov") and "Latest scan · complete, 1,248 files checked" with counts 36 Added, 4 Updated, 2 Moved, 1 Missing, 5 Duplicates, 3 Unsupported, 0 Errors, then "Also reported: 0 skipped · 0 removed from the index". **The theme card captions in the frame are stale** (see below); use the descriptions in the table above.

**31 Compact 800×550** (`2:11586`). Body 768×518. Sidebar collapses to a 64 rail with icon-only 44×36 items. Main 688 at x=80. Table 688×376, player bar 768×92 at 16,442.

**32 Compact · queue overlay** (`2:11957`). As 31 plus a 320×410 glass queue panel at 464,16 over the main area, with a back button (40×40) in its header.

**33 Wide 1440×900 · queue docked** (`2:12416`). Body 1408×868. Sidebar 216, main 840, solid docked queue 320 at x=1088. Player bar 1408×92 at 16,792. Page head 100 tall with pills "1,248 songs · 200 loaded", "96 albums", "4 playlists".

**35 Parchment · Songs** (`2:13405`) [P: `35-parchment-songs@0.6x.png`]. Same structure as 01, with Parchment tokens; selected row is a rust-tinted pill.

**36 Parchment · Now Playing** (`2:13827`). Same structure and text as 19, with Parchment tokens. No screenshot.

**37 Midnight · Songs** (`2:14097`) [P: `37-midnight-songs@0.6x.png`]. Songs list with the 320 queue panel docked at x=748 (main 500). Page head shows two pills (1,248 songs · 200 loaded, 96 albums). Search placeholder in this frame reads "Search your music".

**10b Playlist · track removed** (`2:3862`, at 1180,1936). Playlist "Night Watch · 14 tracks · 58 min" with the table (# TITLE ARTIST ALBUM TIME) and a toast (440×54 at 636,560) above the player bar. Toast wording is not in the metadata.

**18b Queue · reorder conflict** (`2:7799`, at 3540,2856). Same layout as 16, plus a two-line toast (440×62 at 636,560). Toast wording is not in the metadata.

**26b Albums · empty** (`2:10419`, at 4720,1016). Sidebar with no playlists and a library status "No music folders yet". Page head "Albums · 0 albums". Empty state: icon (40×40), "No albums yet", "Add a music folder and your albums will appear here." and a 170×36 button layer named `go:firstscan` (its label is not in the metadata).

## Superseded wording in the archived Figma text

These strings are kept unedited in `metadata/` as an export record and should not be used as direction:

- Direction page: "plum-black surfaces and a coral accent", "Obsidian (plum and coral, default)", "Midnight (deep teal and mint)".
- Direction page: "Surfaces are opaque… the only blur is the Now Playing glow." The approved design uses glass as above.
- Settings theme cards: "Dark plum, coral accent" should read "Graphite, orange accent", and "Deep teal, mint accent" should read "Deep teal, cyan accent".
- Annotation "rows 64 px": the row pitch in `01-songs.png` is 52 px, matching `size/row = 52`.

## Reference issues not to replicate

- In the 1100×720 frames (for example 01, 07 and 20) the player bar (y 612 to 704) overlaps the lower sidebar. The Settings item (y 596 to 632) is partly covered and the library status line (y 634 to 691) is fully covered. It is visible as a clipped "Settings" in `01-songs.png`. [M]
- The Obsidian ambient glow is on the strong side at the window edges. [P: `01-songs.png`]

## Not recovered

Full-size PNGs for 07, 16, 19, 20, 31, 32, 33, 36, 10b, 18b and 26b; Figma design context for all frames except 01, 02 and 03; toast wording on 10b and 18b; prototype reactions for 10b, 18b and 26b. The `35` and `37` PNGs are 0.6× exports, not natural size.
