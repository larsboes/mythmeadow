import { CROP_TILE, homeFarm, meadowFeatures, TOWN_BUILDINGS, Zone } from "../../../domain/map";
import { type TerrainLayer } from "./scenery";
import { addArenaArt } from "./arena-art";
import { addLanternPosts } from "./district-buildings";
import { addWillowCourt } from "./willow-court";
import { addChannelBuoys } from "./offshore-art";
import { paintDistrictGround } from "./district-ground";
import { addDistrictLandmarks } from "./district-landmarks";
import { addDistrictPlanting } from "./district-planting";
import { districtTheme } from "./district-themes";
import { diamond, ellipse, projectTile, shape, tileCenter, type SceneState } from "./projection";
import { addFarmCottage } from "./farm-cottage";
import { addFarmEdgeDetails } from "./farm-details";
import { paintFarmCreek, paintFarmMeadow, paintFarmTracks } from "./farm-ground";
import { addPlant } from "./foliage";
import { paintGladeFeatures } from "./glade-props";
import { paintMeadowSeams } from "./landscape-verge";
import { paintWorldEdge } from "./world-edge";
import { addTerrainCover, routeLanterns } from "./terrain-cover";
import { paintGroundCover } from "./ground-cover";

type OutlyingTownBuilding = Exclude<(typeof TOWN_BUILDINGS)[number], { zone: typeof Zone.Willowbank }>;
export const TOWN_BUILDING_ROOFS: Record<OutlyingTownBuilding["id"], { roof: string; dark: string }> = {
    greenhouse: { roof: "#6eb0a2", dark: "#4e8b7e" },
    pavilion: { roof: "#9c703c", dark: "#77542b" },
};

const nearFarmCrowns = ["oak", "copper", "willow", "oak", "copper"] as const;
const outerFarmCrowns = ["willow", "oak", "birch", "oak", "copper"] as const;
const farmVerge = "#779364";
const farmWater = ["#2f6a6b", "#4a8f87", "#8fbea3"] as const;

function* addFarmPlanting(state: SceneState, ground: CanvasRenderingContext2D, layers: TerrainLayer[]) {
    for (const [i, [x, z, size]] of homeFarm.trees.entries()) {
        const crowns = x < 10 && z < 9 ? nearFarmCrowns : outerFarmCrowns;
        addPlant(state, ground, layers, [x, z], size, crowns[i % crowns.length]!, i, i);
        if (i % 4 === 3) yield;
    }
    for (const [i, tile] of homeFarm.bushes.entries()) {
        const nearCottage = tile[0] < 10 && tile[1] < 9;
        addPlant(state, ground, layers, tile, nearCottage ? 19 + i % 3 * 2 : 16,
            nearCottage && i % 3 !== 1 ? "flowering" : "bramble", i);
    }
}

export function* paintFarmTerrain(state: SceneState, background: CanvasRenderingContext2D, layers: TerrainLayer[], skipGround = false) {
    paintWorldEdge(background, state, farmWater, layers);
    if (!skipGround) {
        yield* paintFarmMeadow(state, background);
        paintMeadowSeams(background, state, farmVerge);
        paintFarmTracks(state, background);
        paintFarmCreek(state, background);
        yield;
    }
    yield* addFarmPlanting(state, background, layers);
    yield* addTerrainCover(state, background, layers, outerFarmCrowns, 0xfab1e);
    paintGladeFeatures(state, background, layers, meadowFeatures(Zone.Farm));
    addFarmCottage(state, layers);
    addFarmEdgeDetails(state, background, layers);

    for (const [x, z] of [[4, 5], [4, 6], [5, 5], [5, 6], CROP_TILE, [6, 6]]) {
        diamond(background, state, x, z, "#5e4633", 0.03);
        diamond(background, state, x, z, "#7a5b42", 0.06);
        diamond(background, state, x, z, "#9b7250", 0.125);
        for (const offset of [0.28, 0.52, 0.76]) {
            background.beginPath();
            background.moveTo(...projectTile(state, x + offset, z + 0.16));
            background.lineTo(...projectTile(state, x + offset, z + 0.84));
            background.strokeStyle = "#704f39";
            background.lineWidth = 2.2;
            background.stroke();
            background.beginPath();
            background.moveTo(...projectTile(state, x + offset + 0.03, z + 0.18));
            background.lineTo(...projectTile(state, x + offset + 0.03, z + 0.82));
            background.strokeStyle = "#b4886280";
            background.lineWidth = 1;
            background.stroke();
        }
    }
}

