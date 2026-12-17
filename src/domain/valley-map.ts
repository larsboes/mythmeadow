import { emptyRoster, hasSpecies, type CreatureRoster } from "./creature-roster";
import { Ferry, ferryCrossings } from "./ferry-quest";
import { dewfinIndex } from "./offshore";
import { type GateKey, Ground } from "./terrain/ground";
import { canClimb } from "./terrain/grid";
import { spanAt, spanStep } from "./terrain/spans";
import { regionLandmarks, regions, styleShops, TRAIL_CROSSING, Zone, type Tile } from "./map";
import { species } from "./species";
import { Market } from "./valley-events";
import { CROSSING, Form, IONA, OFFERING_STONE, SLUICE, Stage, type StoryState } from "./story";
import { marketSquare, nightKeepers } from "./willowbank";

/** A tile in a district. `deck` is 1 while the walker stands on a rope bridge above that tile, as the room replicates it. */
export type ValleyPosition = { zone: number; x: number; z: number; deck?: number };
export type ValleyAccess = {
    reed: boolean; ridge: boolean; ferryCreek: boolean; ferryRidge: boolean;
    briar: boolean; ember: boolean; light: boolean; wake: boolean;
};

const bramblefox = species.findIndex(({ key }) => key === "bramblefox");
const cindernewt = species.findIndex(({ key }) => key === "cindernewt");
const glowmoth = species.findIndex(({ key }) => key === "glowmoth");

/** What a player may cross: story routes from the shared world, biome gates from their own creatures. */
export function valleyAccess(story: StoryState, market = 0, ferry = 0, roster: CreatureRoster = emptyRoster): ValleyAccess {
    return {
        reed: story.stage === Stage.Complete && story.form === Form.Reedwake,
        ridge: market === Market.Open,
        ferryCreek: ferry === Ferry.Creek,
        ferryRidge: ferry === Ferry.Ridge,
        briar: hasSpecies(roster, bramblefox),
        ember: hasSpecies(roster, cindernewt),
        light: hasSpecies(roster, glowmoth),
        wake: hasSpecies(roster, dewfinIndex),
    };
}

/** Districts in zone order. Name, size, origin, and arrival come from the region definitions. */
export const districts = regions;

function site(zone: number, [x, z]: Tile): ValleyPosition {
    return { zone, x, z };
}

export const ridgeFarm = [12, 9] as const;
export const ridgeMistwood = [14, 12] as const;
export { marketSquare };

type Warp = readonly [from: ValleyPosition, to: ValleyPosition, forward: Tile, reverse: Tile, gate: keyof ValleyAccess];

/**
 * Story routes between tiles that are not neighbors. Every other crossing is a seam: stepping off a
 * district edge enters whichever district owns the next world tile. `reverse` must differ from
 * `forward`, or a held key carries the walker back through the route on the next step.
 */
export const warps: readonly Warp[] = [
    [site(Zone.Farm, CROSSING), site(Zone.Willowbank, TRAIL_CROSSING), [1, 0], [-1, 0], "reed"],
    [site(Zone.Farm, ridgeFarm), site(Zone.Mistwood, ridgeMistwood), [1, 0], [-1, 0], "ridge"],
    [site(Zone.LanternReach, ferryCrossings.creek.from), site(Zone.Mistwood, ferryCrossings.creek.to), [0, 1], [-1, 0], "ferryCreek"],
    [site(Zone.Willowbank, ferryCrossings.ridge.from), site(Zone.Mistwood, ferryCrossings.ridge.to), [-1, 0], [1, 0], "ferryRidge"],
];

export function worldTile(zone: number, x: number, z: number): Tile {
    const [ox, oz] = districts[zone]?.origin ?? [0, 0];
    return [x + ox, z + oz];
}

export function districtTile(x: number, z: number): ValleyPosition | undefined {
    const zone = districts.findIndex(({ origin: [ox, oz], size }) =>
        x >= ox && x < ox + size && z >= oz && z < oz + size);
    if (zone < 0) return;
    const [ox, oz] = districts[zone]!.origin;
    return { zone, x: x - ox, z: z - oz };
}

