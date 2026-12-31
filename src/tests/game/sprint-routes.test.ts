import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { Time } from "@dylanebert/shallot/ecs";
import { createSession } from "@dylanebert/shallot/multiplayer/testing";
import { createMovementIntent, type CardinalKey } from "../../client/net/movement-intent";
import type { PreviewEnd } from "../../client/net/movement-preview";
import { createStepSender } from "../../client/net/step-sender";
import { Zone } from "../../domain/map";
import { districts, sameTile, worldTile, type ValleyPosition } from "../../domain/valley-map";
import { farm, FarmSession } from "../../game/farm";

const frameMs = Time.FIXED_DT * 1000;
/** Most frames per sprinted tile. A walking hold sends a step every nine frames (`manualStepInterval`). */
const sprintFrames = 7;
const back = { arrowup: "arrowdown", arrowdown: "arrowup", arrowleft: "arrowright", arrowright: "arrowleft" } as const satisfies Record<CardinalKey, CardinalKey>;
const heading = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] } as const satisfies Record<CardinalKey, readonly [number, number]>;

// The holds of the browser flow, with the tiles written out so that a moved stair, bridge or border fails here.
const routes = [
    { name: "the coast border and its stairs", zone: Zone.Coast, holds: [
        ["arrowright", Zone.CloverHollow, 1, 10], ["arrowleft", Zone.Coast, 12, 10],
        ["arrowdown", Zone.Coast, 12, 12], ["arrowup", Zone.Coast, 12, 10], ["arrowdown", Zone.Coast, 12, 13],
    ] },
    { name: "the Clover Hollow bridge", zone: Zone.CloverHollow, holds: [
        ["arrowup", Zone.CloverHollow, 23, 10], ["arrowleft", Zone.CloverHollow, 3, 10], ["arrowright", Zone.CloverHollow, 8, 10],
        ["arrowup", Zone.CloverHollow, 8, 8], ["arrowdown", Zone.CloverHollow, 8, 10],
    ] },
    { name: "the Highland stairs", zone: Zone.HighlandPines, holds: [
        ["arrowup", Zone.HighlandPines, 10, 14], ["arrowdown", Zone.HighlandPines, 10, 16],
    ] },
] as const;

// The step sender reads the wall clock and the page address. Both follow the test's frames.
let now = 0;
const restore: (() => void)[] = [];
beforeEach(() => {
    now = 1000;
    const clock = spyOn(performance, "now").mockImplementation(() => now);
    const page = Object.getOwnPropertyDescriptor(globalThis, "location");
    Object.defineProperty(globalThis, "location", { value: { search: "" }, configurable: true });
    restore.push(() => clock.mockRestore(), () => {
        if (page) Object.defineProperty(globalThis, "location", page);
        else Reflect.deleteProperty(globalThis, "location");
    });
});
afterEach(() => { for (const undo of restore.splice(0)) undo(); });

/** One player at 60 frames a second whose keys and map walks go through the real step sender to a real room. */
async function runner(delayMs: number) {
    const session = await createSession(farm, { clients: 1, seed: 23,
        faults: { minDelay: delayMs, maxDelay: delayMs, loss: 0, duplication: 0 } });
    const client = () => session.clients[0]!.world.resource(FarmSession).client!;
    const intent = createMovementIntent();
    let shift = false;
    let target: ValleyPosition | undefined;
    /** Every preview that the room did not confirm, as the browser marks them. */
    const corrections: PreviewEnd[] = [];
    const confirmed: ValleyPosition[] = [];
    const steps = createStepSender({
        movementInput: {
            currentStep: (at: number) => intent.step(at, shift), consumeTap: intent.consumeTap, discardTap: intent.discardTap,
        } as Parameters<typeof createStepSender>[0]["movementInput"],
        setMovePreview: (step, end) => { if (!step && end && end !== "confirmed") corrections.push(end); },
        canMove: () => true, getWalkTarget: () => target, clearWalkTarget: () => { target = undefined; },
    });
    const own = () => {
        const snapshot = client().snapshot()!;
        return snapshot.players.find(({ slot }) => slot === snapshot.ownSlot)!;
    };
    const at = (): ValleyPosition => { const { zone, x, z } = own(); return { zone, x, z }; };
    async function advance() {
        now += frameMs;
        await session.advance();
        client().update();
        const snapshot = client().snapshot();
        if (!snapshot?.selected) return;
        const tile = at();
        if (!confirmed.length || !sameTile(confirmed.at(-1)!, tile)) confirmed.push(tile);
        steps.resolvePreview(own(), now);
        steps.sendRouteStep(snapshot, own(), client(), now);
        steps.sendManualStep(snapshot, client(), now);
    }
    async function until(done: () => boolean, frames: number, label: string) {
        let used = 0;
        for (; !done(); used++) {
            if (used === frames) throw new Error(`${label}: stopped at ${JSON.stringify(at())} after ${frames} frames`);
            await advance();
        }
        return used;
    }
    /** Let steps already sent land: the preview window plus one walking cooldown. */
    const settle = async () => { for (let i = 0; i < 36; i++) await advance(); };
    for (let i = 0; i < 16; i++) await advance();
    client().chooseAppearance(0);
    await until(() => client().snapshot()?.selected === true, 60, "choose a character");
    return {
        at, corrections, settle, dispose: () => session.dispose(),
        /** Follow the map's route, as **Walk there** does. */
        async walkTo(place: ValleyPosition) {
            target = place;
            await until(() => sameTile(at(), place), 3600, "walk");
            await settle();
        },
        /** Hold a key with Shift until the room confirms `place`, then return the tiles confirmed on the way. */
        async sprint(key: CardinalKey, place: ValleyPosition) {
            confirmed.splice(0, confirmed.length, at());
            shift = true;
            intent.press(key, shift, now);
            const frames = await until(() => sameTile(at(), place), 240, `sprint ${key}`);
            intent.release(key);
            const tiles = confirmed.slice();
            await settle();
            // A step already on its way may carry the player past the tile. Tap back, as a player would.
            for (let tries = 0; !sameTile(at(), place) && tries < 3; tries++) {
                intent.press(back[key], shift, now);
                intent.release(back[key]);
                await settle();
            }
            shift = false;
            return { tiles, frames };
        },
    };
}

test.each([0, 40])("sprint holds and reversals confirm every tile with a %d ms link", async (delayMs) => {
    const player = await runner(delayMs);
    try {
        for (const { name, zone, holds } of routes) {
            const [x, z] = districts[zone]!.arrival;
            await player.walkTo({ zone, x, z });
            expect(player.corrections, `walk to ${name}`).toEqual([]);
            for (const [key, holdZone, holdX, holdZ] of holds) {
                const place = { zone: holdZone, x: holdX, z: holdZ };
                const { tiles, frames } = await player.sprint(key, place);
                expect(player.at(), `${name}: ${key}`).toEqual(place);
                // One tile at a time in the held direction, over the border, the stairs and the bridge.
                const ground = tiles.map((tile) => worldTile(tile.zone, tile.x, tile.z));
                for (const [i, [wx, wz]] of ground.entries()) {
                    if (i) expect([wx - ground[i - 1]![0], wz - ground[i - 1]![1]], `${name}: ${key} tile ${i}`).toEqual([...heading[key]]);
                }
                // The room keeps up with the sprint: no hold falls back to the walking pace.
                expect(tiles.length).toBeGreaterThan(1);
                expect(frames, `${name}: ${key} pace`).toBeLessThanOrEqual((tiles.length + 1) * sprintFrames);
            }
            expect(player.corrections, name).toEqual([]);
        }
    } finally { await player.dispose(); }
});
