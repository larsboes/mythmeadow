import { expect, spyOn, test } from "bun:test";
import { confirmedStepAnimationMs } from "../../client/movement-timing";
import { gaitStepTravel } from "../../client/render/avatar/avatar-gait";
import { setMovePreview, syncAvatarTracks } from "../../client/world3d/avatar-tracking";
import { projectedHeading, SY } from "../../client/render/avatar/heading";
import { avatarHeading, avatarLift, avatarPosition, avatarStride } from "../../client/world3d/avatar-motion";
import { groundHeight } from "../../client/world3d/scene-state";
import { readWardrobe } from "../../domain/characters";
import { worldTile, type ValleyPosition } from "../../domain/valley-map";
import { Zone } from "../../domain/zone";

function trackingAt(position: ValleyPosition, running = false) {
    const player = {
        ...position, ...readWardrobe({}), slot: 1, appearance: 0, activeCompanion: 0, companionShiny: 0,
        running: Number(running), toolUse: 0,
    };
    const state: Parameters<typeof syncAvatarTracks>[0] = {
        avatars: new Map(), ownSlot: player.slot, motion: { matches: false },
    };
    syncAvatarTracks(state, [player]);
    return { player, state };
}

test.each([
    ["Highland Pines uphill", Zone.HighlandPines, 10, [15, 14, 13], false, { x: 11, z: 13 }],
    ["Saltmarrow downhill", Zone.Coast, 12, [11, 12, 13], true, { x: 12, z: 14 }],
] as const)("%s keeps a previewed landing through two rebases", (_label, zone, x, [startZ, landingZ, confirmedZ], running, nextTile) => {
    const start = { x, z: startZ, zone }, landing = { ...start, z: landingZ };
    const confirmed = { ...start, z: confirmedZ }, next = { ...nextTile, zone };
    const durationMs = 120, startedAt = 1000, rebasedAt = startedAt + durationMs / 2;
    const now = spyOn(performance, "now").mockReturnValue(startedAt);
    try {
        const { player, state } = trackingAt(start, running);
        setMovePreview(state, { from: start, to: landing, running, durationMs });
        const preview = state.movePreview!;
        const expectedHeight = groundHeight(zone, x, landingZ);
        const drawnHeight = avatarLift(preview, rebasedAt, false);
        const drawnPosition = avatarPosition(preview, rebasedAt, false);
        now.mockReturnValue(rebasedAt);
        syncAvatarTracks(state, [{ ...player, ...confirmed }]);

        const track = state.avatars.get(player.slot)!;
        const confirmedDuration = confirmedStepAnimationMs(running);
        const reachesLandingAt = rebasedAt + confirmedDuration / 3;
        expect(state.movePreview).toBeUndefined();
        expect(track.corner).toBeUndefined();
        expect(avatarPosition(track, rebasedAt, false)).toEqual(drawnPosition);
        expect(avatarLift(track, rebasedAt, false)).toBe(drawnHeight);
        expect(avatarHeading(track, reachesLandingAt)).toBe(preview.direction);
        expect(avatarPosition(track, reachesLandingAt, false)[1]).toBeCloseTo(worldTile(zone, x, landingZ)[1], 8);
        expect(avatarLift(track, reachesLandingAt, false)).toBeCloseTo(expectedHeight, 8);
        expect(avatarLift(track, rebasedAt, true)).toBe(groundHeight(zone, x, confirmedZ));

        setMovePreview(state, { from: confirmed, to: next, running, durationMs });
        const extended = state.movePreview!;
        const passesLandingAt = rebasedAt + durationMs / 5;
        expect(avatarPosition(extended, passesLandingAt, false)[1]).toBeCloseTo(worldTile(zone, x, landingZ)[1], 8);
        expect(avatarLift(extended, passesLandingAt, false)).toBeCloseTo(expectedHeight, 8);
        expect(avatarHeading(extended, passesLandingAt)).toBe(preview.direction);
        expect(extended.corner?.lift).toBe(next.x === x ? undefined : groundHeight(zone, x, confirmedZ));
    } finally { now.mockRestore(); }
});

