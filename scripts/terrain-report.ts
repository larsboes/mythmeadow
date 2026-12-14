/**
 * Preview and check authored district terrain without starting the game.
 *
 *   bun scripts/terrain-report.ts              Summary of every district.
 *   bun scripts/terrain-report.ts --legend     Authoring symbols, movement and gates.
 *   bun scripts/terrain-report.ts <district>   Grid, levels, pins, and problems for one district (name or zone id).
 *
 * The grid view marks pins with letters: L landmark, F forage, S creature, A arena, @ arrival.
 * Problems are things the tests do not forbid but an author should look at. The summary ends with
 * the district count and the nominal memory of all baked terrain canvases.
 */
import { districtArena } from "../src/domain/district-arenas";
import { FORAGE_SPOTS, regionLandmarks, regions, type Tile } from "../src/domain/map";
import { species } from "../src/domain/progression";
import { Ground, groundLegend, groundTraits } from "../src/domain/terrain/ground";
import { canClimb } from "../src/domain/terrain/grid";
import { connectedDistricts, neighborTile } from "../src/domain/valley-map";
import { districtRasters, reducedTerrainBudget } from "../src/client/render/scene/terrain-residency";

const glyph = Object.fromEntries(Object.entries(groundLegend).map(([char, kind]) => [kind, char]));
const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

function pins(zone: number) {
    const marks = new Map<string, string>();
    const put = ([x, z]: Tile, mark: string) => marks.set(`${x},${z}`, mark);
    put(regions[zone]!.arrival, "@");
    regionLandmarks.filter((pin) => pin.zone === zone).forEach(({ tile }) => put(tile, "L"));
    FORAGE_SPOTS.filter((pin) => pin.zone === zone).forEach(({ tile }) => put(tile, "F"));
    for (const { tile, zone: spawnZone } of species) if (tile && spawnZone === zone) put(tile, "S");
    const arena = districtArena(zone);
    if (arena) put(arena.tile, "A");
    return marks;
}

/** Things worth a look: stairs with no single landing, pins on blocked ground, falls onto dry land. */
function problems(zone: number) {
    const region = regions[zone]!;
    const { terrain, size } = region;
    const found: string[] = [];
    for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
        if (terrain.kind(x, z) !== Ground.Stairs) continue;
        const ups = sides.filter(([dx, dz]) => terrain.level(x + dx, z + dz) === terrain.level(x, z) + 1 && terrain.is(x + dx, z + dz, "walk"));
        if (ups.length !== 1) found.push(`stairs ${x},${z} have ${ups.length} landings`);
    }
    for (const [key, mark] of pins(zone)) {
        const [x, z] = key.split(",").map(Number) as [number, number];
        if (!region.isWalkable(x, z) && !terrain.gate(x, z)) found.push(`${mark} pin ${key} stands on blocked ground`);
    }
    for (const { tile: [x, z], toward: [dx, dz] } of region.falls) {
        if (!terrain.is(x + dx, z + dz, "water")) found.push(`fall ${x},${z} lands on dry ground`);
    }
    return found;
}

function seams(zone: number) {
    const region = regions[zone]!;
    const counts = new Map<string, number>();
    for (let z = 0; z < region.size; z++) for (let x = 0; x < region.size; x++) for (const [dx, dz] of sides) {
        const to = neighborTile({ zone, x, z }, dx, dz);
        if (!to || to.zone === zone) continue;
        const other = regions[to.zone]!;
        const fromGate = region.terrain.gate(x, z), toGate = other.terrain.gate(to.x, to.z);
        if (!(fromGate || region.isWalkable(x, z)) || !(toGate || other.isWalkable(to.x, to.z))) continue;
        if (!canClimb(region.tile(x, z)!, other.tile(to.x, to.z)!)) continue;
        const gates = [...new Set([fromGate, toGate].filter(Boolean))];
        const name = gates.length ? `${other.name} (${gates.join(" + ")})` : other.name;
        counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return [...counts].map(([to, n]) => `${to} ${n}`).join(", ") || "none";
}

const target = process.argv[2];
if (target === "--legend") {
    console.info("Tile  Ground     Access         Traits");
    for (const [name, kind] of Object.entries(Ground)) {
        const { gate, walk, ...traits } = groundTraits[kind];
        const access = gate ? `gate: ${gate}` : walk ? "walk" : "blocked";
        const flags = Object.entries(traits).filter(([, on]) => on).map(([trait]) => trait);
        console.info(`${glyph[kind]}     ${name.padEnd(10)} ${access.padEnd(14)} ${flags.join(", ")}`.trimEnd());
    }
} else if (!target) {
    for (const [zone, region] of regions.entries()) {
        const issues = problems(zone);
        console.log(`${String(zone).padStart(2)} ${region.name.padEnd(18)} levels 0-${region.terrain.maxLevel}  falls ${region.falls.length}  ` +
            `links ${connectedDistricts(zone).length - 1}  crossings: ${seams(zone)}${issues.length ? `  PROBLEMS ${issues.length}` : ""}`);
    }
    const mib = (bytes: number) => `${(bytes / 2 ** 20).toFixed(1)} MiB`;
    const sizes = districtRasters.map(({ bytes }) => bytes);
    console.log(`${regions.length} districts · full terrain canvases ${mib(Math.min(...sizes))}–${mib(Math.max(...sizes))} each, ` +
        `${mib(sizes.reduce((sum, bytes) => sum + bytes, 0))} if all full · ${mib(reducedTerrainBudget)} resident reduced (nominal RGBA)`);
} else {
    const zone = /^\d+$/.test(target) ? Number(target) : regions.findIndex(({ name }) => name.toLowerCase().includes(target.toLowerCase()));
    const region = regions[zone];
    if (!region) throw new Error(`No district matches "${target}".`);
    const marks = pins(zone);
    console.log(`${region.name} (zone ${zone}), origin ${region.origin.join(",")}, ${region.size}x${region.size}`);
    for (let z = 0; z < region.size; z++) {
        let ground = "", levels = "";
        for (let x = 0; x < region.size; x++) {
            ground += marks.get(`${x},${z}`) ?? glyph[region.terrain.kind(x, z)!];
            levels += region.terrain.level(x, z);
        }
        console.log(`${String(z).padStart(2)} ${ground}   ${levels}`);
    }
    console.log(`crossings: ${seams(zone)}`);
    for (const issue of problems(zone)) console.log(`problem: ${issue}`);
}
