import { describe, expect, test } from "bun:test";
import { gardenValue, GardenStage } from "../../domain/garden";
import { decodeHomestead, homesteadIntent } from "../../domain/homestead-save";
import { landmarkForms } from "../../client/world3d/landmark-shapes";
import { FORAGE_SPOTS, GARDEN_PLOTS, regionLandmarks, SEEDS, TOWN_BUILDINGS, Zone } from "../../domain/map";
import { PICKUPS } from "../../domain/pickups";
import { activeWildSpawns } from "../../domain/progression";
import { Channel, Form, Stage } from "../../domain/story";
import { SupperStep, supperWord } from "../../domain/supper";
import { Market } from "../../domain/valley-events";
import { trailhead } from "../../domain/valley-gates";
import { districtTile, districts } from "../../domain/valley-map";
import { creatures } from "../../client/render/creature-models";
import { SHAPE_TRIANGLES } from "../../client/world3d/detail-shapes";
import { bellSites } from "../../domain/bell";
import { liveBudget, livePieces, type LiveView } from "../../client/world3d/live";
import { propShapes, type PropName } from "../../client/world3d/prop-shapes";
import { ShapeBuilder } from "../../client/world3d/shape-builder";
import { FLOATS_PER_VERTEX } from "../../client/world3d/terrain-mesh";

/** A fresh farm: nothing collected, nothing built, the story at its start. */
function view(overrides: Partial<LiveView> = {}): LiveView {
    return {
        zone: Zone.Farm, garden: GARDEN_PLOTS.map(() => 0), decor: [0, 0, 0, 0], collectedForage: 0, pickups: 0, felled: [],
        town: { bistro: 0, atelier: 0, greenhouse: 0, pavilion: 0 }, timeMode: "day", weatherMode: "clear",
        story: { stage: Stage.Arrival, channel: 0, form: 0, experience: 0, proposal: 0 }, view: "ready", market: 0, ferry: 0, bellSite: 0, lessons: 0, supper: 0, supperSpot: 0, supperProposal: 0,
        avatars: new Map(), ...overrides,
    };
}

const meshes = (zone: number, state = view()) => livePieces(state, zone).map(({ mesh }) => mesh);

