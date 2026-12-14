import { characters, type Wardrobe } from "../../domain/characters";
import { fitFields, limit, steps, tailoring, type FitField } from "../../domain/tailoring";
import { dressJun, dressKit, dressMei, dressMira, dressRen, dressRowan, junStudyFor, kitStudyFor, meiStudyFor, miraStudyFor, renStudyFor, rowanStudyFor } from "../render/avatar/avatar-study";
import { signatures } from "../render/avatar/avatar-signatures";
import { btn, el, setPressed, setSelectOptions, setText } from "../ui/dom";

export const studioGroups = [
    { name: "Body", fields: [
        ["stature", "Height"], ["build", "Build"], ["shoulders", "Shoulder width"],
        ["waist", "Waist"], ["hips", "Hips"], ["legs", "Leg length"],
    ] },
    { name: "Hair & clips", fields: [
        ["highlights", "Highlights"], ["hairLength", "Hair length"], ["volume", "Hair volume"],
        ["ornament", "Hair accessory"], ["ornamentSide", "Placement"], ["ornamentDye", "Accessory color"],
    ] },
    { name: "Outfit", fields: [
        ["ease", "Top fit"], ["sleeve", "Sleeve length"], ["topFinish", "Top fabric"], ["blouseDye", "Blouse color"],
        ["hem", "Skirt length"], ["flare", "Flare"], ["pleats", "Pleat depth"], ["skirtFinish", "Skirt fabric"],
        ["trim", "Embroidery"], ["buttons", "Buttons"], ["bootHeight", "Boot height"], ["bootFinish", "Boot leather"],
    ] },
] as const satisfies readonly { name: string; fields: readonly [FitField, string][] }[];

const skirtOnly = new Set<FitField>(["hem", "flare", "pleats", "skirtFinish"]);
const detailOnly = new Set<FitField>(["blouseDye", "trim", "buttons"]);
const singleStudies = [
    { character: "Mei", key: "mei-faire", label: "Seed Faire", study: meiStudyFor, dress: dressMei,
        prompt: "Adjust the cardigan, sleeves and pleated skirt.",
        activeHelp: "Keep the Seed Faire haircut for the fitted outfit. Top dye colors the skirt.",
        idleHelp: "Choose Seed Faire for the fitted blouse, long hair and skirt." },
    { character: "Kit", key: "kit-survey", label: "Field Survey", study: kitStudyFor, dress: dressKit,
        prompt: "Adjust the waistcoat, linen sleeves, trim and boots.",
        activeHelp: "Top dye colors the waistcoat and cap. Change shirt sleeves and boots here.",
        idleHelp: "Choose Field Survey for the fitted waistcoat, curls, cap and map case." },
    { character: "Jun", key: "jun-scout", label: "Trail Scout", study: junStudyFor, dress: dressJun,
        prompt: "Adjust the wrap tunic, sleeves, piping and trail boots.",
        activeHelp: "Top dye colors the tunic. Change sleeves, trim and boots here.",
        idleHelp: "Choose Trail Scout for the fitted wrap tunic, bandana and compass." },
    { character: "Ren", key: "ren-orchard", label: "Orchard Chore", study: renStudyFor, dress: dressRen,
        prompt: "Adjust the denim jacket, sleeves, stitching and work boots.",
        activeHelp: "Top dye colors the chore jacket. Change sleeves, stitching and boots here.",
        idleHelp: "Choose Orchard Chore for the fitted denim jacket and cable-knit sweater." },
    { character: "Rowan", key: "rowan-keeper", label: "Orchard Keeper", study: rowanStudyFor, dress: dressRowan,
        prompt: "Adjust the work shirt, sleeves, embroidery and boots.",
        activeHelp: "Top dye colors the shirt. Change sleeves, embroidery and boots here.",
        idleHelp: "Choose Orchard Keeper for the straw hat, overalls and tool holster." },
] as const;