export function* paintTrailTerrain(state: SceneState, background: CanvasRenderingContext2D, layers: TerrainLayer[], skipGround = false) {
    const zone = state.zone;
    const theme = districtTheme(zone);
    paintWorldEdge(background, state, theme.waterColors, layers);
    if (!skipGround) {
        yield* paintDistrictGround(background, state, theme);
        yield* paintGroundCover(state, background, theme);
    }
    yield* addDistrictPlanting(state, background, layers, theme);
    yield* addTerrainCover(state, background, layers, theme.crowns, theme.seed, theme.snowline);

    if (zone === Zone.Willowbank) {
        addWillowCourt(state, background, layers);
        addLanternPosts(state, layers, [[6.79, 1.10], [6.92, 6.96], [12.56, 6.94], [6.91, 13.08]]);
    } else if (zone === Zone.LanternReach) {
        addLanternPosts(state, layers, [[8.92, 1.80], [6.42, 5.91], [8.92, 7.33], [10.18, 10.09], [12.98, 10.89], [17.92, 16.82]]);
    } else if (zone === Zone.Mistwood) {
        addLanternPosts(state, layers, [[7.94, 4.11], [6.15, 7.89], [8.99, 7.11], [8.91, 15.99], [13.18, 16.92], [16.99, 13.22]]);
    } else {
        addLanternPosts(state, layers, routeLanterns(zone));
    }
    yield;

    if (zone === Zone.Coast || zone === Zone.Shellbank) addChannelBuoys(state, layers);
    addArenaArt(state, background, layers);
    addDistrictLandmarks(state, layers);
}

export function paintTownBuilding(state: SceneState, b: OutlyingTownBuilding) {
    const [x, z] = b.tile;
    const { context } = state;
    const corner = (dx: number, dz: number, y = 0) => projectTile(state, x + dx, z + dz, y);
    const [px, py] = tileCenter(state, b.tile);
    const { roof, dark: roofDark } = TOWN_BUILDING_ROOFS[b.id];
    const wall = b.id === "greenhouse" ? "#cbe5df" : "#ead7b4";
    const wallSide = b.id === "greenhouse" ? "#9ec4bc" : "#cbb58f";
    const glowing = state.timeMode === "dusk" || state.timeMode === "starlight" || state.timeMode === "golden";
    const pane = glowing ? "#ffe699" : "#89aab6";
    ellipse(context, px + 5, py + 5, 29, 10, "#29413255");
    shape(context, [corner(.12, .88), corner(.88, .88), corner(.88, .88, 34), corner(.12, .88, 34)], wall);
    shape(context, [corner(.88, .12), corner(.88, .88), corner(.88, .88, 34), corner(.88, .12, 34)], wallSide);
    shape(context, [corner(.12, .88), corner(.88, .88), corner(.88, .88, 6), corner(.12, .88, 6)], "#7c7467");
    const peakFront = corner(.50, .88, 53);
    const peakBack = corner(.50, .12, 53);
    shape(context, [corner(.05, .94, 32), corner(.95, .94, 32), peakFront], roof);
    shape(context, [corner(.95, .94, 32), corner(.95, .06, 32), peakBack, peakFront], roofDark);
    shape(context, [corner(.40, .885, 0), corner(.60, .885, 0), corner(.60, .885, 19), corner(.40, .885, 19)], "#63412d");
    shape(context, [corner(.19, .885, 13), corner(.34, .885, 13), corner(.34, .885, 26), corner(.19, .885, 26)], "#5c4333");
    shape(context, [corner(.21, .89, 14), corner(.32, .89, 14), corner(.32, .89, 25), corner(.21, .89, 25)], pane);
    shape(context, [corner(.66, .885, 13), corner(.81, .885, 13), corner(.81, .885, 26), corner(.66, .885, 26)], "#5c4333");
    shape(context, [corner(.68, .89, 14), corner(.79, .89, 14), corner(.79, .89, 25), corner(.68, .89, 25)], pane);
    if (b.id === "pavilion") {
        const [fx, fy] = peakFront;
        shape(context, [[fx, fy], [fx + 14, fy - 4], [fx, fy - 9]], "#e0a54a");
    }
    const [lx, ly] = corner(.5, .88, 59);
    context.fillStyle = "#2b241fe8";
    context.beginPath();
    context.roundRect(lx - 29, ly - 10, 58, 15, 4);
    context.fill();
    context.fillStyle = "#fff1c7";
    context.font = "bold 9px system-ui";
    context.textAlign = "center";
    context.fillText(b.name.split(" ")[0]!, lx, ly + 1);
    context.textAlign = "start";
}
