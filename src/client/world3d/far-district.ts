import { Ground } from "../../domain/terrain/ground";
import { districts } from "../../domain/valley-map";
import { biomeOf } from "./biomes";
import { hash01 } from "./detail-kinds";
import { canopyTones } from "./detail-shapes";
import { FOREST_CROWNS, SNOW_CANOPY } from "./detail-trees";
import { ShapeBuilder } from "./shape-builder";
import { LEVEL_RISE, SKIRT_BASE } from "./terrain-mesh";

/** One box and at most one unsubdivided lobe per cell. No trees or scenery jobs. */
const MAX_CELLS = 12;
export const FAR_DISTRICT_BYTES = 128 * 1024;

/** A single local-space silhouette, tinted by the district's meadow and lifted by its terraces. */
export function farDistrict(zone: number) {
    const { size, terrain } = districts[zone]!;
    const biome = biomeOf(zone);
    const meadow = biome.ground?.[Ground.Grass]?.[0] ?? canopyTones[0];
    const shape = new ShapeBuilder();
    shape.box([size / 2, SKIRT_BASE / 2, size / 2], [size, -SKIRT_BASE, size], meadow);
    const cells = Math.min(MAX_CELLS, Math.ceil(size / 3)), step = size / cells;
    for (let j = 0; j < cells; j++) {
        for (let i = 0; i < cells; i++) {
            const roll = (salt: number) => hash01(zone, i, j, salt);
            const x = (i + 0.25 + 0.5 * roll(1)) * step, z = (j + 0.25 + 0.5 * roll(2)) * step;
            const tx = Math.floor(x), tz = Math.floor(z);
            if (terrain.is(tx, tz, "water")) continue;
            const height = 1.1 + roll(3) * 1.6 + terrain.level(tx, tz) * LEVEL_RISE;
            const width = step * (0.37 + roll(4) * 0.35);
            const tint = biome.frosted ? SNOW_CANOPY : Math.floor(roll(5) * FOREST_CROWNS);
            shape.lobe([x, 0, z], [width, height, width], i + j * cells, 0.25, 0, canopyTones[tint]);
        }
    }
    return shape.build(0.52);
}
