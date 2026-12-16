import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { createApp } from "@dylanebert/shallot/app";
import { Time } from "@dylanebert/shallot/ecs";
import { local } from "@dylanebert/shallot/multiplayer";
import { avatarModel } from "../../client/render/avatar/avatar-models";
import { poseAvatar } from "../../client/render/avatar/avatar-rig";
import { loadSignatureMesh, signatureFor } from "../../client/render/avatar/avatar-signatures";
import { characters, defaultWardrobe, encodeWardrobe } from "../../domain/characters";
import { ROSTER_CAP, TRAINING_XP_CAP } from "../../domain/creature-roster";
import { cloudApi, hashAccountKey } from "../../server/cloud-api";
import { Ferry, FerryAction, ferryCrossings, ferrySites } from "../../domain/ferry-quest";
import { farm, FarmSession } from "../../game/farm";
import { homesteadIntent, saveHomestead } from "../../domain/homestead-save";
import { Zone } from "../../domain/map";
import { routeTo, valleyAccess, valleyStep } from "../../domain/valley-map";
import { personalFixture } from "../fixtures/personal";
import { v3 } from "../render/mesh-tuples";
import { vec3At } from "../../client/render/mesh";

test("rig poses preserve painted coordinates and keep layered builds finite", async () => {
    for (const index of characters.keys()) {
        for (const hairStyle of [7, 10, 12]) {
            const style = { ...defaultWardrobe, hairStyle, headwear: 3, outerwear: 1, onePiece: 2, footwear: 5, eyewear: 1 };
            await loadSignatureMesh(signatureFor(index, style)!);
            const model = avatarModel(index, style);
            for (const pose of ["walk-0", "walk-6", "run-2", "heroic"] as const) {
                const result = poseAvatar(model, pose);
                expect(result[0]!.textureVertices).toBe(model[0]!.textureVertices ?? model[0]!.vertices);
                expect(v3(result[0]!.vertices).some(([x, y, z], vertex) => {
                    const original = vec3At(model[0]!.vertices, vertex);
                    return Math.hypot(x - original[0], y - original[1], z - original[2]) > .08;
                })).toBe(true);
                expect(result.every((part) => v3(part.vertices).every((vertex) => vertex.every((v) => Number.isFinite(v) && Math.abs(v) < 5)))).toBe(true);
            }
        }
    }
});

test("co-op ferry quest authorizes proximity, saves its outcome and opens the chosen route", async () => {
    const host = await local(farm, { rooms: true, seed: 7, faults: { minDelay: 0, maxDelay: 0, loss: 0, duplication: 0 } });
    const room = host.create()!;
    const firstSeat = await host.join(room.code, room.creator);
    const secondSeat = await host.join(room.code);
    const firstApp = await createApp({ defaults: false, plugins: [firstSeat.plugin] });
    const secondApp = await createApp({ defaults: false, plugins: [secondSeat.plugin] });
    const tick = () => {
        for (let i = 0; i < 16; i++) {
            host.pump(Time.FIXED_DT);
            for (const app of [firstApp, secondApp]) {
                app.world.step(Time.FIXED_DT);
                app.world.resource(FarmSession).client?.update();
            }
        }
    };
    try {
        tick();
        const player = firstApp.world.resource(FarmSession).client!;
        const peer = secondApp.world.resource(FarmSession).client!;
        const snap = () => player.snapshot()!;
        player.chooseAppearance(0);
        peer.chooseAppearance(1);
        tick();
        const act = (action: number) => { player.ferryAction(action); tick(); };
        const go = (zone: number, [x, z]: readonly [number, number]) => {
            const state = snap();
            const position = state.players.find(({ slot }) => slot === state.ownSlot)!;
            const path = routeTo(position, { zone, x, z }, valleyAccess(state.story, state.market, state.ferry))!;
            expect(path).toBeDefined();
            for (const [dx, dz] of path) { player.move(dx, dz); tick(); }
        };
        act(FerryAction.Speak);
        expect(snap().ferry).toBe(Ferry.Waiting);
        go(ferrySites.nessa.zone, ferrySites.nessa.tile);
        act(FerryAction.Speak);
        expect(peer.snapshot()!.ferry).toBe(Ferry.Search);
        go(ferrySites.lens.zone, ferrySites.lens.tile);
        act(FerryAction.Recover);
        expect(peer.snapshot()!.ferry).toBe(Ferry.FoundLens);
        go(ferrySites.alder.zone, ferrySites.alder.tile);
        act(FerryAction.Test);
        expect(peer.snapshot()!.ferry).toBe(Ferry.Ready);
        go(ferrySites.nessa.zone, ferrySites.nessa.tile);
        act(FerryAction.Creek);
        act(FerryAction.Ridge);
        expect(peer.snapshot()!.ferry).toBe(Ferry.Creek);
        expect(homesteadIntent(saveHomestead(snap()))?.at(-1)).toBe(Ferry.Creek);
        const [x, z] = ferryCrossings.creek.from;
        expect(valleyStep({ zone: Zone.LanternReach, x, z }, 0, 1, valleyAccess(snap().story, 0, Ferry.Creek)))
            .toEqual({ zone: Zone.Mistwood, x: ferryCrossings.creek.to[0], z: ferryCrossings.creek.to[1] });
        const [rx, rz] = ferryCrossings.ridge.from;
        expect(valleyStep({ zone: Zone.Willowbank, x: rx, z: rz }, -1, 0, valleyAccess(snap().story, 0, Ferry.Ridge))?.zone)
            .toBe(Zone.Mistwood);
    } finally {
        firstApp.dispose();
        secondApp.dispose();
        host.dispose();
    }
});

