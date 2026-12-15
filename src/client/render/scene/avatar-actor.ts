import { characters } from "../../../domain/characters";
import { SPAWN_TILES } from "../../../domain/map";
import { isLegendarySpecies } from "../../../domain/legendary";
import { dewfinIndex, onCompanionWater } from "../../../domain/offshore";
import { districtTile } from "../../../domain/valley-map";
import { Zone } from "../../../domain/zone";
import { paintAvatarModelSprite } from "../avatar/avatar-sprites";
import { companionSprite } from "../creature-view";
import { projectedHeading, SX, SY } from "./heading";
import { avatarHeading, avatarStride, type AvatarTrack } from "./avatar-motion";
import { ellipse, projectWorld, TOOL_ANIMATION_MS, type SceneState } from "./projection";
import { bakeSceneSprite } from "./scenery";

/** Sprite height in Storybook world units before camera zoom. */
export const localAvatarSize = 74;

/** Paint one interpolated avatar and its local footing or guest nameplate. */
export function paintAvatar(state: SceneState, slot: number, track: AvatarTrack, x: number, z: number, now: number, lift = 0, hiRes = false) {
    const { context } = state;
    const [tileX, py] = projectWorld(x + 0.5, z + 0.5, lift);
    const own = slot === state.ownSlot;
    // Keep the guest offset within the same visual spread as seat capacity changes.
    const px = own ? tileX : tileX + (slot / (SPAWN_TILES.length - 1) - .5) * 21;
    const size = own ? localAvatarSize : 66;
    const tile = (track.zone === Zone.Coast || track.zone === Zone.Shellbank) && districtTile(Math.round(x), Math.round(z));
    const riding = Boolean(tile && onCompanionWater(tile));
    const moving = x !== track.x || z !== track.z;
    const direction = state.motion.matches ? track.direction : avatarHeading(track, now);
    const stride = !riding && !state.motion.matches ? avatarStride(track, x, z, lift, now, own && !state.reducedEffects) : undefined;
    const toolTime = Math.max(0, (now - track.toolStartedAt) / TOOL_ANIMATION_MS);
    const showTool = !state.motion.matches && track.toolUse > 0 && toolTime < 1;
    const [dx, dy] = projectedHeading(direction);

    const { atlasImage } = state;
    if (riding) {
        ellipse(context, px - dx / SX * 9, py - dy / SY * 5 + 6, 23, 5, "#d6f4e39c");
        state.atlasPrimitives?.();
        const mount = companionSprite(dewfinIndex, track.activeCompanion === dewfinIndex + 1 && Boolean(track.companionShiny));
        if (atlasImage) atlasImage(mount, px - 24, py - 35, 48, 48, 1);
        else context.drawImage(mount, px - 24, py - 35, 48, 48);
    } else if (atlasImage) {
        const footprint = actorFootprint(own ? "local" : "guest");
        atlasImage(footprint.image, px - footprint.width / 2, py + 2 - footprint.height / 2, footprint.width, footprint.height, 1);
    } else paintFootprint(context, px, py + 2, own ? "local" : "guest");
    const contact = (stride?.phase ?? 0) * 2 % 1;
    if (stride && moving && track.running && !state.reducedEffects && contact < .35) {
        ellipse(context, px - dx / SX * 9, py - dy / SY * 4 + 2, 2 + contact * 6, 1.3, "#e8dec273");
        state.atlasPrimitives?.();
    }
    if (track.activeCompanion && !riding) {
        const trailX = -dx / SX * 26 - 12;
        const trailY = -dy / SY * 8;
        const fBob = state.motion.matches ? 0 : Math.sin(now / 360 + slot) * 2.2;
        const shadowX = px + trailX + 12, shadowY = py + trailY + 2;
        const id = track.activeCompanion - 1;
        const sprite = companionSprite(id, Boolean(track.companionShiny));
        const size = isLegendarySpecies(id) ? 45 : 30;
        const left = px + trailX + 10 - size / 2;
        const top = py + trailY + 3 - size - fBob;
        const footing = track.companionShiny ? "shiny" : "companion";
        if (atlasImage) {
            const shadow = actorFootprint(footing);
            atlasImage(shadow.image, shadowX - shadow.width / 2, shadowY - shadow.height / 2, shadow.width, shadow.height, 1);
            atlasImage(sprite, left, top, size, size, 1);
        } else {
            paintFootprint(context, shadowX, shadowY, footing);
            context.drawImage(sprite, left, top, size, size);
        }
    }
    context.save();
    context.translate(px, py - (riding ? 13 : 0));
    if (showTool && (!stride || !moving)) context.rotate(Math.sin(toolTime * Math.PI) * .13);
    const spriteReady = paintAvatarModelSprite(context, track.appearance, track.style, 0, 0, size, direction, state.invalidate,
        stride, atlasImage, hiRes);
    if (showTool) {
        const tool = track.toolUse % 4;
        ellipse(context, 13, -26, 8, 5, tool === 2 ? "#6598a9" : tool === 1 ? "#a97546" : "#dca34d", -.25);
        for (const dx of [-4, 0, 4]) ellipse(context, 17 + dx, -18 + toolTime * 16, 1.6, 2.5,
            tool === 2 ? "#a0d1df" : "#ead29b", .2);
    }
    context.restore();

    if (showTool || !spriteReady) state.atlasPrimitives?.();
    if (own) return;
    const label = characters[track.appearance]?.name ?? "Friend";
    const badgeY = py - size * 1.04;
    if (atlasImage) {
        const image = avatarBadge(label);
        atlasImage(image, px - image.width / 2, badgeY - 2, image.width, image.height, 1);
    } else paintAvatarBadge(context, label, px, badgeY);
}

