import { playChime } from "../audio";
import type { TerrainMode } from "../render/scene/gpu-terrain";

/** Storybook renderer toggles in Settings. The 3D world hides them. */
export function mountViewControls(root: HTMLElement) {
    const terrain = root.querySelector<HTMLButtonElement>("#gpu-terrain")!;
    const sprites = root.querySelector<HTMLButtonElement>("#gpu-sprites")!;
    let world3d = false;
    let terrainMode: TerrainMode = "canvas";
    const updateVisibility = () => {
        terrain.hidden = world3d;
        sprites.hidden = world3d || terrainMode !== "gpu";
    };
    return {
        reportWorld3d(active: boolean) {
            world3d = active;
            updateVisibility();
        },
        reportTerrain(mode: TerrainMode) {
            terrainMode = mode;
            terrain.disabled = mode === "unavailable";
            terrain.textContent = mode === "unavailable" ? "GPU unavailable" : mode === "gpu" ? "Terrain: GPU" : "Terrain: 2D";
            terrain.setAttribute("aria-pressed", String(mode === "gpu"));
            updateVisibility();
        },
        reportSprites(active: boolean) { sprites.setAttribute("aria-pressed", String(active)); },
        bindRenderers(toggleTerrain: () => void, toggleSprites: () => void) {
            terrain.onclick = () => {
                toggleTerrain();
                void playChime("soft");
            };
            sprites.onclick = toggleSprites;
        },
    };
}