test("cloud restore isolates profiles and reports damaged homesteads", async () => {
    using db = new Database(":memory:");
    db.run("CREATE TABLE homesteads (owner TEXT PRIMARY KEY, data TEXT)");
    const handle = cloudApi(db);
    const owner = `home:${crypto.randomUUID()}`;
    const stranger = `home:${crypto.randomUUID()}`;
    const account = hashAccountKey(owner);
    const legacy = JSON.stringify(Array<number>(15).fill(0));
    db.run("INSERT INTO homesteads (owner, data) VALUES (?, ?)", [account, legacy]);
    const personal = personalFixture({ roster: {
        activeSlot: ROSTER_CAP - 1,
        entries: Array.from({ length: ROSTER_CAP }, (_, i) => ({ species: 0, xp: i ? TRAINING_XP_CAP : 0, shiny: i > 0 })),
    } });
    const save = { appearance: 2, style: encodeWardrobe(defaultWardrobe), looks: [
        { name: "Lantern walk", style: encodeWardrobe({ ...defaultWardrobe, hairStyle: 10, bag: 2 }) },
    ], personal, boutique: { crowns: 100, owned: {} } };
    const get = (key?: string) => handle(new Request("http://localhost/api/cloud-save", {
        headers: key ? { Authorization: `Bearer ${key}` } : {},
    }));
    const write = (key: string, revision: number, value: unknown) => handle(new Request("http://localhost/api/cloud-save", {
        method: "PUT", headers: { Authorization: `Bearer ${key}`, "If-Match": `"${revision}"` }, body: JSON.stringify(value),
    }));
    expect((await get()).status).toBe(401);
    expect(await (await get(owner)).json()).toEqual({ save: null, revision: 0, homestead: true });
    expect((await write(owner, 0, { ...save, appearance: 99 })).status).toBe(400);
    expect((await write(owner, 0, { ...save, personal: personal.slice(0, -1) })).status).toBe(400);
    expect(await (await write(owner, 0, save)).json()).toEqual({ revision: 1 });
    expect((await write(owner, 0, save)).status).toBe(409);
    expect(await (await get(stranger)).json()).toEqual({ save: null, revision: 0, homestead: false });
    expect(await (await get(owner)).json()).toEqual({ save, revision: 1, homestead: true });

    const damaged = '{"version":2';
    db.run("UPDATE homesteads SET data = ? WHERE owner = ?", [damaged, account]);
    expect(await (await get(owner)).json()).toEqual({
        save, revision: 1, homestead: true,
        homesteadError: "This homestead save is damaged. The original save was kept.",
    });
    expect(db.query("SELECT data FROM homesteads WHERE owner = ?").get(account)).toEqual({ data: damaged });
    expect(await (await get(stranger)).json()).toEqual({ save: null, revision: 0, homestead: false });
});
