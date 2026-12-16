import type { ValleyPosition } from "../../../domain/valley-map";
import type { World3d } from "../../world3d/scene";
import type { SceneState } from "./projection";

/** Keep Storybook visible until Shallot starts. A failed start stays on Storybook for this page. */
export function createWorldView(
    scene: HTMLCanvasElement,
    state: SceneState,
    walk: (tile: ValleyPosition) => void,
    harvest: () => void,
    report: (active: boolean) => void,
) {
    const host = scene.parentElement!;
    const query = new URLSearchParams(location.search);
    const storybook = query.get("world") === "2d" || query.get("renderer") === "canvas" || query.has("fireflies");
    let unavailable = false;
    let wanted = false;
    let starting = false;
    let active: { world: World3d; canvas: HTMLCanvasElement } | undefined;

    async function start() {
        starting = true;
        const canvas = scene.ownerDocument.createElement("canvas");
        canvas.id = "farm-world";
        canvas.setAttribute("aria-hidden", "true");
        try {
            // Check before downloading the engine. Some browsers expose GPU but have no adapter.
            const adapter = await navigator.gpu?.requestAdapter();
            if (!adapter || adapter.info?.isFallbackAdapter) {
                unavailable = true;
                host.dataset.world = "unavailable";
                return;
            }
            const { mountWorld3d } = await import("../../world3d/scene");
            if (!wanted) return;
            host.prepend(canvas);
            const world = await mountWorld3d(canvas, state, walk, harvest);
            if (!wanted) {
                world.dispose();
                canvas.remove();
                return;
            }
            active = { world, canvas };
            host.dataset.world = "3d";
            report(true);
        } catch (error) {
            console.warn("3D view unavailable:", error);
            canvas.remove();
            unavailable = true;
            host.dataset.world = "unavailable";
        } finally {
            starting = false;
        }
    }

    return {
        get active() { return !!active; },
        sync(playing: boolean) {
            wanted = playing && !storybook;
            if (wanted && !active && !starting && !unavailable) void start();
            if (!wanted && active) {
                active.world.dispose();
                active.canvas.remove();
                active = undefined;
                delete host.dataset.world;
                report(false);
            }
        },
    };
}
