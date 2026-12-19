import { expect, spyOn, test } from "bun:test";
import { readWardrobe } from "../../domain/characters";
import { Zone } from "../../domain/map";
import type { ValleyPosition } from "../../domain/valley-map";
import { gaitRiseWeight, gaitStepTravel } from "../../client/render/avatar/avatar-gait";
import { previewOvertaken, setMovePreview, syncAvatarTracks } from "../../client/world3d/avatar-tracking";
import { projectedHeading, SY } from "../../client/render/avatar/heading";
import { avatarHeading, avatarLift, avatarPosition, avatarStride, type AvatarTrack } from "../../client/world3d/avatar-motion";

test("a confirmed preview retains the exact visual origin, start, and step duration", () => {
    const from = { x: 3, z: 4, zone: Zone.Farm }, to = { ...from, z: 5 };
    const player = { ...from, ...readWardrobe({}), slot: 1, appearance: 0, activeCompanion: 0, companionShiny: 0, running: 0, toolUse: 0 };
    const state: Parameters<typeof syncAvatarTracks>[0] = { avatars: new Map<number, AvatarTrack>(), ownSlot: player.slot,
        motion: { matches: false } };
    syncAvatarTracks(state, [player]);
    const initial = state.avatars.get(player.slot)!;
    setMovePreview(state, { from, to, running: true });
    const preview = state.movePreview!;
    expect(initial.z).toBe(from.z);
    expect(preview.z).toBe(to.z);
    syncAvatarTracks(state, [{ ...player, ...to, running: 1 }]);
    expect(state.movePreview).toBeUndefined();
    expect(state.avatars.get(player.slot)).toEqual(preview);

    setMovePreview(state, { from: to, to: { ...to, z: 6 }, running: false });
    syncAvatarTracks(state, [{ ...player, ...to, z: 7 }]);
    expect(state.movePreview).toBeUndefined();
    const overtaken = state.avatars.get(player.slot)!;
    expect(overtaken.fromX).toBe(to.x);
    expect(overtaken.fromZ).toBeLessThan(overtaken.z);
    expect(overtaken.durationMs).toBeUndefined();
});

test("a late input callback splices the next step at the painted frame, not at wall time", () => {
    const clock = spyOn(performance, "now").mockReturnValue(1000);
    try {
        const from = { x: 3, z: 4, zone: Zone.Farm };
        const player = { ...from, ...readWardrobe({}), slot: 1, appearance: 0, activeCompanion: 0,
            companionShiny: 0, running: 0, toolUse: 0 };
        const state: Parameters<typeof syncAvatarTracks>[0] = { avatars: new Map(), ownSlot: player.slot,
            motion: { matches: false } };
        syncAvatarTracks(state, [player]);
        const to = { ...from, z: 5 };
        setMovePreview(state, { from, to, running: false });
        syncAvatarTracks(state, [{ ...player, ...to }]);
        const frame = 1150;
        const prior = state.avatars.get(player.slot)!;
        const position = avatarPosition(prior, frame, false);
        clock.mockReturnValue(frame + 5);
        setMovePreview(state, { from: to, to: { ...to, z: 6 }, running: false }, undefined, frame);
        expect(avatarPosition(state.movePreview!, frame, false)).toEqual(position);
        const before = position[1] - avatarPosition(prior, frame - 16, false)[1];
        const after = avatarPosition(state.movePreview!, frame + 16, false)[1] - position[1];
        expect(after / before).toBeCloseTo(1, 1);
    } finally { clock.mockRestore(); }
});

