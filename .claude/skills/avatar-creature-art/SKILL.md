---
name: avatar-creature-art
description: Edit or export Fablefurrow's 3D avatars, wardrobe garments, creature meshes, and portraits. Use when modifying src/client/render/avatar/, src/client/render/creature-*.ts, or scripts/export-*.ts.
---

# Avatar & creature art

Avatars and creatures share 3D mesh projection (`src/client/render/mesh.ts`), 2x supersampled rasterization, and silhouette outlining.

## Rules

1. **Preserve base UVs & silhouettes**: Wardrobe edits must keep the illustrated base mesh's original texture coordinates and finite, nondegenerate shaded faces.
2. **Hat & hair fit**: Voluminous hair must tuck cleanly under hats without exceeding crown bounds (`avatar-hair-fit.ts`).
3. **Export scripts**: If updating exported GLB/asset snapshots, run `scripts/export-avatars.ts` or `scripts/export-creatures.ts`.

## Verify

```sh
bun test src/tests/render/avatar-models.test.ts src/tests/render/avatar-raster.test.ts src/tests/render/avatar-heading.test.ts src/tests/render/avatar-gait.test.ts
bun run check
```