describe("world3d live pieces", () => {
    test("the same state gives the same pieces", () => {
        for (const zone of districts.keys()) expect(livePieces(view(), zone)).toEqual(livePieces(view(), zone));
    });

    test("every district stays inside the budget with unique keys", () => {
        const full = view({
            garden: GARDEN_PLOTS.map((_, index) => gardenValue(index % SEEDS.length, GardenStage.Ripe)), decor: [123, 234, 345, 456], showcaseSlot: 0,
            town: { bistro: 1, atelier: 1, greenhouse: 1, pavilion: 1, cottage: 1 }, weatherMode: "rain",
        });
        for (const zone of districts.keys()) {
            const pieces = livePieces(full, zone);
            expect(pieces.length, districts[zone]!.name).toBeLessThan(liveBudget);
            expect(new Set(pieces.map(({ key }) => key)).size).toBe(pieces.length);
        }
    });

    test("a legacy homestead draws the saved props, not guesses about their original tiles", () => {
        const legacy = [0, 0, 0, 0, 0, 134, 204, 356, 785, 0, 0, 0, 0, 0, 0];
        const { d0, d1, d2, d3 } = decodeHomestead(homesteadIntent(legacy)!);
        const pieces = livePieces(view({ decor: [d0!, d1!, d2!, d3!] }), Zone.Farm);
        expect(pieces.filter(piece => piece.mesh.startsWith("prop:decor-"))).toMatchObject([
            { mesh: "prop:decor-0", x: 3.5, z: 4.5 },
            { mesh: "prop:decor-1", x: 0.5, z: 4.5 },
            { mesh: "prop:decor-2", x: 5.5, z: 6.5 },
        ]);
    });

    test.each(bellSites)("the bell by $name stands off the walking center and keeps the quest marker", ({ id, tile }) => {
        const state = view({ bellSite: id, marker: [3, 4] });
        const pieces = livePieces(state, Zone.Farm);
        const bells = pieces.filter(piece => piece.mesh === "prop:bell-post");
        expect(bells).toHaveLength(1);
        const bell = bells[0]!;
        expect(bell.label).toBe("Answering bell");
        expect([Math.floor(bell.x), Math.floor(bell.z)]).toEqual([...tile]);
        expect(bell.x - tile[0]).toBeLessThan(0.25);
        expect(meshes(Zone.Farm, state)).toContain("prop:marker");
        expect(meshes(Zone.Farm)).not.toContain("prop:bell-post");
        expect(meshes(Zone.Willowbank, state)).not.toContain("prop:bell-post");
    });

    test("the showcase floats over only its furnishing without replacing the quest marker or blocking the path", () => {
        const state = view({ decor: [134, 244, 0, 0], showcaseSlot: 1, marker: [3, 4] });
        const pieces = livePieces(state, Zone.Farm);
        const bench = pieces.find(piece => piece.mesh === "prop:decor-1")!;
        expect(pieces.filter(piece => piece.mesh === "prop:showcase")).toMatchObject([
            { x: bench.x, z: bench.z, motion: "bob", label: "Garden Bench" },
        ]);
        expect(districts[Zone.Farm]!.isWalkable(4, 4)).toBe(true);
        expect(pieces.some(piece => piece.mesh === "prop:marker")).toBe(true);
        expect(meshes(Zone.Farm, { ...state, showcaseSlot: 2 })).not.toContain("prop:showcase");
        expect(meshes(Zone.Willowbank, state)).not.toContain("prop:showcase");
    });

    test("the book appears off the cottage path center without replacing a supper invitation", () => {
        expect(meshes(Zone.Farm)).not.toContain("prop:lesson-book");
        const state = view({ lessons: 1, supperSpot: supperWord(3, 4) });
        const pieces = livePieces(state, Zone.Farm);
        expect(pieces.filter(p => p.mesh === "prop:lesson-book")).toMatchObject([{ label: "Lesson book" }]);
        expect(pieces.some(p => p.mesh === "prop:invitation")).toBe(true);
        expect(meshes(Zone.Willowbank, state)).not.toContain("prop:lesson-book");
    });

    test("the invitation stays on its tile after the heart is gone", () => {
        const supperSpot = supperWord(3, 4);
        for (const [supper, label] of [[SupperStep.Hosted, "Supper invitation"], [SupperStep.Tart, "Supper · Moonberry Tart"]] as const) {
            const pieces = livePieces(view({ supperSpot, supper, decor: [234, 0, 0, 0] }), Zone.Farm);
            const marker = pieces.find(p => p.label === label)!;
            expect([Math.floor(marker.x), Math.floor(marker.z)]).toEqual([3, 4]);
            expect(pieces.some(p => p.mesh === "prop:showcase")).toBe(false);
        }
    });

    test("a single labeled bowl joins the court day and night only after Ellis saves a seat", () => {
        expect(meshes(Zone.Willowbank, view({ supper: SupperStep.Ready }))).not.toContain("prop:supper-bowl");
        for (const timeMode of ["day", "dusk"] as const) {
            const pieces = livePieces(view({ market: Market.Open, timeMode, supper: SupperStep.Bowl }), Zone.Willowbank);
            expect(pieces.filter(p => p.mesh === "prop:supper-bowl")).toMatchObject([{ label: "Iona’s bowl" }]);
            expect(pieces.some(p => p.mesh === "prop:delivery-board")).toBe(true);
        }
    });

    test("the delivery board stays off walkable ground even when the night stalls open", () => {
        for (const state of [view(), view({ market: Market.Open, timeMode: "dusk" })]) {
            const pieces = livePieces(state, Zone.Willowbank);
            const boards = pieces.filter(piece => piece.mesh === "prop:delivery-board");
            expect(boards).toHaveLength(1);
            const board = boards[0]!;
            const { x, z, zone } = districtTile(Math.floor(board.x), Math.floor(board.z))!;
            expect(zone).toBe(Zone.Willowbank);
            expect(districts[zone]!.isWalkable(x, z)).toBe(false);
            expect(pieces.some(piece => piece.mesh === "prop:stall")).toBe(state.market === Market.Open);
        }
    });

    test("every piece names a mesh that exists", () => {
        const full = view({ garden: GARDEN_PLOTS.map((_, index) => gardenValue(index % SEEDS.length, GardenStage.Ripe)), decor: [123, 234, 345, 456], showcaseSlot: 0 });
        for (const zone of districts.keys()) {
            for (const { mesh } of livePieces(full, zone)) {
                const [kind, id] = mesh.split(":") as [string, string];
                if (kind === "prop") expect(propShapes[id as PropName], mesh).toBeDefined();
                if (kind === "creature") expect(creatures[id], mesh).toBeDefined();
            }
        }
        for (const building of TOWN_BUILDINGS) expect(propShapes[`town-${building.id}`]).toBeDefined();
        for (const pickup of PICKUPS) expect(propShapes[`pickup-${pickup.reward.kind}`]).toBeDefined();
    });

    test("Clover Hollow shows one trail sign within the shared shape budget", () => {
        const signs = districts.flatMap((_, zone) => livePieces(view(), zone)).filter(({ mesh }) => mesh === "prop:trailhead");
        expect(signs).toHaveLength(1);
        const [ox, oz] = districts[Zone.CloverHollow]!.origin;
        const { x, z } = signs[0]!;
        expect([Math.floor(x) - ox, Math.floor(z) - oz]).toEqual([...trailhead.tile]);
        expect(propShapes.trailhead!().indices.length / 3).toBeLessThanOrEqual(SHAPE_TRIANGLES);
    });

    test("the farm shows its story pieces, plots and uncollected finds", () => {
        const farm = meshes(Zone.Farm);
        for (const mesh of ["prop:cottage", "villager:iona", "prop:golden-crop", "prop:offering-stone", "prop:sluice"] as const) expect(farm).toContain(mesh);
        expect(farm.filter((mesh) => mesh === "prop:plot")).toHaveLength(GARDEN_PLOTS.length);
        const spots = FORAGE_SPOTS.filter((spot) => spot.zone === Zone.Farm && !("rainOnly" in spot)).length;
        expect(farm.filter((mesh) => mesh.startsWith("prop:forage"))).toHaveLength(spots);
        expect(farm.filter((mesh) => mesh.startsWith("creature:"))).toHaveLength(activeWildSpawns(Zone.Farm, "clear", "day").length);
    });

    test("the farm shows the chapter's story marks on the 2D view's conditions", () => {
        const at = (stage: number, channel = 0, form = 0) => meshes(Zone.Farm, view({ story: { stage, channel, form, experience: 0, proposal: channel } }));
        const marks = ["prop:tracks", "prop:offering-stone-fed", "prop:fed-bed", "prop:fed-channel", "prop:delivery-sign", "prop:crossing-bank", "prop:crossing-stones", "prop:watered-bed"];
        const shown = (stage: number, channel = 0, form = 0) => at(stage, channel, form).filter((mesh) => marks.includes(mesh)).toSorted();
        expect(shown(Stage.Arrival)).toEqual([]);
        expect(shown(Stage.Tracks)).toEqual(["prop:tracks"]);
        expect(shown(Stage.Waiting)).toEqual(["prop:offering-stone-fed"]);
        expect(at(Stage.Waiting)).not.toContain("prop:offering-stone");
        // The farm channel runs over two beds; the clearing channel crosses two dry tiles and ends in the creek.
        expect(shown(Stage.Morning, Channel.Farm)).toEqual(["prop:delivery-sign", "prop:fed-bed", "prop:fed-bed"]);
        expect(shown(Stage.Morning, Channel.Clearing)).toEqual(["prop:fed-channel", "prop:fed-channel", "prop:tracks"]);
        expect(shown(Stage.Complete, Channel.Clearing, Form.Reedwake)).toEqual(["prop:crossing-bank", "prop:crossing-stones", "prop:fed-channel", "prop:fed-channel", "prop:tracks"]);
        expect(shown(Stage.Complete, Channel.Farm, Form.Rainmantle)).toEqual(["prop:delivery-sign", "prop:fed-bed", "prop:fed-bed", "prop:watered-bed"]);
        expect(shown(Stage.Complete, Channel.Dry, Form.Rillkin)).toEqual([]);
    });

    test("every landmark has a shape of its own choosing, so a new one is a decision and not a silent cairn", () => {
        expect(landmarkForms.length).toBe(regionLandmarks.length);
    });

    test("state changes add and remove pieces", () => {
        expect(meshes(Zone.Farm, view({ view: "harvested" }))).not.toContain("prop:golden-crop");
        expect(meshes(Zone.Farm, view({ collectedForage: -1 })).some((mesh) => mesh.startsWith("prop:forage"))).toBe(false);
        expect(meshes(Zone.Farm, view({ garden: [gardenValue(1, GardenStage.Planted), gardenValue(1, GardenStage.Ripe), 0, 0, 0] })))
            .toEqual(expect.arrayContaining(["prop:sprout", "prop:crop-1"]));
        expect(meshes(Zone.Farm, view({ town: { bistro: 0, atelier: 0, greenhouse: 1, pavilion: 0 } }))).toContain("prop:town-greenhouse");
        expect(meshes(Zone.Farm, view({ felled: [{ zone: Zone.Farm, index: 0, at: 0 }] }))).toContain("prop:stump");
        const offering = view({ story: { stage: Stage.Offering, channel: 0, form: 0, experience: 0, proposal: 0 } });
        expect(meshes(Zone.Farm, offering)).toContain("creature:rillkin");
        expect(meshes(Zone.Willowbank)).toEqual(expect.arrayContaining(["villager:ellis", "villager:vera", "prop:willow-0-0", `prop:landmark-${regionLandmarks.findIndex(({ zone }) => zone === Zone.Willowbank)}`]));
        expect(meshes(Zone.Willowbank, view({ town: { bistro: 1, atelier: 0, greenhouse: 0, pavilion: 0 } }))).toContain("prop:willow-0-1");
        expect(meshes(Zone.Farm, view({ marker: [2, 3] }))).toContain("prop:marker");
        expect(meshes(Zone.Willowbank, view({ marker: [2, 3] }))).not.toContain("prop:marker");
    });
});

