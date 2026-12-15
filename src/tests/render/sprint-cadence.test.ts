import { expect, test } from "bun:test";
import { keyboardStepAnimationMs, manualStepInterval } from "../../client/movement-timing";
import { setMovePreview, syncAvatarTracks } from "../../client/render/scene/avatar-tracking";
import { avatarPosition } from "../../client/render/scene/avatar-motion";
import { readWardrobe } from "../../domain/characters";
import { Zone } from "../../domain/map";

function startRun() {
    const player = { ...readWardrobe({}), x: 3, z: 4, zone: Zone.Farm, slot: 1, appearance: 0,
        activeCompanion: 0, companionShiny: 0, running: 1, toolUse: 0 };
    const state: Parameters<typeof syncAvatarTracks>[0] = {
        avatars: new Map(), ownSlot: player.slot, motion: { matches: false }, invalidate() {},
    };
    syncAvatarTracks(state, [player], 0);
    return (at: number, dz = 1, running = true, durationMs?: number) => {
        const to = { ...player, z: player.z + dz, running: Number(running) };
        setMovePreview(state, { from: player, to, running, durationMs }, undefined, at);
        Object.assign(player, to);
        syncAvatarTracks(state, [player], at);
        return state.avatars.get(player.slot)!;
    };
}

test("alternating six and seven refreshes between sprint sends avoids a speed jump at the handoff", () => {
    const step = startRun();
    const interval = manualStepInterval(true);
    const refresh = 1000 / 60;
    let at = 0;
    let track = step(at);
    for (let i = 0; i < 12; i++) {
        at += interval + (i % 2) * refresh;
        const z = avatarPosition(track, at, false)[1];
        const before = z - avatarPosition(track, at - refresh, false)[1];
        track = step(at);
        expect(avatarPosition(track, at, false)[1]).toBeCloseTo(z, 8);
        const after = avatarPosition(track, at + refresh, false)[1] - z;
        expect(Math.abs(after / before - 1)).toBeLessThan(.10);
    }
});

test("sprint carry stays bounded and does not delay a reversal, a walk or an explicit route", () => {
    const step = startRun();
    const interval = manualStepInterval(true);
    const base = keyboardStepAnimationMs(true);
    const overlap = base - interval;
    let at = 0;
    for (let i = 0; i < 10; i++, at += interval) {
        const track = step(at);
        expect(track.durationMs!).toBeLessThanOrEqual(base + overlap / 2);
    }
    expect(step(at, -1).durationMs).toBe(base);
    at += interval;
    expect(step(at, -1, false).durationMs).toBe(keyboardStepAnimationMs(false));
    at += manualStepInterval(false);
    expect(step(at, -1, false, 152).durationMs).toBe(152);
    expect(step(at + 500).durationMs).toBe(base);
});
