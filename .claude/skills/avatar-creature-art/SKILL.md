---
name: avatar-creature-art
description: Edit, export and review Blender and illustrated avatars, wardrobe fits, portraits and creature art. Use for character generators, the dressing room, sprite baking and mesh assets.
metadata:
  paths: >-
    art/characters/** art/creatures/** scripts/character/** scripts/*avatar* scripts/*cast* scripts/bake-portraits.ts scripts/*creature*
    src/client/render/avatar/** src/client/render/creature* src/client/views/{studio,lookbook,wardrobe*,turntable*,boutique*}.ts
    src/domain/{characters,tailoring}.ts src/tests/render/{avatar*,creature*}.ts e2e/{wardrobe,mira-studio}.e2e.ts
---

# Character and creature art

**Which model is actually on screen?** Start with `bun run status`. For collections, use `bun run status --json`. A card image is not proof of a mesh. Check the captured `signature`, selected wardrobe and draw trace before changing geometry.

## Find the owner

- **Fitted look:** trace the [cast row](../../../src/client/render/avatar/avatar-cast.ts), [selection rules](../../../src/client/render/avatar/avatar-study.ts) and [offline generator](../../../scripts/character/generate.py). Add variants there, not in the draw loop. Pass the selected row to tailoring. A clip can replace pins; visible panels cannot identify the recipe.
- **Illustrated fallback:** keep the [original sheets](../../../art/characters/archive/illustrated/README.md) unchanged. Preserve projection coordinates, shaded faces and silhouette. Keep CPU, GPU and offline masks consistent. Test hats over the widest hair.
- **Editor:** use the active garment’s bindings for controls. Keep the saved indices, dyes and measurements. Follow [save checks](../save-and-coop-check/SKILL.md) for storage or replication changes.
- **Creature or GLB:** inspect [creature export](../../../scripts/export-creatures.ts) or [avatar export](../../../scripts/export-avatars.ts). Only regenerate requested snapshots. Use `bun run shot --breeding` for the companion panel and hybrid portraits.

## Verify the change

1. Capture the old look first: `bun run review:cast kit` (replace the name). For one custom combination, use [review:avatar](../../../docs/development.md#review-a-character-look).
2. For generator edits, coordinate ownership first. `bun run build:avatar --help` lists the fitted keys. Use `bun run build:avatar --only kit-survey` for an isolated change. Omit `--only` for shared code: this writes the entire cast. Rebuild the chooser with `bun run bake:portraits`. Verify with `bun run build:avatar --check` and `bun run bake:portraits --check`. Use `bun run build:avatar --fit --only mei-faire` to isolate a skirt. The [fit checks](../../../docs/development.md#review-generated-mira) discover skirt bindings, not all garment types.
3. Run `bun run check` and `VITE_AVATAR_STUDY=off bun test src/tests/render/avatar-*.test.ts`. After shared changes run `bun run review:cast`. Inspect the new gallery beside the old one. Check both profiles, hair roots, shoulder seams, toe and heel contact, dye isolation and the full sprint cycle. Check the fallback by changing a haircut, then restore the fitted look.
4. Use [visual checks](../visual-check/SKILL.md) for the default renderer. Run `bun run doctor` after art or editor changes. Record the gallery path, actual model and unresolved defects. Keep captures local; commit only reviewed runtime assets.