test("a second step follows the drawn corner before turning into the new direction", () => {
    const from = { x: 3, z: 4, zone: Zone.Farm };
    const east = { ...from, x: 4 };
    const south = { ...east, z: 5 };
    const player = { ...from, ...readWardrobe({}), slot: 1, appearance: 0, activeCompanion: 0, companionShiny: 0, running: 0, toolUse: 0 };
    const state: Parameters<typeof syncAvatarTracks>[0] = {
        avatars: new Map(), ownSlot: player.slot, motion: { matches: false },
    };
    const now = spyOn(performance, "now").mockReturnValue(1000);
    try {
        syncAvatarTracks(state, [player]);
        setMovePreview(state, { from, to: east, running: false });
        syncAvatarTracks(state, [{ ...player, ...east }]);
        now.mockReturnValue(1060);
        const first = state.avatars.get(player.slot)!;
        setMovePreview(state, { from: east, to: south, running: false });
        const turn = state.movePreview!;
        expect(avatarPosition(turn, 1060, false)).toEqual(avatarPosition(first, 1060, false));
        expect(avatarPosition(turn, 1080, false)[1]).toBe(east.z);
        expect(avatarHeading(turn, 1080)).toBe(1);
        expect(avatarPosition(turn, 1180, false)[0]).toBe(east.x);
        expect(avatarHeading(turn, 1180)).toBe(0);
        expect(avatarPosition(turn, 1060, true)).toEqual([south.x, south.z]);
        syncAvatarTracks(state, [{ ...player, ...south }]);
        expect(state.avatars.get(player.slot)).toEqual(turn);
    } finally { now.mockRestore(); }
});

test("a short incoming leg of a turn releases from its current contact weight", () => {
    const from = { x: 3, z: 4, zone: Zone.Farm }, east = { ...from, x: 4 }, south = { ...east, z: 5 };
    const player = { ...from, ...readWardrobe({}), slot: 1, appearance: 0, activeCompanion: 0, companionShiny: 0, running: 0, toolUse: 0 };
    const state: Parameters<typeof syncAvatarTracks>[0] = {
        avatars: new Map(), ownSlot: player.slot, motion: { matches: false },
    };
    const began = 1000, durationMs = 120, turnedAt = began + durationMs - 8;
    const now = spyOn(performance, "now").mockReturnValue(began);
    try {
        syncAvatarTracks(state, [player]);
        setMovePreview(state, { from, to: east, running: false, durationMs });
        syncAvatarTracks(state, [{ ...player, ...east }]);
        now.mockReturnValue(turnedAt);
        const first = state.avatars.get(player.slot)!;
        const [x, z] = avatarPosition(first, turnedAt, false);
        const lift = avatarLift(first, turnedAt, false);
        const entering = avatarStride(first, x, z, lift, turnedAt, false);
        expect(entering!.weight).toBe(1);
        setMovePreview(state, { from: east, to: south, running: false });
        const turn = state.movePreview!;
        expect(avatarStride(turn, x, z, lift, turnedAt, false)).toEqual(entering);
    } finally { now.mockRestore(); }
});

test("resuming a released stride carries the pose already on screen", () => {
    const from = { x: 3, z: 4, zone: Zone.Farm }, next = { ...from, z: 5 };
    const player = { ...from, ...readWardrobe({}), slot: 1, appearance: 0, activeCompanion: 0, companionShiny: 0, running: 0, toolUse: 0 };
    const state: Parameters<typeof syncAvatarTracks>[0] = {
        avatars: new Map(), ownSlot: player.slot, motion: { matches: false },
    };
    const began = 1000, arrivedAfter = 120;
    const now = spyOn(performance, "now").mockReturnValue(began);
    try {
        syncAvatarTracks(state, [player]);
        setMovePreview(state, { from, to: next, running: false, durationMs: arrivedAfter });
        syncAvatarTracks(state, [{ ...player, ...next }]);
        const resumedAt = began + arrivedAfter + 33;
        now.mockReturnValue(resumedAt);
        const first = state.avatars.get(player.slot)!;
        const lift = avatarLift(first, resumedAt, false);
        const settling = avatarStride(first, first.x, first.z, lift, resumedAt, false);
        expect(settling!.weight).toBeGreaterThan(0);
        expect(settling!.weight).toBeLessThan(1);
        setMovePreview(state, { from: next, to: { ...next, z: 6 }, running: false });
        const resumed = state.movePreview!;
        expect(avatarStride(resumed, resumed.fromX, resumed.fromZ, lift, resumedAt, false)).toEqual(settling);
    } finally { now.mockRestore(); }
});

