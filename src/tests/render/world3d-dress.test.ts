import { describe, expect, test } from "bun:test";
import { COTTAGE, CROP_TILE, GARDEN_PLOTS, Zone } from "../../domain/map";
import { Ground } from "../../domain/terrain/ground";
import { districts } from "../../domain/valley-map";
import { isWillowParcel, willowParcels } from "../../domain/willowbank";
import { DetailKind, districtDetail } from "../../client/world3d/detail";
import { districtSampler } from "../../client/world3d/district-meshes";
import { gardenBeds, laneStyle, trailWear } from "../../client/world3d/district-dress";
import { propTiles } from "../../client/world3d/live";

/** District detail as the scene places it: grass stays off the tiles where props stand. */
function sceneDetail(zone: number) {
    const region = districts[zone]!, [ox, oz] = region.origin, props = propTiles(zone);
    return districtDetail(region, districtSampler, (x, z) => props.has(`${ox + x},${oz + z}`));
}

/** District tiles under a building or the golden crop, from the layout constants. */
const built: Readonly<Partial<Record<number, (x: number, z: number) => boolean>>> = {
    [Zone.Farm]: (x, z) => (x === CROP_TILE[0] && z === CROP_TILE[1]) ||
        (x + 1 > COTTAGE.x && x < COTTAGE.x + COTTAGE.width && z + 1 > COTTAGE.z && z < COTTAGE.z + COTTAGE.depth),
    [Zone.Willowbank]: isWillowParcel,
};

/** The pieces the dress rules lay: bed edging, lane borders and the grass down a country lane. */
const dressKinds: ReadonlySet<DetailKind> = new Set([DetailKind.Cobble, DetailKind.Flower, DetailKind.Bush, DetailKind.Tuft]);

/** Ground clutter a walker would wade through. Tree tops stand above head height and are not clutter. */
const clutter: ReadonlySet<DetailKind> = new Set([
    DetailKind.TreeTrunk, DetailKind.Bush, DetailKind.Boulder, DetailKind.Log, DetailKind.Stump, DetailKind.Fern,
    DetailKind.Ledge, DetailKind.Reed, DetailKind.TallGrass, DetailKind.Shrub,
]);

const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

describe("district dress on the larger layouts", () => {
    test("Home Farm's trails start at the cottage door and reach a path and the garden", () => {
        const region = districts[Zone.Farm]!, [ox, oz] = region.origin;
        // Just outside the middle of the cottage's south wall, where its door is.
        expect(trailWear(ox + COTTAGE.x + COTTAGE.width / 2, oz + COTTAGE.z + COTTAGE.depth + 0.1)).toBeGreaterThan(0.9);
        // A trail wears a tile when its line crosses the tile anywhere, sampled on a fine grid.
        const worn = (x: number, z: number) => Array.from({ length: 81 }, (_, i) => trailWear(ox + x + (i % 9) / 8, oz + z + Math.floor(i / 9) / 8)).some((wear) => wear > 0.9);
        const paths: [number, number][] = [];
        for (let z = 0; z < region.size; z++) for (let x = 0; x < region.size; x++) if (region.terrain.kind(x, z) === Ground.Path) paths.push([x, z]);
        expect(paths.some(([x, z]) => worn(x, z))).toBe(true);
        // Every bed is a trail's end or joins one across neighboring beds, so the trail reaches the whole garden.
        const beds = gardenBeds(Zone.Farm);
        expect(beds).toEqual(GARDEN_PLOTS);
        const reached = beds.filter(([x, z]) => worn(x, z));
        expect(reached.length).toBeGreaterThan(0);
        for (let i = 0; i < reached.length; i++) {
            const [x, z] = reached[i]!;
            for (const [dx, dz] of sides) {
                const next = beds.find(([bx, bz]) => bx === x + dx && bz === z + dz);
                if (next && !reached.includes(next)) reached.push(next);
            }
        }
        expect(reached.length).toBe(beds.length);
    });

    test("Willowbank's lanes start at both doors and every lane tile takes a style", () => {
        const region = districts[Zone.Willowbank]!, [ox, oz] = region.origin;
        for (const door of [willowParcels.tailor.door, willowParcels.cottage.door]) {
            const lane = sides.map(([dx, dz]) => [door[0] + dx, door[1] + dz] as const)
                .filter(([x, z]) => region.terrain.kind(x, z) === Ground.Path);
            expect(lane.length).toBeGreaterThan(0);
            for (const [x, z] of lane) expect(laneStyle(Zone.Willowbank, ox + x, oz + z)).toBeDefined();
        }
        const styles = new Set<string | undefined>();
        for (let z = 0; z < region.size; z++) for (let x = 0; x < region.size; x++) {
            if (region.terrain.kind(x, z) === Ground.Path) styles.add(laneStyle(Zone.Willowbank, ox + x, oz + z));
        }
        expect(styles).toEqual(new Set(["town", "country"]));
    });

    for (const zone of [Zone.Farm, Zone.Willowbank]) {
        const region = districts[zone]!, [ox, oz] = region.origin;
        test(`no dress piece or worn trail in ${region.name} lies on water or under a building`, () => {
            const blocked = (x: number, z: number) => region.isWater(x, z) || built[zone]!(x, z);
            const wrong = sceneDetail(zone).filter((piece) => dressKinds.has(piece.kind) &&
                blocked(Math.floor(piece.x) - ox, Math.floor(piece.z) - oz));
            expect(wrong.map(({ kind, x, z }) => `kind ${kind} at ${(x - ox).toFixed(2)},${(z - oz).toFixed(2)}`)).toEqual([]);
            for (let z = 0; z < region.size; z++) for (let x = 0; x < region.size; x++) {
                if (region.isWater(x, z)) expect(trailWear(ox + x + 0.5, oz + z + 0.5), `${x},${z}`).toBe(0);
            }
        });
    }
});

describe("scenery keeps walked ground clear", () => {
    test("no boulder, scree, plant or trunk stands on stair treads, paths or arrival tiles", () => {
        const wrong: string[] = [];
        for (const [zone, region] of districts.entries()) {
            const [ox, oz] = region.origin;
            const kept = (x: number, z: number) => {
                const kind = region.terrain.kind(x, z);
                return kind === Ground.Stairs || kind === Ground.Path || (x === region.arrival[0] && z === region.arrival[1]);
            };
            for (const piece of sceneDetail(zone)) {
                const x = Math.floor(piece.x) - ox, z = Math.floor(piece.z) - oz;
                if (clutter.has(piece.kind) && region.terrain.inside(x, z) && kept(x, z)) wrong.push(`${region.name}: kind ${piece.kind} on ${x},${z}`);
            }
        }
        expect(wrong).toEqual([]);
    });
});
