import { districts } from "../../domain/valley-map";
import { groundPalette } from "./ground-palette";

const cache = new Map<number, string>();

/**
 * A tiny top-down picture of a district for the valley map: one pixel per tile, lighter on higher
 * terraces, darker along drops, so players can plan a climb or find a crossing. Cached per zone.
 */
export function terrainThumbnail(zone: number): string {
    const cached = cache.get(zone);
    if (cached) return cached;
    const { terrain, size } = districts[zone]!;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
        const level = terrain.level(x, z);
        ctx.fillStyle = groundPalette[terrain.kind(x, z)!][0];
        ctx.fillRect(x, z, 1, 1);
        if (level) {
            ctx.fillStyle = `rgba(255, 248, 225, ${Math.min(.4, level * .1)})`;
            ctx.fillRect(x, z, 1, 1);
        }
        if (terrain.level(x, z + 1) < level || terrain.level(x + 1, z) < level) {
            ctx.fillStyle = "rgba(20, 30, 22, .45)";
            ctx.fillRect(x, z, 1, 1);
        }
    }
    const url = canvas.toDataURL();
    cache.set(zone, url);
    return url;
}