test("a perpendicular confirmation returns through the stair height after a rejected preview", () => {
    const stair = { x: 12, z: 11, zone: Zone.Coast };
    const upper = { ...stair, z: 10 }, east = { ...stair, x: 13 };
    const player = { ...stair, ...readWardrobe({}), slot: 1, appearance: 0, activeCompanion: 0, companionShiny: 0, running: 1, toolUse: 0 };
    const state: Parameters<typeof syncAvatarTracks>[0] = {
        avatars: new Map(), ownSlot: player.slot, motion: { matches: false },
    };
    const now = spyOn(performance, "now").mockReturnValue(1000);
    try {
        syncAvatarTracks(state, [player]);
        const stairHeight = state.avatars.get(player.slot)!.toLift;
        setMovePreview(state, { from: stair, to: upper, running: true });
        expect(state.movePreview!.toLift).toBeGreaterThan(stairHeight);
        now.mockReturnValue(1054);
        syncAvatarTracks(state, [{ ...player, ...east }]);
        expect(state.avatars.get(player.slot)!.corner?.lift).toBe(stairHeight);
    } finally { now.mockRestore(); }
});

test("reversing a sprint on Saltmarrow's stairs preserves the painted height", () => {
    const upper = { x: 12, z: 10, zone: Zone.Coast }, stair = { ...upper, z: 11 };
    const player = { ...upper, ...readWardrobe({}), slot: 1, appearance: 0, activeCompanion: 0, companionShiny: 0, running: 1, toolUse: 0 };
    const state: Parameters<typeof syncAvatarTracks>[0] = {
        avatars: new Map(), ownSlot: player.slot, motion: { matches: false },
    };
    const now = spyOn(performance, "now").mockReturnValue(1000);
    try {
        syncAvatarTracks(state, [player]);
        setMovePreview(state, { from: upper, to: stair, running: true });
        syncAvatarTracks(state, [{ ...player, ...stair }]);
        const down = state.avatars.get(player.slot)!;
        now.mockReturnValue(1054);
        const midway = avatarLift(down, 1054, false);
        expect(midway).toBeGreaterThan(down.toLift);
        expect(midway).toBeLessThan(down.fromLift);
        setMovePreview(state, { from: stair, to: upper, running: true });
        expect(avatarLift(state.movePreview!, 1054, false)).toBe(midway);
    } finally { now.mockRestore(); }
});

test.each([
    ["walking up Highland Pines", Zone.HighlandPines, 10, [16, 15, 14], false, .53, 13],
    ["sprinting down Saltmarrow", Zone.Coast, 12, [10, 11, 12], true, .65, 13],
    ["walking onto Highland Pines' level landing", Zone.HighlandPines, 10, [16, 15, 14, 13], false, 1, 7],
] as const)("%s holds the supporting heel through a confirmed preview", (_label, zone, x, [fromZ, ...route], running, rebaseProgress, afterRebaseMs) => {
    const from: ValleyPosition = { x, z: fromZ, zone };
    const stair = { ...from, z: route.at(-2)! }, landing = { ...from, z: route.at(-1)! };
    const player = { ...from, ...readWardrobe({}), slot: 1, appearance: 0, activeCompanion: 0, companionShiny: 0, running: Number(running), toolUse: 0 };
    const state: Parameters<typeof syncAvatarTracks>[0] = {
        avatars: new Map(), ownSlot: player.slot, motion: { matches: false },
    };
    const sample = (track: AvatarTrack, now: number) => {
        const [x, z] = avatarPosition(track, now, false);
        const lift = avatarLift(track, now, false);
        const stride = avatarStride(track, x, z, lift, now, false)!;
        // Screen height in the axes of `projectedHeading`. A constant offset cancels in the comparison.
        const rootY = (x + z) * SY - lift;
        const [, stepY] = projectedHeading(avatarHeading(track, now));
        const contactLift = lift - stride.rise;
        const contactY = rootY + (-stepY * gaitStepTravel(stride.gait, stride.phase) + stride.rise) * stride.weight;
        return { lift, weight: stride.weight, foot: Math.floor(stride.phase * 2), contactLift, contactY };
    };
    const startedAt = 1000;
    const now = spyOn(performance, "now").mockReturnValue(startedAt);
    try {
        const durationMs = 120;
        syncAvatarTracks(state, [player]);
        let current = from;
        let stepStartedAt = startedAt;
        for (const z of route.slice(0, -2)) {
            const next = { ...from, z };
            setMovePreview(state, { from: current, to: next, running, durationMs });
            syncAvatarTracks(state, [{ ...player, ...next }]);
            current = next;
            stepStartedAt += durationMs;
            now.mockReturnValue(stepStartedAt);
        }
        const rebaseAt = stepStartedAt + durationMs * rebaseProgress;
        setMovePreview(state, { from: current, to: stair, running, durationMs });
        syncAvatarTracks(state, [{ ...player, ...stair }]);
        const before = sample(state.avatars.get(player.slot)!, rebaseAt - 6);
        now.mockReturnValue(rebaseAt);
        setMovePreview(state, { from: stair, to: landing, running, durationMs });
        syncAvatarTracks(state, [{ ...player, ...landing }]);
        const after = sample(state.avatars.get(player.slot)!, rebaseAt + afterRebaseMs);
        expect(after.lift).not.toBe(before.lift);
        expect([before.weight, after.weight]).toEqual([1, 1]);
        expect(after.foot).toBe(before.foot);
        expect(after.contactLift).toBeCloseTo(before.contactLift, 8);
        expect(after.contactY).toBeCloseTo(before.contactY, 8);
    } finally { now.mockRestore(); }
});

