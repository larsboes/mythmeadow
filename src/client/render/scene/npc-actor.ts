import { readWardrobe } from "../../../domain/characters";
import type { Tile } from "../../../domain/map";
import { paintAvatarModelSprite } from "../avatar/avatar-sprites";
import type { Heading } from "./heading";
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
const villagers = {
    iona: { name: "Iona", appearance: 5, heading: 0, size: 70,
        style: readWardrobe({ top: 7, coat: 7, outerwear: 2, outerDye: 3, hair: 8, hairStyle: 10,
            headwear: 5, hatDye: 4, eyewear: 1, earrings: 2, face: 1, footwear: 1 }) },
    ellis: { name: "Ellis Vale", appearance: 0, heading: 1, size: 70,
        style: readWardrobe({ top: 8, coat: 5, hairStyle: 4, headwear: 4, hatDye: 4, face: 2,
            marks: 3, brows: 3, footwear: 2, trousers: 1 }) },
    vera: { name: "Vera Ash", appearance: 3, heading: 1, size: 68,
        style: readWardrobe({ top: 7, coat: 6, hair: 6, hairStyle: 3, headwear: 1, face: 2,
            bottom: 1, earrings: 1, eyewear: 1, neckwear: 2, footwear: 1 }) },
    nessa: { name: "Nessa", appearance: 2, heading: 0, size: 69,
        style: readWardrobe({ top: 14, coat: 2, hair: 8, hairStyle: 12, headwear: 3, hatDye: 2,
            marks: 1, outerwear: 1, outerDye: 2, footwear: 5, bag: 2 }) },
    alder: { name: "Alder", appearance: 4, heading: 1, size: 70,
        style: readWardrobe({ top: 16, coat: 4, hair: 7, hairStyle: 9, headwear: 1, face: 2,
            marks: 3, brows: 3, neckwear: 1, footwear: 6, bag: 2 }) },
} as const satisfies Record<string, { name: string; appearance: number; heading: Heading; size: number; style: ReturnType<typeof readWardrobe> }>;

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

export function villagerActor(state: SceneState, tile: Tile, role: keyof typeof villagers, now: number, hiRes = false): DistrictDraw {
    const { name, appearance, heading, size, style } = villagers[role];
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
            paintAvatarModelSprite(state.context, appearance, style, wx, wy - breath, size, heading, state.invalidate,
                undefined, (image, left, top, w, h, alpha, rows) => atlas.add(image, [left, top, w, 0, 0, h], alpha, true, rows), hiRes);
            if (!showBadge) return;
            const badge = getVillagerBadge(name);
            atlas.add(badge.image, [wx - badge.width / 2, wy - .99 * size - 1, badge.width, 0, 0, badge.height]);
        },
        paint: () => {
            const { context: ctx } = state;
            ellipse(ctx, x, y + 2, size * .23, 5.5, "#243b2e60");
            paintAvatarModelSprite(ctx, appearance, style, x, y - breath, size, heading, state.invalidate);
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