/** The tile one step away, in this district or across a seam; undefined beyond the edge of the world. */
export function neighborTile({ zone, x, z }: ValleyPosition, dx: number, dz: number): ValleyPosition | undefined {
    const nx = x + dx, nz = z + dz;
    if (districts[zone]?.terrain.inside(nx, nz)) return { zone, x: nx, z: nz };
    return districtTile(...worldTile(zone, nx, nz));
}

const terrainAt = ({ zone, x, z }: ValleyPosition) => districts[zone]?.tile(x, z);

const seamTile = (zone: number, x: number, z: number) => {
    const region = districts[zone]!;
    return region.isWalkable(x, z) || Boolean(region.terrain.gate(x, z));
};

/** A local exit and the step that takes it into another district. */
export type DistrictCrossing = { tile: Tile; step: Tile; district: number };

/** Walkable or gated exits, indexed once rather than scanning borders on each step. */
const seamExits = districts.map((region, zone) => {
    const found: DistrictCrossing[] = [];
    for (let i = 0; i < region.size; i++) {
        for (const [x, z, dx, dz] of [[i, 0, 0, -1], [i, region.size - 1, 0, 1], [0, i, -1, 0], [region.size - 1, i, 1, 0]] as const) {
            const from = { zone, x, z };
            const to = neighborTile(from, dx, dz);
            if (!to || to.zone === zone) continue;
            if (!seamTile(zone, x, z) || !seamTile(to.zone, to.x, to.z)) continue;
            if (canClimb(terrainAt(from)!, terrainAt(to)!)) found.push({ tile: [x, z], step: [dx, dz], district: to.zone });
        }
    }
    return found;
});

/** Districts reachable in one step from this one, through a seam or a story route, including itself. */
export function connectedDistricts(zone: number): number[] {
    const set = new Set([zone, ...(seamExits[zone] ?? []).map(({ district }) => district)]);
    for (const [a, b] of warps) {
        if (a.zone === zone) set.add(b.zone);
        else if (b.zone === zone) set.add(a.zone);
    }
    return [...set];
}

/** Districts whose ground lies within `reach` world tiles of the rectangle, for drawing and warming terrain. */
function districtsAround(x0: number, z0: number, x1: number, z1: number, reach: number) {
    return districts.flatMap(({ origin: [ox, oz], size }, zone) => {
        const gapX = Math.max(ox - x1, x0 - (ox + size), 0);
        const gapZ = Math.max(oz - z1, z0 - (oz + size), 0);
        return gapX <= reach && gapZ <= reach ? [{ zone, distance: Math.max(gapX, gapZ) }] : [];
    });
}

/** This district and every district close enough to share the camera with it. */
export function surroundingDistricts(zone: number, reach = 6): number[] {
    const { origin: [ox, oz], size } = districts[zone]!;
    return districtsAround(ox, oz, ox + size, oz + size, reach).map((near) => near.zone);
}

/** Reachable seam and unlocked warp exits near the avatar, nearest first in local tile space. */
export function nearbyCrossingDistricts(from: ValleyPosition, access: ValleyAccess, reach: number): DistrictCrossing[] {
    const distance = ([x, z]: Tile) => Math.abs(from.x - x) + Math.abs(from.z - z);
    const nearby = (seamExits[from.zone] ?? []).filter(({ tile, step, district }) => {
        if (distance(tile) > reach) return false;
        const exit = { zone: from.zone, x: tile[0], z: tile[1] };
        return walkable(exit, access) && valleyStep(exit, ...step, access)?.zone === district;
    });
    for (const [a, b, forward, reverse, gate] of warps) {
        if (!access[gate]) continue;
        if (a.zone === from.zone) nearby.push({ tile: [a.x, a.z], step: forward, district: b.zone });
        if (b.zone === from.zone) nearby.push({ tile: [b.x, b.z], step: reverse, district: a.zone });
    }
    return nearby.filter(({ tile }) => distance(tile) <= reach).sort((a, b) => distance(a.tile) - distance(b.tile));
}