test("restarting on an incline preserves the elevation correction during the release to rest", () => {
    const from = { x: 10, z: 16, zone: Zone.HighlandPines }, stair = { ...from, z: 15 }, landing = { ...from, z: 14 };
    const player = { ...from, ...readWardrobe({}), slot: 1, appearance: 0, activeCompanion: 0, companionShiny: 0, running: 0, toolUse: 0 };
    const state: Parameters<typeof syncAvatarTracks>[0] = {
        avatars: new Map(), ownSlot: player.slot, motion: { matches: false },
    };
    const startedAt = 1000, durationMs = 120, arrivedAt = startedAt + durationMs, resumedAt = arrivedAt + 24;
    const now = spyOn(performance, "now").mockReturnValue(startedAt);
    try {
        syncAvatarTracks(state, [player]);
        setMovePreview(state, { from, to: stair, running: false, durationMs });
        syncAvatarTracks(state, [{ ...player, ...stair }]);
        const first = state.avatars.get(player.slot)!;
        const lift = avatarLift(first, arrivedAt, false);
        const arrived = avatarStride(first, first.x, first.z, lift, arrivedAt, false)!;
        const settling = avatarStride(first, first.x, first.z, lift, resumedAt, false)!;
        expect(settling.weight).toBeLessThan(arrived.weight);
        expect(arrived.rise).toBeGreaterThan(0);
        expect(settling.rise * gaitRiseWeight(settling.phase)).toBeCloseTo(arrived.rise * gaitRiseWeight(arrived.phase), 8);
        now.mockReturnValue(resumedAt);
        setMovePreview(state, { from: stair, to: landing, running: false, durationMs });
        const resumed = state.movePreview!;
        const beginning = avatarStride(resumed, resumed.fromX, resumed.fromZ, resumed.fromLift, resumedAt, false)!;
        expect(beginning.phase).toBe(settling.phase);
        expect(beginning.weight).toBe(settling.weight);
        expect(beginning.rise).toBeCloseTo(settling.rise, 8);
    } finally { now.mockRestore(); }
});

test("a confirmation further along the preview's own line overtakes it, anything else is a correction", () => {
    const track = { x: 3, z: 23 };
    const preview = { x: 3, z: 22 };
    expect(previewOvertaken(track, preview, 3, 21)).toBe(true);
    expect(previewOvertaken(track, preview, 3, 20)).toBe(true);
    expect(previewOvertaken(track, preview, 3, 23)).toBe(false);
    expect(previewOvertaken(track, preview, 4, 21)).toBe(false);
    // A diagonal preview is overtaken only along its own diagonal.
    expect(previewOvertaken(track, { x: 4, z: 22 }, 5, 21)).toBe(true);
    expect(previewOvertaken(track, { x: 4, z: 22 }, 5, 22)).toBe(false);
});
