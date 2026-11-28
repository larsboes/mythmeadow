import { playChime, setRetroAudio } from "../audio";
import type { TerrainMode } from "../render/scene/gpu-terrain";

export function mountViewControls(root: HTMLElement) {
    const view = root.querySelector<HTMLButtonElement>("#view-mode")!;
    const terrain = root.querySelector<HTMLButtonElement>("#gpu-terrain")!;
    const sprites = root.querySelector<HTMLButtonElement>("#gpu-sprites")!;
    let retro = false;
    let terrainMode: TerrainMode = "canvas";
    const updateVisibility = () => {
        terrain.hidden = retro;
        sprites.hidden = retro || terrainMode !== "gpu";
    };
    view.onclick = () => {
        retro = !retro;
        setRetroAudio(retro);
        updateVisibility();
        view.textContent = retro ? "View: Retro 2D (beta)" : "View: 2.5D";
        void playChime("soft");
    };
    return {
        get retro() { return retro; },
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
