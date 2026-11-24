# Fablefurrow

Fablefurrow is a browser co-op game about tending a shared farm, befriending creatures, and shaping what happens in the valley. The current prototype tests the first shared interaction.

## Run locally

With Bun 1.4.5 or newer:

```sh
bun install --frozen-lockfile
bun run dev
```

Open <http://127.0.0.1:3010> and choose **Create farm**. Use **Copy invite** to join the same farm in a second tab. Walk with **WASD** or the **arrow keys**. Your avatar is marked **You**. Walk beside the golden crop, then click it or use **Harvest**. Each room holds up to four players. Everyone sees the other players and the same plot, and the server awards the crop to one player. A new tab can join an active room and see the current plot.

The farm scene uses Canvas 2D and keeps room state in memory through Shallot’s multiplayer server. To try the prototype across devices, serve it behind HTTPS with same-origin WebSocket upgrades and bind the Bun server to an address reachable by the proxy.

## Develop with live reload

Run `bun run dev:watch` and open the Vite URL printed in the terminal, normally <http://127.0.0.1:5173>. Browser edits trigger a page reload. Bun watches the room server and its imports. A server restart clears its in-memory rooms.

## Verify

```sh
bun run typecheck
bun test
```

The integration test starts an actual room server, checks movement and collision in a shared room, verifies that two eligible harvest attempts yield one crop, and exercises reconnect and late join.

The game uses [Shallot](https://github.com/dylanebert/shallot), pinned to engine commit `24f52e6f` for its room API. The [engine fork](https://github.com/larsboes/shallot) is available for changes to Shallot itself.
