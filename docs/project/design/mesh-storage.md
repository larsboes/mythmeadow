# Fitted mesh storage and build cost

A measurement study of how the fitted looks in `art/characters/meshes/` are stored, sent and decoded, what they cost in Git, and where one `build:avatar --check` spends its time. Nothing in the pipeline changed. Measured on 2026-12-16 on a 12-core Apple Silicon Mac, Blender 5.3.1, meshoptimizer 1.3.0. A long Blender check ran in parallel, so every timing lists the load average (`uptime`) that was current when it ran.

**Status:**

- Recommendation 1, the batched seam color write, is in `surface.py` since issue #57. All 252 looks reproduce their bytes with it on Blender 5.3.1; see the [log](../log.md#batched-seam-shading-and-python-type-check-2026-12-16).
- Recommendation 2 is done in issue #58: fitted looks are [mesh files](../../avatar-pipeline.md#fitted-mesh-files) in the `mo-seq` format described here. Recommendation 4 is decided: the wearer-in-outfit combinations stay committed in Git in that format, without LFS or CI artifacts. See the [log](../log.md#fitted-looks-as-meshopt-files-2026-12-16).
- Recommendation 3 is done: a decoded look keeps packed typed arrays, about 119 instead of 400 bytes per vertex in Bun on 2026-12-16 (`bun scripts/avatar-heap.ts`). See [Fitted mesh files](../../avatar-pipeline.md#fitted-mesh-files) and the [log](../log.md#decoded-looks-as-typed-arrays-2026-12-16).

The measurement script read the base64 modules and was removed with them. To repeat a number, check out commit `278e1ab` in a separate worktree and run `bun scripts/mesh-storage-study.ts mira-wayfarer kit-fjord rowan-in-mira-promenade`, `--all`, or `--emit <dir> <module.ts>...` there. It reads the committed modules and writes nothing.

## Format at the time of the study

The [exporter](../../../scripts/export-avatar-mesh.py) writes one `.ts` module per look. A bound look exports an object with one base64 string per piece: the four [rig bindings](../../../src/client/render/avatar/avatar-rig.ts) (`body`, `arm`, `leg`, `boot`), an optional `skirt` and the optional panels of its [cast row](../../../src/client/render/avatar/avatar-cast.ts). Older illustrated looks export one string. A module can also export `hairTrim`, which lists triangle ranges `[start, end)` inside `body`, and `detailUrl`, the sibling `-detail.webp` atlas.

Each string is one packed mesh, written by `pack()` in the exporter and read by [decodeMesh](../../../src/client/render/avatar/avatar-mesh-codec.ts):

| Stream | Per | Bytes | Quantization |
| --- | --- | --- | --- |
| Header | mesh | 8 | `u32` vertex count, `u32` triangle count |
| Positions | vertex | 6 | `i16` × 3, scale `POSITION_SCALE` (1/8192 model units) |
| Normals | vertex | 3 | `i8` × 3, renormalized on decode |
| Vertex colors | vertex | 3 | `u8` RGB |
| Dye masks | vertex | 3 | `u8` skin, hair, coat |
| Triangles | triangle | 6 | `u16` × 3, so at most 65,536 vertices per piece |
| Projection weights | vertex | 1 | `u8`, optional |
| `UV01` + detail UVs | vertex | 4 | `u16` × 2, optional |

Every piece of a fitted look carries all optional streams: 20 bytes per vertex and 6 per triangle. There are no skin weights. Each piece moves with its binding or panel as a whole, and the rig bends it by position. The exporter concatenates Blender objects of one piece in manifest order, so the vertex and triangle order follows the manifest and Blender's evaluated mesh.

For the browser build, [mesh-bundle](../../../src/server/mesh-bundle.ts) rewrites each string with the byte filter in [mesh-delta](../../../src/mesh-delta.ts) (a 12-byte stride difference) and a `!` prefix. The [server](../../../src/server/serve.ts) sends non-image assets with Brotli quality 5 from [compression](../../../src/server/compression.ts), and the `.webp` atlas as is. The cast table loads each look with a dynamic `import()`, so a look costs nothing until it is worn.

## Size

### Three looks

From `bun scripts/mesh-storage-study.ts mira-wayfarer kit-fjord rowan-in-mira-promenade`. Sizes in MiB. `br5` is the server's Brotli quality; `br11` is what a build step could store precompressed. Each `-detail.webp` is 0.35–0.38 MiB and is the same in every option.

| Format | mira-wayfarer | kit-fjord | rowan-in-mira-promenade |
| --- | --- | --- | --- |
| Pieces, vertices, triangles | 11, 55,877, 93,879 | 12, 84,060, 142,098 | 9, 37,706, 62,752 |
| Module on disk (base64 `.ts`) | 2.14 | 3.22 | 1.44 |
| Wire today: delta-filtered module + br5 | 0.45 | 0.77 | 0.32 |
| (a) Raw binary | 1.60 | 2.42 | 1.08 |
| (b) Raw + gzip / br5 / br11 | 0.96 / 0.79 / 0.56 | 1.48 / 1.14 / 0.85 | 0.65 / 0.53 / 0.39 |
| (b) Delta-filtered + gzip / br5 / br11 | 0.44 / 0.41 / 0.35 | 0.75 / 0.70 / 0.61 | 0.31 / 0.28 / 0.24 |
| (c) meshopt, original order (`mo-seq`) | 0.77 | 1.23 | 0.51 |
| (d) `mo-seq` + gzip / br5 / br11 | 0.35 / 0.34 / 0.31 | 0.59 / 0.58 / 0.54 | 0.24 / 0.23 / 0.22 |
| meshopt after vertex-fetch reorder + br5 | 0.36 | 0.63 | 0.26 |
| meshopt after vertex-cache reorder + br5 | 0.44 | 0.73 | 0.31 |

The meshopt prototype interleaves each vertex into 20 bytes (position, normal, projection weight, color, mask, UV) for the vertex codec. `mo-seq` stores the triangles with the index sequence codec.

### Whole folder

From `bun scripts/mesh-storage-study.ts --all` (274 modules, 202 of them wearer-in-outfit combinations named `<wearer>-in-<outfit>`) and `stat` over the files. In MiB.

| | All modules | Combinations only |
| --- | --- | --- |
| Module on disk | 504.4 | 380.5 |
| Module + gzip 6 (≈ Git's zlib, no deltas) | 215.2 | not measured |
| Wire today (delta + br5) | 114.4 | 83.5 |
| Raw binary | 378.2 | 285.3 |
| Delta-filtered + gzip / br5 | 112.2 / 103.2 | 82.1 / 75.4 |
| `mo-seq` | 184.0 | 137.8 |
| `mo-seq` + gzip / br5 | 87.2 / 85.0 | 64.4 / 62.7 |

The folder also holds 252 `-detail.webp` files (89.4 MiB, of which 113 files and 39.0 MiB are unique by content) and `inputs.json` (1.1 MiB). So the 596 MB folder is 378 MiB of mesh payload, 126 MiB of base64 and module text, 89 MiB of WebP and 1 MiB of input records. Combinations are 75% of the module bytes.

## Round trips and vertex order

The script decodes every piece of the three looks after each encoding and compares:

- **(a), (b)** Byte-identical by construction (the delta filter is the existing one).
- **(c) `mo-seq`** Byte-identical to the exporter bytes. No reordering.
- **meshopt triangle codec, original order** Same vertices and triangle order, but the codec rotates the corners of some triangles (winding kept). Not byte-identical. It is no smaller than `mo-seq`.
- **Vertex-fetch reorder** Same triangles in the same order. Vertices are permuted, so the bytes change and Brotli does slightly worse (0.36 against 0.34 MiB on mira-wayfarer).
- **Vertex-cache reorder** I limited it to each `hairTrim` segment so the ranges stay valid. The triangle order, vertex order and corners change. After Brotli it is the largest meshopt option.

Reordering would break these consumers of order:

- `hairTrim` stores triangle ranges ([avatar-salon.ts](../../../src/client/render/avatar/avatar-salon.ts) removes them for a salon cut).
- The software rasterizer and WebGL preview draw in triangle order with a depth test. Coplanar overlays such as facial ink can resolve differently when the order changes. This was not checked in a render.
- `build:avatar --check` compares bytes.

The clearance check (`check_fit.py`) poses the decoded vertices and reads the topology from the same decode, so a consistent permutation would not change it. Reordering gains nothing here: these meshes are drawn by a CPU rasterizer or repacked per frame in the 3D view, not fetched by a GPU vertex cache. **Keep the exporter's order.**

## Decode time and memory

Bun 1.4.5, mean of 20 runs after one warm-up, two runs each. The browser runs Brotli natively before JavaScript sees the bytes, so the Brotli line is context and not part of the JavaScript cost.

| Step, ms | mira-wayfarer | kit-fjord | rowan-in-mira-promenade |
| --- | --- | --- | --- |
| Load at start of run | 34.0 / 36.0 | same runs | same runs |
| `decodeMesh` today (atob, delta restore, Vec3 arrays) | 11.5 / 11.0 | 14.4 / 15.4 | 6.4 / 6.5 |
| of which atob + delta restore | 8.1 / 7.6 | 11.8 / 11.6 | 5.2 / 5.0 |
| Delta restore on raw binary (no base64) | 1.3 / 1.1 | 1.6 / 1.5 | 0.7 / 0.7 |
| meshopt vertex + index decode (WASM) | 0.8 / 0.7 | 1.0 / 0.9 | 0.5 / 0.5 |
| Brotli inflate of `mo-seq` (Bun zlib) | 3.3 / 3.2 | 5.4 / 5.3 | 2.3 / 2.2 |

The decoded look is the real memory cost. `decodeMesh` builds JavaScript arrays of `[x, y, z]` tuples. With `Bun.gc(true)` before and after, the decoded heap grows by about 400 bytes per vertex: 21.2 MiB for mira-wayfarer (1.60 MiB packed), 32.0 MiB for kit-fjord, 14.1 MiB for rowan-in-mira-promenade. That is 13 times the packed size. In addition, an ES module stays in the module map, so each worn look also keeps its base64 strings alive for the life of the page (about the module size). That is from the module semantics; I did not measure it in a browser.

## Shallot glTF route

The Shallot fork's `src/extras/gltf` decodes `EXT_meshopt_compression`, `KHR_meshopt_compression` and `KHR_draco_mesh_compression` (`scene.ts`, `meshopt.ts`, `draco.ts`). It is worse for these looks:

- `parseGltf` in `gltf.ts` reads only `POSITION`, `NORMAL`, `TEXCOORD_0/1`, `COLOR_0`, `TANGENT`, `JOINTS_0` and `WEIGHTS_0`. Other attributes go to `unsupported`. The dye masks and projection weights would need a custom attribute that the loader ignores.
- Both renderers need the CPU mesh. Storybook rasterizes on the CPU. The 3D view poses the parts with the game rig and repacks them into a `Float32Array` per look ([avatar-meshes.ts](../../../src/client/world3d/avatar-meshes.ts)). Neither uses glTF skins or `loadGltfScene`.
- Draco's mesh coder reorders vertices and triangles, so it breaks `hairTrim` and the byte check. Its usual settings also quantize again.
- `EXT_meshopt_compression` is the same codec as a plain meshopt file, plus a JSON wrapper and a loader.

A plain binary file that the existing codec module reads directly is simpler and keeps one decoder for both views.

## Git cost

Measured in the main checkout on 2026-12-16:

- `git count-objects -vH`: 455.6 MiB in three packs.
- All reachable blobs: 1,310 MiB raw, 344.6 MiB on disk (`git rev-list --objects --all | git cat-file --batch-check='%(objecttype) %(objectsize) %(objectsize:disk)'`).
- Blobs under `art/characters/meshes`: 811 blobs, 1,150 MiB raw, 272.5 MiB on disk. That is 79% of the history's blob storage.

Why one session grew the pack. Commit `f6a1f8d` ("Share the fitted wardrobe and salon cuts across the cast") added 132 new combination modules and changed 16 others. By unique content it wrote 149 `.ts` blobs (257 MiB raw, 59 MiB in the pack) and 68 `.webp` blobs (23.6 MiB, stored as is). Commit `a379885` added 70 combinations (154 MiB of `.ts`, 30 MiB packed, and 13 MiB of WebP). The "about 280 MB" in the [log](../log.md#check-tooling-review-2026-12-16) is the raw size of that commit's files. The pack grew by about 83 MiB for `f6a1f8d`. Per-commit numbers come from `git diff-tree -r --no-commit-id --diff-filter=AM <commit> -- art/characters/meshes` piped into `git cat-file --batch-check`.

Base64 hurts Git deltas as well as size. An inserted vertex moves every later stream by a byte count that is rarely a multiple of three, so all later base64 text changes. A Git experiment replayed the six committed versions of mira-wayfarer and the three of kit-fjord. Each format went into its own repository, followed by `git gc --aggressive` (`--emit` writes the files):

| Format | Nine versions, raw | Pack after gc |
| --- | --- | --- |
| Module (base64 `.ts`) | 21.8 MiB | 3.84 MiB |
| Raw binary | 16.4 MiB | 3.25 MiB |
| Delta-filtered binary | 16.4 MiB | 2.05 MiB |
| `mo-seq` | 8.1 MiB | 1.71 MiB |

Measured effect of each lever on one full regeneration of the folder, with zlib as Git's compression:

1. **Binary meshopt files** cut the mesh part from 215 MiB (module + gzip) to 87 MiB (`mo-seq` + gzip), a factor of 2.5. The history experiment gives 2.2. The WebP is not affected.
2. **Not committing combinations** removes 75% of the module bytes and most new WebP blobs. It needs a different home for generated files. Building all 202 combinations at install time needs Blender everywhere and about 202 × 12 s of Blender time at the measured rate, so that suits a CI artifact or release asset. A fresh clone cannot do it.
3. **Git LFS** moves every version out of the clone but keeps the full storage and transfer on the LFS host. Each regeneration still uploads the same bytes. The quota and pricing were not checked.
4. **A stable vertex order** is already the case. The exporter is deterministic, and `--check` proves it. Only a changed source changes a look.

Levers 1 and 2 multiply. Combinations in `mo-seq` would be about 64 MiB per full regeneration under zlib, against about 160 MiB today (estimated from the folder's module gzip ratio).

## Where one look's check goes

Run with `bun scripts/build-avatar.ts --check --only <look> --jobs 1 --keep`, with a temporary timing patch around each Blender spawn in `scripts/build-avatar.ts` (not committed). Two runs per look, seconds:

| Stage | mira-wayfarer | kit-fjord |
| --- | --- | --- |
| Load at start | 69.5, 57.1 | 45.4, 42.3 |
| `test_fit.py` (once per batch) | 1.15, 0.98 | 1.07, 1.07 |
| `generate.py` | 11.78, 16.86 | 23.66, 23.08 |
| `export-avatar-mesh.py` | 1.10, 1.14 | 1.32, 1.38 |
| `export-avatar-mesh.py` (shoes) | 0.82, 0.75 | none |
| Decode and Studio match (`candidateFit`) | 0.03, 0.04 | 0.05, 0.05 |
| Pose 95 samples in Bun | 0.39, 0.40 | 0.79, 1.02 |
| `check_fit.py` | 1.74, 1.87 | 3.63, 3.91 |
| Byte comparison | < 0.01 | < 0.01 |
| Wall total | 17, 23 | 30, 31 |

A bare Blender start (`blender -b --factory-startup --offline-mode --disable-autoexec --python-expr pass`) took 0.66–0.88 s at load 73. So start-up is 3–4 of the 17–31 s.

### Hot spots

`cProfile` inside Blender (a wrapper under `avatar-review/` that runs the script with `runpy`):

- **`generate.py`: `shade_seams` in [surface.py](../../../scripts/character/surface.py) takes 81–86% of generation** (13.9 of 16.2 s profiled on mira-wayfarer, 17.9 of 21.9 s on kit-fjord). Its own Python time is 11.6 and 15.1 s. `BVHTree.ray_cast` is only 1.8 and 2.3 s for 1.46 and 1.73 million rays.
- I copied the same loop without the per-vertex `brush.color_srgb` read and write. On the same input it took 1.47 s (mira-wayfarer) and 1.99 s (kit-fjord), against 8.8 and 15.7 s for the original. **The cost is the per-vertex RNA color write, not the ray casting.** Why one write is so expensive is unverified. A plausible cause is that every write tags the mesh, and the next `vertex.normal` read then does extra work.
- A variant that collects the strengths and writes each part once with `foreach_get`/`foreach_set("color_srgb")` gave bit-identical linear colors on all 61,045 and 72,044 shaded vertices. Shading took 1.67 s and 1.99 s against 11.3 and 15.2 s. With that variant patched into `surface.py` (saved locally as `avatar-review/shade-seams-bulk-write.patch`, not committed), `build:avatar --check` verified both looks byte for byte. `generate.py` dropped to 5.33 and 5.34 s (mira-wayfarer, load 79–73) and to 6.23 and 6.09 s (kit-fjord, load 69–71). The wall time per look dropped to 12–13 s and 14–17 s at a higher load than the baseline.
- After that change the top items in `generate.py` are 1.7 million `BVHTree.ray_cast` calls (2.7 s profiled) and `detail.bake` (1.0 s). A batched ray caster in compiled code could own the ray casts. Blender has no batched ray-cast API.
- **`check_fit.py`: 94% is `BVHTree.FromPolygons`** (4.47 of 4.75 s for 570 builds, one per posed panel and sample). That is Blender C code. Python loops are not the cost. A compiled tool that refits one BVH per panel across the 95 poses could own it. That is the only place where a Rust tool would pay off, and it is worth at most 2–4 s per look.

## Recommendation

1. **Batch the color write in `shade_seams` first.** It is a small Python change, it reproduces both measured looks byte for byte, and it cuts `generate.py` by about two thirds. Changing `surface.py` makes the recorded inputs of every shaded look stale. Run a full `bun run build:avatar --check` once to re-record them, after a check on more looks.
2. **Store meshes as meshopt binary files in the exporter's order (`mo-seq`).** Use the vertex codec and the index sequence codec. On disk this is 184 MiB against 504 MiB, about 87 against 215 MiB per regeneration in Git, and 85 against 114 MiB on the wire. JavaScript decoding takes about 1 ms instead of about 8 ms per look. No reordering, so `hairTrim`, draw order, the clearance pairs and the byte check stay valid.
3. **Decode into typed arrays.** At about 400 bytes per decoded vertex, memory is the bigger phone cost. The storage format does not change that.
4. **Decide where combinations live** after step 2. They are 75% of the remaining bytes. This is an owner decision on CI artifacts or LFS, not a format question.

Rejected: glTF with Draco or `EXT_meshopt_compression` through Shallot (see above), and vertex-cache reordering (larger after Brotli, and it breaks the triangle order).

### Migration outline

1. The exporter keeps `pack()` as the canonical byte layout. A Bun step after each export (in `buildLook` in [build-avatar.ts](../../../scripts/build-avatar.ts)) encodes each piece with `meshoptimizer` at a pinned exact version and writes `<look>.mesh`. It contains a small header with piece names and stream lengths, then the meshopt vertex and index streams. The `.ts` module stays as a few lines of metadata: piece names, `hairTrim`, `detailUrl` and `meshUrl = new URL("./<look>.mesh", import.meta.url).href`. The cast table's `load: () => import(...)` and `MeshModule` keep their shape, so saves, wardrobe indices and the cast table do not change.
2. `decodeLook` fetches `meshUrl` and decodes with `MeshoptDecoder`, which gives the same packed bytes that `decodeMesh` reads today. A first version can reuse `decodeMesh` unchanged on bytes instead of base64. Remove `mesh-bundle.ts` and `mesh-delta.ts` when no module carries base64.
3. The server needs a `Content-Type` for `.mesh` and must compress it like other non-image assets. Today an unknown suffix is served as JavaScript in [serve.ts](../../../src/server/serve.ts).
4. `build:avatar --check` compares two things: the decoded packed bytes with a fresh export (independent of the codec version) and the `.mesh` file bytes (keeps Git stable). A `meshoptimizer` upgrade then shows as a file-byte change with identical decoded bytes. Rewrite every look in one commit when that happens.
5. Convert the committed modules in one commit with a one-off script that decodes each base64 string and writes the new pair. Check that every decoded byte matches. Then run `bun run build:avatar --check` on a sample, `bun run bake:portraits --check` and the [visual review](../../checks/visual-check.md). `inputs.json` records runtime file digests, so `bun run check` will name every look until the record is rewritten.

### Risks

- Decoding becomes asynchronous through `fetch`. Today the `import()` is already asynchronous, so the load points remain the same, but tests that import a mesh module directly (for example `src/tests/server/compression.test.ts`) need a file read.
- The meshopt decoder is WebAssembly. Storybook must still work where WASM is unavailable. Check whether any supported browser lacks WebAssembly before you depend on it, or keep a JavaScript fallback (`meshopt_decoder_reference.js` ships in the package).
- The encoder output can change between meshoptimizer versions. Pin it exactly, as above.
- The bulk color write depends on `foreach_set("color_srgb")` converting exactly as the per-item setter. All 252 looks are byte-identical on Blender 5.3.1. Other Blender versions are not checked.

## Not verified

- Browser decode times. All timings are Bun on macOS at a load of 34–79 with another Blender check running. The phone is not measured.
- The heap per decoded vertex in a browser engine. Bun uses JavaScriptCore like Safari, but the number comes from `process.memoryUsage()`, not from a browser.
- That base64 module strings stay resident after decode. This follows from ES module semantics but was not measured.
- Whether reordered triangles change rendered pixels. This is moot if the order is kept.
- The cause of the per-write cost.
- Git LFS quotas and costs, and the time to build combinations in CI.
- Brotli quality 11 for the whole folder. It was measured on three looks only.