/** A fitted look is a starting point, not a second wardrobe or a free boutique purchase. */
export function mountStudio(style: Wardrobe, onChange: (range?: boolean) => void, closeUp: (enabled: boolean) => void) {
    const panel = el("section", { className: "fit-studio" });
    const presets = el("div", { className: "studio-choices" });
    const prompt = el("p");
    const starts = ["Creek Guide", "Summer Promenade"].map((name, i) => btn(name, () => {
        const current = miraStudyFor(style);
        if (current && (current === "mira-promenade") === Boolean(i)) return;
        dressMira(style, Boolean(i));
        onChange();
    }));
    const singleButtons = singleStudies.map(item => btn(item.label, () => { item.dress(style); onChange(); }));
    presets.append(...starts, ...singleButtons);
    const tabs = el("div", { className: "studio-choices" });
    const controls = el("div", { className: "style-panel" });
    const reset = btn("Reset fit", () => {
        for (const field of fitFields) style[field] = 0;
        onChange();
    });
    const help = el("small");
    panel.append(presets, tabs, prompt, controls, help, reset);
    let appearance = 0;
    let selected = 0;
    const hairSelected = () => studioGroups[selected]?.name === "Hair & clips";
    const sections = studioGroups.map(({ name, fields }, index) => {
        const button = btn(name, () => { selected = index; closeUp(hairSelected()); sync(); });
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
                    onChange(true);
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

    function sync(id = appearance) {
        appearance = id;
        const character = characters[id]!;
        const study = "mira-study" in signatures && character.name === "Mira";
        const singleIndex = singleStudies.findIndex(item => item.key in signatures && item.character === character.name);
        const single = singleIndex >= 0 ? singleStudies[singleIndex]! : undefined;
        const signature = single ? single.study(style) : study && miraStudyFor(style);
        const promenade = signature === "mira-promenade";
        presets.hidden = !study && !single;
        singleButtons.forEach((button, i) => {
            button.hidden = i !== singleIndex;
            setPressed(button, i === singleIndex && Boolean(signature));
        });
        for (const start of starts) start.hidden = !study;
        setPressed(starts[0]!, signature === "mira-study");
        setPressed(starts[1]!, promenade);
        reset.disabled = !fitFields.some(field => style[field]);
        setText(prompt, [
            `Adjust ${character.name}’s proportions. Zero is the original fit.`,
            "Pick a clip to choose its side and color. Change the cut and color in Hair.",
            single && signature ? single.prompt :
            signature ? "Switch outfits above to try different fabrics and cuts." : "Try a fabric and adjust the cut. Choose pieces and colors in Clothing.",
        ][selected]!);
        help.hidden = (!study && !single) || selected === 0;
        setText(help, single ? (signature ? single.activeHelp : single.idleHelp) :
            !signature ? "Choose Creek Guide or Summer Promenade for the fitted pieces." :
            selected === 1 ? "Summer Promenade has adjustable loose waves." :
            promenade ? "Top dye colors the skirt. Change boots and shoe dye in Clothing." : "Change shirt and shoe dyes in Clothing.");
        sections.forEach(({ button, entries }, i) => {
            setPressed(button, selected === i);
            for (const { field, row, input, value } of entries) {
                row.hidden = i !== selected || (skirtOnly.has(field) && !promenade && signature !== "mei-faire") ||
                    (detailOnly.has(field) && !promenade && !single) ||
                    (field === "sleeve" && promenade) ||
                    ((field === "hairLength" || field === "volume") && signature && !style.hairStyle) ||
                    ((field === "ornamentSide" || field === "ornamentDye") && !style.ornament);
                if (input instanceof HTMLInputElement) {
                    const step = steps[style[field]]!;
                    input.valueAsNumber = step;
                    setText(value, step > 0 ? `+${step}` : String(step));
                } else input.value = String(style[field]);
            }
        });
    }
    return { panel, sync, hairSelected };
}
