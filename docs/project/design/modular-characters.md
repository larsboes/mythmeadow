# Modular characters

A character is assembled at runtime from a head, hair, skin parts and separate garments. Any offered mix fits. [#1](https://github.com/larsboes/mythmeadow/issues/1) tracks the work.

**Status:** every look comes from [part files](#part-files). The per-look meshes are gone, and no check opens Blender. A top of one outfit mixes with [a bottom of another](#a-bottom-from-another-outfit).

## Rules

- **The look.** Garments come from the [Blender generator](../../../scripts/character/generate.py), which builds shirt, hair and head as separate named parts.
- **Saves.** Every [wardrobe](../../../src/domain/characters.ts) index keeps its meaning.
- **The sliders.** [Tailoring](../../../src/client/render/avatar/avatar-tailoring.ts) moves each vertex by a formula of its position, so all layers move together.
- **One file per garment.** Every character wears an item without a file of their own.
- **Stable names.** Joint names in [avatar-skeleton.ts](../../../src/client/render/avatar/avatar-skeleton.ts) and the piece names in the [cast table](../../../src/client/render/avatar/avatar-cast.ts) do not change. Append new joints. Never rename or reorder one, because the files store joint indices.

## Part files

The game builds each look from checked-in files in `art/characters/parts/`.

| Folder | Holds |
|---|---|
| `garments/<pattern>/` | The garments of one outfit, each with a finish for every character who wears it |
| `own/<character>/` | The own parts of a character: head, hair, hair trims, arms and bare legs, one file per distinct shape |
| `looks/<look>.ts` | The module of a look: its parts in order, with links to their files |
| `looks/<look>.paint` | The paint of the look's own parts |

`bun run build:avatar --only <look>` [writes the files of an outfit](../../avatar-pipeline.md#build-an-outfit) with Blender 5.3.1 on `PATH`.

**Garments.** A garment file holds its geometry once, at the neutral figure, with the joint weights. It also holds one finish per wearer: vertex paint, normals and a small offset, baked offline from that character wearing the garment. Assembly applies the [figure field](../../../src/client/render/avatar/avatar-figure.ts) for the wearer, then the finish. Sliders move vertices without repainting.

- **Why a finish per wearer.** The field reproduces garment geometry to quantization, but not the finish. The generator bakes light that depends on the figure into the paint. With a neutral finish, paint differed by up to 116 of 255 in the prototype.
- **Parts that follow the figure.** Some parts change their vertex count with the body, such as beads along a shaped edge. They keep the owner's paint for everyone.
- **Collapsed triangles.** All wearers share the triangles of a file. [fitGarment](../../../src/client/render/avatar/avatar-garments.ts) drops a triangle that collapses to a line on a smaller figure.
- **No hair shadow.** Garments are [baked without hair](../../../scripts/character/generate_parts.py) as an occluder. A file serves every wearer and hairstyle, so that shadow would show as a stain.

**Own parts.** The shape of a head or a hairstyle repeats across a character's outfits, and only the shadows painted on it change. So each distinct shape is one file, and a look stores [its difference in paint](../../../src/client/render/avatar/avatar-look-paint.ts).

**Format.** Both kinds are a skinned glb in a [lossless container](../../../src/client/render/avatar/avatar-garment-file.ts). Finishes are stored as differences from the neutral geometry. Dye masks travel as the custom attribute `_DYE`.

**Loading.** The [look loader](../../../src/client/render/avatar/avatar-look-loader.ts) fits the garments to the wearer, applies the paint and joins the parts into the pieces that tailoring, dyes and shoes work on.

**Checks.** [A unit test](../../../src/tests/avatar-part-files.test.ts) holds the structure: bone names, weights, piece names, a vertex budget per part, and no missing or unused file. It does not judge the art. `bun run build:avatar --fit` checks the motion with Blender and runs by hand.

**Paint drift.** On 2027-01-01, the same Blender version on Linux and macOS disagreed in 110 of 267 looks. One to seven paint values per look were 1/255 apart, and everything else was equal. The cause is not known. A build therefore [keeps a file that only drifts](../../../scripts/avatar-parts/drift.ts).

## Walking

- **On the GPU.** A look whose pieces all carry weights walks as [one skinned mesh](../../../src/client/world3d/avatar-skinned.ts) through Shallot's glTF skinning. Its mesh memory is about 52 % of a rest mesh plus four walk meshes, computed for Wayfarer and Scout on 2026-12-22.
- **The skeleton** has a root, a spine, thigh and shin, upper arm and forearm per side, two hair joints, a bag joint and twelve skirt joints. Its pose comes from the same `rigPose` values as the formulas in [avatar-rig.ts](../../../src/client/render/avatar/avatar-rig.ts). Against the formulas, skinning moved Wayfarer's vertices by at most 0.39 % of the height in a run.
- **Long skirts and coats keep the formula.** A skirt vertex needs up to seven terms, and a glTF vertex holds four joints. Such a part carries root weights and a `formula` flag. [The weights](../../../scripts/avatar-parts/weights.ts) decide: coats always, and a skirt part when keeping three terms would lose more than 0.01 (0.3 % of the rest height) in some frame. Shallot stays unextended, and there are no morph targets.
- **A resized skirt uses the formula too.** Its weights hold the swing at the rest shape of the file. With them, a tailored Wayfarer or Promenade skirt brushed the bag in a run.
- **One formula piece keeps the walk meshes.** Such a look uses a rest mesh and four walk meshes in the world. So does a look whose skinned mesh the engine cannot load.

## Skin

No look has torso or hip skin. Each character owns a head per collar style, arms, and bare legs per bottom. Garments cover the torso, so no outfit can show the midriff.

- **The neck follows the top.** The head part carries the neckline of the outfit it was built with. An open collar needs another head than a high one.
- **Bare legs follow the stance** row by row, so a single shift does not fit them to another character.
- **Hidden zones.** `hideCovered` in [avatar-garments.ts](../../../src/client/render/avatar/avatar-garments.ts) drops the skin a garment covers. Boots hide leg skin below the shaft top. A leg triangle that crosses the top keeps its place, and its corners below the top rise to it.

A base-body generator with torso, hips and thighs follows only when an outfit needs bare skin between top and bottom. It needs new art and an owner review.

## Mixing garments

Most outfits accept any hairstyle, any shoes, a separate bottom, an outer layer and their dyes. The bottoms are of two kinds:

- **Drawn in code.** [avatar-bottom.ts](../../../src/client/render/avatar/avatar-bottom.ts) and [avatar-separates.ts](../../../src/client/render/avatar/avatar-separates.ts) draw the pleated skirt, shorts and trousers, and the outer layers.
- **From another outfit.** `outfitBottoms` in [characters.ts](../../../src/domain/characters.ts) lists them. A new one is one row, if every character has a fit of that outfit. Then run `bun run bake:portraits`.

### A bottom from another outfit

[avatar-borrowed.ts](../../../src/client/render/avatar/avatar-borrowed.ts) takes the legs, skirt and shoes from the wearer's own fit of the other outfit. No new art is needed, and bare legs match the wearer.

- **Shoes.** The bottom brings the shoes of its outfit until the player picks a pair.
- **Dye.** The bottom dye colors skirts. The files carry no dye mask for trousers, so an outfit's trousers keep their color.
- **Waist.** [avatar-tuck.ts](../../../src/client/render/avatar/avatar-tuck.ts) keeps the bottom inside a tunic, knit or belt that lies outside its own outfit's bottom. A top that is tucked in stays tucked in.
- **Detail image.** Both outfits use the same image regions. The two images are stacked, and each half of the figure reads its own.
- **Cost.** A mixed look loads the files of both outfits.

**Left out.** The River Festival skirt needs the sash of its outfit and leaves a gap without it. The cream twill of Cloud Cashmere has the shadow of its knit painted on the waist.

**Motion.** On 2027-01-02, the clearance check ran on eight of these bottoms under Wayfarer and Field Survey, on Mira and Jun. 28 of 32 mixes passed. In the other four, Wayfarer's bag crosses the Ferry or Poppy skirt in 2 to 8 of 95 poses, all with the sliders at a limit. The pleated skirt drawn in code crosses that bag in most poses, also without sliders.

**Open questions**

- Should these bottoms cost Crowns? They are free, like the other bottoms.
- Should tops with a fixed bottom (`fixedBottoms` in the [cast table](../../../src/client/render/avatar/avatar-cast.ts)) open up too? Their coats and sashes were fitted to one bottom.
- Should outfits also lend coats and shoes?

### Combination check

`bun scripts/check-avatar-combinations.ts` tests mixes of Wayfarer, Scout and Chic's coat on Mira and Jun, with either hairstyle and either pair of shoes. Each mix is tailored to five slider fits and posed in 19 frames.

- **Clearance.** The [motion check](../../../scripts/character/check_fit.py) runs on each mix: moving pairs such as skirt and legs, and sleeve seams.
- **Skin showing through.** [check_parts.py](../../../scripts/character/check_parts.py) counts skin vertices within 0.03 of a garment and more than 0.002 outside it. It skips skin next to an open edge and skin under another garment. The count fails above that of the same wearer in the garment's whole look.

On 2026-12-22, no mix had a clearance error, and 48 of the 64 passed. The other 16 wear a Wayfarer top under the coat. Up to 35 vertices of the neck base show through the trench sleeves in one run frame of the wide fit. The whole Chic look shows 31 or 33 there. **Accepted:** no skin is visible in renders of that frame. The exception covers only the complexion against the trench sleeves in that zone.

## Accepted differences

The part files replaced one mesh per character and look. The owner judged the whole cast on 2027-01-02 and accepts every difference:

- Garments have no hair shadow.
- On borrowed looks, one or two parts usually keep the paint of the outfit's owner. The back stripes of `kit-harbour` break up on Jun and Rowan.
- The four women wear `jun-scout`, `ren-orchard` and `rowan-keeper` in the cut of the original: another trouser fold, a cable-knit sweater and a badge on the dungarees.

## Generated villagers

**Proposal.** A seed and a style pick the items, dyes and slider values from the tables that the dressing room uses. The same seed always gives the same person. The generator chooses combinations. It never creates garment geometry.

## Later: physics

**Proposal.** Nothing here is built.

Skirts, coats, hair and the bag get spring joints on the same skeleton. Each spring joint hangs from an animated joint (hip, spine, head or the bag joint), follows it with a damped spring and stays inside an angle limit. The skirt and coat joints would replace the formula pieces. Gait frames keep driving the animated joints, so springs only add follow-through. The open questions are the cost per seat on phones and how a spring settles when a seat stops.

## Known risks

- **Seam shading.** The generator bakes shadows between the parts of one outfit. Garments of different outfits lose or keep the wrong ones at the waist.
- **Detail images.** The generator bakes one detail image per look. Mixed garments need their own image or a shared atlas.
- **Long hair over outerwear.** A formula lifts the hair over a mantle. A mixed coat needs the same rule.

## Open question

- Whether Shallot's skinned material should take per-vertex dye masks. Dyes and the detail wash are baked into vertex color at assembly, so a dye change rebuilds one skinned mesh.
