import { describe, expect, test } from "bun:test";
import { createWeather, showers } from "../../client/world3d/weather";
import { createWorldLabels } from "../../client/world3d/labels";

type FakeElement = {
    className: string; textContent: string; dataset: Record<string, string>; style: Record<string, string>;
    children: FakeElement[]; removed: boolean;
    setAttribute(): void; append(child: FakeElement): void; after(sibling: FakeElement): void; remove(): void;
    ownerDocument: FakeDocument;
};
type FakeDocument = { createElement(): FakeElement };

/** Just enough of the DOM for the label layer: elements that keep their text, data and children. */
function fakeCanvas() {
    const document: FakeDocument = {
        createElement: () => {
            const element: FakeElement = {
                className: "", textContent: "", dataset: {}, style: {}, children: [], removed: false, ownerDocument: document,
                setAttribute() {}, append(child) { element.children.push(child); }, after() {}, remove() { element.removed = true; },
            };
            return element;
        },
    };
    let layer: FakeElement | undefined;
    const canvas = { ...document.createElement(), after(sibling: FakeElement) { layer = sibling; } };
    return { canvas: canvas as unknown as HTMLCanvasElement, layer: () => layer! };
}

test("Petals uses one bounded shower until weather changes or the scene closes", () => {
    const { canvas, layer } = fakeCanvas();
    const weather = createWeather(canvas);
    weather.sync("clear");
    expect(layer()).toBeUndefined();
    weather.sync("petals");
    const shower = layer();
    expect(shower.children).toHaveLength(showers.petals.count);
    weather.sync("petals");
    expect(layer()).toBe(shower);
    expect(shower.removed).toBe(false);
    weather.sync("rain");
    expect(shower.removed).toBe(true);
    const rain = layer();
    expect(rain.className).toBe("world-rain");
    expect(rain.children).toHaveLength(showers.rain.count);
    weather.sync("rain");
    expect(layer()).toBe(rain);
    expect(rain.removed).toBe(false);
    weather.sync("clear");
    expect(rain.removed).toBe(true);
    weather.sync("petals");
    expect(layer()).not.toBe(shower);
    weather.dispose();
    expect(layer().removed).toBe(true);
});

describe("world3d labels", () => {
    test("a kept label follows a change of text and tone", () => {
        const { canvas, layer } = fakeCanvas();
        const labels = createWorldLabels(canvas);
        labels.begin();
        labels.show("seat:1", "Jun", "name", [10, 20]);
        labels.end();
        labels.begin();
        labels.show("seat:1", "Mira", "gold", [10, 20]);
        labels.end();
        const [label] = layer().children;
        expect(layer().children).toHaveLength(1);
        expect(label!.textContent).toBe("Mira");
        expect(label!.dataset.tone).toBe("gold");
    });

    test("a label that is not shown in a frame is removed", () => {
        const { canvas, layer } = fakeCanvas();
        const labels = createWorldLabels(canvas);
        labels.begin();
        labels.show("note:1", "+1 Crop", "seed", [0, 0]);
        labels.show("hidden", "Off screen", "name", null);
        labels.end();
        expect(layer().children.map((label) => label.textContent)).toEqual(["+1 Crop"]);
        labels.begin();
        labels.end();
        expect(layer().children[0]!.removed).toBe(true);
    });
});
