import { describe, expect, spyOn, test } from "bun:test";
import { castStudy } from "../../client/render/avatar/avatar-cast";
import { gaitPose } from "../../client/render/avatar/avatar-gait";
import { loadSignatureMesh, signatureFor } from "../../client/render/avatar/avatar-signatures";
import { avatarModel } from "../../client/render/avatar/avatar-models";
import { avatarShape } from "../../client/world3d/avatar-meshes";
import { syncAvatarTracks } from "../../client/world3d/avatar-tracking";
import { createAvatarActors } from "../../client/world3d/avatar-actors";
import { avatarGaitFrames, type AvatarLooks, createAvatarLooks } from "../../client/world3d/avatar-looks";
import type { SkinnedLook } from "../../client/world3d/avatar-skinned";
import type { SceneKit } from "../../client/world3d/scene-kit";
import { characters, defaultWardrobe, readWardrobe } from "../../domain/characters";
import { Zone } from "../../domain/map";

/** A kit that counts its meshes, and a stand-in for the GPU skinning that a test resolves or rejects. */
function countingLooks() {
    const count = { meshes: 0, color: [] as number[] };
    const add = ({ color }: { color: Float32Array }) => {
        count.color = [...color];
        return count.meshes++;
    };
    const kit = { meshes: { add } } as unknown as SceneKit;
    const skins: { frames: readonly string[]; result: PromiseWithResolvers<SkinnedLook> }[] = [];
    const looks = createAvatarLooks(kit, false, (...[, , , , , frames]) => {
        const result = Promise.withResolvers<SkinnedLook>();
        skins.push({ frames, result });
        return result.promise;
    });
    return { count, looks, skins };
}
const settle = () => new Promise(resolve => setTimeout(resolve, 0));
/** The fitted look of Mira's coat, which keeps the formula rig. */
const coat = { ...defaultWardrobe };
castStudy("mira-chic")!.dress(coat);
const mira = characters.findIndex(row => row.name === "Mira");
/** Build until `done`. A queue that waits for the engine instead would never get there. */
function build(looks: AvatarLooks, done: () => boolean) {
    for (let step = 0; !done(); step++) {
        if (step > 20) throw new Error("The look queue does not finish");
        looks.buildNext();
    }
}

