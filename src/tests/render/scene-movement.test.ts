import { expect, spyOn, test } from "bun:test";
import { readWardrobe } from "../../domain/characters";
import { CROP_TILE, Zone } from "../../domain/map";
import { previewOvertaken, setMovePreview, syncAvatarTracks } from "../../client/render/scene/avatar-tracking";
import { createSceneCamera } from "../../client/render/scene/camera";
import { avatarLift, projectWorld, HEIGHT, WIDTH, type AvatarTrack } from "../../client/render/scene/projection";

test("the camera inverts the painted Storybook and snapped Retro transforms", () => {
    const bounds = { left: 10, top: 14, width: 520, height: 330 };
    const camera = createSceneCamera({ getBoundingClientRect: () => bounds } as HTMLCanvasElement);
    const at = (x: number, y: number) => ({ clientX: x / 2 + bounds.left, clientY: y / 2 + bounds.top } as MouseEvent);
    const view = camera.follow([3.5, 4], false);
    const [x, y] = projectWorld(CROP_TILE[0] + .5, CROP_TILE[1] + .5);
    const crop = at(WIDTH / 2 + (x - view.x) * view.zoom, HEIGHT / 2 + (y - view.y) * view.zoom);
    expect(camera.cropAt(crop)).toBe(true);
    expect(camera.tileAt(crop)).toEqual({ x: CROP_TILE[0], z: CROP_TILE[1], zone: Zone.Farm });
    const [left, top] = camera.followRetro([3.41, 4]);
    expect(camera.tileAt(at(left + 4 * 32 - .25, top + 4.5 * 32))).toEqual({ x: 3, z: 4, zone: Zone.Farm });
    expect(camera.tileAt(at(left + 4 * 32 + .25, top + 4.5 * 32))).toEqual({ x: 4, z: 4, zone: Zone.Farm });
});

test("a confirmed preview retains the exact visual origin, start, and step duration", () => {
    const from = { x: 3, z: 4, zone: Zone.Farm }, to = { ...from, z: 5 };
    const player = { ...from, ...readWardrobe({}), slot: 1, appearance: 0, activeCompanion: 0, companionShiny: 0, running: 0, toolUse: 0 };
    const state: Parameters<typeof syncAvatarTracks>[0] = { avatars: new Map<number, AvatarTrack>(), ownSlot: player.slot,
        motion: { matches: false }, invalidate() {} };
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
    expect(state.avatars.get(player.slot)).toMatchObject({ fromX: to.x, fromZ: 7, durationMs: undefined });
});

test("reversing a sprint on Saltmarrow's stairs preserves the painted height", () => {
    const upper = { x: 12, z: 10, zone: Zone.Coast }, stair = { ...upper, z: 11 };
    const player = { ...upper, ...readWardrobe({}), slot: 1, appearance: 0, activeCompanion: 0, companionShiny: 0, running: 1, toolUse: 0 };
    const state: Parameters<typeof syncAvatarTracks>[0] = {
        avatars: new Map(), ownSlot: player.slot, motion: { matches: false }, invalidate() {},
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

test("scroll zoom clamps cleanly and preserves exact tile hit-testing", () => {
    const bounds = { left: 0, top: 0, width: WIDTH, height: HEIGHT };
    const camera = createSceneCamera({ getBoundingClientRect: () => bounds } as HTMLCanvasElement);
    const initial = camera.follow([3, 4], false).zoom;
    expect(initial).toBeGreaterThan(1.2);
    expect(camera.adjustZoom(-300)).toBe(true);
    const zoomedIn = camera.follow([3, 4], false);
    expect(zoomedIn.zoom).toBeGreaterThan(initial);
    const [cx, cy] = projectWorld(CROP_TILE[0] + .5, CROP_TILE[1] + .5);
    const cropEvent = {
        clientX: WIDTH / 2 + (cx - zoomedIn.x) * zoomedIn.zoom,
        clientY: HEIGHT / 2 + (cy - zoomedIn.y) * zoomedIn.zoom,
    } as MouseEvent;
    expect(camera.tileAt(cropEvent)).toEqual({ x: CROP_TILE[0], z: CROP_TILE[1], zone: Zone.Farm });
    for (let i = 0; i < 10; i++) camera.adjustZoom(-1000);
    expect(camera.follow([3, 4], false).zoom).toBeLessThanOrEqual(2.25);
    expect(camera.adjustZoom(-1000)).toBe(false);
    for (let i = 0; i < 10; i++) camera.adjustZoom(1000);
    expect(camera.follow([3, 4], false).zoom).toBeGreaterThanOrEqual(0.95);
    expect(camera.adjustZoom(1000)).toBe(false);
});

test("a confirmation further along the preview's own line overtakes it, anything else is a correction", () => {
    const track = { x: 3, z: 23 };
    const preview = { x: 3, z: 22 };
    expect(previewOvertaken(track, preview, 3, 21)).toBe(true);
    expect(previewOvertaken(track, preview, 3, 20)).toBe(true);
    expect(previewOvertaken(track, preview, 3, 23)).toBe(false);
    expect(previewOvertaken(track, preview, 4, 21)).toBe(false);
    expect(previewOvertaken(track, { x: 4, z: 22 }, 5, 21)).toBe(false);
});
