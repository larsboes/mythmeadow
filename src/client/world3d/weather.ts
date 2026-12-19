import type { ValleyWeather } from "../../domain/valley-events";
import { hash01 } from "./detail-kinds";

/** The whole view shares this many petals, independent of the number of loaded districts. */
export const PETAL_COUNT = 28;

/** Insert a shower between the canvas and its labels. CSS moves the petals without a frame callback. */
export function createWeather(canvas: HTMLCanvasElement) {
    let layer: HTMLElement | undefined;

    function clear() {
        layer?.remove();
        layer = undefined;
    }

    function sync(weather: ValleyWeather) {
        if (weather !== "petals") return clear();
        if (layer) return;
        const doc = canvas.ownerDocument;
        layer = doc.createElement("div");
        layer.className = "world-petals";
        layer.setAttribute("aria-hidden", "true");
        for (let i = 0; i < PETAL_COUNT; i++) {
            const petal = doc.createElement("span");
            const roll = (salt: number) => hash01(31, i, 0, salt);
            const seconds = 5 + roll(1) * 4;
            petal.style.left = `${100 * (i + roll(2)) / PETAL_COUNT}%`;
            petal.style.top = `${roll(3) * 100}%`;
            petal.style.animationDuration = `${seconds}s`;
            petal.style.animationDelay = `${-roll(4) * seconds}s`;
            layer.append(petal);
        }
        canvas.after(layer);
    }

    return { sync, dispose: clear };
}