describe("the look queue", () => {
    test("loaded looks prepare one step per frame, rest poses before walks", async () => {
        const { count, looks, skins } = countingLooks();
        const appearances = [0, 2];
        await Promise.all(appearances.map((appearance) => loadSignatureMesh(signatureFor(appearance, defaultWardrobe)!)));
        const shown = appearances.map((appearance) => looks.lookFor(appearance, defaultWardrobe, true));
        await settle();
        const rests = () => shown.filter((look) => look.poses.has("rest")).length;
        expect(rests()).toBe(0);
        // Each look reads its image, then builds its rest pose: four steps, never more than one mesh a frame.
        const restsByFrame: number[] = [];
        for (let frame = 0; frame < 4; frame++) {
            const before = count.meshes;
            looks.buildNext();
            expect(count.meshes - before).toBeLessThanOrEqual(1);
            restsByFrame.push(rests());
        }
        expect(restsByFrame).toEqual([0, 0, 1, 2]);
        for (let frame = 1; frame <= shown.length; frame++) {
            looks.buildNext();
            expect(skins).toHaveLength(frame);
        }
        // The queue stays busy until the engine has both meshes, so no villager look starts to load in between.
        expect(skins[0]!.frames).toEqual(["rest", ...avatarGaitFrames.map(frame => gaitPose("walk", frame))]);
        const skinned = {} as SkinnedLook;
        for (const { result } of skins) {
            expect(looks.idle()).toBe(false);
            result.resolve(skinned);
            await settle();
        }
        expect(looks.idle()).toBe(true);
        for (const look of shown) {
            expect(look.skinned).toBe(skinned);
            expect([...look.poses.keys()]).toEqual(["rest"]);
        }
    });

    test("a look walks on prebuilt frames when skinning fails or a part keeps the formula rig", async () => {
        for (const [style, skinned] of [[defaultWardrobe, 1], [coat, 0]] as const) {
            await loadSignatureMesh(signatureFor(mira, style)!);
            const { looks, skins } = countingLooks();
            const look = looks.lookFor(mira, style, true);
            await look.loading;
            build(looks, () => look.poses.has("rest"));
            if (skinned) {
                looks.buildNext();
                const warn = spyOn(console, "warn").mockImplementation(() => {});
                skins[0]!.result.reject(new Error("no skinning"));
                await settle();
                expect(warn).toHaveBeenCalledTimes(1);
                warn.mockRestore();
            }
            build(looks, looks.idle);
            expect(skins).toHaveLength(skinned);
            expect(look.skinned).toBeUndefined();
            expect([...look.poses.keys()]).toEqual(["rest", ...avatarGaitFrames.map(frame => gaitPose("walk", frame))]);
        }
    });

    test("the world shows a dye as strong as the dressing room", async () => {
        const style = { ...defaultWardrobe, coat: 4, skin: 4 };
        await loadSignatureMesh(signatureFor(mira, style));
        const { count, looks } = countingLooks();
        const look = looks.lookFor(mira, style);
        await look.loading;
        build(looks, () => look.poses.has("rest"));
        expect(count.color).toEqual([...avatarShape(avatarModel(mira, style), 1).color]);
    });

    test("a villager look promoted to a player keeps its rest mesh and queues one gait", async () => {
        await loadSignatureMesh(signatureFor(0, defaultWardrobe)!);
        for (const promoteEarly of [false, true]) {
            const { count, looks, skins } = countingLooks();
            const rest = looks.lookFor(0, defaultWardrobe);
            const drain = async () => {
                await settle();
                while (!looks.idle()) {
                    looks.buildNext();
                    skins.at(-1)?.result.resolve({} as SkinnedLook);
                    await settle();
                }
            };
            if (!promoteEarly) await drain();
            for (let i = 0; i < 2; i++) expect(looks.lookFor(0, defaultWardrobe, true)).toBe(rest);
            await drain();
            expect(Number(rest.poses.get("rest"))).toBe(0);
            expect(count.meshes).toBe(1);
            expect(skins).toHaveLength(1);
        }
    });
});

describe("a seat that changes its look", () => {
    test("shows one avatar: skinned, prebuilt, then skinned again", () => {
        const spawned = new Set<number>(), ignore = { set() {}, get: () => 0 };
        const kit = {
            world: { storage: () => ({ translation: ignore, rotation: ignore, mesh: ignore }), destroy: (eid: number) => spawned.delete(eid) },
            material: () => 1,
            spawn: () => { spawned.add(spawned.size + 1); return spawned.size; },
        } as unknown as SceneKit;
        let live = 0;
        const skinned = () => {
            const look = { frames: ["rest"], spawn: () => (live++, { look, place() {}, destroy: () => live-- }) };
            return look;
        };
        const rest = new Map([["rest", 1]]);
        const shown = [{ poses: rest, skinned: skinned() }, { poses: rest }, { poses: rest, skinned: skinned() }, { poses: rest, skinned: skinned() }];
        const queue = [...shown];
        const actors = createAvatarActors(kit, { lookFor: () => queue.shift() } as unknown as AvatarLooks);
        const player = { zone: Zone.Farm, x: 12, z: 12, slot: 2, appearance: 0, activeCompanion: 0, companionShiny: 0, running: 0, toolUse: 0 };
        const seen = shown.map((_, top) => {
            const state: Parameters<typeof syncAvatarTracks>[0] = { avatars: new Map(), motion: { matches: false } };
            syncAvatarTracks(state, [{ ...player, ...readWardrobe({}), top }], 0);
            actors.place(player.slot, state.avatars.get(player.slot)!, 1000, false);
            return [live, spawned.size];
        });
        expect(seen).toEqual([[1, 0], [0, 1], [1, 0], [1, 0]]);
        actors.finish(new Set());
        expect([live, spawned.size]).toEqual([0, 0]);
    });
});
