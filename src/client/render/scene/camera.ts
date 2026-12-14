import { CROP_TILE } from "../../../domain/map";
import { districts, districtTile } from "../../../domain/valley-map";
import { HEIGHT, LEVEL_HEIGHT, OX, OY, projectWorld, RETRO_TILE, SX, SY, WIDTH, type Point } from "./projection";

const maxLevel = Math.max(...districts.map(({ terrain }) => terrain.maxLevel));

/** World-space center and extents of the painted Storybook viewport. */
export type StorybookView = { x: number; y: number; zoom: number; halfWidth: number; halfHeight: number };

/** Initial Storybook zoom before wheel input. */
export const DEFAULT_ZOOM = 1.38;
export const MIN_ZOOM = 0.95;
export const MAX_ZOOM = 6;
const focusBodyOffset = 28;

/** The last painted camera owns the inverse transform used by pointer hit-testing. */
export function createSceneCamera(canvas: HTMLCanvasElement) {
    let x = WIDTH / 2, y = HEIGHT / 2, zoom = 1, userZoom = DEFAULT_ZOOM, retro = false;
    const [cropX, cropY] = projectWorld(CROP_TILE[0] + .5, CROP_TILE[1] + .5);

    function canvasPoint(event: MouseEvent): Point {
        const bounds = canvas.getBoundingClientRect();
        return [(event.clientX - bounds.left) / bounds.width * WIDTH, (event.clientY - bounds.top) / bounds.height * HEIGHT];
    }

    function worldPoint(event: MouseEvent): Point {
        const [px, py] = canvasPoint(event);
        return [(px - WIDTH / 2) / zoom + x, (py - HEIGHT / 2) / zoom + y];
    }

    function setZoom(next: number) {
        const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, next));
        if (Math.abs(clamped - userZoom) < 1e-4) return false;
        userZoom = clamped;
        return true;
    }

    return {
        adjustZoom(deltaY: number, pinch = false) {
            return setZoom(userZoom * Math.exp(-deltaY * (pinch ? 0.01 : 0.0024)));
        },
        stepZoom(factor: number) {
            return setZoom(userZoom * factor);
        },
        resetZoom() {
            return setZoom(DEFAULT_ZOOM);
        },
        follow(focus: Point | undefined, reducedMotion: boolean, lift = 0): StorybookView {
            retro = false;
            zoom = focus && !reducedMotion ? userZoom : Math.min(1.15, userZoom);
            // The position is already interpolated; a second smoothing pass causes drift after a stop.
            if (focus) {
                const [fx, fy] = projectWorld(focus[0] + .5, focus[1] + .5, lift);
                const focusBlend = Math.max(0, Math.min(1, (zoom - DEFAULT_ZOOM) / (MAX_ZOOM - DEFAULT_ZOOM)));
                [x, y] = [fx, fy - focusBlend * focusBodyOffset];
            } else {
                [x, y] = [WIDTH / 2, HEIGHT / 2];
            }
            return { x, y, zoom, halfWidth: WIDTH / (2 * zoom), halfHeight: HEIGHT / (2 * zoom) };
        },
        followRetro([tx, tz]: Point): Point {
            retro = true;
            x = Math.round(WIDTH / 2 - (tx + .5) * RETRO_TILE);
            y = Math.round(HEIGHT / 2 - (tz + .5) * RETRO_TILE);
            return [x, y];
        },
        cropAt(event: MouseEvent) {
            const [wx, wy] = worldPoint(event);
            return Math.abs(wx - cropX) < 29 && wy > cropY - 73 && wy < cropY + 17;
        },
        tileAt(event: MouseEvent) {
            if (retro) {
                const [px, py] = canvasPoint(event);
                return districtTile(Math.floor((px - x) / RETRO_TILE), Math.floor((py - y) / RETRO_TILE));
            }
            const [wx, wy] = worldPoint(event);
            // A raised tile is drawn higher on screen: test each level's lifted grid, keep the nearest hit.
            let hit: ReturnType<typeof districtTile>, nearest = -Infinity;
            for (let level = 0; level <= maxLevel; level++) {
                const dx = (wx - OX) / SX, dy = (wy + level * LEVEL_HEIGHT - OY) / SY;
                const x = Math.floor((dx + dy) / 2), z = Math.floor((dy - dx) / 2);
                const tile = districtTile(x, z);
                if (!tile || districts[tile.zone]!.terrain.level(tile.x, tile.z) !== level || x + z <= nearest) continue;
                hit = tile;
                nearest = x + z;
            }
            return hit;
        },
    };
}