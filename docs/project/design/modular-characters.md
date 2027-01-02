# Modular characters

A character is assembled at runtime from a body, a head, hair and separate garments. Any offered mix fits. The characters keep the look they have today. [#1](https://github.com/larsboes/mythmeadow/issues/1) tracks the work.

**Status:** players get every look from [part files](#part-files). The [differences](#assembled-looks-against-todays) from the per-look meshes are accepted. Those meshes stay in the repository until the [next step](#conversion) removes them.

In this note, "today's" mesh or look means the per-look mesh from before the switch.

## What stays

- **The look.** Garments come from the current [Blender generator](../../../scripts/character/generate.py), not from new drawings. It already builds shirt, hair and head as separate named parts. Only the [export](../../../scripts/export-avatar-mesh.py) joins them into one `body` piece.
- **Saves.** Every [wardrobe](../../../src/domain/characters.ts) index keeps its meaning.
- **The sliders.** [Tailoring](../../../src/client/render/avatar/avatar-tailoring.ts) moves each vertex by a formula of its position, so all layers move together.

## What changes

| Part | Per-look meshes | Modular |
|---|---|---|
| Mesh | One file per character and look | One [garment file](#part-files) per garment, one file per shape of a head, a hairstyle, arms or bare legs |
| Skeleton | [Weight bands computed in code](../../../src/client/render/avatar/avatar-rig.ts) | One skeleton for every character, weights in the file |
| Body shape | Separate fits per character | One base body. Each character is a set of slider values plus a head |
| Walking | Four prebuilt meshes per look | One mesh per outfit, [posed on the GPU](../../../src/client/world3d/avatar-skinned.ts) by Shallot's glTF skinning |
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

## Part files

The game builds each look from checked-in files in `art/characters/parts/`. It needs no Blender.

| Folder | Holds | Written by |
|---|---|---|
| `garments/<pattern>/` | The garments of one outfit, each with a finish for every character who wears it | [build-avatar-garments.ts](../../../scripts/build-avatar-garments.ts) |
| `own/<character>/` | The own parts of a character: head, hair, hair trims, arms and bare legs, one file per distinct shape | [build-avatar-looks.ts](../../../scripts/build-avatar-looks.ts) |
| `looks/<look>.ts` | The module of a look: its parts in order, with links to their files | The same command |
| `looks/<look>.paint` | The paint of the look's own parts | The same command |
| `looks/<look>.json` | The order and size of a look's parts, for the scripts | build-avatar-garments.ts |

**Own parts.** The shape of a head or a hairstyle repeats across a character's outfits, and only the shadows painted on it change. So each distinct shape is one file, and a look stores [its difference in paint](../../../src/client/render/avatar/avatar-look-paint.ts). A shape file uses the garment format.

**Loading.** The [look loader](../../../src/client/render/avatar/avatar-look-loader.ts) fits the garments to the wearer, applies the paint and joins the parts into the pieces that tailoring, dyes and shoes work on. Garments share their triangles between wearers. [fitGarment](../../../src/client/render/avatar/avatar-garments.ts) drops a triangle that collapses to a line on a smaller figure.

**Garment format.** A `.garment` file is a skinned glb in a [lossless container](../../../src/client/render/avatar/avatar-garment-file.ts). Finishes are stored as differences from the neutral geometry, and every stream is compressed. Reading restores the glb byte for byte. One outfit for seven wearers takes about 0.3 MB instead of 3.4 MB.

**Rebuild.** With Blender 5.3.1 on `PATH`, run `bun scripts/export-avatar-cast.ts <pattern>`, then `bun scripts/build-avatar-garments.ts <pattern>` and `bun scripts/build-avatar-looks.ts`. Without a pattern, the export covers the cast and continues a stopped run.

The owner's finish comes from the committed mesh, so it carries no [drift](#reproducing-todays-meshes). A rebuild supplies only the owner's paint where the [hair shadow](#no-hair-shadow-on-garments) is removed.

## Prototype

The prototype tested the approach on a small set before the whole cast was converted.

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

- **Skeleton.** The [skeleton](../../../src/client/render/avatar/avatar-skeleton.ts) has a root, a spine, thigh and shin, upper arm and forearm per side, two hair joints, a bag joint and twelve skirt joints. Limb joints sit at the pivots of the formula rig. Each frame's joint pose comes from the same `rigPose` scalars as the formula in [avatar-rig.ts](../../../src/client/render/avatar/avatar-rig.ts). The [weights](../../../scripts/avatar-parts/weights.ts) call the rig's own `limbWeights` and `rigBands`.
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

**Mira assembled (step 3).** On 2026-12-22 a dev-only switch assembled Mira's look from parts next to today's mesh. The dressing room skins on the CPU. In the world, [one GPU-skinned instance](../../../src/client/world3d/avatar-skinned.ts) per seat replaces the four walk meshes. It uses the same frames as today: rest and walk frames 0, 2, 4 and 6.

- **Shots.** In the dressing room the preview was identical to the pixel, wide and narrow. In the world, no pixel of Mira differed at rest; only animated scenery differed. In the poised and heroic poses, about 2,900 scattered pixels differed on the skirt and arm edges, by at most 64 of 255 on one channel.
- **Walking.** Crops of the world while walking and running show the same strides for both versions. Walk and run frames beyond today's four are free on the GPU but not enabled, to keep today's look.

**One garment for two figures (step 4).** `bun scripts/export-avatar-parts.ts mira-wayfarer --neutral` generates Wayfarer with the figure settings at zero through [generate_parts.py](../../../scripts/character/generate_parts.py), which leaves generate.py and the recorded inputs unchanged. [avatar-figure.ts](../../../src/client/render/avatar/avatar-figure.ts) ports `shape_figure` from [figure.py](../../../scripts/character/figure.py). `bun scripts/compare-avatar-figure.ts mira-wayfarer <wearer look>` fits the neutral garments to a wearer and compares them with that wearer's look today. On 2026-12-22, fitted to Mira and to today's `jun-in-mira-wayfarer`:

| | Mira | Jun |
|---|---|---|
| Garment positions, max / p99, % of height | 0.006 / 0.004 | 0.006 / 0.005 |
| Garment normals, max / p99, Jacobian of the field | 19.8° / 5.7° | 16.3° / 12.5° |
| Garment paint, max / p99, out of 255 | 113 / 45 | 116 / 81 |

- **Shape fits, finish does not.** The field reproduces garment geometry to quantization. Paint and normals do not follow: the generator bakes figure-dependent light into vertex color (`bust_light`, `shade_seams`), and Blender's normals come from the shaped mesh. A neutral finish would change today's look, Mira's included.
- **Figure-dependent topology.** `Day braid and pearls` has 2,477 vertices on Mira, 2,475 at the neutral figure and on Jun: its beads follow the shaped edge. Such a part can take the field, but not a finish baked for another figure.
- **Skin follows the outfit.** `Complexion` carries the neckline of the top it was built with: Jun's head has 7,896 vertices under the Scout's high collar and 8,387 under Wayfarer's open collar. Bare legs take the stance row by row, so a single shift does not fit them (0.2 % of the height off for Jun).

### Base body

No look has torso or hip skin. Every skin part in the generator is listed in [Findings](#findings): head and neck (`Complexion`), arms, and leg variants (thighs, bare legs, calves, ankles). Options:

1. **A base-body generator.** Torso, hips and thighs as skin lofts at the neutral figure, with hidden zones per garment. It needs new art and an owner review. It is the only option that allows an outfit to show the midriff.
2. **No base body yet.** Each character owns its skin parts: a head per collar style (open, high, plain), arms, and bare legs per bottom. Garments cover the torso as they do today. Every outfit in today's cast covers the torso, so no offered combination shows a hole there; the combination check below confirms it per pair.
3. **A torso offset from the innermost garments.** Automatic, but its shape follows whatever garment it came from, and a hole check still decides.

**Recommendation:** option 2 for the conversion, because it keeps today's look and needs no new art. Option 1 follows when an outfit needs bare skin between top and bottom.

### Finish per figure

**Recommendation, adopted for the prototype:** a garment file holds its geometry once, at the neutral figure, with the joint weights. It also holds one finish per character figure: vertex paint and normals, baked offline from that character wearing the garment. Assembly applies the field for the wearer, then the wearer's finish. Sliders move vertices without repainting, as today. A part with figure-dependent topology keeps the neutral finish and is listed as differing. A new character figure rebakes the finishes of every garment offline. Skin parts stay per character, as in option 2.

### Combination check

`bun scripts/check-avatar-combinations.ts` assembles every combination of the set: Mira or Jun, either hairstyle, the Wayfarer or Scout top, the Wayfarer or Scout bottom, sneakers or boots, with or without Chic's coat and sleeves. Garments come from the [garment files](../../../scripts/build-avatar-garments.ts), fitted to the wearer. Skin parts come from today's build of the wearer in the top's look, so the neck matches the collar. Hair moves between head scales by inverting and reapplying `Part.fit_head`. Each combination is tailored to the five slider fits and skinned in all 19 frames.

- **Clearance.** Today's [clearance check](../../../scripts/character/check_fit.py) runs on each combination: moving pairs such as skirt and legs, and sleeve seams. Any error fails the combination.
- **Skin showing through.** [check_parts.py](../../../scripts/character/check_parts.py) counts skin vertices within 0.03 of a garment and more than 0.002 outside it. It skips skin next to a garment's open edges (collars, cuffs, rims and hems) and skin under any other garment, such as a thigh beside the pouch but under the skirt. The count fails only above the same wearer in that garment's whole look: Wayfarer, Scout, or Chic for the coat. Hair on the other character's head has no such baseline and needs visual review.
- **Hidden zones.** `hideCovered` in [avatar-garments.ts](../../../src/client/render/avatar/avatar-garments.ts) drops the skin a garment covers. Boots hide leg skin below the shaft top. A leg triangle that crosses the top keeps its place, and its corners below the top rise to it: the bare-leg rings are coarse, and an untouched lower corner at y 0.55 showed through the shaft, 0.12 under its 0.668 top.

**Results.** On 2026-12-22, 48 of the 64 combinations passed. No combination had a clearance error. The 16 failures are every combination of a Wayfarer top with the coat. In each, the complexion shows through the trench sleeves at up to 35 vertices in the wide fit's first run frame. The same wearer in today's whole Chic look shows 31 (Mira) or 33 (Jun) there. All of them lie at the base of the neck in front of the sleeve caps, at y 2.44 to 2.49 and |x| 0.105 to 0.13, on both sides, in today's Chic as well. Flat renders of that frame, `avatar-review/modular/review/neck-<combination>.png`, show the zone under the coat collar, with no skin visible in either. **Accepted:** these 16 combinations count as passed, because no skin is visible and today's Chic has the same zone. The exception covers only the complexion against the trench sleeves in that zone, at up to 35 vertices. Judge the zone again in the side-by-side review of the cast. The 16 combinations of another character's hair are listed for visual review. Four distinct heads were rendered with that hair, and none showed scalp through it. Before the coat baseline was measured, it was set to zero, and every coat combination failed on the sleeves. Today's Chic shows 77 (Mira) and 108 (Jun) arm vertices against its own sleeves, the same counts as the combinations.

With its long skirt skinned, Chic failed the clearance check: the skirt crossed the leg in a run frame, for Mira and for Jun. That led to the formula rule in [Conversion](#conversion). With the skirt on the formula, neither Chic baseline has a clearance error.

### Assembled looks against today's

`bun scripts/compare-avatar-assembly.ts <look>...` assembles the checked-in files with the loader of the game and compares each piece with the committed mesh. It needs no Blender.

On 2027-01-02, all 267 looks were assembled and drawn. Head, hair, arms and bare legs are today's own. Garments differ in three ways:

| Difference | Where | Visible |
|---|---|---|
| No hair shadow in the paint | Every look with hair near a garment. In the 50 original outfits on their owner, nothing else differs | Not in the sheets checked by eye |
| Parts whose vertices follow the figure are moved by the formula and keep the owner's or the neutral paint. Most are trims: buttons, piping, stripes, pins. A few are whole garments, such as Chic's coat | All 217 borrowed looks, usually one or two parts | Up to 1.8 % of the pixels. The back stripes of `kit-harbour` break up on Jun and Rowan |
| The outfit keeps its own cut | The four women in `jun-scout`, `ren-orchard` and `rowan-keeper` | Yes: another trouser fold, a cable-knit instead of a plain sweater, and a badge on the dungarees. Up to 3.3 % of the pixels |

Half of the looks differ in less than 0.31 % of their pixels by more than 24/255.

- **Why the cut differs.** Today a shared look takes `field_detail` from the wearer's recipe, and no woman's recipe sets it. A garment file keeps the setting of the outfit.
- **Accepted:** the owner judged the whole cast on 2027-01-02 and accepts every difference in the table. That includes the stripes of `kit-harbour` on Jun and Rowan, and the cut of the four women in `jun-scout`, `ren-orchard` and `rowan-keeper`.
- **Not needed:** a wearer's own geometry in the garment file, where its vertex count differs, would match today's mesh exactly. The accepted differences make that larger file unnecessary.

### No hair shadow on garments

`shade_seams` in [surface.py](../../../scripts/character/surface.py) darkens each vertex by the surfaces within 0.125 units. Hair counts as such a surface in today's looks. A garment file serves every wearer and hairstyle, so that shadow becomes a stain: Mira's loose waves marked the back of the coat on Jun.

**Rule:** garment files are baked without hair as an occluder. [generate_parts.py](../../../scripts/character/generate_parts.py) leaves hair and hair trims out of the bake. It changes the part files only. Today's meshes and [generate.py](../../../scripts/character/generate.py) keep the shadow.

- **The owner's look may differ from today only by the missing hair shadow.** [A unit test](../../../src/tests/avatar-part-files.test.ts) holds this for every outfit. Shape, normals, dye masks, UVs and triangles are equal. Paint may only get lighter, only on garments, and only within the shadow's reach of hair.
- **No file per wearer.** Pass condition 3 stands. A garment whose vertex count follows the figure keeps the owner's paint for everyone.

### Mesh memory (step 5)

Shallot's mesh mirror (`src/core/mesh/mesh.ts` in `@dylanebert/shallot`) stores 32 bytes per vertex (main 16, color 8, depth and shadow position 8) and 4 per index. A glTF skin adds a 32-byte `VertexDeformation` per vertex and a 25-joint palette per seat. Today a walking look registers five meshes: rest and four walk frames. The skinned path registers the rest mesh and one skinned mesh. On 2026-12-22, from the parts `avatarModel` hands the world for each look's default wardrobe:

| Look | Vertices | Triangles | Rest + 4 walk | Rest + skinned |
| --- | ---: | ---: | ---: | ---: |
| mira-wayfarer | 49,880 | 83,861 | 13,012,460 B | 6,801,144 B (52.3 %) |
| jun-scout | 43,881 | 68,013 | 11,101,740 B | 5,844,888 B (52.6 %) |
| mira-chic | 61,647 | 104,964 | 16,161,360 B | unchanged: its skirt and coat keep the formula |

`bun run shot --base <dev server> --solo --buffers` on the farm, twice each, on 2026-12-22. Mira's Wayfarer is the walking player:

| Run | TypeGPU host buffers | Geometry | Other | Backing incl. external strings |
| --- | ---: | ---: | ---: | ---: |
| Today, 1 | 29.5 MiB | 7.3 MiB | 14.5 MiB | 69.8 MiB |
| Today, 2 | 29.5 MiB | 7.3 MiB | 9.8 MiB | 71.5 MiB |
| From parts, 1 | 23.5 MiB | 7.7 MiB | 15.7 MiB | 69.3 MiB |
| From parts, 2 | 23.5 MiB | 7.7 MiB | 17.1 MiB | 69.3 MiB |

The TypeGPU host copies fall by 6.0 MiB in both runs, as computed: 13.01 MB less 6.80 MB is 5.9 MiB. "Other" varies by 4.7 MiB between today's two runs, so it shows no effect. Condition 4 holds for looks whose pieces all skin. It does not hold for a look with a long skirt or a coat, which keeps today's five meshes.

### Reproducing today's meshes

Every look's recorded inputs match its sources. With Blender 5.3.1, `jun-in-mira-chic`, `mira-wayfarer`, `jun-in-mira-wayfarer`, `jun-scout` and `mira-in-jun-scout` rebuild byte for byte. `mira-chic` rebuilds every position, normal and face, but one paint channel in its body and one in its trench differ by 1/255. These results are from macOS.

On Linux, a full run on 2027-01-01 with the same Blender version rebuilt 157 of 267 looks byte for byte. In the other 110, every position, normal and face matches. One to seven paint values per look differ, each by 1/255. The cause is not known.

- **The check still fails on them.** `bun run build:avatar --check` stops at the first such look. Run each look with its own `--only` to get them all.
- **Measure before you judge.** `bun run compare:avatar <look>` rebuilds a look and prints the largest difference in shape, normals and paint. It reports `drift` for paint off by at most `driftLimit` with everything else equal. Anything else is a `change` and fails. `--from <build folder>` reads a folder that a failed check kept.
- **Never commit a rebuilt mesh that only drifts.**

## Conversion

Every character converts to the modular version once pass conditions 2 to 5 hold. Today's look stays.

- **Done:** every look has part files, [accepted](#assembled-looks-against-todays) against today's. Own parts have their own files. Players get the part files.
- **Next:** remove the per-look meshes and the Blender build from `quick` and `doctor`. Until then, [a test](../../../src/tests/avatar-part-files.test.ts) compares the own parts of every look with its committed mesh.
- **Long skirts and coats keep the formula.** A part whose motion needs more than four joint influences carries root weights and a `formula` flag in its file, and assembly leaves its piece to today's formula rig in `poseKit`. [The weights](../../../scripts/avatar-parts/weights.ts) decide: coats always, and a skirt part when keeping three skirt terms would lose more than 0.01 (0.3 % of the rest height) in some frame. Wayfarer's petal wrap loses 0.0042 and stays skinned; Chic's travel skirt and turned edge lose 0.095. Shallot stays unextended, and there are no morph targets.
- **One skinned mesh needs every piece skinned.** A look with a formula piece keeps today's rest and walk meshes in the world, so only looks without long skirts or coats save the walk meshes. A look also falls back to walk meshes when the engine cannot load its skinned mesh.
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
