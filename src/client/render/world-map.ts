import { buildDistrictMasks, cardinalMask, hasBit } from "../../domain/terrain/bitmask";
import { Ground } from "../../domain/terrain/ground";
import { districts, neighborTile } from "../../domain/valley-map";
import { groundPalette } from "./ground-palette";
import { drawingCanvas } from "./canvas";

let worldCanvasCache: HTMLCanvasElement | undefined;

/**
 * Renders a crisp, unified top-down World Map canvas across all districts (8px per tile),
 * with cloud-sea backdrop, terrace shading, cliff drops, water, and smooth connected roads.
 */
export function worldMapCanvas(): HTMLCanvasElement {
    if (worldCanvasCache) return worldCanvasCache;
    const scale = 8;
    const minX = Math.min(...districts.map((d) => d.origin[0]));
    const minZ = Math.min(...districts.map((d) => d.origin[1]));
    const maxX = Math.max(...districts.map((d) => d.origin[0] + d.size));
    const maxZ = Math.max(...districts.map((d) => d.origin[1] + d.size));

    const { canvas, context: ctx } = drawingCanvas((maxX - minX) * scale, (maxZ - minZ) * scale);

    // Soft cloud-sea backdrop matching the valley atmosphere
    const sky = ctx.createLinearGradient(0, 0, 0, canvas.height);
    sky.addColorStop(0, "#b9cfca");
    sky.addColorStop(0.5, "#cfdcd3");
    sky.addColorStop(1, "#b4c9bf");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (const district of districts) {
        const { terrain, size, origin: [ox, oz] } = district;
        const baseX = (ox - minX) * scale;
        const baseZ = (oz - minZ) * scale;

        for (let z = 0; z < size; z++) {
            for (let x = 0; x < size; x++) {
                const kind = terrain.kind(x, z)!;
                const level = terrain.level(x, z);
                const px = baseX + x * scale;
                const pz = baseZ + z * scale;

                ctx.fillStyle = groundPalette[kind][0];
                ctx.fillRect(px, pz, scale, scale);

                if (level > 0) {
                    ctx.fillStyle = `rgba(255, 248, 225, ${Math.min(0.36, level * 0.09)})`;
                    ctx.fillRect(px, pz, scale, scale);
                }
                if (terrain.level(x, z + 1) < level) {
                    ctx.fillStyle = "rgba(18, 30, 22, 0.38)";
                    ctx.fillRect(px, pz + scale - 2, scale, 2);
                }
                if (terrain.level(x + 1, z) < level) {
                    ctx.fillStyle = "rgba(18, 30, 22, 0.28)";
                    ctx.fillRect(px + scale - 2, pz, 2, scale);
                }
                if (kind === Ground.Water) {
                    ctx.fillStyle = "rgba(210, 244, 232, 0.22)";
                    ctx.fillRect(px + 1, pz + 2, scale - 3, 1.5);
                }
            }
        }

        // Smooth connected road overlay per district using bitmask neighbor detection
        const masks = buildDistrictMasks(terrain);
        ctx.save();
        ctx.strokeStyle = "#d9c293d8";
        ctx.lineWidth = scale * 0.54;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        for (let z = 0; z < size; z++) {
            for (let x = 0; x < size; x++) {
                if (!hasBit(masks.road, x, z)) continue;
                const cx = baseX + (x + 0.5) * scale;
                const cz = baseZ + (z + 0.5) * scale;
                let bits = cardinalMask(masks.road, x, z);
                // Check cross-border road tiles so roads flow seamlessly across districts
                for (const [bit, dx, dz] of [[1, 0, -1], [2, 1, 0], [4, 0, 1], [8, -1, 0]] as const) {
                    if (x + dx >= 0 && z + dz >= 0 && x + dx < size && z + dz < size) continue;
                    const pos = neighborTile({ zone: districts.indexOf(district), x, z }, dx, dz);
                    const nk = pos ? districts[pos.zone]?.tile(pos.x, pos.z)?.kind : undefined;
                    if (nk === Ground.Path || nk === Ground.Bridge) bits |= bit;
                }
                const dirs: (readonly [number, number])[] = [];
                if (bits & 1) dirs.push([0, -1]);
                if (bits & 2) dirs.push([1, 0]);
                if (bits & 4) dirs.push([0, 1]);
                if (bits & 8) dirs.push([-1, 0]);
                if (dirs.length === 2) {
                    const [d0, d1] = dirs as [readonly [number, number], readonly [number, number]];
                    ctx.moveTo(cx + d0[0] * scale * 0.5, cz + d0[1] * scale * 0.5);
                    ctx.quadraticCurveTo(cx, cz, cx + d1[0] * scale * 0.5, cz + d1[1] * scale * 0.5);
                } else if (dirs.length === 0) {
                    ctx.moveTo(cx - 0.5, cz);
                    ctx.lineTo(cx + 0.5, cz);
                } else {
                    for (const [dx, dz] of dirs) {
                        ctx.moveTo(cx, cz);
                        ctx.lineTo(cx + dx * scale * 0.5, cz + dz * scale * 0.5);
                    }
                }
            }
        }
        ctx.stroke();
        ctx.restore();
    }

    worldCanvasCache = canvas;
    return canvas;
}
