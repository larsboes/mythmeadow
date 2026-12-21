# Modular characters

A character is assembled at runtime from a body, a head, hair and separate garments. Any offered mix fits. The characters keep the look they have today. [#32](https://github.com/larsboes/mythmeadow/issues/32) tracks the work.

**Status:** design. Nothing here is built. The prototype decides whether the plan goes ahead.

## What stays

- **The look.** Garments come from the current [Blender generator](../../../scripts/character/generate.py), not from new drawings. It already builds shirt, hair and head as separate named parts. Only the [export](../../../scripts/export-avatar-mesh.py) joins them into one `body` piece.
- **Saves.** Every [wardrobe](../../../src/domain/characters.ts) index keeps its meaning.
- **The sliders.** [Tailoring](../../../src/client/render/avatar/avatar-tailoring.ts) moves each vertex by a formula of its position, so all layers move together.

## What changes

| Part | Today | Target |
|---|---|---|
| Mesh | One file per character and look | One `.glb` per garment, hair style and head |
| Skeleton | [Weight bands computed in code](../../../src/client/render/avatar/avatar-rig.ts) | One skeleton for every character, weights in the file |
| Body shape | Separate fits per character | One base body. Each character is a set of slider values plus a head |
| Walking | [Four prebuilt meshes per look](../../../src/client/world3d/avatar-looks.ts) | One mesh per outfit, posed on the GPU by Shallot's glTF skinning |
| Color | Dye masks baked into vertex colors at load | The same dye masks, on each garment |
| Checks | Byte comparison of every rebuilt look | Structure only: bone names, slot, vertex budget, hidden zones |

## Assembly

1. Pick one item per slot: head, hair, top, bottom, footwear, outerwear and accessories.
2. Hide the body zones that each garment lists as covered. An outer layer can also hide zones of the layer below.
3. Apply the sliders once to the assembled vertices and to the skeleton's joints.
4. Merge the result into one mesh and cache it by wardrobe. Walking then costs no new meshes.

A garment that clips at an extreme slider value gets a larger hidden zone or a corrected mesh. It never gets a second mesh per character.

## Generated villagers

A seed and a style pick the items, dyes and slider values from the same tables that the dressing room uses. The same seed always gives the same person. The generator chooses combinations. It never creates garment geometry.

## Prototype

Build it on a branch. It does not merge before the friends playtest ([#80](https://github.com/larsboes/mythmeadow/issues/80)).

**Set:** the base body, Mira's and Jun's heads, two hair styles, two tops, two bottoms, one pair of shoes and one coat. Export them from existing looks.

**Pass conditions:**

1. Mira's current default outfit, assembled from parts, matches today's render side by side in the dressing room and the world. The owner judges it.
2. Every combination of the set shows no skin through cloth at rest and in each walk and run frame, at the default and at both ends of every body slider.
3. Both characters wear every item without a file of their own.
4. A walking character uses less mesh memory than today's four walk meshes plus rest. Measure both.
5. `bun run check` passes, and no Blender run is part of it.

If condition 1 or 2 fails, record what failed here before trying another approach.

## Known risks

- **Seam shading.** `shade_seams` in the generator bakes shadows between the parts of one outfit. Separate garments lose the shadows that depend on their neighbors.
- **Detail images.** The [generator](../../../scripts/character/generate.py) bakes one detail image per look. Garments need their own image or a shared atlas.
- **Skirts and coats.** The current rig bends them with formulas that follow both legs. A plain skeleton needs extra bones for that, or the formula has to stay for those pieces.
- **Long hair over outerwear.** Today a formula lifts the hair over a mantle. Assembly has to keep that rule.

## Open questions

- The vertex budget per slot. Measure the prototype's parts first.
- Whether Shallot's skinned material can take per-vertex dye masks, or whether dyes stay baked at assembly.
