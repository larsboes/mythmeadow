/** Fit controls of a look, and the request files that Blender reads beside it. */
import type { Study } from "../src/client/render/avatar/avatar-cast";

/** Maximum change from the original recipe. Sweep is in model units; other controls are fractions. */
export const controlLimits = { jaw: .03, width: .06, depth: .08, sweep: .06 } as const;
export type Controls = Partial<Record<keyof typeof controlLimits, number>>;

/** Reject typos and absolute overrides outside the authoring range. */
export function readControls(raw: unknown): Controls {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Expected an object of fit controls");
    for (const [field, value] of Object.entries(raw)) {
        if (!Object.hasOwn(controlLimits, field) || typeof value !== "number" || !Number.isFinite(value) ||
            Math.abs(value) > controlLimits[field as keyof Controls]) throw new Error(`Invalid fit control: ${field}`);
    }
    return raw as Controls;
}

/** Only a reviewed per-look file affects normal exports. Trial overrides stay in a private build directory. */
export async function savedControls(name: string) {
    const file = Bun.file(`art/characters/${name}.fit.json`);
    return await file.exists() ? readControls(await file.json()) : {};
}

/** The JSON files written beside a look before Blender runs. */
export function lookRequest(study: Study, values: Controls) {
    const request: { controls?: object; pattern?: object } = {};
    if (Object.keys(values).length) {
        const bindings = Object.fromEntries(Object.entries(study.pieces).map(([panel, spec]) => [panel, spec.binding]));
        request.controls = { name: study.key, bindings, limits: controlLimits, values };
    }
    if ("pattern" in study) {
        request.pattern = { pattern: study.pattern, character: study.character.toLowerCase(), recipe: study.recipe };
    }
    return request;
}
