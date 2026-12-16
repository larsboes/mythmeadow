/**
 * Digest what the avatar code produces for a fixed set of looks, so a refactor can prove that it changes
 * no output. For each look it hashes the tailored model, its poses, the Storybook sprite pixels (software
 * rasterizer with a synthetic detail image), the 3D view's packed shape and the WebGL preview buffer.
 * Creature models go through the same mesh, raster and 3D packing code, so they are hashed too.
 * Numbers are hashed as float64 values in order, so the digest does not depend on how a mesh stores them.
 *
 *   bun scripts/avatar-digest.ts --out <file.json>        Write the digests.
 *   bun scripts/avatar-digest.ts --compare <file.json>    Compare with an earlier run; exit 1 on a difference.
 *   bun scripts/avatar-digest.ts --character <index> ...  One character only (used internally per child process).
 *
 * Each character runs in its own Bun process, because decoded looks stay cached for the life of a process.
 */
import { characters, collectionWardrobe, defaultWardrobe, styleCollections, type Wardrobe } from "../src/domain/characters";
import { cast, signatureWardrobe } from "../src/client/render/avatar/avatar-cast";
import { avatarModel } from "../src/client/render/avatar/avatar-models";
import { poseAvatar, type RigMesh, type RigPose } from "../src/client/render/avatar/avatar-rig";
import { bakeAvatarSprite, spriteHeight, spriteLook, spriteWidth } from "../src/client/render/avatar/avatar-bake";
import { packAvatarVertices } from "../src/client/render/avatar/avatar-vertex-buffer";
import { loadSignatureMesh, rigJoints, signatureDyes, signatureFor } from "../src/client/render/avatar/avatar-signatures";
import { avatarShape } from "../src/client/world3d/avatar-meshes";
import { villagers, villagerStyle, type Villager } from "../src/client/render/scene/villagers";
import { createTestRasterContext } from "../src/tests/render/raster-fixture";
import type { Heading } from "../src/client/render/scene/heading";
import { creatures } from "../src/client/render/creature-models";
import { paintCreature } from "../src/client/render/creature-view";

type Look = { id: string; appearance: number; style: Wardrobe };
type Digest = Record<string, string>;

const args = process.argv.slice(2);
const option = (name: string) => {
    const index = args.indexOf(`--${name}`);
    return index < 0 ? undefined : args[index + 1];
};

/** The looks of one character: fresh, signature, each style collection, each own fitted row, edits and villagers. */
function looksFor(appearance: number): Look[] {
    const character = characters[appearance]!.name;
    const base = character.toLowerCase();
    const looks: Look[] = [
        { id: `${base}:default`, appearance, style: { ...defaultWardrobe } },
        { id: `${base}:signature`, appearance, style: signatureWardrobe(appearance) },
        ...styleCollections.map(set => ({ id: `${base}:${set.id}`, appearance, style: collectionWardrobe(set, appearance) })),
        { id: `${base}:dyed`, appearance, style: { ...signatureWardrobe(appearance), coat: 3, hair: 4, skin: 2 } },
        { id: `${base}:salon`, appearance, style: { ...signatureWardrobe(appearance), hairStyle: 12, independentHair: 1 } },
        { id: `${base}:shoes`, appearance, style: { ...signatureWardrobe(appearance), footwear: 8 } },
    ];
    for (const row of cast) {
        if (row.character !== character || (row.key.includes("-in-") && !combos.has(row.key))) continue;
        const style = { ...defaultWardrobe };
        row.dress(style);
        looks.push({ id: `${base}:${row.key}`, appearance, style });
        looks.push({ id: `${base}:${row.key}:salon`, appearance, style: { ...style, hairStyle: 2, independentHair: 1 } });
    }
    for (const [role, villager] of Object.entries(villagers)) {
        if (villager.appearance !== appearance) continue;
        looks.push({ id: `villager:${role}`, appearance, style: villagerStyle(role as Villager) });
        looks.push({ id: `villager:${role}:illustrated`, appearance, style: villager.style });
    }
    return looks;
}