export function sameTile(a: ValleyPosition, b: ValleyPosition) {
    return a.zone === b.zone && a.x === b.x && a.z === b.z && Boolean(a.deck) === Boolean(b.deck);
}

/** True when this position can be stood on: a bridge deck, or walkable ground. */
function standable(position: ValleyPosition, access: ValleyAccess) {
    return position.deck ? Boolean(spanAt(districts[position.zone]?.spans ?? [], position.x, position.z)) : walkable(position, access);
}

const farmProps: readonly Tile[] = [IONA, OFFERING_STONE, SLUICE];

function walkable({ zone, x, z }: ValleyPosition, access: ValleyAccess) {
    if (zone === Zone.Farm) {
        if (access.reed && x === CROSSING[0] && z === CROSSING[1]) return true;
        if (farmProps.some(([tx, tz]) => x === tx && z === tz)) return false;
    }
    const region = districts[zone];
    if (!region) return false;
    if (region.isWalkable(x, z)) return true;
    const gate = region.terrain.gate(x, z);
    return gate !== undefined && access[gate];
}

/** The gate that blocks this step for a player without its ability, if any. */
export function gateAhead(from: ValleyPosition, dx: number, dz: number, access: ValleyAccess): GateKey | undefined {
    const next = neighborTile(from, dx, dz);
    const gate = next && districts[next.zone]?.terrain.gate(next.x, next.z);
    return gate && !access[gate] ? gate : undefined;
}

/** A tile a diagonal step may touch: walkable ground on `level`, no stair and no bridge over or under it. */
function flatGround(position: ValleyPosition | undefined, level: number, access: ValleyAccess): position is ValleyPosition {
    if (!position || !walkable(position, access)) return false;
    const tile = terrainAt(position);
    return tile?.level === level && tile.kind !== Ground.Stairs && !spanAt(districts[position.zone]!.spans, position.x, position.z);
}

/**
 * A diagonal step crosses flat ground only. The start, both tiles beside the move and the target share
 * one level, so a diagonal never cuts the corner of a house, a cliff or water, never climbs and never
 * takes a stair, a bridge deck or a story route.
 */
function diagonalStep(from: ValleyPosition, dx: number, dz: number, access: ValleyAccess): ValleyPosition | undefined {
    const level = terrainAt(from)?.level;
    if (from.deck || level === undefined || !flatGround(from, level, access)) return;
    const target = neighborTile(from, dx, dz);
    const sides = [neighborTile(from, dx, 0), neighborTile(from, 0, dz)];
    return flatGround(target, level, access) && sides.every((side) => flatGround(side, level, access)) ? target : undefined;
}

/** True when a step moves along both axes. */
export const isDiagonal = (dx: number, dz: number) => dx !== 0 && dz !== 0;

/** The distance a step covers in tiles. Step cooldowns and animations scale with it, so a diagonal is not faster. */
export const stepLength = (dx: number, dz: number) => isDiagonal(dx, dz) ? Math.SQRT2 : 1;

/**
 * One grid step: a story route, a neighbor that is walkable and within climbing reach, or a diagonal
 * over flat ground (`diagonalStep`).
 */
export function valleyStep(from: ValleyPosition, dx: number, dz: number, access: ValleyAccess): ValleyPosition | undefined {
    if (isDiagonal(dx, dz)) return diagonalStep(from, dx, dz, access);
    for (const [a, b, forward, reverse, gate] of warps) {
        if (!access[gate]) continue;
        if (sameTile(from, a) && dx === forward[0] && dz === forward[1]) return b;
        if (sameTile(from, b) && dx === reverse[0] && dz === reverse[1]) return a;
    }
    const span = spanStep(districts[from.zone]?.spans ?? [], from, dx, dz);
    if (span === null) return;
    if (span) return span.deck ? { zone: from.zone, x: span.x, z: span.z, deck: 1 } : { zone: from.zone, x: span.x, z: span.z };
    const next = neighborTile(from, dx, dz);
    if (!next || !walkable(next, access)) return;
    const here = terrainAt(from), there = terrainAt(next)!;
    return !here || canClimb(here, there) ? next : undefined;
}

