import { districtArena } from "../../../domain/district-arenas";
import { characters, wardrobe } from "../../../domain/characters";
import { Ferry, ferryCrossings, ferrySites } from "../../../domain/ferry-quest";
import { felledIn } from "../../../domain/grove";
import {
    COTTAGE, FORAGE_SPOTS, GARDEN_PLOTS, regions, SEEDS, TOWN_BUILDINGS, Zone,
} from "../../../domain/map";
import { PICKUPS } from "../../../domain/pickups";
import { species } from "../../../domain/progression";
import { Ground } from "../../../domain/terrain/ground";
import { groundPalette } from "../ground-palette";
import { districts } from "../../../domain/valley-map";
import { isWillowCourt } from "../../../domain/willowbank";
import { onCompanionWater } from "../../../domain/offshore";
import { avatarPosition, avatarStridePhase } from "./avatar-motion";
import { displayAvatar, RETRO_TILE, type SceneState } from "./projection";
import { arenaGroundColor } from "./arena-art";
import { TOWN_BUILDING_ROOFS } from "./terrain";
import { paintRetroCourt } from "./willow-retro";

const AFFINITY_COLORS: Record<string, string> = {
    Meadow: "#63a35c",
    Water: "#5a9ab8",
    Dusk: "#846aa8",
    Ember: "#d97252",
};

