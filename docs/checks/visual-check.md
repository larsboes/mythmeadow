---
paths: >-
  src/client/render/** src/client/styles/** src/client/views/** src/domain/{regions,terrain}/** index.html
  scripts/character/** scripts/{scene-shot*,cast*,outfit-cards,*avatar*,bake-portraits}.ts scripts/{*avatar*,turnarounds}.py art/characters/** art/creatures/**
  e2e/{wardrobe,mira-studio,dressing-room,outfit-links}.e2e.ts
gates:
  - test:e2e wardrobe mira-studio dressing-room outfit-links accessibility farm
---

# Visual checks

1. Reproduce the issue at the same camera angle, viewport, outfit and location before and after. Use a unique output prefix so parallel runs do not overwrite evidence.
2. Run `bun run shot --out test-results/review "Frostpeak Pass"` with the affected district. Inspect the farm PNG and every district PNG. For HUD overlays, add `--panels` to capture Quest, Tools, Companions, Menu and Town & Bonds on wide and narrow layouts. For the dressing room, add `--dressing` to capture its Looks and Clothing tabs, once wide and once with `--narrow`. For other UI, run the matching Playwright test and inspect its screenshots.
3. Use the [shot options](../../scripts/scene-shot.ts) for a map, district selection, zoom, keys, high pixel density, an upright touch phone (`--narrow`) or performance marks. To reproduce a player's screenshot, start at its tile with `--at "Saltmarrow Coast 9,14"`. The tile is in `#place-name[data-tile]` as `zone:x:z`. Add `--time dusk` or `--time starlight` to wait for that light. The clock runs while Menu is closed. Check the confirmed arrival and painted tier. Inspect labels, cliff occlusion, stairs, landings, waterfalls and seams at the actual play zoom.
4. For avatars, follow [character review](avatar-creature-art.md). Check the look in the 3D world separately from the dressing-room captures. For walking and map dialogs run `bun run test:e2e`. For timing claims use [scene profiling](scene-perf-check.md).
5. Before you capture a regression that a test can state, check the automated list in [3D world checks](world-3d.md#automated-and-manual). Add a geometry or scene-state test there instead of a pixel comparison.
6. Run `bun run check`. Report what the images show, where they are, what failed and which views or devices you did not check. Browser emulation is not a physical phone test.
