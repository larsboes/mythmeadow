import { characters, collectionName, defaultWardrobe, outfitBottom, shoeChoice, shoeChoices, styleCollections, takesBottomDye, wardrobe, type Wardrobe } from "../../domain/characters";
import { fitFields, limit, steps, tailoring, type FitField } from "../../domain/tailoring";
import { excursionLook, hasBootShaft, excursions, travelLook, travelLooks } from "../render/avatar/avatar-travel";
import { nordicLooks } from "../render/avatar/avatar-nordic";
import { offeredCast, sharedCast, type StudyName } from "../render/avatar/avatar-cast";
import type { PieceTable } from "../render/avatar/avatar-study";
import { shodLook } from "../render/avatar/avatar-borrowed";
import { adjustableSleeves } from "../render/avatar/avatar-tailoring";
import { signatures } from "../render/avatar/avatar-signatures";
import type { TryOn } from "./wardrobe-preview";
import { itemArt, studioArt } from "./outfit-art";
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
        ["trim", "Embroidery"], ["buttons", "Buttons"], ["bootHeight", "Boot height"], ["bootFinish", "Shoe finish"],
    ] },
] as const satisfies readonly { name: string; fields: readonly [FitField, string][] }[];

const skirtOnly = new Set<FitField>(["hem", "flare", "pleats", "skirtFinish"]);
const autumnEdit = { label: "Autumn Edit" };
function personalLabel(name: typeof characters[number]["name"]) {
    const id = characters.findIndex(row => row.name === name);
    return collectionName(styleCollections[3], id);
}

// A character can have several cuts. The selected cut owns the guidance and controls.
type Copy = { prompt: string; activeHelp: string; idleHelp: string };
export const lookCopy: Record<StudyName, { label: string; copy?: Copy }> = {
    ...excursions,
    ...Object.fromEntries(sharedCast.map(({ key, label }) => [key, { label }])) as Record<typeof sharedCast[number]["key"], { label: string }>,
    "linnea-coastal": { label: "Coastal Morning" },
    "linnea-stockholm": { label: "Café Stockholm" },
    "linnea-midsummer": { label: personalLabel("Linnea") },
    [travelLooks[0].key]: travelLooks[0],
    [travelLooks[1].key]: travelLooks[1],
    [travelLooks[2].key]: travelLooks[2],
    "mira-study": { label: "Creek Guide" },
    "mira-promenade": { label: "Summer Promenade" },
    "mira-chic": autumnEdit,
    "mira-festival": { label: personalLabel("Mira") },
    "mei-archivist": { label: "Seed Archivist" },
    "mei-chic": autumnEdit,
    "mei-faire": { label: personalLabel("Mei"), copy: {
        prompt: "Adjust the cardigan, sleeves and pleated skirt.",
        activeHelp: "Top dye colors the Seed Faire skirt. Change the hairstyle in Hair.",
        idleHelp: "Choose Seed Faire for the fitted blouse, long hair and skirt." } },
    "kit-survey": { label: "Field Survey", copy: {
        prompt: "Adjust the waistcoat, linen sleeves, trim and brogues.",
        activeHelp: "Top dye colors the waistcoat and cap. Change shirt sleeves and shoe finish here.",
        idleHelp: "Choose Field Survey for the fitted waistcoat, curls, cap and map case." } },
    "kit-chic": autumnEdit,
    "kit-evening": { label: personalLabel("Kit") },
    [nordicLooks[0].legacy]: nordicLooks[0],
    [nordicLooks[1].legacy]: nordicLooks[1],
    [nordicLooks[2].legacy]: nordicLooks[2],
    [nordicLooks[0].key]: nordicLooks[0],
    [nordicLooks[1].key]: nordicLooks[1],
    [nordicLooks[2].key]: nordicLooks[2],
    "jun-chic": autumnEdit,
    "ren-chic": autumnEdit,
    "rowan-chic": autumnEdit,
    "jun-rambler": { label: personalLabel("Jun") },
    "ren-promenade": { label: personalLabel("Ren") },
    "rowan-aviator": { label: personalLabel("Rowan") },
    "jun-scout": { label: "Trail Scout", copy: {
        prompt: "Adjust the wrap tunic, sleeves, piping and trail boots.",
        activeHelp: "Top dye colors the tunic. Change sleeves, trim and boots here.",
        idleHelp: "Choose Trail Scout for the fitted wrap tunic, bandana and compass." } },
    "ren-orchard": { label: "Orchard Chore", copy: {
        prompt: "Adjust the denim jacket, sleeves, stitching and work boots.",
        activeHelp: "Top dye colors the chore jacket. Change sleeves, stitching and boots here.",
        idleHelp: "Choose Orchard Chore for the fitted denim jacket and cable-knit sweater." } },
    "rowan-keeper": { label: "Orchard Keeper", copy: {
        prompt: "Adjust the work shirt, sleeves, embroidery and boots.",
        activeHelp: "Top dye colors the shirt. Change sleeves, embroidery and boots here.",
        idleHelp: "Choose Orchard Keeper for the straw hat, overalls and tool holster." } },
};

