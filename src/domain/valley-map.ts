import { Ferry, ferryCrossings } from "./ferry-quest";
import {
    FARM_GATE, FARM_SIZE, isMistwoodWalkable, isReachWalkable, isTrailWalkable, isWalkable,
    MISTWOOD_ENTRY, MISTWOOD_SIZE, REACH_ENTRY, REACH_EXIT, REACH_SIZE, SPAWN_TILES,
    regionLandmarks, styleShops, TRAIL_CROSSING, TRAIL_GATE, TRAIL_SIZE, WILLOW_EXIT, Zone, type Tile,
} from "./map";
import { Market } from "./valley-events";
import { CROSSING, Form, IONA, OFFERING_STONE, SLUICE, Stage, type StoryState } from "./story";
import { marketSquare, nightKeepers } from "./willowbank";

export type ValleyPosition = { zone: number; x: number; z: number };
export type ValleyAccess = { reed: boolean; ridge: boolean; ferryCreek: boolean; ferryRidge: boolean };

export function valleyAccess(story: StoryState, market = 0, ferry = 0): ValleyAccess {
    return { reed: story.stage === Stage.Complete && story.form === Form.Reedwake, ridge: market === Market.Open,
        ferryCreek: ferry === Ferry.Creek, ferryRidge: ferry === Ferry.Ridge };
}

export const districts = [
    { name: "Home Farm", size: FARM_SIZE, origin: [0, 0], arrival: SPAWN_TILES[0] },
    { name: "Willowbank", size: TRAIL_SIZE, origin: [FARM_GATE[0] - TRAIL_GATE[0], FARM_SIZE], arrival: TRAIL_GATE },
    { name: "Lantern Reach", size: REACH_SIZE,
        origin: [FARM_GATE[0] - TRAIL_GATE[0] + WILLOW_EXIT[0] - REACH_ENTRY[0], FARM_SIZE + TRAIL_SIZE],
        arrival: REACH_ENTRY },
    { name: "Mistwood", size: MISTWOOD_SIZE,
        origin: [FARM_GATE[0] - TRAIL_GATE[0] + WILLOW_EXIT[0] - REACH_ENTRY[0] + REACH_EXIT[0] - MISTWOOD_ENTRY[0],
            FARM_SIZE + TRAIL_SIZE + REACH_SIZE], arrival: MISTWOOD_ENTRY },
] as const;

function site(zone: number, [x, z]: Tile): ValleyPosition {
    return { zone, x, z };
}

export const ridgeFarm = [12, 9] as const;
export const ridgeMistwood = [14, 12] as const;
export { marketSquare };

const links = [
    [site(Zone.Farm, FARM_GATE), site(Zone.Willowbank, TRAIL_GATE), [0, 1], [0, -1]],
    [site(Zone.Willowbank, WILLOW_EXIT), site(Zone.LanternReach, REACH_ENTRY), [0, 1], [0, -1]],
    [site(Zone.LanternReach, REACH_EXIT), site(Zone.Mistwood, MISTWOOD_ENTRY), [0, 1], [0, -1]],
    [site(Zone.Farm, CROSSING), site(Zone.Willowbank, TRAIL_CROSSING), [1, 0], [1, 0], "reed"],
    [site(Zone.Farm, ridgeFarm), site(Zone.Mistwood, ridgeMistwood), [1, 0], [1, 0], "ridge"],
    [site(Zone.LanternReach, ferryCrossings.creek.from), site(Zone.Mistwood, ferryCrossings.creek.to), [0, 1], [-1, 0], "ferryCreek"],
    [site(Zone.Willowbank, ferryCrossings.ridge.from), site(Zone.Mistwood, ferryCrossings.ridge.to), [-1, 0], [1, 0], "ferryRidge"],
] as const;

export function sameTile(a: ValleyPosition, b: ValleyPosition) {
    return a.zone === b.zone && a.x === b.x && a.z === b.z;
}

/** Which unlocked crossings a player's current position is approaching, nearest first. */
export function nearbyCrossingDistricts(from: ValleyPosition, access: ValleyAccess, reach: number) {
    const nearby: { district: number; distance: number }[] = [];
    for (const [a, b, , , gate] of links) {
        if (gate && !access[gate]) continue;
        const local = a.zone === from.zone ? a : b.zone === from.zone ? b : undefined;
        if (!local) continue;
        const distance = Math.abs(from.x - local.x) + Math.abs(from.z - local.z);
        if (distance <= reach) nearby.push({ district: local === a ? b.zone : a.zone, distance });
    }
    return nearby.sort((a, b) => a.distance - b.distance).map(({ district }) => district);
}

function walkable({ zone, x, z }: ValleyPosition, access: ValleyAccess) {
    if (zone === Zone.Farm) {
        if (access.reed && x === CROSSING[0] && z === CROSSING[1]) return true;
        return isWalkable(x, z) && ![IONA, OFFERING_STONE, SLUICE].some(([tx, tz]) => x === tx && z === tz);
    }
    return [isWalkable, isTrailWalkable, isReachWalkable, isMistwoodWalkable][zone]?.(x, z) ?? false;
}

export function valleyStep(from: ValleyPosition, dx: number, dz: number, access: ValleyAccess): ValleyPosition | undefined {
    for (const [a, b, forward, reverse, gate] of links) {
        if (gate && !access[gate]) continue;
        if (sameTile(from, a) && dx === forward[0] && dz === forward[1]) return b;
        if (sameTile(from, b) && dx === reverse[0] && dz === reverse[1]) return a;
    }
    const next = { zone: from.zone, x: from.x + dx, z: from.z + dz };
    return walkable(next, access) ? next : undefined;
}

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

export function routeTo(from: ValleyPosition, to: ValleyPosition, access: ValleyAccess): Tile[] | undefined {
    if (!walkable(to, access)) return;
    const key = ({ zone, x, z }: ValleyPosition) => `${zone}:${x}:${z}`;
    const queue = [{ position: from, previous: -1, step: [0, 0] as Tile }];
    const visited = new Set([key(from)]);
    for (let index = 0; index < queue.length; index++) {
        const { position } = queue[index]!;
        if (sameTile(position, to)) {
            const steps: Tile[] = [];
            for (let node = queue[index]!; node.previous >= 0; node = queue[node.previous]!) {
                steps.push(node.step);
            }
            return steps.reverse();
        }
        for (const step of [[0, 1], [1, 0], [0, -1], [-1, 0]] as const) {
            const next = valleyStep(position, step[0], step[1], access);
            if (!next || visited.has(key(next))) continue;
            visited.add(key(next));
            queue.push({ position: next, previous: index, step });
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
