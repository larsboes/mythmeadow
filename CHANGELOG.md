# Changelog

Player-facing changes for each tagged release. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [the release rules](docs/releases.md#versions-and-tags). Add a line under **Unreleased** in the same pull request as the change.

## [Unreleased]

### Added

- Mix outfits: wear the skirt or trousers of one outfit with the top of another. Twelve new **Bottoms** are in the wardrobe under **Clothing**, from the **Petal wrap** to **Cargo trousers**. They bring their own shoes until you pick a pair.

### Changed

- Characters now load as separate garments, hair and heads. In a few borrowed outfits a fold, a stripe or a badge looks slightly different. Mira, Kit, Mei and Linnea wear **Trail Scout**, **Orchard Chore** and **Orchard Keeper** in the cut of the original.
- **Market Promenade** now has a forest green skirt and no hat. A look you saved earlier keeps its colors and hat. The boater is still in the Boutique.

### Fixed

- Dyed clothes and skin tones looked stronger in the valley than in the mirror. Now both show the same color.

## [0.6.0] - 2026-12-22

### Added

- Start **The cottage school** with Iona after the rillkin’s gift. Brace against a lunge in a district ring to leave a lesson in Quest, win or lose.
- Compare two lessons and pin one at the cottage. A returning friend can try it with any companion and leave a pupil’s note in the Valley journal.
- After the market reopens, follow **A place for Iona** in Quest. Grow a crop, check the Ferry Light and save a bowl together at the Delivery board.
- Bring the keeper’s reply home and choose a supper spot. Friends can add a Moonberry Tart even after a Garden Bench’s **Show off** heart fades.

### Changed

- The game opens faster. The map no longer holds up the first screen.

## [0.5.0] - 2026-12-20

### Added

- After the rillkin uses its gift, open **Quest** for **The answering bell**. Pair two clues, read the shrine key and try a rhythm at home. The journal keeps every sound in words.
- Hang the bell by the beds or the farm gate. Leave a call for a friend to answer on a later visit.

### Fixed

- When you reconnect, expired **Show off** hearts and map pings no longer reappear. Weather and tree regrowth reflect the current farm time.

## [0.4.4] - 2026-12-20

### Added

- Choose **Show off** in Tools to put a temporary heart above a furnishing. Friends arriving at Home Farm see who marked it.
- After a district arena loss, Companions shows the final turn, the rival’s damage and whether it lunged.
- Open **Companions → Field cards** to see where to find each species in your roster and ping its district for friends.

### Fixed

- New furnishings stay on the tile where you place them anywhere on Home Farm, including after a reload and for friends who join.

## [0.4.3] - 2026-12-19

### Added

- Willowbank’s delivery board shows what the market still needs. Volunteer to bring both crops and friends can see your name in Quest.
- A sign in Clover Hollow tells you whether you have the Bramblefox needed to cross the briar gap in Briarwood Vale.

## [0.4.2] - 2026-12-19

### Fixed

- Unsupported browsers now show the WebGPU requirements before taking a farm seat. Plain HTTP links explain how to open the game securely.
- A direction tapped while joining a slow farm now moves you once when you arrive.
- A stalled character download no longer blocks the valley from opening.

## [0.4.1] - 2026-12-19

### Added

- Rain streaks cross the valley in softer light. They stay still with reduced motion.
- Low wooden fences line garden beds, farm paths and stretches of country lane outside Willowbank’s court.
- Petals drift across the view during the valley's Petals weather.
- On phones, distant districts show a forest silhouette instead of bare lowland until their terrain loads.

### Changed

- Paths end cleanly at the grass. Worn trails still fade in.
- Your character’s look loads before the villagers in your starting district.

## [0.4.0] - 2026-12-19

### Fixed

- A movement key held while the farm opens now moves your character once you arrive. Before, the first key after **Create farm** or **Join farm** was lost.

### Changed

- The dressing room offers only outfits that have a 3D model. A saved outfit without one switches to the character's signature look and keeps skin, hair and eyes where the look allows them.
- Friends join over HTTPS only. A plain-HTTP LAN link shows the unsupported-browser screen with a hint to open the game over HTTPS or on localhost. `bun run lan` serves the host on localhost.

### Removed

- The Retro 2D view, its **V** shortcut and the **View** button in Settings.
- The Storybook 2D view, its **GPU terrain** and **GPU sprites** buttons in Settings, its **+**, **−** and **0** zoom keys and the `?world=2d` address option. A browser without hardware WebGPU now shows a screen that names the supported browsers. Shiny companions keep their rose palette only in the companion portrait.
- The illustrated 2D character drawings. Characters, villagers and portraits use only the 3D models.

## [0.3.2] - 2026-12-19

### Fixed

- The server image shows the 3D characters and the wardrobe furniture again. The server now refuses to start when the browser build is missing an asset.

## [0.3.1] - 2026-12-18

### Changed

- The private server image builds on the configured CI runner. The 0.3.0 release was withdrawn before any build shipped. Its tag stays.

## [0.3.0] - 2026-12-18

### Added

- A local [field guide](docs/checks/site.md) with a valley atlas, creature illustrations, cast portraits and release notes.
- Mac players can double-click **Mythmeadow.command** after a local build to play without the development server.
- Pause, skip or replay the opening film. Choose a scene or enter the valley at any time. Settings remembers sound and reduced motion on this device.
- Switch between Female and Male without losing your character drafts. Use the back buttons to revisit earlier choices. Open Camera for angles, zoom and poses.
- Pick a hairstyle once and keep it across fitted outfits. Choose **Outfit hair** to restore the original pairing.
- Adjust hair length and volume on every character. Mira, Kit, Mei and Linnea have shoulder-length or longer salon cuts, plus tied styles such as the braided bun. Existing purchases unlock the new versions.
- Pick a face independently of the body on fitted outfits. Change the shape, eyes, brows and face details without switching models.
- Choose any pair of shoes on fitted outfits. Mix bottoms and layers on most cuts across the cast.
- All characters can wear Fjord Cashmere, Boulevard Coat and Rose Tweed. Earrings and necklaces are optional again.
- Linnea joins the cast as a coastal photographer. Try new coastal, summer and city outfits on Linnea, Kit, Mei and Mira. Older Kit saves keep their original outfits.
- Try outfits from the gallery or rack. Pin a look to compare drafts, or use **Three views** for the front, side and back. The selected character smiles in the chooser.
- Jun, Ren and Rowan now have fitted **Chic** and **Légère** outfits. Existing saves use the same wardrobe choices.
- Villagers wear fitted outfits. Storybook restores fine detail in player sprites without changing movement. Creatures now have smooth shading, and Graftcairn’s feet fit inside its portrait.
- Each release has a game executable for Linux, macOS and Windows that runs without Bun or a checkout.
- Cloudwatch Tarn in Highland Pines: a weather trial where rain, petals or clear skies favor different companion affinities.
- In co-op, a guest proposes Nessa's move-in to the Meadow Cottage and the farm owner confirms or declines it.

### Changed

- Choosing **No extra accessory** keeps the fitted outfit instead of switching to the illustration.
- The 3D view releases source meshes after building player and villager poses. Wardrobe previews keep their own cache.
- District crossings now spread 3D scenery calculations and cleanup across frames. The active district gets priority.
- The 3D view skips unused terrain coloring when placing scenery and calculating ground slopes at district crossings.
- When everyone stands still, 3D ambient animation runs at up to 30 FPS. Movement wakes the scene. The game also skips distant scenery work and releases character texture pixels after painting the meshes.
- The 3D camera starts closer. A gold ring follows your feet, including on garden beds and bridges.
- Look for new roof tiles, striped awnings, raised garden beds, wildflower patches and clusters of stones along the water.
- Accessory and Boutique cards now show the selected character instead of always showing Mira.
- The Boulevard Coat closes below the hip. Only the trousers are dark; the coat front no longer shows a dark panel like a skirt.
- Poppy Picnic pairs Kit’s embroidered skirt with an ivory blouse. Mei’s Camellia Tweed has a cropped, collarless jacket and finer checks.
- Kit’s Field Survey now has slim trousers, brogues and a removable cap. Older Archive Evening saves keep their original hair. Linnea starts without earrings or a camera pin.
- Jun, Ren and Rowan have stronger brows, squarer jaws and distinct builds across fitted outfits. Jun wears a swept crest, Ren a low side part and Rowan a shorter crop.
- Sound starts off. Turning it on is remembered in the browser.
- The game overlays share one look. Quest, Tools, Companions and Menu have icons. Crops and crowns show as badges. The Willowbank market goals are a checklist that marks finished tasks. Companion rows show level, affinity and other tags, with a bar toward the next level. Town & Bonds shows rank stats as tiles, bonds as bars and descriptions on their own line.
- Willowbank's houses and the farm cottage have flower boxes, shutters, door pots and a stone plinth. Sunwheat grows wheat ears, Moonberry and Tea Leaf grow as leafy shrubs, Lantern Pumpkin is ribbed, and seedlings show real leaves.
- Creatures are shaded smoothly with cool, painted shadows, and their eyes catch the light.
- Tools groups its actions under Garden, Gather and Decor & crafts, and hides a group with nothing to do. The valley map legend shows the real pins. On the title screen, Cloud save and Sound are quiet outlines so Enter the Valley stands out.
- Fresh starts select Mira in Wayfarer, a white satin blouse dress with gathered sleeves and flat sneakers. Saved characters and outfits stay equipped. Studio adds Creekside and Ferry Day, and a Shoes choice that Mira keeps across her fitted outfits.

## [0.2.0] - 2026-12-15

### Added

- Six fitted Blender characters, with Signature, Chic and Légère outfits where they exist. Unsupported combinations keep the illustrated look.
- Character creator guidance, a turntable preview and more palette dyes.
- Kit's Nordic, Archive Evening and other Studio looks; Mira's River Festival look.
- Farm owners can invite and revoke co-hosts from the **Cloud save** dialog. Players see a notice when another host has taken over their farm's saves.
- A rope-bridge ravine in Suncrest Ridge.
- `bun run bundle` builds a native executable with the game, room server and browser assets.
- Third-party notices ship with the browser build.

### Changed

- The game is now called Mythmeadow. It was Fablefurrow up to v0.1.0.
- Storybook starts on GPU terrain and sprites by default.
- Wider character creator layout on desktop screens.
- Readable one-line names on the valley map.

### Fixed

- Movement input survives cooldowns and frame stalls. Walking on HiDPI screens no longer lags.
- Safari and WebKit keep short frames while terrain loads.
- District seams draw in world depth order.
- A damaged save no longer blocks a join, and a hidden tab can still join a farm.

### Saves

- Saves from v0.1.0 load. Browser storage keys that start with `fablefurrow:` move to `mythmeadow:` on first load.

## [0.1.0] - 2026-11-28

First friends playtest, released under the name Fablefurrow.

### Added

- A shared home farm with crops, cooking and dish boosts.
- Creature befriending, training, farm breeding, hybrid hatches, shiny rolls and legendary creatures.
- The Waking Valley chapters across the valley districts, with a valley map.
- Co-op for up to six players per farm, with invites and cloud saves.
- Storybook (2.5D) and Retro 2D (beta) views.
- Docker Compose and Linux hosting with a private server image.

[Unreleased]: https://github.com/larsboes/mythmeadow/compare/v0.6.0...HEAD
[0.6.0]: https://github.com/larsboes/mythmeadow/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/larsboes/mythmeadow/compare/v0.4.4...v0.5.0
[0.4.4]: https://github.com/larsboes/mythmeadow/compare/v0.4.3...v0.4.4
[0.4.3]: https://github.com/larsboes/mythmeadow/compare/v0.4.2...v0.4.3
[0.4.2]: https://github.com/larsboes/mythmeadow/compare/v0.4.1...v0.4.2
[0.4.1]: https://github.com/larsboes/mythmeadow/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/larsboes/mythmeadow/compare/v0.3.2...v0.4.0
[0.3.2]: https://github.com/larsboes/mythmeadow/compare/v0.3.1...v0.3.2
[0.3.1]: https://github.com/larsboes/mythmeadow/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/larsboes/mythmeadow/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/larsboes/mythmeadow/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/larsboes/mythmeadow/releases/tag/v0.1.0
