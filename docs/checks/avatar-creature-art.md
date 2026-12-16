---
paths: >-
  art/characters/** art/creatures/** scripts/character/** scripts/*avatar* scripts/turnarounds.py scripts/*cast* scripts/{bake-portraits,portrait-cache,outfit-cards}.ts src/client/styles/wardrobe.css scripts/*creature*
  src/client/render/avatar/** src/client/render/creature* src/client/views/{studio,lookbook,outfit-*,named-looks,wardrobe*,turntable*,boutique*}.ts
  src/domain/{characters,tailoring}.ts src/tests/render/{avatar*,creature*}.ts e2e/{wardrobe,mira-studio,dressing-room,outfit-links}.e2e.ts
gates:
  - build:avatar --check --since main
  - bake:portraits --check
  - test:e2e wardrobe mira-studio dressing-room outfit-links
---

# Character and creature art

**Which model is actually on screen?** Start with `bun run status`. For collections, use `bun run status --json`. A card image is not proof of a mesh. Check the captured `signature`, selected wardrobe and draw trace before changing geometry.

## Find the owner

- **New cut:** start from the [construction templates](../../scripts/character/garment_templates.py). Share construction, not proportions. For a belted coat, [open and line the hem](../avatar-pipeline.md#compare-candidate-fits) and bind the shell and hardware to `coat` for leg checks. [Search bounded adjustments](../avatar-pipeline.md#compare-candidate-fits) with `bun run optimize:avatar mei-faire` for a registered card. Read the actual settings and inspect the overlay before adopting a change. Never apply a score directly to the live cast.
- **Fitted look:** trace the [cast row](../../src/client/render/avatar/avatar-cast.ts), [selection rules](../../src/client/render/avatar/avatar-study.ts) and [offline generator](../../scripts/character/generate.py). Add variants there, not in the draw loop. Pass the selected row to tailoring. A clip can replace pins; visible panels cannot identify the recipe.
- **Illustrated fallback:** keep the [original sheets](../../art/characters/archive/illustrated/README.md) unchanged. Preserve projection coordinates, shaded faces and silhouette. Keep CPU, GPU and offline masks consistent. Test hats over the widest hair.
- **Editor:** use the active garment’s bindings for controls. Keep the saved indices, dyes and measurements. Follow [save checks](save-and-coop-check.md) for storage or replication changes.
- **Creature or GLB:** inspect [creature export](../../scripts/export-creatures.ts) or [avatar export](../../scripts/export-avatars.ts). Only regenerate requested snapshots. Use `bun run shot --breeding` for the companion panel and hybrid portraits.

## Verify the change

1. Capture the old look first: `bun run review:cast kit` (replace the name). For one custom combination, use [review:avatar](../avatar-pipeline.md#review-a-character-look).
2. Follow the [trial workflow](../avatar-pipeline.md#trial-a-fitted-look). Use `bun run build:avatar --help` for keys. Run `bun run build:avatar --trial --only mei-faire` with your own key. Inspect [clearance.json](../avatar-pipeline.md#diagnose-a-fit-failure) for the failing pose, panel and location. A proposed move must survive regeneration, all checks and visual inspection. Never disable a binding or hide geometry to pass.
3. Coordinate asset ownership before writing. `bun run build:avatar --only mei-faire` replaces that export. Omit `--only` for shared code. Rebuild and inspect the chooser with `bun run bake:portraits`. Verify with `bun run build:avatar --check --changed` and `bun run bake:portraits --check`. `bun run check` fails while a look's recorded inputs are stale.
4. Run `bun run check` and `VITE_AVATAR_STUDY=off bun test src/tests/render/avatar-*.test.ts`. While iterating, run `bun run review:cast --changed --stills --jobs 3`. Before approval, run it without `--stills` for motion and portraits. Inspect the new gallery beside the old one. Check both profiles, hair roots, shoulder seams, toe and heel contact, dye isolation and the full sprint cycle. Check a salon cut on the same garment, then try an unsupported accessory to check the illustrated fallback.
5. Use [visual checks](visual-check.md) for the default renderer. Run `bun run doctor` after art or editor changes. Record the gallery path, actual model and unresolved defects. Keep captures local; commit only reviewed runtime assets.
