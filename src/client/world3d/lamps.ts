import { PointLight, Transform, type World } from "@dylanebert/shallot";
import type { ValleyTime } from "../../domain/valley-events";
import type { LivePiece } from "./live";

/** Lights in the pool. Only the houses nearest the player are lit, so the cost does not grow with the valley. */
export const LAMP_COUNT = 6;
/** Warm lantern light: its color, its flux in lumens for each valley time, and its reach in tiles. */
const LAMP_COLOR = 0xffc37a, LAMP_RANGE = 7;
const lampFlux: Readonly<Record<ValleyTime, number>> = { day: 0, golden: 0, dusk: 90_000, starlight: 140_000 };
/** The lantern hangs beside the door: this far in front of the house center and this high, in house units. */
const LAMP_FRONT = 0.95, LAMP_HEIGHT = 0.85;

/** Props that carry a door lantern, by the start of their mesh name. */
const lamped = ["prop:cottage", "prop:willow-", "prop:town-"] as const;
export const carriesLamp = (piece: LivePiece) => lamped.some((start) => piece.mesh.startsWith(start));

type Spot = { readonly piece: LivePiece; readonly y: number };

/**
 * A pool of point lights that sit at the door lanterns of the houses nearest to the player after dark.
 * An unlit lamp has no `PointLight`: with no light in the world, Shallot skips its light culling passes.
 */
export function createLamps(world: World) {
    const transforms = world.storage(Transform), lights = world.storage(PointLight);
    const pool = Array.from({ length: LAMP_COUNT }, () => {
        const eid = world.create();
        world.add(eid, Transform);
        return eid;
    });

    /** Move the pool to the `spots` nearest (x, z) and set its brightness for `time`. */
    function sync(spots: readonly Spot[], x: number, z: number, time: ValleyTime) {
        const flux = lampFlux[time];
        const near = flux > 0 ? [...spots].sort((a, b) => Math.hypot(a.piece.x - x, a.piece.z - z) - Math.hypot(b.piece.x - x, b.piece.z - z)) : [];
        for (const [i, eid] of pool.entries()) {
            const spot = near[i];
            const lit = world.has(eid, PointLight);
            if (!spot) {
                if (lit) world.remove(eid, PointLight);
                continue;
            }
            if (!lit) world.add(eid, PointLight, { color: LAMP_COLOR, intensity: flux, range: LAMP_RANGE });
            else if (lights.intensity.get(eid) !== flux) lights.intensity.set(eid, flux);
            const { piece, y } = spot, front = LAMP_FRONT * piece.scale;
            transforms.translation.set(eid, piece.x + Math.sin(piece.yaw) * front, y + LAMP_HEIGHT * piece.scale, piece.z + Math.cos(piece.yaw) * front);
        }
    }

    return { sync };
}
