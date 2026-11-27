# Fablefurrow

Fablefurrow is a browser co-op game about tending a shared farm, befriending creatures, and shaping what happens in the valley. The current prototype includes the first playable chapter, The Waking Valley.

## Run locally

With Bun 1.4.5 or newer:

```sh
bun install --frozen-lockfile
bun run dev
```

Open <http://127.0.0.1:3010>, enter the valley, and choose a character. Apply a preset or mix individual garments, hairstyles, face details, and accessories. Save a named look to reuse it at the farm wardrobe or in a shop. Drag the 3D preview to turn it, or use the buttons to rotate, face front, or zoom in.

Choose **Create farm** for your first homestead, or **Continue** from the welcome screen to return with your saved look. Use **Menu → Copy invite** to bring in up to three friends. Walk with **WASD** or the **arrow keys**, hold **Shift** to run, or click a tile to route around obstacles. Press **Enter** to open/advance dialogue, **E** to interact nearby, **Q**/**T**/**C** for Quest/Tools/Companions, **M**/**H** for Map/Hub, **V** for 2.5D/Retro view, and **?** for the shortcut list. The gold marker at your feet identifies your avatar. Open **Quest** for dialogue and objectives or **Tools** for farming, fishing, and decor. **Menu** holds the wardrobe and settings. Walk beside the golden crop and click it or use **Harvest**. The server awards the shared crop to one player.

The Bun server runs the Shallot room and saves the owner's homestead in SQLite, including the last safe, confirmed tile. **Continue** resumes there, or at Home Farm if an older save has no checkpoint or the tile is no longer usable. Personal progress, looks, and outfits are saved in the browser; **Menu** shows the local save status. **Fresh chapter** starts a temporary replay without changing your saved progress.

To continue on another device, choose **Cloud save → Save online** and copy the private save key. Visit the same HTTPS game server on the other device, paste the key into **Cloud save**, choose **Restore save**, then **Continue**. The key grants access to the profile and homestead. For HTTPS hosting, use same-origin WebSocket upgrades and bind Bun to an address reachable by the proxy. See [Continue and safe resumption](docs/continue-save.md).

The dressing room uses WebGL 2 where available, with a Canvas projection of the same model as a fallback. In-game players and villagers use cached projections of the same geometry. Layered clothing, hairstyles, and face shapes keep their existing wardrobe selections and dyes. The [six base character GLBs](art/characters) can be opened in a 3D editor. Regenerate them with `bun scripts/export-avatars.ts`.

## Explore the valley

Follow the south farm path to **Willowbank**, then continue through the lantern trails of **Lantern Reach** to the pine groves and stone lanes of **Mistwood**. The outdoor districts connect in both Storybook and Retro. Open **Valley map** to see where friends are, place a co-op ping, or walk to a district. Inspect a landmark to unlock fast travel there. The Reedwake chapter ending opens a second route across the farm creek.

In Willowbank, take the lane opposite the boardwalk into the cobbled market court to visit the tailor and salon. Bring two crops to the court, win a Willowbank practice match, and inspect the River-dye terraces in southern Lantern Reach to reopen the market. The room shares each contribution: produce and dyed cloth appear in the court as you go. Return at dusk to find lit stalls and both shopkeepers in the court, or take the unlocked ridge route between Mistwood and the farm orchard. On rainy days, look for Raincap near the southern Lantern Reach path.

Use **Talk to Ellis** or **Talk to Vera** beside their shop or stall. Cook a Moonberry Tart in **Town & Bonds** to share a favorite, return after dusk as a Confidant, or visit under the stars as their chosen Partner with at least 90 bond. Keepsakes are remembered in your own profile under **Town & Bonds → Memories**.

The **Valley map** can send you on foot to Reed Ring, Lantern Steps, and Moss Court. Each arena adds its own battle rule. Moss Court requires the Battle Pavilion; ordinary sparring is still available away from the venues.

Approach **Mosskip**, **Glowmoth**, or **Cindernewt** to meet a wild creature. Befriend a first companion, then win practice matches to earn XP and earn the trust of other creatures. Use **Brace** before a lunge to absorb the hit and strengthen the next strike. At level 2 each companion learns a signature move. Levels cap at 5 in this slice. Each player has their own roster and every creature has its own XP for the life of that room.

## The Ferry Light

Meet Nessa at the southern landing in Lantern Reach and recover the ferry lens from the reeds. Alder tests it at the Mistwood ridge workshop. Return to Nessa to light either the creek ferry between Lantern Reach and Mistwood, or the ridge bypass between Willowbank and Mistwood. The whole room shares the choice and can take the route shown by the restored signal.

## Play the first chapter

1. Talk to Iona near the cottage and follow the marked tracks.
2. Harvest the golden crop, take it to the flat stone, and step away with your friends to earn the rillkin's trust.
3. At the sluice, propose and confirm a channel. Return to the cottage to rest, then see the changed farm the next morning.
4. Practice with your companion at the reed bank or the farm channel. Choose an available evolution and use its ability to open a crossing or water the dry bed.

The farmhouse and companion belong to the whole room. Choose **Fresh chapter** from the character picker to try a different branch. The valley journal records what your group chose. Iona's lines respond to the shared game state using authored dialogue.

The original low-poly creature models are in [art/creatures](art/creatures). The game projects the same meshes into the isometric Canvas view. To regenerate the GLB assets, run `bun scripts/export-creatures.ts`.

## Optional AI dialogue

The chapter works with authored dialogue by default. To add a generated aside from Iona at dawn, evolution, and the chapter ending, set `FABLEFURROW_GEMINI_API_KEY` and `FABLEFURROW_GEMINI_MODEL` in the server environment and restart Bun. Use a [Gemini model ID](https://ai.google.dev/gemini-api/docs/models) available to your key that supports structured output. The room sends the current scene and established journal facts to Gemini. Those asides are shared with everyone in the room, including late joiners to the current scene. Choices, abilities, journal facts, and progress come from the game rules. The authored scene is displayed immediately and remains available if a request fails or arrives after the players have moved on.

## Develop with live reload

Run `bun run dev:watch` and open the Vite URL printed in the terminal, normally <http://127.0.0.1:5173>. Browser edits trigger a page reload. Bun watches the room server and its imports. After a restart, use **Continue** to reopen your homestead and share a new invite.

## Storybook GPU rendering

In clear weather, Storybook rests the scene once the camera settles and redraws on movement or scene changes. Narrow windows use a smaller render surface.

In a farm room, turn on **GPU terrain** under **Menu → Settings** to draw cached district terrain with WebGL 2. Then turn on **GPU sprites** to try the experimental depth-sorted sprite batch for characters, trees, buildings, and signs. Weather and screen effects use the Canvas overlay. Canvas 2D is the starting mode and takes over if WebGL cannot start or loses its context.

Storybook warms the equipped look's four facings while joining. A background worker paints walk and run poses on demand, and locomotion selects one cached pose by distance traveled. If a facing is not ready, a directional stand-in avoids showing the previous direction. Browsers without the worker bake the standing sprites during idle periods. Terrain, shore reflections, and most scenery are baked into district images or reusable sprites; the default renderer needs no water shader. See the [Storybook overhaul](docs/storybook-overhaul.md) and [valley continuity and performance notes](docs/valley-foundations.md).

To try the optional night-firefly experiment, open the game with `?fireflies=webgpu` or `?fireflies=canvas` and enter a room in Storybook view. Both variants use the same animation. The WebGPU variant uses TypeGPU Kit for render passes and frame submission on a hardware adapter. It uses Canvas during initialization, on software-only adapters, or after GPU failure. The experiment is hidden in Retro and with reduced motion.

Shallot runs the game simulation and multiplayer room. Its optional WebGPU renderer is a candidate for broader rendering work. The terrain pass plugs into the browser scene and keeps the same world coordinates and authored terrain.

## Verify

```sh
bun run check
```

The checks cover both chapters, wardrobe fitting, save compatibility and cloud revision conflicts, the four-player market and return route, Willowbank visits, district-arena rules, and WebSocket reconnect and late join.

Start a disposable Chromium with remote debugging enabled and run `bun scripts/benchmark-valley.ts` to exercise four browser clients. Set `CHROME_DEBUG_URL` for Chromium’s local debug endpoint and `FABLEFURROW_URL` for the running game. The script opens a temporary room, walks all four seats to Willowbank, and measures frame intervals in Storybook and Retro. Set `FABLEFURROW_BENCH_GPU=1` to include both GPU terrain and GPU sprites, and `FABLEFURROW_BENCH_UPLOADS=1` to count texture uploads and submitted bytes by texture dimensions per sample. Set `FABLEFURROW_BENCH_SPRITES=main` to measure the main-thread fallback. Its narrow viewport and CPU slowdown approximate device constraints.

Set `FABLEFURROW_BENCH_TRACE=1` for a single-client walk from Home Farm through Willowbank to Lantern Reach. The report includes keypress, send, server confirmation, first movement draw, and district-crossing timings. For a manual run in Chrome, open the game with `?perf=1`, start a Performance recording, and look for the `fablefurrow:` measures in the Timings track. Movement draw timing ends when the local render code finishes its frame.

Keyboard walking and running preview the next valid same-district step locally while the server confirms it. Add `prediction=0` to the game URL to compare confirmed movement with the local preview. The trace reports which first movement draws used prediction.

The game uses [Shallot](https://github.com/dylanebert/shallot), pinned to engine commit `24f52e6f` for its room API. The [engine fork](https://github.com/larsboes/shallot) is available for changes to Shallot itself.

See [TODO.md](TODO.md) for remaining open roadmap items and [AGENTS.md](AGENTS.md) for architecture and contributor guidelines.
