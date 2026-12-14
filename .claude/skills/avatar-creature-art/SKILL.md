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
4. **Fitted Blender looks**: Add or change a look through its row in `src/client/render/avatar/avatar-cast.ts`, not with a per-character `if`. Commit a regenerated mesh from `bun run build:avatar` once per look that is ready for review, not after every Blender pass ([development guide](../../../docs/development.md#review-the-blender-cast)).

## Verify

```sh
bun test src/tests/render/avatar-models.test.ts src/tests/render/avatar-raster.test.ts src/tests/render/avatar-heading.test.ts src/tests/render/avatar-gait.test.ts
bun run check
```
