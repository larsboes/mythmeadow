import type { Wardrobe } from "../../domain/characters";
import { fitFields, limit, steps, tailoring, type FitField } from "../../domain/tailoring";
import { dressMira, miraStudyFor } from "../render/avatar/avatar-study";
import { btn, el, setPressed, setSelectOptions, setText } from "../ui/dom";

export const studioGroups = [
    { name: "Body", fields: [
        ["stature", "Height"], ["build", "Build"], ["shoulders", "Shoulder width"],
        ["waist", "Waist"], ["hips", "Hips"], ["legs", "Leg length"],
    ] },
    { name: "Hair & clips", fields: [
        ["highlights", "Highlights"], ["hairLength", "Wave length"], ["volume", "Wave volume"],
        ["ornament", "Hair accessory"], ["ornamentSide", "Placement"], ["ornamentDye", "Accessory color"],
    ] },
    { name: "Outfit", fields: [
        ["ease", "Top fit"], ["sleeve", "Sleeve length"], ["topFinish", "Top fabric"], ["blouseDye", "Blouse color"],
        ["hem", "Skirt length"], ["flare", "Flare"], ["pleats", "Pleat depth"], ["skirtFinish", "Skirt fabric"],
        ["trim", "Embroidery"], ["buttons", "Buttons"], ["bootHeight", "Boot height"], ["bootFinish", "Boot leather"],
    ] },
] as const satisfies readonly { name: string; fields: readonly [FitField, string][] }[];

const summerOnly = new Set<FitField>(["blouseDye", "hem", "flare", "pleats", "skirtFinish", "trim", "buttons"]);

/** A fitted look is a starting point, not a second wardrobe or a free boutique purchase. */
export function mountMiraStudio(style: Wardrobe, onChange: () => void) {
    const panel = el("section", { className: "mira-studio" });
    const presets = el("div", { className: "studio-choices" });
    const prompt = el("p", { text: "Choose a fitted outfit. Only incompatible items change. Your measurements stay the same." });
    const starts = ["Creek Guide", "Summer Promenade"].map((name, i) => btn(name, () => {
        const current = miraStudyFor(style);
        if (current && (current === "mira-promenade") === Boolean(i)) return;
        dressMira(style, Boolean(i));
        onChange();
    }));
    presets.append(...starts);
    const tabs = el("div", { className: "studio-choices" });
    const controls = el("div", { className: "style-panel" });
    const reset = btn("Reset fit", () => {
        for (const field of fitFields) style[field] = 0;
        onChange();
    });
    const help = el("small");
    panel.append(prompt, presets, tabs, controls, help, reset);
    let selected = 0;
    const sections = studioGroups.map(({ name, fields }, index) => {
        const button = btn(name, () => { selected = index; sync(); });
        tabs.append(button);
        const entries = fields.map(([field, label]) => {
            const options = tailoring[field];
            const title = el("span", { text: label });
            const value = el("span");
            const input = options === steps ? el("input") : el("select");
            input.id = `style-${field}`;
            const row = el("label", {}, el("span", { className: "fit-label" }, title, value), input);
            value.setAttribute("aria-hidden", "true");
            if (input instanceof HTMLInputElement) {
                input.type = "range";
                input.min = String(-limit);
                input.max = String(limit);
                input.oninput = () => {
                    style[field] = steps.indexOf(input.valueAsNumber);
                    onChange();
                };
            } else {
                setSelectOptions(input, options.map(item => typeof item === "object" ? item.name : String(item)));
                input.onchange = () => { style[field] = Number(input.value); onChange(); };
            }
            controls.append(row);
            return { field, row, input, value };
        });
        return { button, entries };
    });

    function sync() {
        const signature = miraStudyFor(style);
        const promenade = signature === "mira-promenade";
        prompt.hidden = Boolean(signature);
        setPressed(starts[0]!, signature === "mira-study");
        setPressed(starts[1]!, promenade);
        tabs.hidden = controls.hidden = help.hidden = reset.hidden = !signature;
        reset.disabled = !fitFields.some(field => style[field]);
        setText(help, ["Set a slider to 0 for the original proportion.",
            promenade ? "Choose Bouncy waves in the Hair tab to adjust length and volume." : "Try Summer Promenade for loose waves.",
            promenade ? "Top dye colors the skirt. Change boots and shoe dye under Clothing." : "Change shirt and shoe dyes under Clothing."][selected]!);
        sections.forEach(({ button, entries }, i) => {
            setPressed(button, selected === i);
            for (const { field, row, input, value } of entries) {
                row.hidden = i !== selected || (summerOnly.has(field) && !promenade) || (field === "sleeve" && promenade) ||
                    ((field === "hairLength" || field === "volume") && !style.hairStyle) ||
                    ((field === "ornamentSide" || field === "ornamentDye") && !style.ornament);
                if (input instanceof HTMLInputElement) {
                    const step = steps[style[field]]!;
                    input.valueAsNumber = step;
                    setText(value, step > 0 ? `+${step}` : String(step));
                } else input.value = String(style[field]);
            }
        });
    }
    return { panel, sync };
}
