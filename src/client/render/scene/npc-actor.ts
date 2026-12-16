import { characters } from "../../../domain/characters";
import { castEnabled } from "../avatar/avatar-cast";
import { spriteHeight, spriteWidth } from "../avatar/avatar-bake";
import { paintAvatarStandIn } from "../avatar/avatar-stand-in";
import { avatarSpriteBox, type AvatarSpriteSink } from "../avatar/avatar-stride-sprite";
import { villagers, villagerOrder, type Villager } from "./villagers";
import type { Tile } from "../../../domain/map";
import { paintAvatarModelSprite } from "../avatar/avatar-sprites";
import { worldTile } from "../../../domain/valley-map";
import { cameraAvatar, ellipse, groundHeight, tileCenter, type DistrictDraw, type SceneState } from "./projection";
import { bakeSceneSprite } from "./scenery";

const badgeScale = 3;
let villagerShadow: HTMLCanvasElement | undefined;
const villagerBadges = new Map<string, { image: HTMLCanvasElement; width: number; height: number }>();
function getVillagerShadow() {
    return villagerShadow ??= bakeSceneSprite(40 * 3, 16 * 3, (ctx) => {
        ctx.scale(3, 3);
        ellipse(ctx, 20, 8, 16, 5.5, "#243b2e60");
    });
}
function getVillagerBadge(name: string) {
    let entry = villagerBadges.get(name);
    if (!entry) {
        const width = name.length * 5 + 12;
        const w = Math.ceil(width) + 2, h = 15;
        const image = bakeSceneSprite(w * badgeScale, h * badgeScale, (ctx) => {
            ctx.scale(badgeScale, badgeScale);
            ctx.fillStyle = "#34443bdd";
            ctx.beginPath();
            ctx.roundRect(1, 1, width, 13, 5);
            ctx.fill();
            ctx.fillStyle = "#f7e7ba";
            ctx.font = "bold 9px system-ui";
            ctx.textAlign = "center";
            ctx.fillText(name, width / 2 + 1, 10);
        });
        entry = { image, width: w, height: h };
        villagerBadges.set(name, entry);
    }
    return entry;
}

/** Locals use the same illustrated mesh and material pipeline as players, with named silhouettes. */
const costumes = new Map<Villager, HTMLCanvasElement>();
let sheet: HTMLImageElement | undefined;
let failed = false;

// Villagers never change heading. Bake their rest frames offline instead of fetching a mesh per resident.
function loadCostumes(invalidate: () => void) {
    if (sheet) return;
    sheet = new Image();
    const width = spriteWidth * 2, height = spriteHeight * 2;
    sheet.onload = () => {
        if (sheet!.width !== width * villagerOrder.length || sheet!.height !== height) failed = true;
        else villagerOrder.forEach((role, column) => {
            costumes.set(role, bakeSceneSprite(width, height, ctx =>
                ctx.drawImage(sheet!, column * width, 0, width, height, 0, 0, width, height)));
        });
        invalidate();
    };
    sheet.onerror = () => { failed = true; invalidate(); };
    sheet.src = new URL("../../../../art/characters/ui/villagers.webp", import.meta.url).href;
}

function paintVillager(state: SceneState, role: Villager, x: number, y: number, hiRes: boolean, emit?: AvatarSpriteSink) {
    const { appearance, style, heading, size } = villagers[role];
    if (failed || !castEnabled(characters[appearance]!.name)) {
        paintAvatarModelSprite(state.context, appearance, style, x, y, size, heading, state.invalidate, undefined, emit, hiRes);
        return;
    }
    loadCostumes(state.invalidate);
    const image = costumes.get(role);
    if (!image) return paintAvatarStandIn(state.context, appearance, style, x, y, size, heading);
    const box = avatarSpriteBox(x, y, size, 1);
    if (emit) emit(image, ...box, 1);
    else state.context.drawImage(image, ...box);
}

/** A villager's name shows while the local player is within this many tiles in each direction. */
const VILLAGER_NAME_RANGE = 3;

/** Show names up close only, so distant badges neither cover shop signs nor clip at the view edge. */
function nearLocalPlayer(state: SceneState, tile: Tile) {
    const own = cameraAvatar(state);
    if (!own) return false;
    // Avatar tracks are already in world tiles; the villager's tile is local to the district being drawn.
    const [vx, vz] = worldTile(state.zone, ...tile);
    return Math.max(Math.abs(own.x - vx), Math.abs(own.z - vz)) <= VILLAGER_NAME_RANGE;
}

/** Stage Iona to the left of the cottage door, inside her interaction tile. */
export const ionaStageOffsetX = -26;

export function villagerActor(state: SceneState, tile: Tile, role: Villager, now: number, hiRes = false): DistrictDraw {
    const { name, size } = villagers[role];
    const iona = role === "iona";
    // Villagers share the interaction tile but stand off its walking centerline.
    const stage: Tile = role === "ellis" ? [tile[0] + .24, tile[1] + .22]
        : role === "vera" ? [tile[0] + .35, tile[1] - .07] : tile;
    const [center, base] = tileCenter(state, stage);
    const x = center + (iona ? ionaStageOffsetX : 0), y = base + 1;
    const lift = groundHeight(state.zone, ...stage);
    const [worldCenter, worldBase] = tileCenter(state, stage, lift);
    const wx = worldCenter + (iona ? ionaStageOffsetX : 0), wy = worldBase + 1;
    const breath = state.motion.matches || state.reducedEffects ? 0 : Math.sin(now / 880 + tile[0]) * .56;
    const marked = state.marker?.[0] === tile[0] && state.marker[1] === tile[1];
    const showBadge = !marked && nearLocalPlayer(state, tile);
    return {
        tile: stage, depth: stage[0] + stage[1] + 1.03, rasterSize: 100,
        atlasPaint: (atlas) => {
            const shadow = getVillagerShadow();
            atlas.add(shadow, [wx - 20, wy + 2 - 8, 40, 0, 0, 16]);
            paintVillager(state, role, wx, wy - breath, hiRes,
                (image, left, top, w, h, alpha, rows) => atlas.add(image, [left, top, w, 0, 0, h], alpha, true, rows));
            if (!showBadge) return;
            const badge = getVillagerBadge(name);
            atlas.add(badge.image, [wx - badge.width / 2, wy - .99 * size - 1, badge.width, 0, 0, badge.height]);
        },
        paint: () => {
            const { context: ctx } = state;
            ellipse(ctx, x, y + 2, size * .23, 5.5, "#243b2e60");
            paintVillager(state, role, x, y - breath, hiRes);
            if (!showBadge) return;
            const width = name.length * 5 + 12;
            ctx.fillStyle = "#34443bdd";
            ctx.beginPath();
            ctx.roundRect(x - width / 2, y - .99 * size, width, 13, 5);
            ctx.fill();
            ctx.fillStyle = "#f7e7ba";
            ctx.font = "bold 9px system-ui";
            ctx.textAlign = "center";
            ctx.fillText(name, x, y - .99 * size + 9);
            ctx.textAlign = "start";
        },
    };
}
