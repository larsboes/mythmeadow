# Modular characters

A character is assembled at runtime from a body, a head, hair and separate garments. Any offered mix fits. The characters keep the look they have today. [#32](https://github.com/larsboes/mythmeadow/issues/32) tracks the work.

**Status:** prototype on branch `feat/modular-prototype`. Mira's Wayfarer is assembled from parts and skinned on the GPU. Pass condition 1 is met. The whole cast converts next, as [Conversion](#conversion) describes.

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

### Findings

**Parts export (step 1).** `bun scripts/export-avatar-parts.ts mira-wayfarer` generates Wayfarer in Blender and writes each named part as a skinned `.glb` under `avatar-review/parts/mira-wayfarer/glb/`. The [part exporter](../../../scripts/character/export_parts.py) calls the evaluation and quantization of the [joined export](../../../scripts/export-avatar-mesh.py), so no geometry code is duplicated. The command reads every file back, joins the parts of each piece in manifest order and compares the result with the committed `mira-wayfarer.mesh`. On 2026-12-22 all 15 parts rebuilt all 11 committed pieces byte for byte, including the pearl comb's `hairTrim` range. A swapped part order fails the comparison. Shallot's `parseGltf` (`@dylanebert/shallot/gltf`) decodes each file with one skin of 12 joints.

- **Skeleton.** The [skeleton](../../../src/client/render/avatar/avatar-skeleton.ts) has a root, a spine, thigh and shin, upper arm and forearm per side, two hair joints, a bag joint and twelve skirt joints. Limb joints sit at the pivots of the formula rig. Each frame's joint pose comes from the same `rigPose` scalars as the formula in [avatar-rig.ts](../../../src/client/render/avatar/avatar-rig.ts). The [weights](../../../scripts/avatar-parts/skeleton.ts) call the rig's own `limbWeights` and `rigBands`.
- **Skirt joints.** The formula skirt moves each point by a sum of seven terms, each a stride value times a function of the point. One translating joint per term reproduces a term exactly. A glTF vertex holds four joints, and Shallot reads only `JOINTS_0`, so each skirt vertex keeps its three strongest terms next to the root. Translating joints cannot turn normals, so the skirt's shading differs by up to 10°.
- **Format.** Positions are float, which holds the 16-bit fixed point exactly. Normals are normalized bytes under `KHR_mesh_quantization`. Dye masks travel as the custom attribute `_DYE`, which Shallot's loader does not read. Wayfarer's five body parts take 1,353,048 bytes as `.glb`, about 51 bytes per vertex with its triangles. The same piece decodes to about 30 bytes per vertex today, before the `.mesh` compression. Step 5 measures memory, not file size.
- **No body under the clothes.** Wayfarer's skin covers the head, neck and neckline (`Complexion`, y 2.47 to 3.08), the arms and the legs up to y 1.79 under the skirt. No torso or hip skin exists under the bolero and skirt. The base body has to come from a new source, and the head part carries this outfit's neckline.
- **Part sizes.** The 15 parts hold 56,096 vertices in total. The largest are the festival updo (10,665), the complexion (8,377), the bolero (7,209) and the boater (6,216).

**Skinning against the formula rig (step 2).** `bun scripts/compare-avatar-skin.ts mira-wayfarer` poses every piece both ways in the poised, heroic, eight walk and eight run frames. On 2026-12-22 the largest vertex offsets, in percent of the 3.24-unit rest height, were:

| Pieces | Stance | Walk | Run | Normals |
|---|---|---|---|---|
| Body, blouse, clasp, hat, boot, sleeves, bag | 0.004 | 0.007 | 0.008 | 0.0° |
| Arm | 0.013 | 0.059 | 0.227 | 1.3° |
| Leg | 0.001 | 0.162 | 0.386 | 2.0° |
| Skirt and stitches | 0.003 | 0.077 | 0.121 | 10.2° |

Arm and leg offsets come from the knee and elbow bands: skinning blends positions where the formula turns part of the way. `--clearance` ran the [Blender clearance check](../../../scripts/character/check_fit.py) on both rigs across the five slider fits: 1,330 checks over 95 poses, no contacts and no detached sleeves on either. For the slider fits, the check weights each tailored piece at its tailored rest shape, not with the file's weights.

- **Long skirts fail.** Wayfarer's hem ends 0.3 above the knee band. At 0.5 to 0.6 below the hip, a front or back vertex needs five skirt terms. Keeping three leaves offsets of 0.9 % (back) and 2.5 % (front) of the height in a run (unit tests in [avatar-parts.test.ts](../../../src/tests/avatar-parts.test.ts)). Long skirts and coats need a second set of four joints (`JOINTS_1`, which Shallot does not read), morph targets, or the formula.
- **The GPU clip matches.** A unit test evaluates the clip with Shallot's `evaluateGltfAnimation`, composes the joints and applies the file's inverse binds. It reproduces CPU skinning for leg, arm, skirt, bag, hair and body vertices in all 19 frames.

**Mira assembled (step 3).** On `bun run dev`, `?parts=1` ([the switch](../../../src/client/render/avatar/avatar-parts-switch.ts)) assembles a look from `avatar-review/parts/<look>/` when that export exists. The [loader](../../../src/client/render/avatar/avatar-parts-loader.ts) joins the parts into today's pieces, so tailoring, dyes and shoes run unchanged. The dressing room skins on the CPU. In the world, [one GPU-skinned instance](../../../src/client/world3d/avatar-skinned.ts) per seat replaces the four walk meshes. It uses the same frames as today: rest and walk frames 0, 2, 4 and 6. A production build drops the loader, the GPU module and the glTF plugin. About 2 KB of unused skeleton code stays in the main chunk.

- **Shots.** `bun run shot --base <dev server> --solo --param character=mira [--param parts=1] [--narrow] --dressing` captured today and the parts version on 2026-12-22, wide and narrow, under `avatar-review/modular-shots/`. In the dressing room the preview is identical to the pixel. In the world, no pixel of Mira differs at rest; only animated scenery differs. The GPU look registered about 0.7 s after arrival, before the capture at 2.5 s. In the poised and heroic poses, about 2,900 scattered pixels differ on the skirt and arm edges, by at most 64 of 255 on one channel.
- **Walking.** Crops of the world while walking and running show the same strides for both versions. Walk and run frames beyond today's four are free on the GPU but not enabled, to keep today's look.

## Conversion

Every character converts to the modular version once pass conditions 2 to 5 hold. Today's look stays.

- **Slices.** Convert one character or garment family at a time. Compare each converted look with today's and list every look that differs.
- **Players keep today's path.** The dev-only `?parts=1` switch stays until the owner has judged the whole cast side by side. The old pipeline stays until then too.
- **Long skirts and coats keep the formula.** A piece whose motion needs more than four joint influences carries no skin weights, and `poseKit` poses it with today's formula rig. Shallot stays unextended and the prototype adds no morph targets.
- **Stable names.** Joint names in [avatar-skeleton.ts](../../../src/client/render/avatar/avatar-skeleton.ts) and the slot names in [Assembly](#assembly) do not change once parts ship. Append new joints; never rename or reorder one, because the files store joint indices.

## Later: physics

**Proposal**, for a phase after the conversion. Nothing here is built.

Skirts, coats, hair and the bag get spring joints on the same skeleton. Each spring joint hangs from an animated joint (hip, spine, head or the bag joint), follows it with a damped spring and stays inside an angle limit. The skirt and coat joints would replace the formula pieces that the conversion keeps. Gait frames keep driving the animated joints, so springs only add follow-through. The open questions are the cost per seat on phones and how a spring settles when a seat stops.

## Known risks

- **Seam shading.** `shade_seams` in the generator bakes shadows between the parts of one outfit. Separate garments lose the shadows that depend on their neighbors.
- **Detail images.** The [generator](../../../scripts/character/generate.py) bakes one detail image per look. Garments need their own image or a shared atlas.
- **Skirts and coats.** The current rig bends them with formulas that follow both legs. A plain skeleton needs extra bones for that, or the formula has to stay for those pieces.
- **Long hair over outerwear.** Today a formula lifts the hair over a mantle. Assembly has to keep that rule.

## Open questions

- The vertex budget per slot. Measure the prototype's parts first.
- Whether Shallot's skinned material should take per-vertex dye masks. The prototype bakes dyes and the detail wash into vertex color at assembly, as today's walk meshes do. A dye change then rebuilds one skinned mesh.
