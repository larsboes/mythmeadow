import { districts, neighborTile } from "../../../domain/valley-map";
import { districtTrackMid } from "./district-themes";
import { farmArtRandom } from "./farm-scatter";
import { mixHex } from "./landscape-verge";
import { LEVEL_HEIGHT, projectTile, shape, type SceneState } from "./projection";
import type { Rock } from "./terrace-art";
import { stairsAscent } from "./terrace-geometry";

const steps = 4;

/** Flagstones laid into the two trail ends, with shallow treads and narrow retaining edges. */
export function paintStairs(ctx: CanvasRenderingContext2D, state: SceneState, x: number, z: number, rock: Rock) {
    const ascent = stairsAscent(state.zone, x, z);
    if (!ascent) return;
    const [dx, dz] = ascent;
    const base = districts[state.zone]!.terrain.level(x, z) * LEVEL_HEIGHT;
    const high = base + LEVEL_HEIGHT;
    const at = (along: number, across: number, height: number) => projectTile(state,
        x + (dx ? dx > 0 ? along : 1 - along : across),
        z + (dz ? dz > 0 ? along : 1 - along : across), height);
    const cap = (from: number, to: number, left: number, right: number, hFrom: number, hTo: number, color: string) =>
        shape(ctx, [at(from, left, hFrom), at(to, left, hTo), at(to, right, hTo), at(from, right, hFrom)], color);
    const region = districts[state.zone]!;
    const random = farmArtRandom(0x57a1 + x * 73 + z * 197 + state.zone * 911);
    const trail = districtTrackMid(state.zone);
    const stone = mixHex(rock.lit, "#d1c7ad", .47);
    const riser = mixHex(rock.shade, stone, .30);

    // Follow the road into the step where an adjoining trail meets that level (including side entries at the foot).
    const hasTrailAt = (ox: number, oz: number, level: number) => {
        const tile = neighborTile({ zone: state.zone, x, z }, ox, oz);
        const approach = tile && districts[tile.zone]!;
        return Boolean(tile && approach && approach.isPath(tile.x, tile.z) && approach.terrain.level(tile.x, tile.z) === level);
    };
    for (const upper of [false, true]) {
        const sign = upper ? 1 : -1;
        const level = region.terrain.level(x, z) + Number(upper);
        const straight = hasTrailAt(dx * sign, dz * sign, level);
        const side = !upper && !straight && (hasTrailAt(-dz, dx, level) || hasTrailAt(dz, -dx, level));
        if (!straight && !side) continue;
        const start = Number(upper), far = start + sign * (straight ? .30 : .14), height = upper ? high : base;
        shape(ctx, [at(start, .10, height), at(far, .20, height), at(far, .80, height), at(start, .90, height)], trail);
        cap(start, start + sign * .08, .14, .86, height, height, mixHex(stone, trail));
    }

    const paintCurb = (left: number) => cap(0, 1, left, left + .075, base + 1.2, high + 1.2, mixHex(stone, rock.shade, .35));
    paintCurb(.065);
    for (let i = 0; i < steps; i++) {
        // The higher stones are behind the lower ones when the trail climbs away from camera.
        const step = dx + dz > 0 ? i : steps - i - 1;
        const from = step / steps, to = (step + 1) / steps;
        const top = base + (step + 1) / steps * LEVEL_HEIGHT;
        const bottom = base + step / steps * LEVEL_HEIGHT;
        shape(ctx, [at(from, .13, bottom), at(from, .87, bottom), at(from, .87, top), at(from, .13, top)], riser);
        shape(ctx, [at(from, .87, bottom), at(to, .87, bottom), at(to, .87, top), at(from, .87, top)], rock.shade);
        cap(from, to, .13, .87, top, top, mixHex(stone, trail, .08 + random() * .22));
        cap(from, from + .035, .16, .84, top, top, "#e8ddc38c");
        const seam = .38 + random() * .23;
        cap(from + .03, to - .015, seam, seam + .018, top, top, rock.seam + "66");
    }
    paintCurb(.86);
}