test("the heel samples the same elevation path as the body when support begins before a landing", () => {
    const start: ValleyPosition = { x: 10, z: 16, zone: Zone.HighlandPines };
    const first = { ...start, z: 15 }, landing = { ...start, z: 14 }, beyond = { ...start, z: 13 };
    const durationMs = 120, startedAt = 1000, stepStartedAt = startedAt + durationMs;
    const rebasedAt = stepStartedAt + durationMs / 2;
    const now = spyOn(performance, "now").mockReturnValue(startedAt);
    try {
        const { player, state } = trackingAt(start);
        setMovePreview(state, { from: start, to: first, running: false, durationMs });
        syncAvatarTracks(state, [{ ...player, ...first }]);
        now.mockReturnValue(stepStartedAt);
        setMovePreview(state, { from: first, to: landing, running: false, durationMs });
        now.mockReturnValue(rebasedAt);
        syncAvatarTracks(state, [{ ...player, ...beyond }]);
        const track = state.avatars.get(player.slot)!;
        const confirmedDuration = confirmedStepAnimationMs(false);
        const reachesLandingAt = rebasedAt + confirmedDuration / 3;
        const sample = (at: number) => {
            const [x, z] = avatarPosition(track, at, false);
            const lift = avatarLift(track, at, false);
            const stride = avatarStride(track, x, z, lift, at, false)!;
            // Screen height in the axes of `projectedHeading`. A constant offset cancels in the comparison.
            const rootY = (x + z) * SY - lift;
            const [, stepY] = projectedHeading(avatarHeading(track, at));
            const contactLift = lift - stride.rise;
            const contactY = rootY + (-stepY * gaitStepTravel(stride.gait, stride.phase) + stride.rise) * stride.weight;
            return { lift, contactLift, contactY, foot: Math.floor(stride.phase * 2), weight: stride.weight };
        };
        const before = sample(reachesLandingAt - confirmedDuration / 30);
        const after = sample(reachesLandingAt + confirmedDuration / 30);
        expect(after.lift).toBe(groundHeight(start.zone, start.x, landing.z));
        expect(before.lift).toBeLessThan(after.lift);
        expect(after.foot).toBe(before.foot);
        expect([before.weight, after.weight]).toEqual([1, 1]);
        expect(after.contactLift).toBeCloseTo(before.contactLift, 8);
        expect(after.contactY).toBeCloseTo(before.contactY, 8);
    } finally { now.mockRestore(); }
});

test.each([
    ["a straight preview", false],
    ["a preview through a turn", true],
] as const)("reversing %s keeps the known height of the landing", (_label, throughTurn) => {
    const landing: ValleyPosition = { x: 10, z: 16, zone: Zone.HighlandPines };
    const side = { ...landing, x: 9 }, away = { ...landing, z: 17 }, stair = { ...landing, z: 15 };
    const startedAt = 1000, durationMs = 120, confirmedDuration = confirmedStepAnimationMs(true);
    const now = spyOn(performance, "now").mockReturnValue(startedAt);
    try {
        const { player, state } = trackingAt(throughTurn ? side : landing, true);
        const previewedAt = startedAt + (throughTurn ? confirmedDuration / 2 : 0);
        if (throughTurn) syncAvatarTracks(state, [{ ...player, ...landing }]);
        now.mockReturnValue(previewedAt);
        setMovePreview(state, { from: landing, to: away, running: true, durationMs });
        expect(state.movePreview!.liftWaypoints).toBeUndefined();
        const reversedAt = previewedAt + durationMs * (throughTurn ? 2 / 3 : .5);
        now.mockReturnValue(reversedAt);
        syncAvatarTracks(state, [{ ...player, ...stair }]);
        const track = state.avatars.get(player.slot)!;
        const [, landingZ] = worldTile(landing.zone, landing.x, landing.z);
        const reachesLandingAt = reversedAt + confirmedDuration * (landingZ - track.fromZ) / (track.z - track.fromZ);
        expect(avatarPosition(track, reachesLandingAt, false)[1]).toBeCloseTo(landingZ, 8);
        expect(avatarLift(track, reachesLandingAt, false)).toBeCloseTo(groundHeight(landing.zone, landing.x, landing.z), 8);
    } finally { now.mockRestore(); }
});

test("reversing repeatedly on one stair step keeps no interpolated history", () => {
    const landing: ValleyPosition = { x: 10, z: 16, zone: Zone.HighlandPines };
    const stair = { ...landing, z: 15 };
    const durationMs = confirmedStepAnimationMs(true);
    let at = 1000;
    const now = spyOn(performance, "now").mockReturnValue(at);
    try {
        const { player, state } = trackingAt(landing, true);
        let mostWaypoints = 0;
        for (let step = 0; step < 600; step++) {
            at += durationMs * (.79 + step % 7 / 250);
            now.mockReturnValue(at);
            const destination = step % 2 === 0 ? stair : landing;
            syncAvatarTracks(state, [{ ...player, ...destination }]);
            mostWaypoints = Math.max(mostWaypoints, state.avatars.get(player.slot)!.liftWaypoints?.length ?? 0);
        }
        expect(mostWaypoints).toBe(0);
    } finally { now.mockRestore(); }
});
