import { paintAvatarModelSprite } from "./avatar-render";
import { characters, readWardrobe, wardrobeFields, type Wardrobe } from "./characters";
import { creatureSprites, drawCreature, wildSprite } from "./creature-view";
import { Channel, CROSSING, DRY_BED, FARM_CHANNEL, Form, IONA, OFFERING_STONE, distance, REED_BANK, SLUICE, Stage, TRACKS, type StoryState } from "./story";
import type { PlayerPosition } from "./farm";
import { species } from "./progression";
import {
    BUSHES, COTTAGE, CROP_TILE, FARM_GATE, FARM_SIZE, isPath, isReachBridge, isReachPath,
    isReachWater, isTrailBridge, isTrailPath, isTrailWater, isWater, REACH_ENTRY, REACH_SIZE,
    REACH_TREES, regionLandmarks, TRAIL_CROSSING, TRAIL_GATE, TRAIL_SIZE, TRAIL_TREES,
    TREES, styleShops, type Tile, WILLOW_EXIT, Zone,
} from "./map";

type Point = [number, number];
type Draw = { depth: number; paint: () => void };
type FarmView = "preview" | "ready" | "harvested";

const WIDTH = 1040;
const HEIGHT = 660;
const STEP_ANIMATION_MS = 130;

type AvatarTrack = {
    fromX: number;
    fromZ: number;
    x: number;
    z: number;
    startedAt: number;
    appearance: number;
    style: Wardrobe;
    activeCompanion: number;
    direction: number;
};

