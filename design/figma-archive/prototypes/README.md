# Prototype evidence

The Figma page exposes five starting points. Exact starting-point IDs and names are in [flow-starting-points.json](./flow-starting-points.json). The frame-level `reactions` arrays returned by the Plugin API are preserved in [screen-reactions.json](./screen-reactions.json).

## Flow records

- [Play, queue and add to playlist](./flows/flow-01-play-queue-add.json) — starts at `2:2`.
- [Find an album or artist](./flows/flow-02-find-album-artist.json) — starts at `2:2471`.
- [Manage playlists](./flows/flow-03-manage-playlists.json) — starts at `2:3451`.
- [First run and library setup](./flows/flow-04-first-run-library-setup.json) — starts at `2:9810`.
- [Settings and rescan](./flows/flow-05-settings-rescan.json) — starts at `2:8618`.

The frame-level API read found 17 reactions across 16 frames. Examples include `Q` and `Ctrl+K` navigation from `01 Songs`, Escape/back actions, and timeout-driven transitions for loading/scanning states. The raw trigger/action objects retain Figma node IDs and transition timings.

[navigation-labels.json](./navigation-labels.json) indexes 25 unique `go:*` layer names across 529 nodes in the preserved page metadata. These are names/annotations, not proof of prototype edges.

The flow JSON records list related frames by subject/name only; they do not claim those frames are connected or in a particular sequence. Child-node hotspots and component-instance reactions were not retrieved because the Starter-plan MCP limit was reached. Accordingly, the archive does not contain complete connected flow graphs.
