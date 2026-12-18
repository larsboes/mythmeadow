import { world3dProfile } from "../scene-performance";

/** A label's place in the view, in CSS pixels from the canvas corner, or null when the camera does not draw it. */
type Place = readonly [x: number, y: number] | null;
/** A label element and the style values it was last given. */
type Label = { readonly element: HTMLElement; transform: string; opacity: string };

/**
 * Text that floats over the 3D view: name badges and reward notes. Each label is one element in a layer
 * over the canvas, kept by key between frames. Call `begin`, then `show` for every label of the frame,
 * then `end`, which removes the labels that were not shown. A label that keeps its place and opacity
 * gets no style write, so a still view does not restyle the layer every frame.
 */
export function createWorldLabels(canvas: HTMLCanvasElement) {
    const layer = canvas.ownerDocument.createElement("div");
    layer.className = "world-labels";
    layer.setAttribute("aria-hidden", "true");
    canvas.after(layer);
    const labels = new Map<string, Label>();
    const shown = new Set<string>();

    return {
        begin: () => shown.clear(),
        /** Show `text` at `place`. `tone` picks the colors; `opacity` fades a note in and out. */
        show(key: string, text: string, tone: string, place: Place, opacity = 1) {
            if (!place) return;
            shown.add(key);
            let label = labels.get(key);
            if (!label) {
                const element = layer.ownerDocument.createElement("span");
                element.className = "world-label";
                layer.append(element);
                label = { element, transform: "", opacity: "" };
                labels.set(key, label);
            }
            const { element } = label;
            // A key can outlive its text: a seat's character arrives after the seat itself.
            if (element.textContent !== text) element.textContent = text;
            if (element.dataset.tone !== tone) element.dataset.tone = tone;
            const transform = `translate(${place[0].toFixed(1)}px, ${place[1].toFixed(1)}px) translate(-50%, -100%)`;
            const shade = opacity.toFixed(2);
            if (transform === label.transform && shade === label.opacity) {
                if (world3dProfile) world3dProfile.skippedWrites++;
                return;
            }
            element.style.transform = label.transform = transform;
            element.style.opacity = label.opacity = shade;
        },
        end() {
            for (const [key, { element }] of labels) {
                if (shown.has(key)) continue;
                element.remove();
                labels.delete(key);
            }
        },
        bounds: (key: string) => labels.get(key)?.element.getBoundingClientRect(),
        dispose: () => layer.remove(),
    };
}

export type WorldLabels = ReturnType<typeof createWorldLabels>;
