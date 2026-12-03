# Browser and engine plan

> [!NOTE] Prototype record
> The original engine and co-op plan follows. Its commands and pins are historical; see the [current development guide](../../development.md).

The goal is play from a shared URL. The first test is a private room for up to four friends with one save owned by the host server. Online creature games are the reference for meeting and playing with friends online. Public world scale, accounts, moderation and server operations would be a separate milestone.

## Shallot first

Shallot is a credible starting point for Fablefurrow's hand-drawn sprites in a small 3D scene. Its published examples cover an isometric camera, object interactions, world-space UI, day and night, and save/load. They give us working references for the pieces of the prototype. The team's browser and art workflow still need a hands-on check. [Shallot demos](https://dylanebert.com/shallot/)

The official 0.10.5 demo release predates Shallot's multiplayer entry points. Use the fork's pinned **0.11.0-next.1** code for the prototype. It includes Shallot's rooms, replication, and Bun WebSocket transport. [0.10.5 manifest](https://github.com/dylanebert/shallot/blob/v0.10.5/package.json), [Shallot fork](https://github.com/larsboes/shallot), [Upstream rooms example](https://github.com/dylanebert/shallot/tree/main/examples/rooms)

Shallot can run CPU-only engine compositions without a WebGPU device. Its fixed update and tick-addressed inputs can drive authoritative tile movement, crop and inventory rules. Check which gameplay edits hot-reload and which restart the scene when comparing iteration speed. [Shallot runtime guidance](https://github.com/dylanebert/shallot/blob/main/CONTRIBUTING.md#runtime)

## Shared-harvest prototype

The standalone game lives at `the checkout`. From the game repo, run `bun install --frozen-lockfile` and `bun run dev` to serve the prototype on `http://127.0.0.1:3010`. Bun installs dependencies, runs Shallot's room server and runs the tests. Vite builds the browser bundle. The game pins Shallot at `24f52e6f` through the engine fork because that revision exposes the room API. [Fablefurrow on GitHub](https://github.com/larsboes/fablefurrow)

The integration test passed with real WebSockets. Two clients tried the same crop, exactly one received it, and a late joiner saw the harvested plot. Lars's two-tab Chrome check of the first prototype showed the same harvested plot in both tabs with separate inventories. The Canvas 2D demo now draws the crop in the isometric scene and sends the same harvest action. The client join fix was verified against a first frame timestamp earlier than registration.

## Co-op field milestone

The implementation is available in the local preview. The WebSocket test covers shared movement, blocked tiles, adjacency, a single harvest award, reconnect and late join. The served client passed a keyboard-to-harvest check with simulated browser events. Run a two-person browser playtest before starting the creature encounter.

Use `bun run dev:watch` for development. Vite reloads the browser on client edits. Bun restarts the room server when its source changes and the in-memory rooms reset.

**Player experience.** Two people open the same invite on desktop, see both avatars, and walk to the south plot. Either can harvest when adjacent. If both try, one receives the crop, both see the plot empty, and a third player joining later sees the same plot.

| Area | First implementation |
| --- | --- |
| Map and controls | Reuse the current 9×9 farm. Spawn players on distinct walkable path tiles. WASD or arrow keys request one step along the grid. Keep water and scenery footprints blocked. Allow avatars to share walkable tiles after spawning so players can pass each other. |
| Movement and rendering | The Bun room owns each seat's tile position and accepts an adjacent step only when the destination is walkable and the move cooldown has elapsed. The Canvas 2D client draws distinguishable avatars, marks the local avatar, and animates between confirmed tile positions. |
| Shared and private state | Replicate the plot and each seat's position to the room. Disclose inventory only to its owning seat. A fresh invite join receives the current plot and roster. A transient reconnect uses Shallot's existing held-seat window and restores the same seat when it succeeds. |
| Harvest | Clicking the crop or pressing the Harvest button sends the same action. The server checks that the plot is ready and the current player is one orthogonal tile away. The first valid harvest empties the plot and grants one crop. The client shows when the crop is out of reach. |

Build in this order.

1. Share the map layout between server and client, then replicate spawn position and presence. Verify that both clients see two distinct avatars and agree which one belongs to them.
2. Add movement requests and draw confirmed positions. Verify both clients see each step and the server refuses invalid steps, water and scenery tiles.
3. Add the range check to the existing harvest. Verify that a distant click grants nothing, two eligible attempts grant one crop total, and late join and transient reconnect preserve the current plot.
4. Run a two-person browser playtest. Ask each person to enter, identify their avatar, reach the crop, and explain what happened. Fix anything that needs verbal coaching before expanding the map.

Use the existing real-WebSocket test as the basis for the movement and harvest checks. Keep the Canvas 2D scene and in-memory rooms for this milestone. Once the field works, add the creature encounter and authored morning outcome from [The Waking Valley](waking-valley.md). Evaluate WebGPU with the same scene when art or rendering has a concrete requirement the current view cannot meet.

## WebGPU, Wasm, and wgpu

| Term | What it means for this game |
| --- | --- |
| WebGPU | The browser API Shallot uses to draw the world. It needs a secure context and a working browser and GPU combination. Test the published demo on the actual machines we plan to support. [MDN WebGPU](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) |
| WebAssembly (Wasm) | A compilation target for running code such as Rust inside the browser. Shallot already uses it for some physics work. Game rules can stay in TypeScript. A custom Wasm module makes sense if profiling uncovers a substantial CPU-bound task, such as generating large terrain chunks. Measure the whole operation, including data passed between TypeScript and Wasm. [MDN WebAssembly](https://developer.mozilla.org/en-US/docs/WebAssembly), [Shallot changelog](https://github.com/dylanebert/shallot/blob/main/CHANGELOG.md#0100) |
| wgpu | A Rust graphics library. A Rust engine can compile to Wasm and use wgpu to reach WebGPU or a supported WebGL 2 backend. Shallot already speaks WebGPU through its TypeScript stack. Bevy is the comparison if the team wants to write most of the game in Rust. [wgpu](https://wgpu.rs/), [Bevy browser examples](https://bevy.org/examples/) |
| WGSL | The shader language for WebGPU. Use Shallot's existing materials to test the look. Custom shaders become relevant if the team wants effects the engine's materials cannot express. [MDN WebGPU](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) |

Wasm can change how CPU work runs. The browser still needs WebGPU to render a Shallot scene. If someone on a required device cannot run it, compare the same 2.5D scene in Godot's WebGL 2 export.

## Engine shortlist

| Candidate | Language and browser path | What to verify |
| --- | --- | --- |
| Shallot | TypeScript with Bun tooling and a WebGPU browser client. Start here for the code-first 2D-in-3D workflow. | The hosted build boots on the team's devices over HTTPS, the art looks right, and editing gameplay is fast. Test any headless composition before depending on it for the server. [Shallot repository](https://github.com/dylanebert/shallot), [WebGPU availability](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) |
| Godot 4 | GDScript with the Compatibility renderer for a WebAssembly and WebGL 2 export. The stable docs exclude Godot 4 C# projects from web export. | Compare the same art and scene, exported load time, and whether the editor helps the team make changes. Treat Rust extensions as an experiment for later. [Godot web export guide](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html) |
| Phaser | TypeScript or JavaScript with browser-focused 2D rendering. Use it as a fallback if a faked 2.5D look is enough. | See whether depth sorting, lighting and hand-drawn art can convey the intended scene in 2D. [Phaser game documentation](https://docs.phaser.io/phaser/concepts/game) |
| Bevy | Rust, with browser examples using WASM and WebGL 2 or WebGPU. Keep it as the Rust-first contender. | Compare browser build size, iteration and how easily teammates can change gameplay if Rust becomes a priority. [Bevy browser examples](https://bevy.org/examples/) |

The earlier discussion also explored Three.js or PixiJS with a separate ECS, a custom Rust engine, and Rust with embedded TypeScript. Each adds integration work. Revisit when a specific rendering, performance or authoring requirement calls for it.

## Prototype and decision

1. **Device check.** Have the team open the published isometric and interact demos. Record device, OS, browser version, whether the scene reaches first input, and visible errors or stutter. [Shallot demos](https://dylanebert.com/shallot/)
2. **Art and feel.** Reuse the isometric example's camera. Add a hand-drawn sprite, one terrain patch, one obstacle and one crop. Walk behind the obstacle, check sprite readability and shadow placement, and try one authored NPC line. Time a movement tweak and a dialogue edit from save to visible result.
3. **Shared room.** Serve the client over HTTPS and connect two browsers over secure WebSockets. Have both players try to harvest one tile. The server awards one crop, broadcasts the change, and sends the same state to a tab that reloads. Add four-player joins and durable progress in the hosted playtest milestone.
4. **Decision.** Continue with Shallot if the required browsers run the scene, the artwork reads, and a teammate can make a gameplay tweak independently. If a required device fails or the art workflow needs an editor, repeat the same scene in Godot. Try Phaser if a 2D treatment delivers the look with less work.

## Hosting and multiplayer

- Serve the game over HTTPS with secure WebSocket upgrades. Start with Shallot's Bun room server and add one durable save per room for the hosted playtest. Revisit Colyseus if we need a room server independent of Shallot. [Colyseus documentation](https://docs.colyseus.io/)
- Keep rules for harvests, inventory, creature trust and day advancement on the server. Clients send actions and render updates. Persist once per completed morning, then send a fresh state snapshot on reconnect. Test a duplicate action, two simultaneous harvests and a server restart.
- Make the crop, creature and morning events data-driven so authors can iterate quickly. Keep the simulation independent of the renderer where practical. the GameDev simulation notes (kept in the personal vault) describe the broader idea.
- Keep Gemini calls on the server and outside the simulation loop. Track timing and cost before picking a budget or model. The first hosted playtest uses authored text.
- Record the chosen engine version, browser results, launch steps and asset credits in the eventual game repository. If using coding agents, give them the room message contract and game-rule tests so teammates can review changes.

## Decisions before public sharing

- Confirm the public title and store-name availability, what platforms to support, and who will operate the hosted build.
- Discuss MIT for reusable upstream contributions, MPL-2.0 or AGPLv3 for game code, and CC BY-SA 4.0 or CC BY-NC-SA 4.0 for original assets. Confirm contributor agreement, third-party licenses and asset provenance before selecting any license.
