/**
 * Print the 3D view's terrain mesh size, meshing time and detail count per district.
 *
 *   bun scripts/world3d-report.ts
 *
 * Use it to check the residency and detail budgets in docs/project/design/world-3d.md.
 */
import { districts } from "../src/domain/valley-map";
import { districtDetail } from "../src/client/world3d/detail";
import { districtSampler, meshDistrictWithVerge } from "../src/client/world3d/district-meshes";
let total = 0;
let totalDetail = 0;
for (const [zone, r] of districts.entries()) {
    const t0 = performance.now();
    const parts = meshDistrictWithVerge(zone);
    const t1 = performance.now();
    const detail = districtDetail(r, districtSampler);
    const t2 = performance.now();
    const bytes = parts.reduce((s, p) => s + p.vertices.byteLength + p.indices.byteLength + (p.color?.byteLength ?? 0), 0);
    total += bytes;
    totalDetail += detail.length;
    console.log(`${r.name.padEnd(18)} size ${r.size} parts ${parts.length} mesh ${(bytes/1024).toFixed(0)} KiB in ${(t1-t0).toFixed(1)} ms; detail ${detail.length} in ${(t2-t1).toFixed(1)} ms`);
}
console.log(`total mesh ${(total/1024/1024).toFixed(2)} MiB (CPU typed arrays), detail ${totalDetail}`);
