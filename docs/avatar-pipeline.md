# Fitted avatars

How to generate, check and review the Blender looks: trials, fit diagnostics, the cast gallery and per-character review. [Art trials and review](checks/avatar-creature-art.md) is the short checklist; this guide holds the detail.

## Build only what changed

Each look records what it was built from at its last build in [inputs.json](../art/characters/meshes/inputs.json). The [tracer](../scripts/character/trace_inputs.py) records Python code per top-level unit, such as `kit_nordic.py#boulevard`: each function that ran, each class, and the module-level statements (`#<module>`) of every module that ran or whose values were read. Data files that Blender opened are recorded whole. [python-units.ts](../scripts/python-units.ts) cuts a file into the same units; a unit it cannot find counts as its whole file. A change to the tracer makes every record stale. `bun run check` fails when a recorded unit, data file or runtime file changed without a rebuild, and names the looks.

Only stale looks are traced; a clean look builds at full speed. An edit inside one function therefore rebuilds only the looks that ran it.

- `bun run build:avatar --changed` rebuilds only those looks. Add `--check` to verify them byte for byte instead.
- `bun run build:avatar --check --since main` re-verifies the looks rebuilt on a branch.
- A full `bun run build:avatar --check` still proves that every source reproduces its committed bytes. Run it after a Blender upgrade, because the record does not include the Blender version.
- Passing looks delete their Blender folder. Failed and trial looks keep it. Add `--keep` to keep all.

## Trial a fitted look

