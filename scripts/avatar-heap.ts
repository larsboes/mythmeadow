/**
 * Measure the memory and time that fitted looks cost after decoding, in Bun (JavaScriptCore).
 *
 *   bun scripts/avatar-heap.ts [--runs <n>]
 *
 * Heap numbers are `process.memoryUsage().heapUsed` after `Bun.gc(true)`, before and after the step, with the
 * result kept alive. They include typed array storage. Times are the mean of `--runs` runs after one warm-up.
 * Run it twice and report both, with `uptime`, because other work on the machine moves the times.
 */
import { characters, type Wardrobe } from "../src/domain/characters";
import { castStudy, signatureWardrobe } from "../src/client/render/avatar/avatar-cast";
import { readLook } from "../src/client/render/avatar/avatar-look-loader";
import { decodeLook } from "../src/client/render/avatar/avatar-mesh-codec";
import { avatarModel } from "../src/client/render/avatar/avatar-models";
import { poseAvatar } from "../src/client/render/avatar/avatar-rig";
import { loadSignatureMesh, rigJoints, signatureDyes, signatureFor } from "../src/client/render/avatar/avatar-signatures";
import { avatarShape, modelHeight } from "../src/client/world3d/avatar-meshes";
import { villagers, villagerStyle, type Villager } from "../src/client/world3d/villagers";
import { vertexCount } from "../src/client/render/mesh";
import { bakeAvatarSprite, spriteHeight, spriteLook, spriteWidth } from "../src/client/render/avatar/avatar-bake";
import { gaitFrames, gaitPose } from "../src/client/render/avatar/avatar-gait";
import { createTestRasterContext } from "../src/tests/render/raster-fixture";

const runsIndex = process.argv.indexOf("--runs");
const runs = runsIndex < 0 ? 20 : Number(process.argv[runsIndex + 1]);
const MiB = 1024 * 1024;

function heap() {
    Bun.gc(true);
    return process.memoryUsage().heapUsed;
}

/** Retained heap of what `make` returns, kept alive until the second sample. */
async function retained<T>(make: () => T | Promise<T>): Promise<[T, number]> {
    const before = heap();
    const value = await make();
    const after = heap();
    return [value, after - before];
}

function mean(step: () => void) {
    step();
    const started = performance.now();
    for (let i = 0; i < runs; i++) step();
    return (performance.now() - started) / runs;
}

const looks = ["mira-wayfarer", "kit-fjord", "rowan-in-mira-promenade"] as const;
const rows: string[] = [];
for (const name of looks) {
    const module = await castStudy(name)!.load();
    const packed = await readLook(module);
    const packedBytes = Object.values(packed).reduce((sum, bytes) => sum + bytes.byteLength, 0);
    const [kit, bytes] = await retained(() => decodeLook(packed));
    const vertices = kit.reduce((sum, part) => sum + vertexCount(part), 0);
    const decodeMs = mean(() => decodeLook(packed));
    rows.push(`${name}: ${vertices} vertices, packed ${(packedBytes / MiB).toFixed(2)} MiB, decoded heap ` +
        `${(bytes / MiB).toFixed(1)} MiB (${Math.round(bytes / vertices)} B/vertex), decodeLook ${decodeMs.toFixed(2)} ms`);
}

/** The looks the valley shows without a wardrobe change: every character's fresh look and each fitted villager. */
const valley: [number, Wardrobe][] = [
    ...characters.map((_, appearance): [number, Wardrobe] => [appearance, signatureWardrobe(appearance)]),
    ...Object.entries(villagers).map(([role, row]): [number, Wardrobe] => [row.appearance, villagerStyle(role as Villager)]),
];
const signatures = [...new Set(valley.map(([appearance, style]) => signatureFor(appearance, style)!))];
const [, castBytes] = await retained(() => Promise.all(signatures.map(name => loadSignatureMesh(name))));
rows.push(`valley cast: ${signatures.length} signature meshes, decoded heap ${(castBytes / MiB).toFixed(1)} MiB`);

/** What a 3D look keeps for later walk frames: the tailored model. And what it takes to be ready: model, rest pose, shape. */
const [models, modelBytes] = await retained(() => valley.map(([appearance, style]) => avatarModel(appearance, style)));
rows.push(`valley models: ${models.length} tailored models, heap ${(modelBytes / MiB).toFixed(1)} MiB`);
const [appearance, style] = valley[characters.findIndex(row => row.name === "Mira")]!;
const signature = signatureFor(appearance, style)!;
const ready = () => {
    const parts = avatarModel(appearance, style);
    const rest = poseAvatar(parts, "rest", rigJoints(signature, style));
    return avatarShape(rest, 0.9 / modelHeight(rest), signatureDyes(signature, style));
};
const modelMs = mean(() => avatarModel(appearance, style));
const readyMs = mean(ready);
const walkMs = mean(() => poseAvatar(models[0]!, "walk-2", rigJoints(signatureFor(0, valley[0]![1])!, valley[0]![1])));
const raster = createTestRasterContext(spriteWidth, spriteHeight);
let frame = 0;
// A new pose each run, so the bake does the pose, face list and raster work every time.
const bake = () => bakeAvatarSprite(raster.ctx, { key: `${frame}`, look: spriteLook(appearance, style), appearance, style,
    direction: 1, pose: gaitPose("walk", gaitFrames[frame++ % gaitFrames.length]!) }, () => Promise.resolve(undefined));
await bake();
const bakeStart = performance.now();
for (let i = 0; i < runs; i++) await bake();
const spriteMs = (performance.now() - bakeStart) / runs;
rows.push(`${signature} model ${modelMs.toFixed(2)} ms, model + rest pose + 3D shape ${readyMs.toFixed(2)} ms, ` +
    `baked sprite ${spriteMs.toFixed(2)} ms; ${signatureFor(0, valley[0]![1])} walk pose ${walkMs.toFixed(2)} ms`);
console.log(rows.join("\n"));