/** A few wearer-in-outfit combinations; the rest share their code paths. */
const combos = new Set(["rowan-in-mira-promenade", "kit-in-mei-faire", "mira-in-rowan-keeper", "linnea-in-kit-poppy"]);

/** Hash numbers, strings and nested arrays or typed arrays as one float64 stream with type tags. */
function hasher() {
    const hash = new Bun.CryptoHasher("sha256");
    let buffer = new Float64Array(4096);
    let used = 0;
    const flush = () => {
        hash.update(new Uint8Array(buffer.buffer, 0, used * 8));
        used = 0;
    };
    const number = (value: number) => {
        if (used === buffer.length) flush();
        buffer[used++] = value;
    };
    const feed = (value: unknown): void => {
        if (value === undefined || value === null) return number(-1e300);
        if (typeof value === "number") return number(value);
        if (typeof value === "string") {
            flush();
            hash.update(`s:${value};`);
            return;
        }
        if (ArrayBuffer.isView(value)) {
            const list = value as unknown as ArrayLike<number>;
            for (let i = 0; i < list.length; i++) number(Number(list[i]));
            return number(-2e300);
        }
        if (Array.isArray(value)) {
            for (const item of value) feed(item);
            return number(-2e300);
        }
        throw new Error(`Cannot hash ${typeof value}`);
    };
    return { feed, digest: () => { flush(); return hash.digest("hex").slice(0, 24); } };
}

const meshFields = ["color", "binding", "panel", "vertices", "normals", "vertexColors", "paintMasks",
    "textureVertices", "textureWeights", "detailUVs", "faces", "hairTrim"] as const;

/** Every vertex stream is hashed as a flat list, so `Vec3[]` and a stride-3 typed array give the same digest. */
function flat(value: unknown): unknown {
    if (!Array.isArray(value)) return value;
    return value.flat(2);
}

function meshDigest(parts: readonly RigMesh[]) {
    const { feed, digest } = hasher();
    for (const part of parts) {
        const record = part as unknown as Record<string, unknown>;
        for (const field of meshFields) {
            feed(field);
            feed(flat(record[field]));
        }
    }
    return digest();
}

/** A deterministic texture with the size of a detail image, so the UV and projection paths sample real values. */
function syntheticTexture(): ImageData {
    const width = 1536, height = 1024;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i++) {
        const x = i % width, y = Math.floor(i / width);
        data[i * 4] = 96 + ((x * 7 + y * 3) & 63);
        data[i * 4 + 1] = 100 + ((x * 5 ^ y * 11) & 55);
        data[i * 4 + 2] = 110 + ((x + y * 13) & 47);
        data[i * 4 + 3] = 255;
    }
    return { width, height, data, colorSpace: "srgb" } as ImageData;
}

const poses: RigPose[] = ["rest", "poised", "walk-0", "walk-3", "walk-6", "run-2", "run-5"];
const spriteJobs: [Heading, RigPose][] = [[0, "rest"], [1, "walk-2"], [2, "run-5"], [3, "poised"]];