export function paintRetroWorld(state: SceneState, now: number) {
    const { context, zone } = state;
    const region = regions[zone]!;
    const { size } = region;
    const tilePx = RETRO_TILE;
    const [worldX, worldZ] = districts[zone]!.origin;
    const ox = worldX * tilePx;
    const oy = worldZ * tilePx;

    for (let z = 0; z < size; z++) {
        for (let x = 0; x < size; x++) {
            const px = ox + x * tilePx, py = oy + z * tilePx;
            const kind = region.terrain.kind(x, z)!;
            const level = region.terrain.level(x, z);
            context.fillStyle = region.isWater(x, z) ? ((x + z + Math.floor(now / 500)) % 2 ? "#468996" : "#5197a4")
                : zone === Zone.Willowbank && isWillowCourt(x, z) ? ((x + z) % 2 ? "#baac8f" : "#baad92")
                : groundPalette[kind][(x + z) % 2]!;
            context.fillRect(px, py, tilePx, tilePx);
            // Higher terraces read lighter; a dark lip marks every drop to a lower neighbor.
            if (level) {
                context.fillStyle = `rgba(255, 250, 230, ${Math.min(.32, level * .08)})`;
                context.fillRect(px, py, tilePx, tilePx);
            }
            context.fillStyle = "#1d2a2160";
            if (region.terrain.level(x, z + 1) < level) context.fillRect(px, py + tilePx - 5, tilePx, 5);
            if (region.terrain.level(x + 1, z) < level) context.fillRect(px + tilePx - 4, py, 4, tilePx);
            if (region.terrain.level(x, z - 1) < level) context.fillRect(px, py, tilePx, 2);
            if (region.terrain.level(x - 1, z) < level) context.fillRect(px, py, 2, tilePx);
            if (kind === Ground.Stairs) {
                context.fillStyle = "#8f8a78";
                for (let i = 0; i < 4; i++) context.fillRect(px + 4, py + 4 + i * 7, tilePx - 8, 3);
            }
            context.strokeStyle = "#00000014";
            context.strokeRect(px, py, tilePx, tilePx);
        }
    }

    if (zone === Zone.Willowbank) paintRetroCourt(state, ox, oy);
    const venue = districtArena(zone);
    if (venue) {
        const [x, z] = venue.tile;
        const px = ox + x * tilePx, py = oy + z * tilePx;
        context.fillStyle = arenaGroundColor(venue.rule);
        context.fillRect(px - 5, py - 5, tilePx + 10, tilePx + 10);
        context.strokeStyle = "#566954";
        context.strokeRect(px, py, tilePx, tilePx);
        context.fillStyle = "#795838";
        context.fillRect(px - 6, py - 6, 5, 8);
        context.fillRect(px + tilePx + 1, py - 6, 5, 8);
    }

    if (zone === Zone.Farm) {
        state.garden.forEach((val, idx) => {
            const [gx, gz] = GARDEN_PLOTS[idx]!;
            context.fillStyle = "#7a5337";
            context.fillRect(ox + gx * tilePx + 4, oy + gz * tilePx + 4, tilePx - 8, tilePx - 8);
            if (val > 0) {
                const seed = SEEDS[Math.floor(val / 10) - 1];
                context.fillStyle = val % 10 >= 3 ? (seed?.color ?? "#f2c652") : "#7dc25c";
                context.fillRect(ox + gx * tilePx + 9, oy + gz * tilePx + 9, tilePx - 18, tilePx - 18);
            }
        });
        context.fillStyle = "#b55d45";
        context.fillRect(ox + COTTAGE.x * tilePx, oy + COTTAGE.z * tilePx, tilePx * 1.7, tilePx * 1.6);
    }

    for (const b of TOWN_BUILDINGS) {
        if (b.zone !== Zone.Willowbank && b.zone === zone && state.town[b.id]) {
            const bx = ox + b.tile[0] * tilePx, by = oy + b.tile[1] * tilePx;
            context.fillStyle = "#ead7b4";
            context.fillRect(bx + 3, by + 10, tilePx - 6, tilePx - 12);
            context.fillStyle = TOWN_BUILDING_ROOFS[b.id].roof;
            context.fillRect(bx + 1, by + 2, tilePx - 2, 10);
            context.fillStyle = "#63412d";
            context.fillRect(bx + 12, by + 20, 8, 10);
            context.fillStyle = "#ffe699";
            context.fillRect(bx + 6, by + 14, 5, 5);
            context.fillRect(bx + 21, by + 14, 5, 5);
        }
    }

    FORAGE_SPOTS.forEach((spot, i) => {
        if (spot.zone !== zone || (state.collectedForage & (1 << i)) || ("rainOnly" in spot && state.weatherMode !== "rain")) return;
        context.fillStyle = "#f4cb68";
        context.fillRect(ox + spot.tile[0] * tilePx + 10, oy + spot.tile[1] * tilePx + 10, 12, 12);
    });
    PICKUPS.forEach((pickup, i) => {
        if (pickup.zone !== zone || (state.pickups & (1 << i))) return;
        const px = ox + pickup.tile[0] * tilePx + 10;
        const py = oy + pickup.tile[1] * tilePx + 10;
        context.fillStyle = "#f4ebd0";
        context.fillRect(px, py, 12, 12);
        context.fillStyle = pickup.reward.kind === "charm" ? "#6eb0a2" : "#e5b84b";
        context.fillRect(px, py, 12, 6);
    });

    for (const [idx, creature] of species.entries()) {
        if (!creature.tile || creature.zone !== zone) continue;
        const hop = state.motion.matches ? 0 : Math.round(Math.abs(Math.sin(now / 380 + idx)) * 3);
        const cx = ox + creature.tile[0] * tilePx + 8;
        const cy = oy + creature.tile[1] * tilePx + 9 - hop;
        context.fillStyle = AFFINITY_COLORS[creature.affinity] ?? "#e3ba60";
        context.fillRect(cx, cy, 16, 14);
        context.fillRect(cx + 2, cy - 4, 4, 4);
        context.fillRect(cx + 10, cy - 4, 4, 4);
        context.fillStyle = "#1d1a19";
        context.fillRect(cx + 4, cy + 4, 2, 2);
        context.fillRect(cx + 10, cy + 4, 2, 2);
    }

    const felled = felledIn(state.felled, zone);
    for (const [idx, [x, z]] of region.trees.entries()) {
        const tx = ox + Math.floor(x) * tilePx;
        const ty = oy + Math.floor(z) * tilePx;
        if (felled.has(idx)) {
            context.fillStyle = "#8f6948";
            context.fillRect(tx + 10, ty + 18, 12, 8);
            continue;
        }
        context.fillStyle = "#5c422c";
        context.fillRect(tx + 12, ty + 18, 8, 12);
        context.fillStyle = "#315b3e";
        context.fillRect(tx + 4, ty + 4, 24, 18);
        context.fillStyle = "#4d7d52";
        context.fillRect(tx + 6, ty + 2, 18, 12);
    }

    const resident = zone === Zone.LanternReach ? ferrySites.nessa : zone === Zone.Mistwood ? ferrySites.alder : undefined;
    if (resident) {
        const [x, z] = resident.tile;
        context.fillStyle = zone === Zone.LanternReach ? "#446b69" : "#677247";
        context.fillRect(ox + x * tilePx + 7, oy + z * tilePx + 12, 18, 15);
        context.fillStyle = zone === Zone.LanternReach ? "#926444" : "#d7a072";
        context.fillRect(ox + x * tilePx + 10, oy + z * tilePx + 4, 12, 10);
    }

    const signal = state.ferry === Ferry.Creek
        ? zone === Zone.LanternReach ? ferryCrossings.creek.from : zone === Zone.Mistwood ? ferryCrossings.creek.to : undefined
        : state.ferry === Ferry.Ridge
          ? zone === Zone.Willowbank ? ferryCrossings.ridge.from : zone === Zone.Mistwood ? ferryCrossings.ridge.to : undefined
          : undefined;
    if (signal) {
        const [x, z] = signal;
        context.fillStyle = "#7b563b";
        context.fillRect(ox + x * tilePx + 13, oy + z * tilePx + 7, 6, 21);
        context.fillStyle = "#ffe2a0";
        context.fillRect(ox + x * tilePx + 9, oy + z * tilePx + 3, 14, 10);
    }

    for (const [slot, confirmed] of state.avatars) {
        const track = displayAvatar(state, slot, confirmed);
        if (track.zone !== zone) continue;
        const [ax, az] = avatarPosition(track, now, state.motion.matches);
        const riding = onCompanionWater({ zone, x: Math.round(ax - worldX), z: Math.round(az - worldZ) });
        const walking = !riding && !state.motion.matches && (ax !== track.x || az !== track.z);
        const stride = walking ? Math.round(Math.cos(avatarStridePhase(track, ax, az, now) * Math.PI * 2) * 2) : 0;
        const px = ax * tilePx + 6;
        const py = az * tilePx + (riding ? -4 : 3);
        const baseChar = characters[track.appearance];
        const coatHex = wardrobe.coat[track.style.coat]?.color || baseChar?.coat || "#c87250";
        const hairHex = wardrobe.hair[track.style.hair]?.color || baseChar?.hair || "#342724";
        const skinHex = wardrobe.skin[track.style.skin]?.color || baseChar?.skin || "#e4b68c";
        if (riding) {
            context.fillStyle = "#d6f4df";
            context.fillRect(px - 4, py + 27, 30, 3);
            context.fillStyle = "#62a69c";
            context.fillRect(px, py + 23, 22, 6);
        } else if (track.activeCompanion) {
            const bx = px - (track.direction === 1 ? 14 : track.direction === 3 ? -16 : 12);
            const by = py + 12 - (state.motion.matches ? 0 : Math.round(Math.abs(Math.sin(now / 340 + slot)) * 2));
            context.fillStyle = track.companionShiny ? "#ffe292" : "#62a69c";
            context.fillRect(bx, by, 10, 10);
            context.fillStyle = "#1d1a19";
            context.fillRect(bx + 2, by + 3, 2, 2);
            context.fillRect(bx + 6, by + 3, 2, 2);
        }
        context.fillStyle = "#1b241e";
        context.fillRect(px - 1, py - 1, 22, 27);
        context.fillStyle = coatHex;
        context.fillRect(px + 2, py + 12, 16, 10);
        // Subtle belt & collar trim so outfits read crisply at retro scale.
        context.fillStyle = "#3b2b22";
        context.fillRect(px + 2, py + 18, 16, 1);
        if (track.direction === 0) {
            context.fillStyle = "#dfd6c5";
            context.fillRect(px + 8, py + 12, 4, 2);
        }
        if (track.style.neckwear === 1 || track.style.accessory === 5) {
            context.fillStyle = "#6d3741";
            context.fillRect(px + 3, py + 12, 14, 2);
            context.fillRect(px + 12, py + 14, 2, 3);
        } else if (track.style.neckwear > 0 || track.style.accessory === 2 || track.style.accessory === 9) {
            context.fillStyle = track.style.neckwear === 3 || track.style.accessory === 9 ? "#f4efe6" : "#e3bc68";
            context.fillRect(px + 6, py + 12, 8, 1);
        }
        if (track.style.bag > 0 || track.style.accessory === 3) {
            context.fillStyle = "#c8a35c";
            context.fillRect(px + 5, py + 13, 2, 2);
            context.fillRect(px + 9, py + 15, 2, 2);
            context.fillStyle = track.style.bag === 2 ? "#5c5940" : "#8b3b42";
            context.fillRect(px + 14, py + 16, 4, 4);
        }
        context.fillStyle = "#2b2a32";
        context.fillRect(px + 4, py + 22 + Math.max(0, stride), 5, 4);
        context.fillRect(px + 11, py + 22 + Math.max(0, -stride), 5, 4);
        if (track.style.footwear > 0 || track.style.shoeDye > 0) {
            context.fillStyle = wardrobe.shoeDye[track.style.shoeDye]?.color || "#55382d";
            context.fillRect(px + 4, py + 24 + Math.max(0, stride), 5, 2);
            context.fillRect(px + 11, py + 24 + Math.max(0, -stride), 5, 2);
        }
        const eyes = track.direction === 0 ? [6, 12] : track.direction === 1 ? [13] : track.direction === 3 ? [5] : [];
        context.fillStyle = eyes.length ? skinHex : hairHex;
        context.fillRect(px + 4, py + 4, 12, 9);
        context.fillStyle = hairHex;
        context.fillRect(px + 3, py + 1, 14, 5);
        if (track.direction === 1 || track.direction === 3) {
            context.fillRect(px + (track.direction === 1 ? 4 : 13), py + 5, 3, 7);
        }
        if (track.style.headwear >= 2) {
            context.fillStyle = wardrobe.hatDye[track.style.hatDye]?.color || coatHex;
            context.fillRect(px + 1, py - 2, 18, 4);
            context.fillStyle = "#2b2420";
            context.fillRect(px + 3, py + 1, 14, 1);
        }
        context.fillStyle = "#1d1a19";
        for (const x of eyes) context.fillRect(px + x, py + 8, 2, 2);
        if (eyes.length && (track.style.eyewear > 0 || track.style.accessory === 4 || track.style.accessory === 6)) {
            context.fillStyle = track.style.eyewear === 2 || track.style.accessory === 4 ? "#492c21" : "#6c5448";
            for (const x of eyes) context.fillRect(px + x - 1, py + 7, 4, 1);
            if (eyes.length === 2) context.fillRect(px + 8, py + 8, 4, 1);
        }
        if (slot === state.ownSlot) {
            context.fillStyle = "#1b241e";
            context.fillRect(px + 3, py + 28, 14, 4);
            context.fillStyle = "#ffe292";
            context.fillRect(px + 4, py + 29, 12, 2);
        } else {
            context.fillStyle = "#fff5ca";
            context.font = "bold 9px monospace";
            context.textAlign = "center";
            context.fillText(baseChar?.name ?? "P", px + 10, py - 5);
        }
    }
}