**Start from the reference, not a copy of the last character.** Compare the [original sheets](../art/characters/archive/illustrated/README.md) at the same angles. Identify what must stay recognizable: proportions, hairline, expression and garment outline. Save a [baseline gallery](#cast-gallery) before editing a live look.

1. Choose the saved outfit and its compatible edits. Register the [Studio preset](../src/client/views/studio.ts), [cast row](../src/client/render/avatar/avatar-cast.ts), recipe and [generator](../scripts/character/generate.py). Select the character’s face explicitly. Keep unsupported combinations on the illustration. Use separate panels for independently dyed or moving parts. Keep the waistband and hair roots attached. Leave skirt hems and lining open around the legs.
2. With Blender on `PATH`, run `bun run build:avatar --help` for current IDs. Substitute your ID in `bun run build:avatar --trial --only mei-faire`. Repeat `--only` for several looks. Omit it for a shared generator. For independent looks, use `bun run build:avatar --trial --jobs 2 --only kit-poppy --only mei-camellia`. The [builder](../scripts/build-avatar.ts) keeps each look in its own directory. Each job runs generation, export and the requested checks in order. Trials, fit checks and writes default to one job. By default, `--check` runs serially on macOS and uses [a bounded worker count](../scripts/build-avatar.ts) elsewhere. Run `bun run build:avatar --help` to see the local default. Pass `--jobs 1` for a serial check. Do not edit the inputs during a batch, start another writer for the same assets or benchmark the game alongside Blender. **Without a mode flag, the build replaces runtime assets.**
3. A trial builds under `avatar-review/` only. It checks the newly exported mesh against the Studio selection and panel list, decodes its geometry, normals and UVs, then tests [motion pairs](#diagnose-a-fit-failure) where available. Inspect the printed `look.blend` and fix the source, not the generated file. If the trial reports no motion pair or sleeve attachment, inspect the outfit in motion. A skipped check is not a pass.
4. After the trial passes, coordinate with other asset writers. Run `bun run build:avatar --only mei-faire` to regenerate the runtime files, then `bun run bake:portraits`. Inspect the sheet. Use `bun run build:avatar --check --changed` for reproducibility of what you touched, a full `--check` before a release, and [the health checks](development.md#project-health) for the shipped build.
5. The [gallery](#cast-gallery) reads the runtime files, **not** a trial. Compare both profiles, face, back, walk and sprint against the baseline. Verify the fresh card as well as the Studio preset. Test the default renderer and illustrated fallback. A passing intersection test says nothing about likeness, fabric detail or whether a curl looks natural.

## Compare candidate fits

Start with `bun run optimize:avatar --help`. Choose a fitted cut with a matching [registered sheet](../scripts/turnarounds.py). The [gallery plan](../scripts/cast-review.ts) tracks the original cut independently of the card. Mira’s illustrated sheet matches Creek Guide, not Wayfarer. Her old closed coat is not a reference for the new open coat. Use the [trial](#trial-a-fitted-look) and [gallery](#cast-gallery) for those.

```sh
bun run optimize:avatar mei-faire
```

This needs Blender and uv. The first run may download Python packages. Images and training stay local. The [search](../scripts/optimize-avatar.ts) generates separate Blender files, textures and quantized exports under `avatar-review/`. It does not replace runtime assets. It tests the current controls, the base recipe when different, and each applicable control at both bounds. It changes one control at a time, not every combination. See [controlLimits](../scripts/build-avatar.ts) for the ranges.

- `jaw` scales the recipe’s jaw width. `width` and `depth` scale the lower skirt, including its stitches. Values are fractional changes. `sweep` moves the loose hair ends in model units, positive toward the back. The [adjuster](../scripts/character/fit_controls.py) pins the top of each moving group.
- Open `index.html` in the printed directory. Compare front, profile and back. The game raster shows vertex colors without the detail texture. Rust marks the reference outside the model. Blue marks the model outside the reference. The [score](../scripts/score-avatars.py) combines silhouette overlap, torso and lower garment outlines, hair overlap and visible face width. Hair and face estimates use the painted palette and material masks, not facial landmarks. A hat, lighting or a different pose can change the score.
- Read the limits and measurements in `scores.json` and the linked clearance reports. Failed variants cannot win. A near tie retains the original. With no independent motion pair, the tool shows alternatives but does not recommend a change. If every candidate fails, inspect the [diagnostic](#diagnose-a-fit-failure) and correct the generator.
- Only a change produces a settings file. To adopt a reviewed change, put the contents of `recommended.fit.json` in `art/characters/<look>.fit.json` for that look only. An empty object restores the base recipe. Review the diff, rerun the trial and follow the runtime and portrait checks above. The score does not approve an edit.

Use [the garment templates](../scripts/character/garment_templates.py) for new cuts. `open_hem_skirt` leaves the hem open and returns the sampled rings for trim. `section_surface` seats details on a centered loft. `tapered_lock` and `hair_sheen` share strand construction and highlighting. Keep the actual sections, curls and colors in the outfit generator.

For a belted coat, use the [trench generator](../scripts/character/autumn_coat.py) as a reference. Use `open_hem=True` on the shell loft and turn the lining back inside the opening. Bind the wool and its fasteners to `coat`, not `body`. The [rig](../src/client/render/avatar/avatar-rig.ts) lifts the front over the rising thigh and keeps the upper coat with the torso. Check both legs with `bun run build:avatar --fit --only kit-chic`. Inspect the underside in profile as well as the front during a sprint.

## Evaluate the reference matcher

`bun run optimize:avatar --evaluate` compares the fitted cards with the archive and writes `retrieval.json`. The [ridge model](../scripts/avatar_rank.py) learns from shape and color measurements. For each query it excludes that character’s renders and sheets from training, then ranks all sheets. Compare the correct first matches with both simple baselines. Ties count against the matcher. Finding an outfit is not judging its quality: this experiment does not select variants or load a model in the game. Run `bun run test:avatar-tools` for scoring, holdout and anchor tests.

## Diagnose a fit failure

Run `bun run build:avatar --fit` on existing meshes, or add `--only mei-faire` to isolate a look. The [game rig](../scripts/build-avatar.ts) samples the Studio preset and boundary fits at rest, in dressing poses, walking and sprinting. The [checker](../scripts/character/check_fit.py) compares independent hair against arms, coats and their hardware against legs, skirts against legs, boots, arms and hair, and moving bags against skirts and arms. The `sleeveAnchors` table also requires both sleeve caps to touch their garment throughout the motion. Wayfarer, Creekside and Seed Faire use the blouse panel, Mira’s Chic look the open coat, Jun the tunic, Ren the jacket and Rowan the work shirt in the body mesh. These checks detect a detached sleeve, not an awkward fold.

Open `clearance.json` in the printed look directory. `errors` lists every failed check. Each contact names the panels, affected sample count and pose with the most triangle pairs. `restBounds` locates those triangles on the moving piece in the original rest pose (X across, Y up, Z forward). The triangle count is not penetration depth or a measure of visible damage.

- If long triangles span the skirt or coat, inspect the hem and lining for closed caps before widening it.
- A `probe` is the smallest **tested** offset that cleared that pair across all samples. The checker holds the upper quarter fixed and tapers the displacement toward the free end. It moves copies of posed vertices, not generator controls. Offsets use model units. A missing solution means the tested moves did not work or the pair has no probe.
- Apply the idea in the source only if it preserves the design. Regenerate and test again. A suggestion never changes a failed verdict. It cannot certify other contacts, seams, silhouette or untested poses. The [diagnostic tests](../scripts/character/test_fit.py) run under `bun run build:avatar --check`.

## Cast gallery

Run `bun run review:cast` for the roster or `bun run review:cast kit mei` to focus on named characters. Add `--changed` to capture only looks whose runtime mesh differs from `main` (or `--since <ref>`). A change to shared renderer or capture code selects every look. Add `--jobs 2` or `--jobs 3` to capture looks in parallel pages; do not combine it with a performance measurement. Add `--stills` while iterating: it skips portraits, video and the walk passes, which take most of each capture. A stills gallery is not a final review. Open `index.html` in the printed directory. Each run gets a new directory under `avatar-review/`. Keep the whole directory together and local. Compare the same angle in two runs before accepting a change.

The [gallery command](../scripts/cast-review.ts) clicks each fresh card and any additional enabled Studio looks. It shows the original sheet, front, portrait, profiles and back. Expand a look for video, side views, gameplay stills and the draw trace. An extra Studio look uses the signature sheet as a character reference, not a matching outfit. Check `summary.json` for failures. A partial book is not a pass. Missing sheets or failed captures make the command exit nonzero.

The [capture code](../scripts/avatar-capture.ts) shares the custom-look command’s disposable server, isolated browser contexts and [bitmap trace](../scripts/avatar-trace.ts). Review the default renderer separately with `bun run shot "Frostpeak Pass"`. Do not run a performance benchmark during capture.

## Review a character look

Run `bun run review:avatar mira` for Mira’s signature look or `bun run review:avatar kit polka-evening` for a named outfit. Use `--catalog` instead of a character to capture all presets. Add `--set field=index ...` to apply saved indices from [the wardrobe](../src/domain/characters.ts). Add `--motion` before the character for close-ups and video.

The [review command](../scripts/avatar-review.ts) uses Playwright Chromium with a disposable farm. It stops camera easing for the stills, then restores motion. It selects `?renderer=canvas` for Storybook so the draw trace can match each worker bitmap to an actual scene draw. Check `evidence.json` in the printed directory under `avatar-review/` for the selected mesh and the rest, walk and sprint frames. This trace does not verify the GPU atlas. Use `bun run shot "Frostpeak Pass"` and play the default build for that comparison.

**No extra accessory** keeps the fitted cut, including borrowed garments. The [accessory fittings](../src/client/render/avatar/avatar-study.ts) also cover jewelry. Unsupported accessories still use the illustrated fallback. Check both paths with `bun run review:avatar jun --set accessory=1` and `bun run review:avatar jun --set accessory=10`.

### Fitted hairstyles

An explicit hairstyle choice sets `independentHair`. The [cast](../src/client/render/avatar/avatar-cast.ts) checks the clothes against their original preset without overwriting the chosen cut. [Salon geometry](../src/client/render/avatar/avatar-salon.ts) replaces the old hair triangles and their attached decorations. It keeps the face, clothing, UVs and joints. The [exporter](../scripts/export-avatar-mesh.py) records fixed-color ties in the body as `hairTrim` ranges. Mark new ties that share this binding with `hair_trim=True`. A separate hair panel needs no triangle range.

Use `bun run review:avatar --motion mira --set hairStyle=12` to check a salon cut on Wayfarer. Use **Hair → Outfit hair** to restore the preset. The [selection tests](../src/tests/render/avatar-salon.test.ts) cover both selection orders. The offline clearance reports cover the authored kits, not runtime hair substitutions. Inspect those cuts in motion.

### Guided wardrobe

Run `bun run dev` and open <http://127.0.0.1:3010/?character=mei&solo=1>. To include the opening film in a development check, add `&intro=1`. The [dressing room](playing.md) works without a build flag. The [lookbook](../src/client/views/lookbook.ts) pairs the main cards with sleeve and ease settings. Kit’s fitted Field Survey combines the waistcoat and slim trousers in one card. The cap switches between fitted crowns without replacing the moving curls. The [generator](../scripts/character/generate.py) uses the same recipe for old Archive Evening saves, which retain their pinned hair. It adds the other fitted cuts from the cast table. The [rack](../src/client/views/outfit-rack.ts) and [outfit rail](../src/client/views/outfit-rail.ts) share the lookbook’s outfit actions. Use `offeredCast` for new selections and sheet order. Keep the full `cast` for Kit’s retired Archive Evening look. Kit and Linnea use their own Nordic meshes and texture choices. Only character creation and the home wardrobe allow whole outfits. Keep manual zoom separate from face framing when the model changes. Fitted cards use the Studio garment colors on a fresh draft and retain compatible dyes and shoes on an edited draft. The illustrated build uses the original cards. The editor keeps character drafts in memory. The appended slots `facePreset` and `independentShoes` default to zero on old saves.

```sh
bun run test:e2e wardrobe.e2e
bun run review:avatar --motion mei personal --set ease=2 sleeve=6 hair=5 skin=2 ornament=3
bun run review:avatar --motion kit autumn --set ease=6 sleeve=1 hair=6 skin=1 ornament=2
```

[Face presets](../src/client/render/avatar/avatar-face.ts) take the skin surface and both eyes from the selected character’s starting mesh. The outfit keeps its neck, ears, body and hair. Match the skin island in [detail.py](../scripts/character/detail.py) and the panel order in [portrait.py](../scripts/character/portrait.py). Load the donor mesh and ink for previews, saved cards, Storybook and 3D. A missing detail image leaves vertex paint. Move the brow surface with the ink. Moving the texture alone exposes a second brow in the vertex paint. An illustrated mix keeps the selected preset for the next fitted outfit.

Use `chooseWardrobeItem` for explicit shoe choices. The `independentShoes` slot distinguishes the selected pair from a preset that uses the same item number. Keep the authored leg bridges in [avatar-shoes.ts](../src/client/render/avatar/avatar-shoes.ts) when changing footwear.

The [cast table](../src/client/render/avatar/avatar-cast.ts) checks the source pattern before it accepts a separate bottom or outer layer. [Fitted bottoms](../src/client/render/avatar/avatar-bottom.ts) replace the leg, boot and skirt groups, including the hem trim. Trousers use the ankle insert instead of bare calves. Check the back of each knee and the cuffs in a sprint. The [salon](../src/client/render/avatar/avatar-salon.ts) adjusts short cuts and knots before clip placement. The [cut table](../src/client/render/avatar/avatar-cuts.ts) maps each saved salon item to its name, fitted shape and illustrated substitute for the wearer. Use the same item number for purchases and saves. The [crown and locks](../src/client/render/avatar/avatar-updo.ts) use tapered curves. Tie the crown to the head and loose ends to the waves rig. Check the temple through a three-quarter turn and the nape under a hat. [Tailoring](../src/client/render/avatar/avatar-tailoring.ts) adjusts the moving ends of long hair.

[Illustrated fittings](../src/client/render/avatar/avatar-illustration-fit.ts) move the mesh and rig together. The projection still samples the original coordinates. [Clips](../src/client/render/avatar/avatar-clip-fit.ts) attach after fitting. When changing dyes or profile blending, compare the [WebGL preview](../src/client/render/avatar/avatar-webgl.ts) with the [software rasterizer](../src/client/render/avatar/avatar-projection.ts). Check the hairline, cap, ear, cheeks and ends of long locks in each view.

The [illustration archive](../art/characters/archive/illustrated/README.md) holds the original sheets for each look. Use `uv run scripts/reconstruct-avatars.py mei mei-autumn mei-personal` to rebuild Mei’s meshes, projections and dye masks. For the [outfit thumbnails](../art/characters/ui/wardrobe.webp), keep the rows in character order and the columns in lookbook order. Run this in Bash or Zsh from the repo root:

```sh
magick montage art/characters/archive/illustrated/{rowan,jun,mira,kit,ren,mei,linnea}{,-autumn,-personal}-turnaround.png \
    -crop 444x520+105+0 +repage -tile 3x7 -geometry '198x232+0+0' -quality 76 art/characters/ui/wardrobe.webp
```

The side drawing includes an arm across the hip. Never project that strip onto the trousers or skirt. Keep the exclusion in the preview, software rasterizer and [fallback pigment bake](../scripts/reconstruct-avatars.py) together. Run `uv run scripts/reconstruct-avatars.py` for the whole cast after changing the bake.

Linnea’s [turnarounds](../art/characters/archive/illustrated/README.md) are projections from her fitted models. Use them for fallback reconstruction, never as independent optimizer targets. Run `uv run scripts/reconstruct-avatars.py linnea linnea-autumn linnea-personal` for those meshes. The [travel table](../src/client/render/avatar/avatar-travel.ts) maps extra tops to illustrated layers.

### Fit a shared outfit

The [sharing table](../src/client/render/avatar/avatar-shared.ts) combines a wearer’s proportions, face, joints and framing with the garment’s pigments, neckline and pleats. Add each pattern once. List equivalent cuts there instead of exporting recolors. Use the original Nordic top slots for every wearer. Keep the original tops for saves. When a top means different things on different people, append a new name to [the wardrobe](../src/domain/characters.ts) and register its illustrated substitute in [borrowed](../src/client/render/avatar/avatar-travel.ts).

Run `bun run build:avatar --trial --only kit-in-mira-wayfarer` with the new key. The build writes the combined recipe to the trial directory. [Blender](../scripts/character/generate.py) calls the coastal generator or [the shared garment builders](../scripts/character/shared.py) and adds the wearer’s hair. Inspect the new cut from both sides and behind. Check the garment against the wearer’s hair, sleeves and shoes, not just the original model.

The [coastal generator](../scripts/character/coastal.py) fits garments to each character’s recipe. For warm-weather outfits, choose the neckline, trousers or skirt, embroidery and hair in `SummerCut`. An unknown design fails instead of producing a generic dress.

- [shirt_front](../scripts/character/travel_basics.py) fits a collar, pressed placket and shell buttons to the supplied surface. Use it for Poppy Picnic. [Wayfarer](../scripts/character/satin.py) shares the [River Festival bolero](../scripts/character/festival_bolero.py) cut and the swept fringe. The folded sash follows the blouse dye. The skirt and gold edging move together. The pearl comb leaves with the low twist when a player chooses a salon cut.
- [Camellia Tweed](../scripts/character/kit_nordic.py) uses the same skirt construction as Rose Tweed, with a higher waistband under the shorter jacket. Keep the original Nordic cut for old saves. Check waist overlap at both fit limits as well as leg clearance in motion.
- Pass `skirt_ease` and `flare_start` to [Mei’s hair generator](../scripts/character/archivist.py) for a flared skirt. A smooth skirt needs clearance too. Check the neck opening from behind and above. Long hair can hide a gap in the lining.

### Review the Blender cast

The [normal build](project/direction.md#reference-and-replacement) uses fitted Blender models for every fresh outfit card. [Run the status command](development.md#project-status) for the current selection. Unsupported combinations still use illustrated meshes. `VITE_AVATAR_STUDY=off` forces the illustrated cast. A lowercase character name such as `mira` enables just that character’s fitted looks. These overrides change rendering, not saved wardrobe choices. Compare each look with its [archived turnaround](../art/characters/archive/illustrated/README.md).

The [cast table](../src/client/render/avatar/avatar-cast.ts) lists every fitted look once: its character, recipe, optional pieces, the wardrobe it accepts, and its mesh. To add a look, add a row there, give it a label in [Studio](../src/client/views/studio.ts), and register its generator in [the offline build](../scripts/character/generate.py). Studio reads the selected row’s panels to show the matching garment controls. Pass that same row to [tailoring](../src/client/render/avatar/avatar-tailoring.ts). Never infer a recipe from visible pieces: a clip can replace pins, and different figures can share one coat pattern. [Cast tests](../src/tests/render/avatar-cast.test.ts) compare each row with its exported panels and check sleeve fit and dye after a clip change.

The [field jacket](../scripts/character/menswear.py) and [travel shirts](../scripts/character/weekend.py) accept the wearer's head parts separately. Supply those parts when sharing the cut. Otherwise the donor's hat or bandana can appear on the wearer.

The [men’s collection cuts](../scripts/character/menswear.py) reuse the saved Autumn and personal presets. Match those presets with `collectionCut`, not a new top index. Keep each wearer’s face and joints consistent across outfits.

The [dressing room](../src/client/views/wardrobe-view.ts) moves between the entry page and the in-game dialog. It edits a draft. The bedroom mirror uses the home wardrobe action but edits only Face and Hair. Town shops use [shopFields](../src/domain/characters.ts) for the controls, catalog, purchase total and permitted changes. Keep the room’s own validation in place.

[Bake the pictures](../scripts/outfit-cards.ts) with `bun run bake:portraits` after changing meshes, recipes, presets or ordering. Review the sheets and run `bun run bake:portraits --check`. The client loads the [portraits](../art/characters/ui/fitted-portraits.webp) and [pictures](../src/client/views/outfit-art.ts) without loading the entire cast. [Saved looks](../src/client/views/named-looks.ts) use the same [renderer](../src/client/render/avatar/avatar-card.ts) on demand, with the selected character’s proportions and the saved measurements and dyes.

- The [Studio sheet layout](../src/client/views/outfit-art.ts) gives each wearer a separate sheet. The baker reloads the page between wearers to release decoded meshes and textures. Keep the baker and the card crop on the same layout. [More outfits](../art/characters/ui/collection-cards.webp) uses character rows and `styleCollections` columns unless a fitted card matches.
- [Hairstyles](../art/characters/ui/hair-cards.webp) and [clothing](../art/characters/ui/clothing-cards.webp) use character rows. Accessories and Boutique tops and trousers share one [item sheet per wearer](../src/client/views/outfit-art.ts#L17). The browser requests that sheet when it shows the cards. The cells follow `detailCells` across each row. These are samples. Check the live preview for the exact outfit, dye and accessories.

```sh
bun test src/tests/render/avatar-*.test.ts
VITE_AVATAR_STUDY=off bun test src/tests/render/avatar-*.test.ts
bun run test:e2e wardrobe mira-studio dressing-room outfit-links
```

### Review generated Mei

Run `bun run dev` and open [Seed Faire](http://127.0.0.1:3010/?character=mei&look=personal&solo=1). Or choose Mei, then **Légère**. **Studio → Seed Faire** restores the fitted outfit without changing compatible dyes or measurements. A salon haircut keeps the fitted Seed Faire outfit. An unsupported collar or accessory returns to the illustration. With `VITE_AVATAR_STUDY=off`, the same save shows the illustrated personal outfit.

The [recipe](../art/characters/mei-faire.json) controls Mei’s proportions and pigments. The [portrait and hair](../scripts/character/archivist.py) share the face rig with Mira but use their own eye and facial paint. The [cardigan and skirt](../scripts/character/seed_faire.py) have separate sleeves, pleats and embroidery. The game moves the cheek locks and the free hair below the knot. The long hem follows the trailing calf and lifts over the bent knee.

```sh
VITE_AVATAR_STUDY=mei bun run review:avatar --motion mei personal
VITE_AVATAR_STUDY=mei bun run review:avatar --motion mei personal --set ease=2 sleeve=6 hair=5 skin=2 ornament=3
VITE_AVATAR_STUDY=mei bun run test:e2e wardrobe
```

Compare the [profile and sprint](project/playtest.md#wardrobe-review) with **Signature** and **Chic**.

Keep the cardigan and linen on opposite sides of `OPENING`. They share the same neckline edge, not two overlapping chest panels. Put the lace on the arm binding so it follows the cuff without taking the sweater dye. The sleeve buttons and the wheat embroidery have their own paint groups. Check [the bib and dyes](../src/tests/render/avatar-faire.test.ts) at the fit limits.

### Review generated Mira

Use the [Mira study](project/direction.md#character-art) to compare silhouettes. Players do not need Blender.

```sh
VITE_AVATAR_STUDY=off bun run review:avatar --motion mira   # illustrated reference
bun run review:study                  # Wayfarer with white sneakers
bun run review:study --set footwear=8 # Wayfarer with pumps
bun run review:study --set top=0      # Creek Guide
bun run review:study --set top=6 hairStyle=0  # Summer Promenade with its original hair
bun run review:study --set top=6 hairStyle=2  # Same dress with salon waves
bun run review:study --set top=6 hairStyle=0 headwear=2 bag=1
bun run review:study market-promenade # saved rose outfit and tall boots
bun run review:study --set top=6 hairStyle=0 ornament=1 ornamentDye=2 hem=2
VITE_AVATAR_STUDY=mira bun run dev     # interactive review
```

Open <http://127.0.0.1:3010/?character=mira&solo=1> for the interactive review. Use a fresh browser profile. Follow the [playtest checks](project/playtest.md#avatar-profile-finding). Each capture command prints its own directory under `avatar-review/` with stills, a draw trace and `motion.webm`.

For the close-ups, start with `portrait.png`. Compare it with the left and right three-quarter views and profiles (`portrait-*.png`). The zoom stays fixed through the turn.

[Fresh wardrobes](../src/client/render/avatar/avatar-cast.ts) use Wayfarer for fitted Mira. The Signature card, chooser portrait and **Reset all** use the same selection. Do not change the default saved slots: a zero top still means Creek Guide. With the fitted cast disabled, Mira starts in the original illustration. Keep the archived illustrations for fallback builds.

[Gallery Day and Harbour Walk](../scripts/character/rail.py) and the [men’s travel outfits](../scripts/character/weekend.py) use the original characters’ proportions and joints. The [travel table](../src/client/render/avatar/avatar-travel.ts) maps each saved top to an illustrated substitute. Do not select a new default when adding a top.

Rebuild the [shared shoe kit](../scripts/character/mira_shoes.py) with `bun run build:avatar --only mira-wayfarer`. It reads the field trousers, Chic and Camellia tights and Festival calves from their respective recipes. The exporter writes UVs without a second texture. [Shoe fitting](../src/client/render/avatar/avatar-shoes.ts) moves each shoe to the wearer’s stance and matches the exposed skin and fabric to their recipe. The pattern determines which legs need replacement. The trouser hem determines how far the cuff must reach. Festival and Camellia need calves baked without the original boots’ shadow. Replace Gallery Day’s built-in instep when changing shoes. The original preset stays in its own mesh.

Select Mira and open **Studio** in the character creator or farm wardrobe. The salon and tailor still change only their own items. Switching between **Creek Guide** and **Summer Promenade** keeps compatible accessories, dyes and measurements. The usual Boutique prices apply when you equip the look.

- **Body** changes the proportions. The center of each slider is the original fit.
- **Hair & clips** adjusts highlights and the clip’s type, side and color. Choose **Bouncy waves** under **Hair** with Summer Promenade to change the length and volume.
- **Outfit** changes the fit, fabric and shoes. A choice under **Shoes** follows the wearer across Studio cuts. **Outfit shoes** restores the preset. Creek Guide has adjustable rolled sleeves. Summer Promenade has separate blouse, skirt, embroidery and button controls. Under **Clothing**, use **Top dye** for the skirt and **Shoe dye** for the shoes. The original skirt is terracotta.

**Save look** records the entire fit. Loading a named look restores its measurements too. **Reset fit** clears the Studio adjustments without removing wardrobe items. **Reset all** resets both. The **Signature** card keeps an explicit salon cut. Otherwise it restores the outfit’s own hair.

The capture command takes saved indices from [the fitting options](../src/domain/tailoring.ts), not signed slider values. Set the outfit and hairstyle before dependent controls. Run `VITE_AVATAR_STUDY=mira bun run test:e2e mira-studio` to check the editor and named looks.

[Jewelry](../src/client/render/avatar/avatar-study.ts) is optional. Keep the original accessory prices and ownership keys when a separate slot selects the same item. The [Boutique](../src/client/views/boutique-view.ts) resolves both spellings before charging the player. New collection presets still omit jewelry.

You can still dye the coat, hair and skin. Try `bun run review:study --set coat=1 hair=2 skin=1`. Unsupported choices such as the neckerchief select the illustrated fallback. Reset the wardrobe to return to the fitted signature.

To change the study, edit the [recipe](../art/characters/mira-study.json) or the [Blender geometry](../scripts/character/generate.py). The recipe sets pigments, facial proportions, stance, braid weave, joint heights and framing.

Mira’s [travel cuts](../scripts/character/travel.py) use the [knits and trainers](../scripts/character/travel_basics.py). Each has its own saved top. The [travel table](../src/client/render/avatar/avatar-travel.ts) maps the top to a Studio label and an illustrated substitute for incompatible combinations. The crossbody bag belongs to the walking sets. The boater is optional. Choosing a cut never grants a Boutique item. Chic uses an open coat over a knee-length dress. Keep the coat dye separate from the dress.

Creek Guide and Summer Promenade use the same [torso and arm sections](../scripts/character/figure.py) and [shoe construction](../scripts/character/heels.py). Keep the heel and forefoot on the ground, leave the arch open and bind the shoe to `boot`. The [lugged work boots](../scripts/character/footwear.py) use a separate pattern. Creek Guide uses the [trouser wash](../scripts/character/illustration.py) instead of sampling knee patches from the old drawing. Keep the shaft pigment local to each boot. Blender vectors mutate in place with `*=`. Fit the [field sleeves](../scripts/character/fieldwear.py) to the arm before shaping the cuffs. The [summer skirt](../scripts/character/promenade.py) turns back under the hem. Keep it open so a cap cannot bridge the legs. The [loose waves](../scripts/character/waves.py) share the crown with the braid.

To adjust the [eyes](../scripts/character/portrait.py), set the half-width of each eye with `eye_width`. Use `eye_spacing` for the distance from the midline to each eye’s center. Adjust `smile` to raise or lower the corners of the mouth along the skin.

Edit the [face drawing](../art/characters/concepts/mira-study-face.svg) to change the brows, irises, highlights or smile. Keep the bare skin color and the SVG `viewBox`. Blender reads the [PNG export](../art/characters/concepts/mira-study-face.png), so you need `rsvg-convert` only when you edit the drawing. Export it before you rebuild:

```sh
face=art/characters/concepts/mira-study-face
rsvg-convert "$face.svg" -o "$face.png"
bun run build:avatar
```

If you move a lid, update its trace in `LIDS`. Enter `(x, upper_y, lower_y)` in SVG coordinates from nose to temple. Put the third point on the pupil. The trace shapes the eye opening, guides the lashes and bounds the color sample. Check the gaze from the front, then turn both ways to make sure the fringe clears the near eye.

The upper lash follows the full lid. On the lower lid, ink only the outer edge to avoid a dark line under the iris. Use `shape.smile` in the recipe to lift the corners of the mouth. The dimples follow. Use `eye_opening` for the lid height and `neck_width` for the taper below the jaw. Keep these separate from the head scale. The chin shadow in `figure.neckline` and the earrings from `headPoint` follow `head_scale`. The recipe's `portrait` crop does not: when you change the head scale, scale `zoom` and `center` with it so the face keeps its place in the chooser. `feminine_face` softens the chin, fills the lips, strengthens the lashes, lightens the face shadows and warms the cheeks; 0 keeps the base face. `smirk` lifts only the mouth corner on the face's left (+x) side, and `brow_lift` lifts that brow. Both default to 0, a mirrored face. `fringe_shadow` picks the hair shadows painted on the forehead. Match it to the hair geometry: `side` (the default) for a side fringe with a wisp, `center` for a center part, and `clear` when the hair parts away and leaves the forehead bare. A painted shadow with no hair above it reads as a crease.

Recipe settings shape the figure in [shape_figure](../scripts/character/figure.py): `hourglass` narrows the waist and widens the hips, `bust` fills the chest with two forms and `seat` rounds the seat. Mira and Mei’s `soft_contours` spreads the shaping over the ribs and upper thighs. Use [`contour_rows`](../scripts/character/garment_templates.py) on the shell and its facing before shaping them. It adds support between the authored rows without moving seams. For the men, `build` broadens the ribcage, rounds the outside of the sleeve caps and fills the forearm between wrist and cuff. It narrows the waist and hips. `trunk_width` adjusts the lower ribs and waist independently of the arms. `chest` fills the chest as one plate. `masculine_face` in [portrait.py](../scripts/character/portrait.py) adds a brow ridge, a straight nose bridge, a square jaw and a forward chin, and cools the cheek warmth; it is the counterpart of `feminine_face`. Each torso layer moves by the same field, so garments keep their stacking. The shoulder and elbow pivots stay fixed. Hair and boots keep their line. A higher value moves garments toward hair and legs, so rerun the fit checks for every look that uses it. The renderer lights the figure softly, so the bust shows only in profile unless a garment paints it. A fitted top multiplies its vertex color by `bust_light` from the same file, which darkens the underside and lights the upper slope. Build the garment from close rows; the field cannot round a surface that has only two rows across the chest.

The masks in `face_ink` isolate each brow, the cheeks and nose, and the smile. The skin dye tints these marks. The eyes and lashes have their own geometry. The recipe’s `iris` pigment changes the hazel ring but leaves the highlights alone.

For River Festival, use `open_collar` to extend the neck down between the [linen fronts](../scripts/character/festival_bolero.py). Keep that surface on the skin mask. The [ponytail](../scripts/character/festival_hair.py) moves separately from the crown. Test the loose tips in a sprint.

Match [paint](../scripts/character/illustration.py) to the garment’s UV seam. A closed loft wraps at the back. An open jacket starts at the front edge. Register panel overrides in `_PAINT` in the [generator](../scripts/character/generate.py). The [portrait checks](../scripts/character/check_portrait.py) compare the edges of wrapped paint and test that the men’s [short cuts](../scripts/character/short_hair.py) form one connected mass before export.

Compare the jaw in profile before you adjust the shading. `PROFILE` sets the shape from chin to crown. `face_light` paints the cheekbones and shadows in head coordinates so they turn with Mira. The skin uses finer color steps than the cloth to avoid visible bands. Adjust the shadow under the chin on the neck mesh.

`split_ink` puts a soft copy of the expression in the mesh. It divides the painted color by the mesh color so the renderer applies the ink once.

Shape the [hair](../scripts/character/hair.py) with the guides in `lock`. Each width belongs to one point on a guide. Keep the cap inside the outer locks. From the back, check that the locks cross at the nape and lead into the braid. From each side, check that the loose curls leave the near eye visible.

The generator bakes soft shadows into vertex colors. It shades each optional piece separately so removing the boater leaves no shadow on the hair. The [paint script](../scripts/character/detail.py) adds fine lines along each lock and short highlights across the bend. It takes fabric folds from isolated strips of [Mira’s turnaround](../art/characters/archive/illustrated/mira-turnaround.png) and adds stitching to the leather. The trousers never sample the side view.

Each part has its own texture coordinates (UVs). The sprite renderer and dressing room multiply the dyed vertex colors by the detail image for [Creek Guide](../art/characters/meshes/mira-study-detail.webp) or [Summer Promenade](../art/characters/meshes/mira-promenade-detail.webp). This keeps the folds in place as the limbs bend. If the image fails to load, the model keeps its base colors and shadows.

Use the [trial workflow](#trial-a-fitted-look) before replacing the runtime mesh. Keep the recipe and generator as the source. Commit the reviewed mesh once, not every iteration.

Run `bun run build:avatar --check` with the same Blender version. It rebuilds in a fresh directory and compares each asset byte for byte. It checks iris colors and the seam behind the head with alternate recipes. It does not export the SVG.

[Check garment clearance](#diagnose-a-fit-failure) and judge the drape and movement by eye.

Run `bun test src/tests/render/avatar-study.test.ts` to test selection in the default build, and again with `VITE_AVATAR_STUDY=off` to test the illustrated fallback.

Use [Blender’s offline command line](https://docs.blender.org/manual/en/latest/advanced/command_line/arguments.html). The [MCP bridge](https://github.com/ahujasid/mcp-for-blender) adds a Python execution listener and is unnecessary for these exports. Consider [MPFB](https://extensions.blender.org/add-ons/mpfb/) only if fitting a shared body becomes the bottleneck.

### Export one authored look offline

Export from a packed Blender master and a JSON manifest. Use an ignored output directory to keep the export separate from the current assets. The exporter does not save to the master or register the look in the game.

```sh
blender -b --factory-startup --offline-mode --disable-autoexec --python-exit-code 1 \
  --python scripts/export-avatar-mesh.py -- "$PACKED_BLEND" "$MANIFEST" avatar-review/authored-look
```

A manifest lists mesh rules in `parts` and shared settings in `roles`. Each rule picks its Blender meshes with `match` and names a `role`. For a projection atlas, use a packed `atlas` image and set `projection` on the parts that sample it. For UV paint, use a packed `detail` image instead of `atlas`. Each mesh needs an active UV layer. The exporter splits vertices at UV seams and converts Blender’s bottom-left origin to the browser’s top-left origin. It appends the `UV01` coordinates after the projection weights. The [decoder](../src/client/render/avatar/avatar-mesh-codec.ts) also reads older meshes without this section.

For a bound look, give every rule a `piece`. The exporter then writes `<name>.ts` with the piece names, `hairTrim` and `detailUrl`, and `<name>.packed` with the packed pieces. `bun run build:avatar` encodes `<name>.packed` into the runtime `<name>.mesh` (see [Fitted mesh files](#fitted-mesh-files)). Include all [base motion groups](../src/client/render/avatar/avatar-rig.ts). The summer mesh also needs the skirt and all [independently painted and optional pieces](../src/client/render/avatar/avatar-study.ts). The wardrobe selects which pieces to draw. A boot moves as one rigid piece, while a sleeve bends with its arm. Omit `piece` on all rules for a single mesh with spatial weights.

### Fitted mesh files

Each fitted look is a small `.ts` module and a binary `.mesh` file in [the mesh folder](../art/characters/meshes). The module names the pieces in file order and links the `.mesh` file and the detail image; the cast table imports it lazily. The [file format](../src/client/render/avatar/avatar-mesh-file.ts) stores each piece with the meshoptimizer vertex codec and index sequence codec in the exporter's vertex and triangle order. `hairTrim` ranges, draw order and the clearance pairs depend on that order, so never reorder. [The encoder](../scripts/avatar-mesh-encoder.ts) pins the codec settings, and `package.json` pins the exact `meshoptimizer` version.

The game fetches the file and decodes it with meshoptimizer's WebAssembly decoder, which loads on the first worn look. Decoding gives back the exporter's packed bytes, which the [mesh codec](../src/client/render/avatar/avatar-mesh-codec.ts) reads. `bun run build:avatar --check` compares the decoded pieces of each committed file with a fresh export, then the file bytes. A `meshoptimizer` upgrade that changes the encoder output passes the first comparison and fails the second; rewrite every look in one commit then. Illustrated looks keep one base64 mesh in their module.

A decoded piece is a [Mesh](../src/client/render/mesh.ts) of packed typed streams: three numbers per vertex for positions, normals, colors and dye masks, two for detail UVs, one for projection weights, and three indices per face. Decoded positions are a `Float32Array`, which holds the 16-bit fixed point exactly, and decoded faces a `Uint16Array`; computed streams are `Float64Array`, so tailoring and posing round exactly as before. Tailoring, posing, the rasterizer and the 3D view read and write these streams; procedural pieces are built as tuples in a `MeshDraft` and packed once with `packMesh`. Do not keep tuples per vertex for a fitted look: they cost several times the memory.

To prove that a change to the avatar code draws the same output, run `bun scripts/avatar-digest.ts --out <file>` before it and `bun scripts/avatar-digest.ts --compare <file>` after it. The [digest](../scripts/avatar-digest.ts) hashes the tailored models, poses, Storybook sprite pixels, 3D shapes and WebGL preview buffers of each character's fresh, collection and own fitted looks, dyed, salon and shoe variants, a few combinations, the villagers and every creature, and prints the count. `bun scripts/avatar-heap.ts` prints the decoded heap per look, the heap of the valley cast and the time to build a look.

Run the synthetic fixture before changing production art:

```sh
(
  set -e
  mkdir -p avatar-review
  fixture=$(mktemp -d avatar-review/export-fixture-XXXXXX)
  blender -b --factory-startup --offline-mode --disable-autoexec --python-exit-code 1 \
    --python scripts/avatar-export-fixture.py -- create "$fixture"
  for run in a b; do
    for look in fixture tailored; do
      blender -b --factory-startup --offline-mode --disable-autoexec --python-exit-code 1 \
        --python scripts/export-avatar-mesh.py -- "$fixture/fixture.blend" "$fixture/$look.json" "$fixture/$run"
    done
  done
  blender -b --factory-startup --offline-mode --disable-autoexec --python-exit-code 1 \
    --python scripts/avatar-export-fixture.py -- verify "$fixture" "$fixture/a" "$fixture/b"
)
```
