import { Transform } from "@dylanebert/shallot";
import { linearColor } from "./color";
import type { LivePiece } from "./live";
import { type PropName, propShapes } from "./prop-shapes";
import type { SceneKit } from "./scene-kit";
import { ShapeBuilder } from "./shape-builder";
import { FLOATS_PER_VERTEX } from "./terrain-mesh";
import { world3dProfile } from "../scene-performance";

/** Houses that smoke at once, nearest the player first, and the puffs above each chimney. */
export const SMOKING_HOUSES = 4, PUFFS = 3;
/** One puff rises this far over this many milliseconds, drifts this far downwind and grows to this size. */
const RISE = 0.95, PERIOD_MS = 5200, DRIFT = 0.32, PUFF_SIZE = [0.09, 0.24] as const;
const smokeLook = { color: linearColor("#ebe7df"), roughness: 1 };

type Spot = { readonly piece: LivePiece; readonly y: number };
type Point = readonly [number, number, number];

/**
 * The top of a house prop's chimney, in the prop's own units. The chimney cap is the highest part of
 * every house, so the middle of the mesh's top vertices is the flue.
 */
function chimneyTop(name: PropName): Point | undefined {
    const shape = propShapes[name]?.();
    if (!shape) return undefined;
    let top = -Infinity;
    for (let i = 1; i < shape.vertices.length; i += FLOATS_PER_VERTEX) top = Math.max(top, shape.vertices[i]!);
    let x = 0, z = 0, count = 0;
    for (let i = 0; i < shape.vertices.length; i += FLOATS_PER_VERTEX) {
        if (shape.vertices[i + 1]! < top - 0.01) continue;
        x += shape.vertices[i]!;
        z += shape.vertices[i + 2]!;
        count++;
    }
    return [x / count, top, z / count];
}

/** Puffs of chimney smoke over the houses nearest the player. A pool: the cost does not grow with the valley. */
export function createSmoke(kit: SceneKit) {
    const transforms = kit.world.storage(Transform);
    const flues = new Map<string, Point | undefined>();
    const mesh = kit.shape("puff", () => {
        const shape = new ShapeBuilder();
        shape.lobe([0, 0, 0], [0.5, 0.45, 0.5], 3, 0.18, 1);
        return shape.build(0.8);
    });
    // Parked under the valley until a house claims them.
    const puffs = Array.from({ length: SMOKING_HOUSES * PUFFS }, () => kit.spawn(mesh, kit.material("smoke", smokeLook), [0, -500, 0]));
    /** Puffs shrunk to nothing while no house claims them. A parked puff needs no write. */
    const parked = puffs.map(() => false);

    function flueOf(piece: LivePiece) {
        if (!flues.has(piece.mesh)) flues.set(piece.mesh, chimneyTop(piece.mesh.slice("prop:".length) as PropName));
        return flues.get(piece.mesh);
    }

    /** Move the pool to the `spots` nearest (x, z). `still` holds each puff at one height for reduced motion. */
    function sync(spots: readonly Spot[], x: number, z: number, now: number, still: boolean) {
        const near = [...spots].sort((a, b) => Math.hypot(a.piece.x - x, a.piece.z - z) - Math.hypot(b.piece.x - x, b.piece.z - z));
        for (let house = 0; house < SMOKING_HOUSES; house++) {
            const spot = near[house], flue = spot && flueOf(spot.piece);
            for (let i = 0; i < PUFFS; i++) {
                const slot = house * PUFFS + i, eid = puffs[slot]!;
                if (!spot || !flue) {
                    if (parked[slot]) {
                        if (world3dProfile) world3dProfile.skippedWrites++;
                    } else transforms.scale.set(eid, 0, 0, 0);
                    parked[slot] = true;
                    continue;
                }
                parked[slot] = false;
                const { piece, y } = spot, turn = Math.sin(piece.yaw), face = Math.cos(piece.yaw);
                const age = ((still ? 0 : now / PERIOD_MS) + i / PUFFS + piece.phase) % 1;
                // A puff grows as it rises and thins out over the last fifth of its way.
                const size = (PUFF_SIZE[0] + (PUFF_SIZE[1] - PUFF_SIZE[0]) * age) * Math.min(1, (1 - age) / 0.2);
                transforms.translation.set(eid,
                    piece.x + (flue[0] * face + flue[2] * turn) * piece.scale + age * age * DRIFT,
                    y + flue[1] * piece.scale + age * RISE,
                    piece.z + (flue[2] * face - flue[0] * turn) * piece.scale);
                transforms.scale.set(eid, size, size, size);
            }
        }
    }

    return { sync };
}