const routeDirections = [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
/** Route costs per step in whole units: a diagonal costs 3 against 2 for a straight step, close to √2. */
const STRAIGHT_COST = 2, DIAGONAL_COST = 3;
const routeKey = ({ zone, x, z, deck }: ValleyPosition) => (zone * 4096 + (z << 6) + x) * 2 + (deck ? 1 : 0);

type RouteNode = { position: ValleyPosition; length: number; via?: { parent: RouteNode; direction: Tile } };

/**
 * Find a shortest route with the same step rules the server uses. Scoring by distance to the goal
 * cut the first Home Farm → Mistwood plan from 5.7 to 0.6 ms in headless Chromium.
 */
export function routeTo(from: ValleyPosition, to: ValleyPosition, access: ValleyAccess): Tile[] | undefined {
    if (!standable(to, access)) return;
    const useDistance = !warps.some((warp) => access[warp[4]]);
    const [goalX, goalZ] = worldTile(to.zone, to.x, to.z);
    // A story shortcut can span many world tiles in one step, so use uniform cost whenever one is open.
    const remaining = ({ zone, x, z }: ValleyPosition) => {
        if (!useDistance) return 0;
        const [ox, oz] = districts[zone]!.origin;
        const across = Math.abs(x + ox - goalX), down = Math.abs(z + oz - goalZ);
        return STRAIGHT_COST * Math.max(across, down) + (DIAGONAL_COST - STRAIGHT_COST) * Math.min(across, down);
    };
    const best = new Uint16Array(districts.length * 4096 * 2);
    const buckets: RouteNode[][] = [];
    let last = remaining(from);
    best[routeKey(from)] = 1; // Store length + 1; zero means unseen.
    buckets[last] = [{ position: from, length: 0 }];
    // Both heuristics are consistent: expanding a node never adds a bucket below the current score.
    for (let score = last; score <= last; score++) {
        const bucket = buckets[score];
        if (!bucket) continue;
        for (const node of bucket) {
            const { position, length } = node;
            if (best[routeKey(position)] !== length + 1) continue;
            if (sameTile(position, to)) {
                const path: Tile[] = [];
                for (let via = node.via; via; via = via.parent.via) path.push(via.direction);
                return path.reverse();
            }
            for (const direction of routeDirections) {
                const [dx, dz] = direction;
                const next = valleyStep(position, dx, dz, access);
                if (!next) continue;
                const key = routeKey(next), cost = length + (isDiagonal(dx, dz) ? DIAGONAL_COST : STRAIGHT_COST);
                if (best[key] && best[key]! <= cost + 1) continue;
                best[key] = cost + 1;
                const priority = cost + remaining(next);
                (buckets[priority] ??= []).push({ position: next, length: cost, via: { parent: node, direction } });
                last = Math.max(last, priority);
            }
        }
    }
}

export function canTravel(zone: number, discoveries: number) {
    return zone === Zone.Farm || regionLandmarks.some((landmark, index) =>
        landmark.zone === zone && Boolean(discoveries & (1 << index)));
}

export function nearMarket({ zone, x, z }: ValleyPosition) {
    return zone === Zone.Willowbank && Math.abs(x - marketSquare[0]) + Math.abs(z - marketSquare[1]) <= 1;
}

export function shopTile(index: number, market: number, phase: number): Tile | undefined {
    if (market === Market.Open && phase >= 2) return nightKeepers[index];
    return styleShops[index]?.tile;
}

export function valleyShopNear(position: ValleyPosition, market: number, phase: number) {
    if (position.zone !== Zone.Willowbank) return -1;
    return styleShops.findIndex((_, index) => {
        const tile = shopTile(index, market, phase);
        return tile && Math.abs(tile[0] - position.x) + Math.abs(tile[1] - position.z) <= 1;
    });
}
