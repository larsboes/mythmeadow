/** A label's place in the view, in CSS pixels from the canvas corner, or null when the camera does not draw it. */
type Place = readonly [x: number, y: number] | null;

/**
 * Text that floats over the 3D view: name badges and reward notes. Each label is one element in a layer
 * over the canvas, kept by key between frames. Call `begin`, then `show` for every label of the frame,
 * then `end`, which removes the labels that were not shown.
 */
export function createWorldLabels(canvas: HTMLCanvasElement) {
    const layer = canvas.ownerDocument.createElement("div");
    layer.className = "world-labels";
    layer.setAttribute("aria-hidden", "true");
    canvas.after(layer);
    const labels = new Map<string, HTMLElement>();
    const shown = new Set<string>();

    return {
        begin: () => shown.clear(),
        /** Show `text` at `place`. `tone` picks the colors; `opacity` fades a note in and out. */
        show(key: string, text: string, tone: string, place: Place, opacity = 1) {
            if (!place) return;
            shown.add(key);
            let label = labels.get(key);
            if (!label) {
                label = layer.ownerDocument.createElement("span");
                label.className = "world-label";
                layer.append(label);
                labels.set(key, label);
            }
            // A key can outlive its text: a seat's character arrives after the seat itself.
            if (label.textContent !== text) label.textContent = text;
            if (label.dataset.tone !== tone) label.dataset.tone = tone;
            label.style.transform = `translate(${place[0].toFixed(1)}px, ${place[1].toFixed(1)}px) translate(-50%, -100%)`;
            label.style.opacity = opacity.toFixed(2);
        },
        end() {
            for (const [key, label] of labels) {
                if (shown.has(key)) continue;
                label.remove();
                labels.delete(key);
            }
        },
        bounds: (key: string) => labels.get(key)?.getBoundingClientRect(),
        dispose: () => layer.remove(),
    };
}

export type WorldLabels = ReturnType<typeof createWorldLabels>;