async function digestLook(look: Look, texture: ImageData): Promise<Digest> {
    const signature = signatureFor(look.appearance, look.style) ?? "rowan";
    await loadSignatureMesh(signature);
    const parts = avatarModel(look.appearance, look.style);
    const joints = rigJoints(signature, look.style);
    const result: Digest = { signature, model: meshDigest(parts) };
    for (const pose of poses) result[`pose ${pose}`] = meshDigest(poseAvatar(parts, pose, joints));
    const ctx = createTestRasterContext(spriteWidth, spriteHeight);
    for (const [direction, pose] of spriteJobs) {
        const job = { key: `${look.id} ${direction} ${pose}`, look: spriteLook(look.appearance, look.style),
            appearance: look.appearance, style: look.style, direction, pose };
        const contacts = await bakeAvatarSprite(ctx.ctx, job, () => Promise.resolve(texture));
        const { feed, digest } = hasher();
        feed(Array.from(ctx.readOutput()!.data));
        feed(contacts ? [contacts.heels.flat(), contacts.starts.flat()] : "none");
        result[`sprite ${direction} ${pose}`] = digest();
    }
    const dyes = signatureDyes(signature, look.style);
    for (const pose of ["rest", "walk-4"] as const) {
        const shape = avatarShape(poseAvatar(parts, pose, joints), 0.3, dyes, texture);
        const { feed, digest } = hasher();
        feed(shape.vertices);
        feed(shape.indices);
        feed(shape.color);
        result[`shape ${pose}`] = digest();
    }
    const plain = avatarShape(parts, 0.3);
    const { feed: feedPlain, digest: digestPlain } = hasher();
    feedPlain([plain.vertices, plain.indices, plain.color]);
    result["shape plain"] = digestPlain();
    const packed = packAvatarVertices(parts);
    const { feed, digest } = hasher();
    feed([packed.vertices, packed.indices]);
    result.preview = digest();
    return result;
}

async function runCharacter(appearance: number) {
    const texture = syntheticTexture();
    const out: Record<string, Digest> = {};
    for (const look of looksFor(appearance)) out[look.id] = await digestLook(look, texture);
    process.stdout.write(JSON.stringify(out));
}

function creatureDigests() {
    const out: Record<string, Digest> = {};
    for (const [key, parts] of Object.entries(creatures)) {
        const shape = avatarShape(parts, 1);
        const { feed, digest } = hasher();
        feed([shape.vertices, shape.indices, shape.color]);
        const result: Digest = { model: meshDigest(parts), shape: digest() };
        for (const shiny of [false, true]) {
            const raster = createTestRasterContext(176, 192);
            paintCreature(raster.ctx, key, shiny);
            const pixels = hasher();
            pixels.feed(Array.from(raster.readOutput()!.data));
            result[`sprite ${shiny ? "shiny" : "plain"}`] = pixels.digest();
        }
        out[`creature:${key}`] = result;
    }
    return out;
}

async function runAll() {
    const results: Record<string, Digest> = creatureDigests();
    for (const [appearance] of characters.entries()) {
        const child = Bun.spawn(["bun", import.meta.path, "--character", String(appearance)], { stdout: "pipe", stderr: "inherit" });
        const text = await new Response(child.stdout).text();
        if (await child.exited !== 0) throw new Error(`Character ${appearance} failed`);
        Object.assign(results, JSON.parse(text));
    }
    return results;
}

const character = option("character");
if (character !== undefined) {
    await runCharacter(Number(character));
} else {
    const out = option("out"), compare = option("compare");
    if (!out && !compare) {
        console.error("Usage: bun scripts/avatar-digest.ts --out <file.json> | --compare <file.json>");
        process.exit(1);
    }
    const started = performance.now();
    const results = await runAll();
    const looks = Object.keys(results).length;
    const values = Object.values(results).reduce((sum, digest) => sum + Object.keys(digest).length, 0);
    if (out) await Bun.write(out, JSON.stringify(results, null, 1));
    console.log(`${looks} looks, ${values} digests in ${((performance.now() - started) / 1000).toFixed(1)} s`);
    if (compare) {
        const before = await Bun.file(compare).json() as Record<string, Digest>;
        const differences: string[] = [];
        for (const id of new Set([...Object.keys(before), ...Object.keys(results)])) {
            for (const key of new Set([...Object.keys(before[id] ?? {}), ...Object.keys(results[id] ?? {})])) {
                if (before[id]?.[key] !== results[id]?.[key]) differences.push(`${id} ${key}`);
            }
        }
        if (differences.length) {
            console.error(`${differences.length} digests differ:\n${differences.slice(0, 40).join("\n")}`);
            process.exit(1);
        }
        console.log(`All ${values} digests match ${compare}.`);
    }
}