/** Count triangles whose winding faces away from `center`, the side Shallot draws. */
function outwardShare({ vertices, indices }: { vertices: Float32Array; indices: Uint32Array }, center: readonly [number, number, number]) {
    let outward = 0;
    for (let t = 0; t < indices.length; t += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((axis) => vertices[indices[t + k]! * FLOATS_PER_VERTEX + axis]!));
        const u = a!.map((value, axis) => b![axis]! - value), v = a!.map((value, axis) => c![axis]! - value);
        const normal = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
        const out = a!.map((value, axis) => (value + b![axis]! + c![axis]!) / 3 - center[axis]!);
        if (normal[0]! * out[0]! + normal[1]! * out[1]! + normal[2]! * out[2]! > 0) outward++;
    }
    return outward / (indices.length / 3);
}

describe("world3d prop shapes", () => {
    test("a box and a gable roof face outward at any turn", () => {
        for (const yaw of [0, 0.7, 2.4]) {
            for (const ridge of [0, 0.5]) {
                const shape = new ShapeBuilder();
                shape.box([1, 2, 3], [2, 1, 1.5], "#ffffff", yaw, ridge);
                expect(outwardShare(shape.build(), [1, 2, 3])).toBe(1);
            }
        }
    });

    test("every prop builds a closed index list with one color per vertex", () => {
        for (const [name, build] of Object.entries(propShapes)) {
            const { vertices, indices, color } = build!();
            const count = vertices.length / FLOATS_PER_VERTEX;
            expect(indices.length % 3, name).toBe(0);
            expect(Math.max(...indices), name).toBeLessThan(count);
            expect(color?.length, name).toBe(count * 4);
            expect(vertices.every(Number.isFinite), name).toBe(true);
        }
    });
});
