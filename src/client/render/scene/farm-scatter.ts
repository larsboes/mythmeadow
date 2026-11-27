import { COTTAGE, GARDEN_PLOTS, homeFarm, type Tile } from "../../../domain/map";

const { isPath, isWalkable } = homeFarm;
/** Farm water for art includes the creek under the bridge. */
const isWater = (x: number, z: number) => homeFarm.terrain.is(x, z, "water");
import { Channel, FARM_CHANNEL, IONA, OFFERING_STONE, REED_BANK, SLUICE, Stage, TRACKS, type StoryState } from "../../../domain/story";

const farmSeed = 0xfab1e;
const directions = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;
const workingTiles: readonly Tile[] = [...GARDEN_PLOTS, IONA, OFFERING_STONE, SLUICE, TRACKS];
// The chapter owns these two water routes. The scatter only dresses their visible edges.
const channels = {
    [Channel.Clearing]: [REED_BANK, [7, 5], [7, 6]],
    [Channel.Farm]: [FARM_CHANNEL, [5, 5]],
} as const satisfies Record<number, readonly Tile[]>;

/** A decorative prop in farm coordinates, independent of projection and collision. */
export type FarmDetail = {
    kind: "stone" | "grass" | "reed" | "flower" | "wet-stone" | "shoot";
    position: Tile;
    size: number;
    variant: boolean;
};

type FedBank = { tile: Tile; alongX: boolean; details: readonly FarmDetail[] };

/** Returns repeatable samples for painting static farm art. */
export function farmArtRandom(seed: number) {
    return () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 0x100000000;
    };
}

// Coordinate-based samples keep existing placements stable when another tile is edited.
function sample(seed: number, x: number, z: number, salt: number) {
    let bits = seed ^ Math.imul(x, 0x85ebca6b) ^ Math.imul(z, 0xc2b2ae35) ^ Math.imul(salt, 0x9e3779b1);
    bits = Math.imul(bits ^ (bits >>> 16), 0x7feb352d);
    bits = Math.imul(bits ^ (bits >>> 15), 0x846ca68b);
    return ((bits ^ (bits >>> 16)) >>> 0) / 0x100000000;
}

function edgePosition([x, z]: Tile, [dx, dz]: Tile, inset: number, offset: number): Tile {
    const out = .5 - inset;
    return [x + .5 + dx * out + dz * offset, z + .5 + dz * out + dx * offset];
}

function workingTile(x: number, z: number) {
    return workingTiles.some(([tx, tz]) => tx === x && tz === z);
}

function pathTurns(x: number, z: number) {
    return (isPath(x - 1, z) || isPath(x + 1, z)) && (isPath(x, z - 1) || isPath(x, z + 1));
}

/** Scatters small details along the opening farm's existing paths, banks, and cottage walls. */
export function scatterFarmEdges(seed = farmSeed): FarmDetail[] {
    const details: FarmDetail[] = [];
    for (let z = Math.floor(COTTAGE.z); z <= SLUICE[1] + 3; z++) {
        for (let x = Math.floor(COTTAGE.x) - 1; x <= SLUICE[0] + 2; x++) {
            if (!isWalkable(x, z) || workingTile(x, z)) continue;
            const path = isPath(x, z);
            const stoneChance = pathTurns(x, z) ? .84 : .42;
            // Let several neighboring tiles share a sheltered patch instead of rolling a uniform border.
            const sheltered = Math.sin(x * .84 + z * .7) + Math.cos(z * .93 - x * .42) > .36;
            for (const [edge, direction] of directions.entries()) {
                const [dx, dz] = direction;
                const nx = x + dx, nz = z + dz;
                const choice = sample(seed, x, z, edge);
                const offset = sample(seed, x, z, 4 + edge) * .66 - .33;
                const variety = sample(seed, x, z, 8 + edge);
                if (!path && isWater(nx, nz) && choice < (sheltered ? .94 : .51)) {
                    details.push({ kind: "reed", position: edgePosition([x, z], direction, .12, offset),
                        size: (sheltered ? 17 : 11) + variety * 9, variant: sheltered || variety > .73 });
                } else if (path && !isPath(nx, nz) && isWalkable(nx, nz) && choice < stoneChance) {
                    details.push({ kind: "stone", position: edgePosition([x, z], direction, .15, offset),
                        size: .65 + variety * .42, variant: variety > .5 });
                } else if (!path && isPath(nx, nz) && choice < (sheltered ? .72 : .29)) {
                    details.push({ kind: "grass", position: edgePosition([x, z], direction, .14, offset),
                        size: (sheltered ? 10 : 7) + variety * 5, variant: sheltered || variety > .69 });
                }
            }
        }
    }

    // Face the path and leave the cottage entrance clear.
    const { x, z, width, depth } = COTTAGE;
    const walls = [
        { start: [x, z + depth] as Tile, tangent: [1, 0] as Tile, length: .52 },
        { start: [x + 1.14, z + depth] as Tile, tangent: [1, 0] as Tile, length: width - 1.14 },
        { start: [x + width, z + .28] as Tile, tangent: [0, 1] as Tile, length: depth - .36 },
    ];
    for (const [wall, { start, tangent, length }] of walls.entries()) {
        const count = Math.max(1, Math.floor(length / .35));
        for (let i = 0; i < count; i++) {
            const along = (i + .25 + sample(seed, wall, i, 12) * .5) * length / count;
            const size = 8 + sample(seed, wall, i, 13) * 5;
            details.push({ kind: "flower", size, variant: sample(seed, wall, i, 14) < .5,
                position: [start[0] + tangent[0] * along + tangent[1] * .12,
                    start[1] + tangent[1] * along + tangent[0] * .12] });
        }
    }
    // Frame the bend from the cottage toward the sluice while keeping the gate sightline open.
    details.push(
        { kind: "reed", position: [7.82, 4.18], size: 17, variant: true },
        { kind: "grass", position: [5.88, 3.86], size: 11, variant: true },
        { kind: "grass", position: [5.84, 3.22], size: 9, variant: false },
    );
    return details;
}

function scatterChannel(route: readonly Tile[], alongX: boolean): readonly FedBank[] {
    const banks = alongX ? [directions[2], directions[3]] : [directions[0], directions[1]];
    return route.map((tile) => {
        const [x, z] = tile;
        const details: FarmDetail[] = [];
        for (const [side, direction] of banks.entries()) {
            if (isWater(x + direction[0], z + direction[1])) continue;
            const offset = sample(farmSeed, x, z, 20 + side) * .3 - .15;
            const size = sample(farmSeed, x, z, 22 + side);
            details.push({ kind: "wet-stone", position: edgePosition(tile, direction, .27, offset - .12),
                size: .72 + size * .4, variant: size > .5 });
            details.push({ kind: "shoot", position: edgePosition(tile, direction, .23, offset + .12),
                size: 8 + size * 6, variant: size > .5 });
        }
        return { tile, alongX, details };
    });
}

const clearingBanks = scatterChannel(channels[Channel.Clearing], false);
const farmBanks = scatterChannel(channels[Channel.Farm], true);

/** Returns the generated banks for the channel that received water overnight. */
export function farmFedBanks(story: Pick<StoryState, "stage" | "channel"> | undefined): readonly FedBank[] {
    if (!story || story.stage < Stage.Morning) return [];
    if (story.channel === Channel.Clearing) return clearingBanks;
    if (story.channel === Channel.Farm) return farmBanks;
    return [];
}
