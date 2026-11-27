import { CROP_TILE } from "../../../domain/map";
import { districtTile } from "../../../domain/valley-map";
import { HEIGHT, OX, OY, projectWorld, RETRO_TILE, SX, SY, WIDTH, type Point } from "./projection";

/** World-space center and extents of the painted Storybook viewport. */
export type StorybookView = { x: number; y: number; zoom: number; halfWidth: number; halfHeight: number };

const DEFAULT_ZOOM = 1.38;
const MIN_ZOOM = 0.95;
const MAX_ZOOM = 2.25;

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

    return {
        adjustZoom(deltaY: number) {
            const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, userZoom * Math.exp(-deltaY * 0.0014)));
            if (Math.abs(next - userZoom) < 1e-4) return false;
            userZoom = next;
            return true;
        },
        follow(focus: Point | undefined, reducedMotion: boolean): StorybookView {
            retro = false;
            zoom = focus && !reducedMotion ? userZoom : Math.min(1.15, userZoom);
            // The position is already interpolated; a second smoothing pass causes drift after a stop.
            [x, y] = focus ? projectWorld(focus[0] + .5, focus[1] + .5) : [WIDTH / 2, HEIGHT / 2];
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
            const dx = (wx - OX) / SX, dy = (wy - OY) / SY;
            return districtTile(Math.floor((dx + dy) / 2), Math.floor((dy - dx) / 2));
        },
    };
}