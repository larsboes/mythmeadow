# Fablefurrow

Fablefurrow is a browser co-op game about tending a shared farm, befriending creatures, and shaping what happens in the valley. The current prototype includes the first playable chapter, The Waking Valley.

## Run locally

With Bun 1.4.5 or newer:

```sh
bun install --frozen-lockfile
bun run dev
```

Open <http://127.0.0.1:3010>, pick a base character, customize their face, hair, clothing and accessories in the live dressing room, then choose **Create farm**. Use **Copy invite** to join the same farm in a second tab. Walk with **WASD** or the **arrow keys**. Drag the 3D preview to turn it, or use the buttons to rotate, face front, or zoom in. The browser remembers the look you joined with on this device. Your avatar is marked **You**. Walk beside the golden crop, then click it or use **Harvest**. Each room holds up to four players. Everyone sees the other players and the same plot, and the server awards the crop to one player. A new tab can join an active room and see the current plot.

The farm scene uses Canvas 2D and keeps room state in memory through Shallot’s multiplayer server. To try the prototype across devices, serve it behind HTTPS with same-origin WebSocket upgrades and bind the Bun server to an address reachable by the proxy.

The dressing room uses WebGL 2 where available, with a Canvas projection of the same model as a fallback. In-game avatars use cached projections of that geometry. The [four base character GLBs](art/characters) can be opened in a 3D editor. Regenerate them with `bun scripts/export-avatars.ts`.

## Explore the valley

Walk south past the **Willowbank** sign to leave the farm. Follow Willowbank Trail south again to reach **Lantern Reach**, a larger area with lantern cairns and a shrine across a creek. Five landmarks across the two routes can be inspected for the shared journal. Follow the north signs back home. The Reedwake chapter ending opens a shortcut across the farm creek to Willowbank.

Approach **Mosskip**, **Glowmoth**, or **Cindernewt** to meet a wild creature. Befriend a first companion, then win practice matches to earn XP and earn the trust of other creatures. Use **Brace** before a lunge to absorb the hit and strengthen the next strike. At level 2 each companion learns a signature move. Levels cap at 5 in this slice. Each player has their own roster and every creature has its own XP for the life of that room.

## Play the first chapter

1. Talk to Iona near the cottage and follow the marked tracks.
2. Harvest the golden crop, take it to the flat stone, and step away with your friends to earn the rillkin's trust.
3. At the sluice, propose and confirm a channel. Return to the cottage to rest, then see the changed farm the next morning.
4. Practice with your companion at the reed bank or the farm channel. Choose an available evolution and use its ability to open a crossing or water the dry bed.

The farmhouse and companion belong to the whole room. Use a new room to try a different branch. The valley journal records what your group chose. Iona's lines respond to the shared game state using authored dialogue.

The original low-poly creature models are in [art/creatures](art/creatures). The game projects the same meshes into the isometric Canvas view. To regenerate the GLB assets, run `bun scripts/export-creatures.ts`.

## Optional AI dialogue

The chapter works with authored dialogue by default. To add a generated aside from Iona at dawn, evolution, and the chapter ending, set `FABLEFURROW_GEMINI_API_KEY` and `FABLEFURROW_GEMINI_MODEL` in the server environment and restart Bun. Use a [Gemini model ID](https://ai.google.dev/gemini-api/docs/models) available to your key that supports structured output. The room sends the current scene and established journal facts to Gemini. Those asides are shared with everyone in the room, including late joiners to the current scene. Choices, abilities, journal facts, and progress come from the game rules. The authored scene is displayed immediately and remains available if a request fails or arrives after the players have moved on.

## Develop with live reload

Run `bun run dev:watch` and open the Vite URL printed in the terminal, normally <http://127.0.0.1:5173>. Browser edits trigger a page reload. Bun watches the room server and its imports. A server restart clears its in-memory rooms.

## Verify

```sh
bun run typecheck
bun test
```

The integration test starts an actual room server, checks movement and collision in a shared room, verifies that two eligible harvest attempts yield one crop, and exercises reconnect and late join.

The game uses [Shallot](https://github.com/dylanebert/shallot), pinned to engine commit `24f52e6f` for its room API. The [engine fork](https://github.com/larsboes/shallot) is available for changes to Shallot itself.