type Footing = "local" | "guest" | "companion" | "shiny";
const footprintColors = { local: "#23392c6e", guest: "#23392c6e", companion: "#23392c50", shiny: "#ffe292" } as const;
const footprintRadii = { local: [74 * .24, 74 * .09], guest: [66 * .24, 66 * .09], companion: [10, 4], shiny: [12, 5] } as const;

function paintFootprint(ctx: CanvasRenderingContext2D, x: number, y: number, kind: Footing) {
    if (kind === "local") paintLocalFooting(ctx, x, y);
    const [rx, ry] = footprintRadii[kind];
    ellipse(ctx, x, y, rx, ry, footprintColors[kind]);
}

const footprintScale = 4;
const footprints = new Map<Footing, { image: HTMLCanvasElement; width: number; height: number }>();
function actorFootprint(kind: Footing) {
    let entry = footprints.get(kind);
    if (!entry) {
        const [rx, ry] = kind === "local" ? [21, 9] : footprintRadii[kind];
        const width = 2 * (Math.ceil(rx) + 1), height = 2 * (Math.ceil(ry) + 1);
        const image = bakeSceneSprite(width * footprintScale, height * footprintScale, (ctx) => {
            ctx.scale(footprintScale, footprintScale);
            paintFootprint(ctx, width / 2, height / 2, kind);
        });
        entry = { image, width, height };
        footprints.set(kind, entry);
    }
    return entry;
}

function paintLocalFooting(context: CanvasRenderingContext2D, x: number, y: number) {
    context.save();
    context.beginPath();
    context.ellipse(x, y, 19, 7, 0, 0, Math.PI * 2);
    context.strokeStyle = "#2a372c";
    context.lineWidth = 3;
    context.stroke();
    context.strokeStyle = "#ffe292";
    context.lineWidth = 1.4;
    context.stroke();
    context.restore();
}

function paintAvatarBadge(context: CanvasRenderingContext2D, label: string, x: number, y: number) {
    const half = 12 + label.length * 2.7;
    context.fillStyle = "#2f4340e6";
    context.strokeStyle = "#d8dfc770";
    context.lineWidth = 1;
    context.beginPath();
    context.roundRect(x - half, y, half * 2, 17, 7);
    context.fill();
    context.stroke();
    context.fillStyle = "#fff5ca";
    context.font = "bold 11px system-ui";
    context.textAlign = "center";
    context.fillText(label, x, y + 12);
}

const avatarBadges = new Map<string, HTMLCanvasElement>();

function avatarBadge(label: string) {
    const cached = avatarBadges.get(label);
    if (cached) return cached;
    const width = Math.ceil(2 * (12 + label.length * 2.7 + 2));
    const canvas = bakeSceneSprite(width, 21, (ctx) => paintAvatarBadge(ctx, label, width / 2, 2));
    avatarBadges.set(label, canvas);
    return canvas;
}
