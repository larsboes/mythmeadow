import type { RasterContext } from "../sprite-pixels";
import { districts, neighborTile } from "../../../domain/valley-map";
import { districtTrackMid } from "./district-themes";
import { districtEdges, mixHex, pointOnEdge } from "./landscape-verge";

/** Both road painters use the same width and tint at the edge, then fade back to their own road. */
export function paintTrackSeams(ctx: RasterContext, zone: number) {
    const district = districts[zone]!;
    for (const run of districtEdges(zone)) {
        if (!run.shared) continue;
        for (let i = 0; i < run.length; i++) {
            const [ix, iz] = pointOnEdge(run, i + .5, -.5);
            const x = Math.floor(ix), z = Math.floor(iz);
            if (!district.isPath(x, z) || district.terrain.is(x, z, "water")) continue;
            const near = neighborTile({ zone, x, z }, ...run.outward);
            if (!near) continue;
            const remote = districts[near.zone]!;
            if (!remote.isPath(near.x, near.z) || remote.terrain.is(near.x, near.z, "water") ||
                district.terrain.level(x, z) !== remote.terrain.level(near.x, near.z)) continue;
            const at = (offset: number) => pointOnEdge(run, i + .5, offset);
            const mid = mixHex(districtTrackMid(zone), districtTrackMid(near.zone));
            for (const [width, color] of [[.82, mixHex(mid, "#827e59", .43)], [.63, mid]] as const) {
                const gradient = ctx.createLinearGradient(...at(0), ...at(-1.7));
                gradient.addColorStop(0, color);
                gradient.addColorStop(.2, color + "bd");
                gradient.addColorStop(1, color + "00");
                ctx.beginPath();
                ctx.moveTo(...at(.5));
                ctx.lineTo(...at(-1.7));
                ctx.strokeStyle = gradient;
                ctx.lineWidth = width;
                ctx.stroke();
            }
        }
    }
}