export function mountFarmScene(canvas: HTMLCanvasElement, harvest: () => void) {
    const context = canvas.getContext("2d")!;
    const still = document.createElement("canvas");
    still.width = WIDTH;
    still.height = HEIGHT;
    const background = still.getContext("2d")!;
    const layers: Draw[] = [];
    const sprites = creatureSprites();
    let story: StoryState | undefined;
    let marker: Tile | undefined;
    let zone: number = Zone.Farm;
    let discovered = 0;

    function project(x: number, z: number, height = 0): Point {
        if (zone === Zone.LanternReach) return [520 + (x - z) * 26, 97 + (x + z) * 13 - height];
        if (zone === Zone.Willowbank) return [520 + (x - z) * 33, 107 + (x + z) * 16 - height];
        return [520 + (x - z) * 45, 120 + (x + z) * 23 - height];
    }
    let view: FarmView = "preview";
    let hovered = false;
    let dirty = true;
    let ownSlot: number | undefined;
    let canReachCrop = false;
    const avatars = new Map<number, AvatarTrack>();

    function shape(ctx: CanvasRenderingContext2D, points: Point[], color: string) {
        ctx.beginPath();
        ctx.moveTo(...points[0]!);
        for (const point of points.slice(1)) ctx.lineTo(...point);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
    }

    function ellipse(
        ctx: CanvasRenderingContext2D, x: number, y: number,
        width: number, height: number, color: string, angle = 0,
    ) {
        ctx.beginPath();
        ctx.ellipse(x, y, width, height, angle, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
    }

    function diamond(ctx: CanvasRenderingContext2D, x: number, z: number, color: string, inset = 0) {
        shape(ctx, [
            project(x + inset, z + inset), project(x + 1 - inset, z + inset),
            project(x + 1 - inset, z + 1 - inset), project(x + inset, z + 1 - inset),
        ], color);
    }

    function place(x: number, z: number, paint: () => void) {
        layers.push({ depth: x + z, paint });
    }

    function tree(x: number, z: number, size: number) {
        const [px, py] = project(x, z);
        place(x, z, () => {
            ellipse(context, px + 12, py + 2, size * 0.68, size * 0.26, "#294e3760");
            context.fillStyle = "#684532";
            context.fillRect(px - 5, py - size * 1.03, 10, size * 1.04);
            ellipse(context, px, py - size * 1.05, size * 0.55, size * 0.65, "#315a43");
            ellipse(context, px - size * 0.23, py - size * 1.20, size * 0.39, size * 0.49, "#4c7952");
            ellipse(context, px + size * 0.20, py - size * 1.07, size * 0.34, size * 0.41, "#63895b");
            ellipse(context, px - size * 0.1, py - size * 1.42, size * 0.28, size * 0.24, "#81a66d");
        });
    }

    function cottage() {
        const { x, z, width, depth } = COTTAGE;
        const base = 58;
        const ridge = 103;
        const corner = (dx: number, dz: number, y = 0) => project(x + dx, z + dz, y);
        place(x + width, z + depth, () => {
            shape(context, [corner(width, 0), corner(width, depth), corner(width, depth, base), corner(width, 0, base)], "#bd8f66");
            shape(context, [corner(0, depth), corner(width, depth), corner(width, depth, base), corner(0, depth, base)], "#e1bd89");
            shape(context, [corner(0, depth, base), corner(width, depth, base), corner(width / 2, depth, ridge)], "#c79f77");
            shape(context, [corner(0, 0, base), corner(width / 2, 0, ridge), corner(width / 2, depth, ridge), corner(0, depth, base)], "#b9684a");
            shape(context, [corner(width / 2, 0, ridge), corner(width, 0, base), corner(width, depth, base), corner(width / 2, depth, ridge)], "#914b3c");
            shape(context, [corner(0.61, depth + 0.01), corner(1.01, depth + 0.01), corner(1.01, depth + 0.01, 37), corner(0.61, depth + 0.01, 37)], "#634636");
            shape(context, [corner(width + 0.01, 0.51, 21), corner(width + 0.01, 1.05, 21), corner(width + 0.01, 1.05, 43), corner(width + 0.01, 0.51, 43)], "#f3d484");
        });
    }

    function paintBackground() {
        const sky = background.createLinearGradient(0, 0, 0, HEIGHT);
        sky.addColorStop(0, "#d6e3ce");
        sky.addColorStop(1, "#a6c4a6");
        background.fillStyle = sky;
        background.fillRect(0, 0, WIDTH, HEIGHT);
        const [left, right, front] = [project(0, FARM_SIZE), project(FARM_SIZE, 0), project(FARM_SIZE, FARM_SIZE)];
        const lowered = ([x, y]: Point): Point => [x, y + 32];
        ellipse(background, 533, 493, 350, 107, "#587d6450");
        shape(background, [left, front, lowered(front), lowered(left)], "#7c644b");
        shape(background, [front, right, lowered(right), lowered(front)], "#63533f");
        const grass = ["#81a36b", "#88a973", "#8dad76", "#79a36a", "#86a870"];
        for (let z = 0; z < FARM_SIZE; z++) {
            for (let x = 0; x < FARM_SIZE; x++) {
                const trail = isPath(x, z);
                const water = isWater(x, z);
                const shade = (x * 3 + z * 7) % grass.length;
                diamond(background, x, z, water ? (z % 2 ? "#6aa49a" : "#73ada2") :
                    trail ? (shade < 2 ? "#cabb89" : "#c2b282") : grass[shade]!);
                const [px, py] = project(x + 0.5, z + 0.5);
                if (water) {
                    ellipse(background, px + 9, py - 2, 14, 1.25, "#cbe5cf90", 0.24);
                    ellipse(background, px - 10, py + 5, 8, 1, "#e1efce80", 0.24);
                } else if (!trail && (x + z) % 3 === 1) {
                    for (let dot = 0; dot < 3; dot++) {
                        ellipse(background, px + dot * 8 - 8, py + ((dot * 5 + x) % 8) - 5, 2, 1.5, "#d6d79f");
                    }
                }
            }
        }

        for (const [x, z, size] of TREES) tree(x, z, size);
        cottage();
        for (const [x, z] of [[4, 5], [4, 6], [5, 5], [5, 6], CROP_TILE, [6, 6]]) {
            diamond(background, x, z, "#715741", 0.04);
            diamond(background, x, z, "#9f7553", 0.105);
            for (const offset of [0.27, 0.52, 0.75]) {
                background.beginPath();
                background.moveTo(...project(x + offset, z + 0.15));
                background.lineTo(...project(x + offset, z + 0.85));
                background.strokeStyle = "#785640";
                background.lineWidth = 2;
                background.stroke();
            }
        }
        for (const [x, z] of BUSHES) {
            place(x, z, () => {
                const [px, py] = project(x, z);
                ellipse(context, px, py, 15, 6, "#466c4b66");
                ellipse(context, px, py - 7, 14, 8, "#4c7952");
                for (const [ox, oy] of [[-7, -5], [1, -10], [7, -4]] as Point[]) {
                    ellipse(context, px + ox, py + oy, 2.4, 2.4, "#f4de99");
                }
            });
        }
    }

    const [cropX, cropY] = project(CROP_TILE[0] + 0.5, CROP_TILE[1] + 0.5);
    function paintTrail() {
        const reach = zone === Zone.LanternReach;
        const size = reach ? REACH_SIZE : TRAIL_SIZE;
        const sky = background.createLinearGradient(0, 0, 0, HEIGHT);
        sky.addColorStop(0, reach ? "#f4deb0" : "#d3dfcc");
        sky.addColorStop(1, reach ? "#a4ad91" : "#869f87");
        background.fillStyle = sky;
        background.fillRect(0, 0, WIDTH, HEIGHT);
        ellipse(background, 530, 481, 364, 104, "#465f4f50");
        const left = project(0, size), front = project(size, size);
        const right = project(size, 0);
        const lowered = ([x, y]: Point): Point => [x, y + 27];
        shape(background, [left, front, lowered(front), lowered(left)], "#76614d");
        shape(background, [front, right, lowered(right), lowered(front)], "#5f5744");
        const grasses = reach ? ["#9ba568", "#a7aa73", "#939e67", "#a4a674"] :
            ["#779867", "#81a474", "#809c6b", "#8ca980"];
        for (let z = 0; z < size; z++) {
            for (let x = 0; x < size; x++) {
                const swatch = (x * 17 + z * 23) % grasses.length;
                const bridge = reach ? isReachBridge(x, z) : isTrailBridge(x, z) && x >= 7;
                const water = (reach ? isReachWater(x, z) : isTrailWater(x, z)) && !bridge;
                const path = reach ? isReachPath(x, z) : isTrailPath(x, z);
                diamond(background, x, z, bridge ? "#ad8d61" : water ? "#679da2" :
                    path ? (reach ? "#cfb689" : "#b9b18d") : grasses[swatch]!);
                const [px, py] = center([x, z]);
                if (bridge) {
                    ellipse(background, px - 8, py + 2, 12, 1.4, "#e1bd88", .36);
                    ellipse(background, px + 6, py - 4, 12, 1.4, "#755a44", .36);
                } else if (water) {
                    ellipse(background, px + 3, py - 1, 13, 1.1, "#c4e0c784", .22);
                } else if (!path && (x * 4 + z) % 5 === 0) {
                    ellipse(background, px + 6, py, 2, 2, "#e4d0a1");
                    ellipse(background, px - 4, py - 6, 1.7, 1.7, "#e9b99b");
                }
            }
        }
        for (const [x, z, height] of reach ? REACH_TREES : TRAIL_TREES) tree(x, z, height);
        if (!reach) for (const shop of styleShops) {
            const [x, z] = shop.tile;
            const corner = (dx: number, dz: number, y = 0) => project(x + dx, z + dz, y);
            const [px, py] = center(shop.tile);
            place(x + .88, z + .88, () => {
                const a = .10, b = .90, top = 43, ridge = 68;
                ellipse(context, px + 7, py + 7, 28, 9, "#344c3b66");
                shape(context, [corner(b, a), corner(b, b), corner(b, b, top), corner(b, a, top)], "#a98969");
                shape(context, [corner(a, b), corner(b, b), corner(b, b, top), corner(a, b, top)], "#dfc39c");
                shape(context, [corner(a, b, top), corner(b, b, top), corner(.5, b, ridge)], "#c1a181");
                shape(context, [corner(a, a, top), corner(.5, a, ridge), corner(.5, b, ridge), corner(a, b, top)], shop.roof);
                shape(context, [corner(.5, a, ridge), corner(b, a, top), corner(b, b, top), corner(.5, b, ridge)], shop.awning);
                shape(context, [corner(.24, b, 17), corner(.52, b, 17), corner(.52, b, 32), corner(.24, b, 32)], "#f7d88f");
                shape(context, [corner(.63, b), corner(.82, b), corner(.82, b, 26), corner(.63, b, 26)], "#503f37");
                const [sx, sy] = corner(.42, b, 47);
                context.fillStyle = "#423631";
                context.fillRect(sx - 22, sy - 9, 44, 16);
                context.fillStyle = "#f5dfb8";
                context.font = "bold 10px system-ui";
                context.textAlign = "center";
                context.fillText(shop.sign, sx, sy + 3);
                context.textAlign = "start";
            });
        }
        if (reach) {
            for (const tile of [[6, 5], [8, 7], [10, 10], [12, 10], [13, 11]] as Tile[]) {
                const [x, y] = center(tile);
                place(tile[0] + .5, tile[1] + .5, () => {
                    context.fillStyle = "#6c523a";
                    context.fillRect(x - 2, y - 20, 4, 19);
                    ellipse(context, x, y - 22, 7, 7, "#c38b55");
                    ellipse(context, x, y - 23, 4, 5, "#f6d490");
                });
            }
        }
        for (const [index, landmark] of regionLandmarks.entries()) {
            if (landmark.zone !== zone) continue;
            const [x, z] = landmark.tile;
            const [px, py] = center(landmark.tile);
            place(x + .5, z + .5, () => {
                ellipse(context, px, py, 19, 8, "#4b665c7a");
                shape(context, [[px - 14, py], [px - 10, py - 25], [px + 3, py - 31],
                    [px + 12, py - 17], [px + 13, py]], ["#8fa9a0", "#a7aaa1", "#9aa596", "#b79c79", "#9a9388"][index]!);
                context.fillStyle = "#597066";
                context.fillRect(px - 4, py - 17, 11, 2);
                context.fillRect(px - 2, py - 11, 8, 2);
                if (discovered & (1 << index)) ellipse(context, px + 6, py - 25, 4, 4, "#ead29b");
            });
        }
    }

    paintBackground();
    const motion = matchMedia("(prefers-reduced-motion: reduce)");

    function avatarPosition(track: AvatarTrack, now: number): Point {
        const progress = motion.matches ? 1 :
            Math.max(0, Math.min(1, (now - track.startedAt) / STEP_ANIMATION_MS));
        return [
            track.fromX + (track.x - track.fromX) * progress,
            track.fromZ + (track.z - track.fromZ) * progress,
        ];
    }

    function paintAvatar(slot: number, track: AvatarTrack, x: number, z: number) {
        const [tileX, py] = project(x + 0.5, z + 0.5);
        const px = tileX + (slot - 1.5) * 7;
        if (track.activeCompanion) {
            const follower = wildSprite(track.activeCompanion - 1);
            context.drawImage(sprites[follower]!, px + 3, py - 30, 34, 34);
        }
        paintAvatarModelSprite(context, track.appearance, track.style, px, py,
            zone === Zone.Farm ? 62 : 51, track.direction);
        const label = slot === ownSlot ? "You" : characters[track.appearance]?.name ?? "Friend";
        const half = 12 + label.length * 2.7;
        context.fillStyle = slot === ownSlot ? "#264331" : "#344744";
        context.beginPath();
        context.roundRect(px - half, py - 64, half * 2, 17, 7);
        context.fill();
        context.fillStyle = "#fff5ca";
        context.font = "bold 11px system-ui";
        context.textAlign = "center";
        context.fillText(label, px, py - 52);
    }

    function sign(tile: Tile, label: string) {
        const [x, y] = center(tile);
        context.fillStyle = "#614e36";
        context.fillRect(x - 2, y - 21, 4, 23);
        context.fillStyle = "#d9bf82";
        context.beginPath();
        context.roundRect(x - 37, y - 29, 74, 16, 4);
        context.fill();
        context.fillStyle = "#453727";
        context.font = "bold 10px system-ui";
        context.textAlign = "center";
        context.fillText(label, x, y - 18);
    }

    function paintCrop(now: number) {
        const sway = motion.matches ? 0 : Math.sin(now / 540) * 3;
        ellipse(context, cropX, cropY + 1, 12, 5, "#513f2d80");
        context.beginPath();
        context.moveTo(cropX, cropY);
        context.quadraticCurveTo(cropX - 1, cropY - 13, cropX + sway, cropY - 32);
        context.strokeStyle = "#486f46";
        context.lineWidth = 4;
        context.stroke();
        ellipse(context, cropX - 7, cropY - 16, 9, 4, "#689a56", 0.48);
        ellipse(context, cropX + 7, cropY - 20, 8, 4, "#87aa57", -0.52);
        ellipse(context, cropX + sway, cropY - 33, 10, 11, "#dda34f");
        ellipse(context, cropX + sway - 3, cropY - 36, 4, 5, "#f3cf76");
        if (view === "ready" && canReachCrop) {
            const markerY = cropY - 57 + sway * 0.8;
            const radius = hovered ? 9 : 6;
            ellipse(context, cropX, markerY, radius, radius, "#fff5ca");
            ellipse(context, cropX, markerY, 3, 3, "#ac7141");
        }
    }

    function storyScenery() {
        const morning = story && story.stage >= Stage.Morning;
        const clearing = story?.channel === Channel.Clearing;
        const crossing = story?.stage === Stage.Complete && story.form === Form.Reedwake;
        const watered = story?.stage === Stage.Complete && story.form === Form.Rainmantle;
        if (morning && clearing) {
            for (const [x, z] of [[7, 6], [7, 5], [7, 4]]) {
                diamond(context, x, z, "#80bbad", 0.17);
                const [px, py] = center([x, z]);
                ellipse(context, px - 6, py + 2, 12, 1.5, "#daebcb");
                ellipse(context, px + 8, py - 6, 8, 1.5, "#c6e4cd");
            }
        }
        if (morning && !clearing) {
            for (const [x, z] of [[4, 5], [5, 5]]) {
                diamond(context, x, z, "#527994", 0.25);
                const [px, py] = center([x, z]);
                ellipse(context, px, py, 11, 2.4, "#90bdc2");
            }
            const [px, py] = center([4, 5]);
            context.fillStyle = "#635239";
            context.fillRect(px - 2, py - 20, 4, 20);
            context.fillStyle = "#e9bd72";
            context.fillRect(px - 12, py - 26, 24, 10);
        }
        if (crossing) {
            for (const t of [REED_BANK, CROSSING]) {
                diamond(context, t[0], t[1], "#9b8657", 0.10);
                const [px, py] = center(t);
                ellipse(context, px, py, 20, 3, "#cab377", -.35);
            }
        }
        if (watered) {
            diamond(context, DRY_BED[0], DRY_BED[1], "#568887", 0.16);
            const [px, py] = center(DRY_BED);
            for (const offset of [-11, 0, 11]) ellipse(context, px + offset, py, 4, 7, "#abd17d", .3);
        }
        const [gx, gy] = center(SLUICE);
        ellipse(context, gx, gy, 19, 8, "#5e7561");
        context.fillStyle = "#584e40";
        context.fillRect(gx - 14, gy - 24, 5, 24);
        context.fillRect(gx + 9, gy - 24, 5, 24);
        context.fillStyle = "#987653";
        context.fillRect(gx - 15, gy - 23, 30, 5);
        const [sx, sy] = center(OFFERING_STONE);
        ellipse(context, sx, sy, 18, 10, "#627c71");
        ellipse(context, sx - 2, sy - 4, 15, 7, "#a3b6a1");
        if (story?.stage === Stage.Waiting) ellipse(context, sx - 1, sy - 10, 6, 6, "#efb660");
        if (story && (story.stage === Stage.Tracks || (morning && clearing))) {
            const [tx, ty] = center(story.stage === Stage.Tracks ? TRACKS : REED_BANK);
            for (const [dx, dy] of [[-16, -8], [0, 0], [13, 8]]) {
                ellipse(context, tx + dx, ty + dy, 4, 2.5, "#466f69", .45);
            }
        }
    }

    function center(tile: Tile): Point {
        return project(tile[0] + .5, tile[1] + .5);
    }

    function paintIona() {
        const [x, y] = center(IONA);
        ellipse(context, x, y, 14, 6, "#344c4260");
        ellipse(context, x, y - 12, 11, 13, "#81566e");
        ellipse(context, x, y - 25, 8, 9, "#d4a573");
        ellipse(context, x, y - 32, 12, 5, "#dac396");
        ellipse(context, x + 2, y - 35, 7, 6, "#e8d1aa");
        ellipse(context, x - 5, y - 15, 5, 3, "#e2bd71", -.4);
    }

    function draw(now: number) {
        if (dirty || ((view !== "harvested" || story) && !motion.matches)) {
            const drawables = layers.slice();
            let moving = false;
            for (const [slot, track] of avatars) {
                const [x, z] = avatarPosition(track, now);
                drawables.push({ depth: x + z + 1, paint: () => paintAvatar(slot, track, x, z) });
                moving ||= x !== track.x || z !== track.z;
            }
            for (const [index, creature] of species.entries()) {
                if (creature.zone !== zone) continue;
                const [cx, cy] = center(creature.tile);
                const bob = motion.matches ? 0 : Math.sin(now / 490 + index) * 2.5;
                drawables.push({ depth: creature.tile[0] + creature.tile[1] + 1, paint: () => {
                    ellipse(context, cx, cy + 3, 18, 7, "#405d485e");
                    drawCreature(context, sprites, wildSprite(index), cx, cy, bob);
                } });
            }
            if (zone === Zone.Farm && view !== "harvested") {
                drawables.push({ depth: CROP_TILE[0] + CROP_TILE[1] + 1, paint: () => paintCrop(now) });
            }
            if (story && zone === Zone.Farm) {
                drawables.push({ depth: IONA[0] + IONA[1] + 1, paint: paintIona });
                if (story.stage >= Stage.Offering) {
                    const skittish = story.stage < Stage.Sluice && Array.from(avatars.values()).some(
                        (track) => distance(track.x, track.z, OFFERING_STONE) <= 1,
                    );
                    const home = story.stage < Stage.Sluice ? (skittish ? SLUICE : OFFERING_STONE) :
                        story.stage < Stage.Dusk ? SLUICE :
                        story.form === Form.Reedwake ? REED_BANK :
                        story.stage === Stage.Complete ? DRY_BED : FARM_CHANNEL;
                    const [cx, cy] = center(home);
                    const bob = motion.matches ? 0 : Math.sin(now / 430) * 2.2;
                    const form = story.form;
                    const influence = story.experience;
                    drawables.push({ depth: home[0] + home[1] + 1, paint: () => {
                        ellipse(context, cx + 10, cy + 2, 16, 5, "#35524f65");
                        drawCreature(context, sprites, form, cx + 10, cy, bob);
                        if (form === Form.Rillkin && influence) {
                            if (influence & 1) ellipse(context, cx + 4, cy - 45 - bob, 3, 8, "#a4b96a", -.35);
                            if (influence & 2) ellipse(context, cx + 15, cy - 44 - bob, 4, 7, "#b3dfdf", .35);
                        }
                    } });
                }
            }
            context.drawImage(still, 0, 0);
            if (zone === Zone.Farm) {
                if (story) storyScenery();
                sign(FARM_GATE, "Willowbank ↓");
            } else if (zone === Zone.Willowbank) {
                sign(TRAIL_GATE, "↑ Farm");
                sign(WILLOW_EXIT, "Lantern Reach ↓");
                if (story?.stage === Stage.Complete && story.form === Form.Reedwake)
                    sign(TRAIL_CROSSING, "Reed path →");
            } else {
                sign(REACH_ENTRY, "↑ Willowbank");
            }
            drawables.sort((a, b) => a.depth - b.depth).forEach(({ paint }) => paint());
            if (zone === Zone.Farm && story?.stage === Stage.Dusk) {
                context.fillStyle = "#29395532";
                context.fillRect(0, 0, WIDTH, HEIGHT);
            }
            if (marker && (marker[0] !== CROP_TILE[0] || marker[1] !== CROP_TILE[1])) {
                const [mx, my] = center(marker);
                ellipse(context, mx, my - 65, 7, 7, "#fff2b9");
                ellipse(context, mx, my - 65, 3, 3, "#a97140");
            }
            dirty = moving;
        }
        requestAnimationFrame(draw);
    }

    function onCrop(event: PointerEvent | MouseEvent) {
        const bounds = canvas.getBoundingClientRect();
        const x = (event.clientX - bounds.left) / bounds.width * WIDTH;
        const y = (event.clientY - bounds.top) / bounds.height * HEIGHT;
        return Math.abs(x - cropX) < 29 && y > cropY - 73 && y < cropY + 17;
    }
    function setHover(value: boolean) {
        if (hovered === value) return;
        hovered = value;
        dirty = true;
        canvas.style.cursor = hovered ? "pointer" : "";
    }
    canvas.addEventListener("pointermove", (event) => setHover(zone === Zone.Farm && view === "ready" && canReachCrop && onCrop(event)));
    canvas.addEventListener("pointerleave", () => setHover(false));
    canvas.addEventListener("click", (event) => {
        if (zone === Zone.Farm && view === "ready" && canReachCrop && onCrop(event)) harvest();
    });
    requestAnimationFrame(draw);
    return (
        next: FarmView, players: PlayerPosition[] = [], localSlot?: number,
        inReach = false, nextStory?: StoryState, nextMarker?: Tile,
        nextZone: number = Zone.Farm, nextDiscoveries = 0,
    ) => {
        if (zone !== nextZone) {
            zone = nextZone;
            avatars.clear();
            layers.length = 0;
            if (zone === Zone.Farm) paintBackground();
            else paintTrail();
            setHover(false);
            dirty = true;
        }
        if (discovered !== nextDiscoveries) {
            discovered = nextDiscoveries;
            dirty = true;
        }
        const visiblePlayers = players.filter((player) => player.zone === zone);
        if (
            view !== next || ownSlot !== localSlot || canReachCrop !== inReach || marker !== nextMarker ||
            story?.stage !== nextStory?.stage || story?.channel !== nextStory?.channel ||
            story?.form !== nextStory?.form || story?.experience !== nextStory?.experience
        ) {
            story = nextStory;
            marker = nextMarker;
            view = next;
            ownSlot = localSlot;
            canReachCrop = inReach;
            dirty = true;
            if (view !== "ready" || !canReachCrop) setHover(false);
        }

        for (const slot of avatars.keys()) {
            if (!visiblePlayers.some((player) => player.slot === slot)) {
                avatars.delete(slot);
                dirty = true;
            }
        }
        for (const player of visiblePlayers) {
            const { slot, x, z, appearance, activeCompanion } = player;
            const track = avatars.get(slot);
            const style = readWardrobe(player);
            if (track?.x === x && track.z === z) {
                const previous = track.style;
                if (track.appearance !== appearance || track.activeCompanion !== activeCompanion ||
                    wardrobeFields.some((field) => previous[field] !== style[field])) {
                    track.appearance = appearance;
                    track.activeCompanion = activeCompanion;
                    track.style = style;
                    dirty = true;
                }
                continue;
            }
            const now = performance.now();
            const [fromX, fromZ] = track ? avatarPosition(track, now) : [x, z];
            const direction = track ? (x > track.x ? 1 : x < track.x ? 3 : z < track.z ? 2 : 0) : 0;
            avatars.set(slot, { fromX, fromZ, x, z, appearance, style, activeCompanion, direction, startedAt: now });
            dirty = true;
        }
    };
}