/** A fitted look is a starting point, not a second wardrobe or a free boutique purchase. */
export function mountStudio(style: Wardrobe, onChange: (range?: boolean) => void, closeUp: (enabled: boolean) => void, showShoes: () => void, tryOn: TryOn) {
    const panel = el("section", { className: "fit-studio" });
    const presets = el("div", { className: "studio-cuts" });
    const prompt = el("p");
    const lookButtons = offeredCast.map(study => ({ study, button: btn([studioArt(study.key), el("span", { text: lookCopy[study.key].label })], () => {
        if (study.fits(style)) return;
        study.dress(style);
        onChange();
    }) }));
    presets.append(...lookButtons.map(({ study, button }) => tryOn(button, copy => {
        if (!study.fits(copy)) study.dress(copy);
    })));
    const tabs = el("div", { className: "studio-choices" });
    const controls = el("div", { className: "style-panel" });
    const reset = btn("Reset fit", () => {
        for (const field of fitFields) style[field] = 0;
        onChange();
    });
    const help = el("small");
    panel.append(tabs, prompt, controls, help, reset, presets);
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

    const shoes = el("select");
    const shoeRow = el("label", {}, el("span", { text: "Shoes" }), shoes);
    setSelectOptions(shoes, ["Outfit shoes", ...shoeChoices.map(({ label }) => ({ label, value: String(wardrobe.footwear.indexOf(label)) }))]);
    // Show a pair picked in Clothing without offering a second way to select a paid item.
    const clothingPair = el("option");
    clothingPair.disabled = true;
    shoes.append(clothingPair);
    shoes.onchange = () => {
        const original = { ...defaultWardrobe };
        if (shoes.value === "0") {
            const cut = offeredCast.find(study => study.character === characters[appearance]!.name && study.fits(style));
            if (!cut) return;
            cut.dress(original);
        }
        style.independentShoes = Number(shoes.value !== "0");
        style.footwear = Number(shoes.value) || original.footwear;
        onChange();
    };
    // Shoe pictures follow the wearer; `sync` draws them once the character is known.
    let pictured: number | undefined;
    const shoeButtons = shoeChoices.map(({ label }) => {
        const index = wardrobe.footwear.indexOf(label);
        return tryOn(btn([el("span"), el("span", { text: label })], () => {
            shoes.value = String(index);
            shoes.dispatchEvent(new Event("change"));
            showShoes();
        }), copy => { copy.footwear = index; copy.independentShoes = 1; });
    });
    const shelf = el("div", { className: "item-shelf studio-shoes" }, ...shoeButtons);
    controls.prepend(shoeRow, shelf);

    function sync(id = appearance) {
        appearance = id;
        if (pictured !== id) {
            pictured = id;
            shoeButtons.forEach((button, i) => button.firstElementChild!.replaceWith(
                itemArt("footwear", wardrobe.footwear.indexOf(shoeChoices[i]!.label), id)));
        }
        const character = characters[id]!;
        const looks = offeredCast.filter(study => study.character === character.name && study.key in signatures);
        const active = looks.find(study => study.fits(style));
        const signature = active?.key;
        const copy = signature && lookCopy[signature].copy;
        const travel = !!active && !!travelLook(style);
        const trip = !!active && !!excursionLook(style);
        const pair = shoeChoice(style.footwear);
        shoeRow.hidden = studioGroups[selected]?.name !== "Outfit" || !active;
        const custom = !!active && !!style.footwear && (!!style.independentShoes || style.footwear !== active.outfitShoes) && !pair;
        clothingPair.hidden = !custom;
        if (custom) {
            clothingPair.value = String(style.footwear);
            setText(clothingPair, wardrobe.footwear[style.footwear]!);
        }
        shoes.value = pair || custom ? String(style.footwear) : "0";
        shelf.hidden = shoeRow.hidden;
        shoeButtons.forEach((button, i) => setPressed(button, pair === shoeChoices[i]));
        const skirtDye = active?.outfit === "skirt" && (travel || trip || signature === "mira-promenade" || active.character === "Linnea");
        const panels: PieceTable = active?.pieces ?? {};
        const parts = Object.values(panels);
        const skirt = style.bottom ? wardrobe.bottom[style.bottom] === "Pleated skirt" || !!outfitBottom(style.bottom)?.skirt : parts.some(part => part.binding === "skirt");
        const shod = active && shodLook(active, style);
        const idle = looks.length === 1 ? lookCopy[looks[0]!.key].copy?.idleHelp : undefined;
        presets.hidden = !looks.length;
        for (const { study, button } of lookButtons) {
            button.hidden = !looks.includes(study);
            setPressed(button, study.key === signature);
        }
        reset.disabled = !fitFields.some(field => style[field]);
        setText(prompt, [
            `Adjust ${character.name}’s proportions. Zero is the original fit.`,
            "Pick a clip to choose its side and color. Change the cut and color in Hair.",
            style.bottom && signature ? "Adjust the fit. Choose a bottom and its dye in Clothing." : copy ? copy.prompt :
            signature ? "Adjust this outfit or choose another cut below." : "Try a fabric and adjust the cut. Choose pieces and colors in Clothing.",
        ][selected]!);
        help.hidden = !looks.length || selected === 0;
        setText(help, !signature ? idle ?? `Choose an outfit below to restore ${character.name}’s fitted look.` :
            selected === 1 ? "Adjust hair length and volume here." :
            style.bottom ? takesBottomDye(style.bottom) ? "Use Bottom dye in Clothing to color the separate." : "These trousers keep their own color." :
            copy ? copy.activeHelp :
            skirtDye ? "Top dye colors the skirt. Change shoe dye in Clothing." : "Change top and shoe dyes in Clothing.");
        sections.forEach(({ button, entries }, i) => {
            setPressed(button, selected === i);
            for (const { field, row, input, value } of entries) {
                row.hidden = i !== selected || (skirtOnly.has(field) && !skirt) ||
                    (field === "blouseDye" && !("blouse" in panels || "sleeves" in panels)) ||
                    (field === "buttons" && !("clasp" in panels || "studs" in panels)) ||
                    (field === "trim" && !("sprigs" in panels || !style.bottom && "stitches" in panels)) ||
                    (field === "sleeve" && active && !adjustableSleeves(active, style)) ||
                    (field === "bootHeight" && !hasBootShaft(shod?.style ?? style, shod?.study.key ?? signature)) ||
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
