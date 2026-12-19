import type { ValleyWeather } from "../../domain/valley-events";
import { hash01 } from "./detail-kinds";

/** Particle limits and fall times in seconds for the whole view, independent of resident districts. */
export const showers = {
    petals: { count: 28, seconds: 5, variation: 4 },
    rain: { count: 96, seconds: 0.55, variation: 0.35 },
} as const satisfies Record<Exclude<ValleyWeather, "clear">, { count: number; seconds: number; variation: number }>;

/** Insert a shower between the canvas and its labels. CSS moves it without a frame callback. */
export function createWeather(canvas: HTMLCanvasElement) {
    let layer: HTMLElement | undefined;

    function clear() {
        layer?.remove();
        layer = undefined;
    }

    function sync(weather: ValleyWeather) {
        if (weather === "clear") return clear();
        const className = `world-${weather}`;
        if (layer?.className === className) return;
        clear();
        const shower = showers[weather];
        const doc = canvas.ownerDocument;
        layer = doc.createElement("div");
        layer.className = className;
        layer.setAttribute("aria-hidden", "true");
        for (let i = 0; i < shower.count; i++) {
            const particle = doc.createElement("span");
            const roll = (salt: number) => hash01(31, i, 0, salt);
            const seconds = shower.seconds + roll(1) * shower.variation;
            particle.style.left = `${100 * (i + roll(2)) / shower.count}%`;
            particle.style.top = `${roll(3) * 100}%`;
            particle.style.animationDuration = `${seconds}s`;
            particle.style.animationDelay = `${-roll(4) * seconds}s`;
            layer.append(particle);
        }
        canvas.after(layer);
    }

    return { sync, dispose: clear };
}
