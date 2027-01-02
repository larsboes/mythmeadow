# Architecture

Mythmeadow is one TypeScript code base. It runs a co-op farm room on a Bun server or inside a browser tab, and it draws the valley in 3D with WebGPU. Code authors everything the player sees. Region files hold the terrain as text rows. Creature models are TypeScript part lists. Python generators build the characters in a headless Blender, and the game loads the exported meshes. This document is the map. The linked guides own the detail.

## Read when

| Document | Read when you |
| --- | --- |
| [Room architecture](docs/room-architecture.md) | Change intents, replication, solo and server hosts, co-hosts or saves |
| [World and terrain architecture](docs/world-architecture.md) | Change terrain, the 3D scene, chunk meshing or the valley map |
| [Avatar pipeline](docs/avatar-pipeline.md) | Build, check or review a character look in Blender |
| [3D world plan](docs/project/design/world-3d.md) | Need the phases, budgets and open questions of the 3D world |
| [Development](docs/development.md) | Run the game, run the tests, benchmark or take screenshots |
| [Hosting](docs/hosting.md) and [releases](docs/releases.md) | Run a server or ship a version |
| [AGENTS.md](AGENTS.md) | Make a change: checks, invariants and code rules |

## System overview

A **room** is one farm with a seat for each player. The room code is a [Shallot](https://github.com/dylanebert/shallot) `Game`, so the same code runs in two hosts ([hosts](docs/room-architecture.md#hosts)). Mythmeadow uses Shallot for the ECS, the fixed-tick simulation, replication and the WebGPU renderer, through the [larsboes/shallot](https://github.com/larsboes/shallot) fork ([decision](docs/project/design/world-3d.md#decisions)).

```mermaid
flowchart LR
    subgraph Browser
        UI[Views and HUD<br/>src/client/views]
        Scene[3D scene<br/>src/client/world3d]
        Net[Session and networking<br/>src/client/net]
        Solo[Solo room<br/>local-room.ts]
        LS[(localStorage)]
    end
    subgraph Server["Bun server (src/server)"]
        Rooms[Room host<br/>serveRooms]
        Cloud[Cloud save and<br/>co-host APIs]
        DB[(SQLite)]
        Dialogue[Optional Gemini<br/>dialogue adapter]
    end
    Net -- "WebSocket intents and replicated rows" --> Rooms
    Net -- "solo mode" --> Solo
    Solo --> LS
    Rooms --> DB
    Cloud --> DB
    Rooms -.-> Dialogue
    Net --> Scene
    Net --> UI
```

- **Server host.** [server.ts](src/server/server.ts) serves the built page and its assets, hosts rooms over WebSocket and stores checkpoints in SQLite.
- **Solo host.** [local-room.ts](src/client/net/local-room.ts) runs the same `Game` in the tab with the checkpoint in localStorage. **Go online** moves a solo farm to the server ([opening to friends](docs/room-architecture.md#opening-to-friends)).
- **Dialogue.** Authored lines are the default. A Gemini adapter can add short asides when the server has a key ([optional dialogue](docs/development.md#optional-generated-dialogue)).

## Layers

The source tree has four layers. Each layer imports only the layers below it. [layers.test.ts](src/tests/layers.test.ts) checks the import boundaries ([where changes belong](AGENTS.md#where-changes-belong)).

```mermaid
flowchart TD
    Client["src/client<br/>DOM, input, networking, rendering, audio"]
    Server["src/server<br/>Bun HTTP and WebSocket, SQLite, cloud saves"]
    Game["src/game<br/>Shallot room: ECS, intents, replication, persistence"]
    Domain["src/domain<br/>Pure rules, data tables, terrain rows"]
    Client --> Game
    Server --> Game
    Client --> Domain
    Server --> Domain
    Game --> Domain
```

| Layer | Owns | Must not use |
| --- | --- | --- |
| [Domain](src/domain) | Rules, constants, transitions, characters, creatures, the [regions](src/domain/regions) | DOM, browser globals, SQLite, Canvas, WebGL |
| [Room](src/game) | Schema, intent validation and handlers, replication rules, snapshots, saves through an injected store | DOM, Bun, Node or SQLite APIs |
| [Server](src/server) | Room hosting, SQLite, cloud save and co-host APIs, the browser build | DOM and browser globals |
| [Client](src/client) | Page composition, controls, networking, the 3D scene, the dressing room, audio | Server code and SQLite |

A new mechanic starts in the domain with a unit test. The room then wires it into an intent, and the client draws it.

## One action, end to end

A player action is an **intent**: an array of numbers that starts with an `Action` id. The room checks it twice and is the only writer of game state. The client predicts movement and the room's confirmed tile always wins ([intents](docs/room-architecture.md#intents), [replication](docs/room-architecture.md#replication)).

```mermaid
sequenceDiagram
    participant P as Player
    participant C as Client (src/client/net)
    participant R as Room (src/game)
    participant S as Scene (src/client/world3d)
    P->>C: Press a key or click a tile
    C->>S: Preview the step
    C->>R: Intent [Action, ...args]
    R->>R: validateFarmIntent checks shape and ranges
    R->>R: applyFarmIntent checks game rules against room state
    R-->>C: Replicated rows for the changed components
    C->>C: Build a FarmSnapshot
    C->>S: Draw the confirmed state
```

The room sends shared farm state to every seat. A seat gets its own inventory, roster and stats, and only the avatar of other seats. The room writes a checkpoint every `saveInterval` ticks through `withHomesteadPersistence` ([persistence.ts](src/game/persistence.ts)). One writer holds each owner's farm ([saves](docs/room-architecture.md#saves)).

## How the world is made

Each district is a [region file](src/domain/regions) with its terrain as text rows, optional level rows, a world origin and an arrival tile. `bun run terrain --legend` prints the symbols. The room and the client share one step rule, `valleyStep` ([valley-map.ts](src/domain/valley-map.ts)), so movement is decided from the same data that is drawn.

```mermaid
flowchart LR
    Rows["Region rows<br/>src/domain/regions/*.ts"] --> Registry["District registry<br/>valley-map.ts"]
    Registry --> Step["valleyStep and routeTo<br/>(room and client)"]
    Registry --> Worker["Mesher worker<br/>district-mesh.worker.ts"]
    Worker --> Chunks["Ground, wall and water meshes<br/>per 16x16-tile chunk"]
    Registry --> Detail["Rule-based detail<br/>trees, rocks, plants"]
    State["Replicated game state"] --> Live["Live props and actors<br/>live.ts"]
    Chunks --> Scene["Shallot WebGPU scene"]
    Detail --> Scene
    Live --> Scene
```

- A worker turns the rows into meshes per surface and chunk ([terrain-mesh.ts](src/client/world3d/terrain-mesh.ts)). [residency.ts](src/client/world3d/residency.ts) keeps the districts near the player in the scene.
- Generators place trees, rocks, plants and water detail by rule, within per-kind budgets ([phase 2](docs/project/design/world-3d.md#2-procedural-detail)).
- [live.ts](src/client/world3d/live.ts) derives crops, buildings, villagers and creatures from game state.
- [terrain authoring](docs/checks/terrain-authoring.md) lists the reports and crossing checks for district data.

## How characters and creatures are made

Characters and creatures follow different paths. Characters are built offline in Blender. Creatures are TypeScript data that the game meshes at run time.

```mermaid
flowchart LR
    subgraph Offline["Offline: bun run build:avatar"]
        Recipe["Look recipe<br/>art/characters/*.json"] --> Gen["Python generators<br/>scripts/character"]
        Gen --> Blender["Headless Blender<br/>generate.py, then export-avatar-mesh.py"]
        Blender --> Assets["Runtime files<br/>art/characters/meshes:<br/>.mesh, -detail.webp, .ts"]
        Blender --> Checks["Fit and motion checks<br/>check_fit.py"]
        Assets --> Inputs["Recorded inputs<br/>inputs.json"]
        Assets --> Split["Part files<br/>art/characters/parts:<br/>.garment, .part, .paint, .ts"]
    end
    subgraph Runtime["In the game"]
        Cast["Cast table<br/>avatar-cast.ts"] --> Decode["Fit and join the parts<br/>avatar-look-loader.ts"]
        Decode --> Rig["Rig and gait<br/>avatar-rig.ts"]
        Rig --> World["3D world actors"]
        Rig --> Dress["Dressing room<br/>(WebGL 2)"]
        Parts["Creature part lists<br/>creature-models.ts"] --> CMesh["Creature meshes"]
        CMesh --> World
    end
    Split --> Decode
```

1. **Recipe and generators.** A look's JSON recipe sets pigments, face and body shape, and joints. The [generators](scripts/character/generate.py) build the garments, hair and figure in Blender from that recipe.
2. **Export.** [export-avatar-mesh.py](scripts/export-avatar-mesh.py) writes a binary mesh, a detail texture and a small module that names the pieces. The mesh file layout is documented in [avatar-mesh-file.ts](src/client/render/avatar/avatar-mesh-file.ts). The [part files](docs/project/design/modular-characters.md#part-files) split a look into garments and own parts.
3. **Reproducibility.** [inputs.json](art/characters/meshes/inputs.json) records which code and data each look ran. `bun run check` fails when a recorded input changed without a rebuild. `bun run build:avatar --check` rebuilds and compares the bytes ([build only what changed](docs/avatar-pipeline.md#build-only-what-changed)).
4. **Runtime.** The [cast table](src/client/render/avatar/avatar-cast.ts) selects the fitted look for a character and outfit. The [look loader](src/client/render/avatar/avatar-look-loader.ts) fits its garments to the wearer and joins the parts. The game animates the mesh with its own rig and gait in TypeScript. Blender is not needed to play.
5. **Portraits.** `bun run bake:portraits` renders the chooser sheets in Chromium from the runtime meshes, so the title screen does not load every mesh.
6. **Creatures.** [creature-models.ts](src/client/render/creature-models.ts) defines each species as colored ellipsoid parts. `bun scripts/export-creatures.ts` writes [GLB copies](art/creatures) to inspect in Blender. The game does not load them.

Blender runs only as a build step. To change a look, edit the generator or the recipe, rebuild, and review. Do not edit an exported file. The [art checks](docs/checks/avatar-creature-art.md) give the review steps.

## Build, test and ship

```mermaid
flowchart LR
    Src[Source] --> Vite["Vite browser build<br/>build-browser.ts"]
    Vite --> Exe["Single executable<br/>bun run bundle"]
    Vite --> Image["Container image<br/>Dockerfile"]
    Src --> Quick["bun run quick<br/>affected unit tests"]
    Src --> Doctor["bun run doctor<br/>gates from the diff"]
    Exe --> Release["GitHub release<br/>release-bundles.yml"]
```

- **Tests.** Bun tests in [src/tests](src/tests) cover rules and integration. Playwright flows in [e2e](e2e) cover the browser. `bun run doctor` picks the gates from the Git diff ([project health](docs/development.md#project-health)).
- **Bundle.** [bundle-game.ts](scripts/bundle-game.ts) compiles the server and the built page into one executable per platform ([standalone bundle](docs/development.md#run-a-standalone-bundle)).
- **CI.** [check.yml](.github/workflows/check.yml) runs types, lint and unit tests. The other [workflows](.github/workflows) build release bundles, test the server image and scan for secrets.
- **Field guide.** The static website in [site](site) is a separate Svelte app ([site checks](docs/checks/site.md)).

## Repository map

| Path | Contents |
| --- | --- |
| [src/domain](src/domain) | Rules and data, including [regions](src/domain/regions) and [characters](src/domain/characters.ts) |
| [src/game](src/game) | The room: [farm.ts](src/game/farm.ts), [handlers](src/game/handlers.ts), [validation](src/game/validation.ts), [persistence](src/game/persistence.ts) |
| [src/server](src/server) | The Bun host and its APIs |
| [src/client](src/client) | The browser game. [main.ts](src/client/main.ts) composes it |
| [src/client/world3d](src/client/world3d) | The 3D scene: meshing, detail, actors, lighting |
| [src/client/render](src/client/render) | Avatar and creature models, the valley map, sprite caches |
| [scripts](scripts) | Developer commands, the avatar builder, benchmarks and screenshots |
| [scripts/character](scripts/character) | Blender generators and fit checks |
| [art](art) | Character recipes and meshes, creature GLBs, reference sheets |
| [e2e](e2e) | Playwright browser flows |
| [docs](docs/README.md) | Guides, checks and [project notes](docs/project/README.md) |
