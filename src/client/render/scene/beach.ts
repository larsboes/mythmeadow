import type { RasterContext } from "../sprite-pixels";
import { Ground } from "../../../domain/terrain/ground";
import type { DistrictTheme } from "./district-themes";
import { farmArtRandom } from "./farm-scatter";
import { clipToTileSpace } from "./ground-brush";
import { ellipse, type Projector } from "./projection";

const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
const fallbackSand = ["#e6d6aa", "#d8c491", "#b9a67a"] as const;

/** Paint sand over the meadow in tile space: dry sand inland, damp sand at the waterline. */
export function paintSand(ctx: RasterContext, state: Projector, theme: DistrictTheme) {
    const { terrain, size } = theme.region;
    const isSand = (x: number, z: number) => terrain.kind(x, z) === Ground.Sand;
    const tiles: [number, number][] = [];
    for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) if (isSand(x, z)) tiles.push([x, z]);
    if (!tiles.length) return;
    const [dry, mid, wet] = theme.sand ?? fallbackSand;
    const random = farmArtRandom(theme.seed ^ 0x5a2d);
    ctx.save();
    clipToTileSpace(ctx, state, size);
    ctx.beginPath();
    for (const [x, z] of tiles) ctx.rect(x - .03, z - .03, 1.06, 1.06);
    ctx.fillStyle = mid;
    ctx.fill();
    for (const [x, z] of tiles) {
        for (const [dx, dz] of sides) {
            const kind = terrain.kind(x + dx, z + dz);
            // Grass creeps onto the sand; the shore darkens where waves reach.
            const color = kind === Ground.Water ? wet : kind === Ground.Grass ? theme.grass[1] : undefined;
            if (!color) continue;
            const [x0, z0] = [x + (dx > 0 ? 1 : 0), z + (dz > 0 ? 1 : 0)];
            const gradient = ctx.createLinearGradient(x0, z0, x0 - dx * .55 + (dz ? 0 : 0), z0 - dz * .55);
            gradient.addColorStop(0, color + (kind === Ground.Water ? "e0" : "b0"));
            gradient.addColorStop(1, color + "00");
            ctx.fillStyle = gradient;
            ctx.fillRect(dx ? Math.min(x0, x0 - dx * .55) : x, dz ? Math.min(z0, z0 - dz * .55) : z, dx ? .55 : 1, dz ? .55 : 1);
        }
        for (let i = 0; i < 6; i++) {
            ellipse(ctx, x + random(), z + random(), .015 + random() * .03, .015 + random() * .02, i % 2 ? dry : wet + "aa");
        }
        if (random() < .35) {
            // Wind ripples run along the beach.
            ctx.beginPath();
            const rz = z + .2 + random() * .6;
            ctx.moveTo(x + .1, rz);
            ctx.quadraticCurveTo(x + .5, rz - .12, x + .9, rz + .02);
            ctx.strokeStyle = dry + "cc";
            ctx.lineWidth = .035;
            ctx.stroke();
        }
    }
    ctx.restore();
}
