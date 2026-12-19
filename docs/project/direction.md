# Project direction

Mythmeadow is a 3D co-op farm in the browser, built for flagship phones and desktops, with a cast whose looks any player can share. This note holds the design rules that apply to the whole game and the [open questions](#open-questions). The [issue tracker](https://github.com/larsboes/mythmeadow/issues) sets the work order. [Release readiness](release/readiness.md) owns the licence and publication questions.

A rule here holds until a better one replaces it. To change one, open an issue with the reason and update this note in the same change.

## 3D world

- The game is a full 3D world in Shallot with a free orbit camera. Engine changes go to the fork only.
- The game starts in 3D when hardware WebGPU works. Storybook stays as the fallback, and Retro 2D stays playable.
- The 3D look is a soft diorama style: rounded shapes, soft light and camera blur. It does not copy the faceted Storybook art, so the characters need a restyle to match.
- Work starts with a Home Farm look slice (framing, color, smooth ground, new trees). Content parity follows.

The [3D world plan](design/world-3d.md) owns the phases, the budgets and the open questions.

## Supported devices

Mythmeadow supports desktop browsers and flagship phones: iPhone 17 Pro or newer, and Android pro models from 2025 or newer. This floor is why GPU terrain and sprites are the default on every device ([renderer](../development.md#rendering-and-assets)). Do not optimize for older phones.

The iPhone 17 Pro has 12 GB of memory. The iPhone 14 Pro that measured the higher memory use of GPU mode has 6 GB. GPU mode keeps its current memory use: about 180 MiB above Canvas at the tour peak on an iPhone 18 Pro Max ([#42](https://github.com/larsboes/mythmeadow/issues/42)). Measure on a phone again only when a player reports a crash or a reload.

## Co-hosts

Only the farm owner grants and revokes co-host access. A co-host can reopen the owner's farm and save progress. The most recent host writes the checkpoint, and the older session must show that it no longer saves. See the [save rules](../room-architecture.md#saves) and the [invite and revocation test](../../e2e/cohost.e2e.ts).

## Character art

The [cast table](../../src/client/render/avatar/avatar-cast.ts) owns which fitted look a character wears. The [avatar pipeline](../avatar-pipeline.md) owns the commands. The rules below set the style.

### Reference and replacement

- [Illustrated Mira](../../art/characters/archive/illustrated/mira-turnaround.png) is the target for proportions and detail. Keep her shaped profile, braid, marigold bow and creek guide's field clothes. Avoid an oversized head and eyes.
- The illustrated cast on `main` at `5537ef8` is the reference for detail. Preserve the [original sheets](../../art/characters/archive/illustrated/README.md).
- Characters draw only [fitted Blender looks](../avatar-pipeline.md#review-the-blender-cast). The dressing room offers only the choices the cast covers. A new cast row widens the offer without other code. Use [the status command](../development.md#project-status) for current coverage.
- Compare a fitted look with its original sheet. Check the face, silhouette, garment movement and saved looks.
- Generate the models offline. Players do not need Blender.
- Give each garment its own paint, so that a moving hand cannot leave a second hand on the trousers. The [motion comparison](playtest.md#avatar-profile-finding) records the profile finding.

### Figures and faces

- The women follow illustrated realism: expressive faces in profile and head-on, flowing hair and tailored clothes. Their figure is a feminine hourglass with a defined waist, bust and hips.
- The men have masculine faces and fit, athletic builds. The [men's art pass](men-art-pass.md) owns the open work.
- Everyone has some bust or chest and a rounded seat. Set the body with the [figure settings](../avatar-pipeline.md#review-generated-mira) in each recipe, not with body code per outfit.
- Style references are archetypes only, never an actor's likeness.
- Mira has a rounder jaw and fuller cheeks. Her ears and neck are bare by default.
- Linnea has an original face and a photographer's details. She has the warmth of Kit's eyes and expression without a copy of Kit's face.
- Kit's curls are round corkscrew ringlets.

### Hair

- For Mira, Kit, Mei and Linnea, loose hair reaches at least the shoulders. Tied styles such as buns are welcome. A ridged salon bun is not.
- Judge the silhouette in close-up, not only on the selection card.
- Hair color and skin tone are independent choices.

### Wardrobe

- Every outfit and hairstyle, the three Nordic cuts and the optional jewelry are open to the whole cast. Prices apply at character creation and in play.
- A player can choose another character's whole face independently of the body, then adjust its features.
- Fit the clothes to each wearer, not the wearer to the clothes. Keep one card per cut when only the color differs.
- Jewelry is off by default. Keep the original jewelry slots readable for saved outfits.
- Clothes are lightweight, comfortable and chic, for travel across the cast. Give each new design a distinct character even though everyone can wear it.
- Prefer elegant heels when they suit the outfit. Keep practical footwear for field work.
- The men's travel clothes grow without replacing any Signature outfit.

### Per character

- **Mira** is the default for fresh starts. A saved look or an explicit character link takes precedence. Her Signature is Wayfarer: a white mini with a crossbody bag and white sneakers. Its shape follows River Festival, for an elegant day look rather than sleepwear. Try a different hairstyle for it. She can wear sneakers, pumps or lace-up ankle boots with any fitted outfit. River Festival keeps its original clothes and shoes as its preset. Chic opens the sand coat over a berry dress, with a knee-length skirt, sheer tights and heeled boots. Summer Promenade has a simple top and shoes. Test its loose waves and pleated skirt together. Creek Guide stays in Studio. Creekside and Ferry Day stay separate choices.
- **Kit** keeps her existing outfits, with a lighter blouse and fewer trims on the tweed suit. Field Survey and Archive Evening are one choice with an optional cap in the [dressing room](../playing.md#controls-and-outfits). She wears no cargo trousers. Old Kit saves keep their Nordic models.
- **Mei** keeps her existing outfits. [Seed Faire](../avatar-pipeline.md#review-generated-mei) is her personal outfit, not her Signature.
- **Linnea** wears Coastal Morning: pinstripes, turned cuffs and a knotted navy knit. Fit the coastal, Nordic and summer styles to her own proportions.

### Dressing room and Studio

- The shared dressing room, personal outfit galleries, hairdresser, tailor, visual selectors and saved-look cards use one preview. Character creation stays short. In play, each location shows only the controls it permits.
- The room rack selects real outfits and leaves the zoom to the player.
- Gallery Day and Harbour Walk are optional outfits.
- The [guided Studio](../avatar-pipeline.md#guided-wardrobe) shares editor controls across the cast, not proportions.
- Preserve item indices, saved looks and costs. A saved look without a fitted look migrates to the signature look on load.

## Open questions

| Question | Options and consequences | Recommendation |
| --- | --- | --- |
| Crop economy | Keep today's growth times, rewards and market donations while the Quest teaches planting, watering and harvest. Or change the costs now and use the friends session to test both the new economy and the guidance. | Keep the current values for the first playtest. Watch whether friends make a second planting decision after their market donation. That tells more than the first guided harvest about whether the economy needs work. |
| Final title | Keep Mythmeadow or review another original name. | Keep Mythmeadow as the working title until [professional clearance](release/readiness.md#name). |
| Functional browser tests in the 3D world | The functional tests force Storybook. With a hardware WebGPU adapter, 79 of the 82 ran in the 3D world and passed, but no one has reviewed what they assert there. Review them and run the default 3D view in the browser gate, with Storybook-only tests marked. Or keep the gate on Storybook and test 3D through the [3D shots](../checks/world-3d.md) only. | Review the 79 before adding a 3D run. Players start in 3D, so the gate should cover it, but a pass that was never designed for 3D proves little ([check cost](design/check-cost.md#the-metal-flags-alone-change-which-world-the-tests-run)). |
| First-play budgets on the GPU | Keep the budget and smoke tests on the software rasterizer, where the budgets were set. Or move them to Metal as the benchmark does, and set new budgets from two baseline runs. | Keep software until both paths are compared on one build. |
| Moss Court handoff | After a Moss Court win, the game tells the player to try the other rings. **Continue** clears the result and [Quest](../../src/domain/valley-guidance.ts) points back to Moss Court. The save records ordinary opponents by species, so it cannot tell which ring the player cleared ([training reset](../../src/domain/progression.ts)). Keep this handoff, or save the win as a personal milestone. A milestone needs a save migration and guest isolation tests, and existing saves have no record of an earlier win. | Keep the handoff for the first playtest. Quest offers Reed Ring and Lantern Steps after **Continue**. |
| Hosting and domain | Use a Linux host you control, rent a dedicated server, or choose managed hosting with persistent SQLite, WebSockets and backup export. | Use the [Linux setup](../hosting.md#linux-installer) and a private subdomain if available. Assign responsibility for DNS, access and backups first. |

The container image questions are in [release readiness](release/readiness.md#container-image).
