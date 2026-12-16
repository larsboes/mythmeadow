import { playChime, setRetroAudio } from "../audio";
import type { TerrainMode } from "../render/scene/gpu-terrain";

export function mountViewControls(root: HTMLElement) {
    const view = root.querySelector<HTMLButtonElement>("#view-mode")!;
    const terrain = root.querySelector<HTMLButtonElement>("#gpu-terrain")!;
    const sprites = root.querySelector<HTMLButtonElement>("#gpu-sprites")!;
    let retro = false;
    let world3d = false;
    let terrainMode: TerrainMode = "canvas";
    const updateVisibility = () => {
        terrain.hidden = retro || world3d;
        sprites.hidden = retro || world3d || terrainMode !== "gpu";
        view.textContent = retro ? "View: Retro 2D (beta)" : world3d ? "View: 3D" : "View: 2.5D";
    };
    view.onclick = () => {
        retro = !retro;
        setRetroAudio(retro);
        updateVisibility();
        void playChime("soft");
    };
    return {
        get retro() { return retro; },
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
