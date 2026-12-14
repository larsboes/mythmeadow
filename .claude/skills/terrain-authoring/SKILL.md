---
name: terrain-authoring
description: Change district terrain, heights, gates and crossings. Use for region data and terrain rules, not scenery palettes.
metadata:
  paths: >-
    src/domain/regions/** src/domain/terrain/** src/domain/{zone,map,valley-map}.ts
    src/tests/domain/terrain*.ts scripts/terrain-report.ts
---

# Author a district

1. Run `bun run terrain` to find the district and its neighbors. Run `bun run terrain --legend` for symbols, walkability and gate keys from the [ground table](../../../src/domain/terrain/ground.ts). Do not maintain a second legend.
2. Run `bun run terrain "Frostpeak Pass"` with the target name. Inspect levels, pins and crossings before editing. In [region data](../../../src/domain/regions), row zero is north and column zero is west. Use rows, not coordinate predicates. Keep scenery reads in the [registry](../../../src/domain/regions/index.ts).
3. Match elevations across every border gap. Close other shared edges with thickets or crags. Give long borders multiple gaps. Each stair must have exactly one walkable landing one level higher. Put higher ground north or west to show the cliff. Put a pool beneath a waterfall.
4. Keep landmarks, forage and spawns reachable. Declare gated rewards in `FORAGE_SPOTS` and use existing progress for access. For new or expanded districts, follow [save compatibility](../save-and-coop-check/SKILL.md). Register each new zone once and keep world rectangles disjoint.
5. Rerun the summary and each changed district report. Investigate reported problems even if the command succeeds. Run `bun run check`, inspect [screenshots](../visual-check/SKILL.md) and cross each changed seam in both directions. Run `bun run test:e2e` for route changes.

See [terrain tests](../../../src/tests/domain/terrain.test.ts) and [world architecture](../../../docs/world-architecture.md) for the invariants.
