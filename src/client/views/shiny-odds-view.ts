import { shinyBoost, SHINY_BOOSTS, shinyOdds } from "../../domain/breeding";
import { SEEDS } from "../../domain/map";
import { PATH_NAMES } from "../../domain/valley-events";
import type { FarmSnapshot } from "../../game/schema";
import { el, setText } from "../ui/dom";

const percent = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 3 });
const points = (value: number) => `+${percent.format(value)}`;
const { garden, path, cap } = SHINY_BOOSTS;
const seedName = SEEDS[garden.seed]!.name;
const pathName = PATH_NAMES[path.key];

/** Show the per-acquisition odds and both sources from the confirmed room snapshot. */
export function mountShinyOdds(root: HTMLElement) {
    const odds = el("p"), plants = el("p"), skill = el("p"), combined = el("p");
    const panel = el("section", { className: "shiny-odds" },
        el("strong", { text: "Shiny odds per catch or hatch" }), odds, plants, skill, combined);
    panel.setAttribute("aria-label", "Shiny odds");
    root.append(panel);
    return ({ garden: plots, stats }: FarmSnapshot) => {
        const boost = shinyBoost(plots, stats);
        setText(odds, `Catch ${percent.format(shinyOdds("catch", boost.total))} · Hatch ${percent.format(shinyOdds("hatch", boost.total))}`);
        setText(plants, `Garden: ${boost.mature} ripe ${seedName} (${points(boost.gardenBonus)}; ${points(garden.perPlant)} each). Gather seeds from wild plants at Home Farm.`);
        const progress = boost.pathBonus ? `unlocked at ${path.points} points`
            : `${stats[path.key]}/${path.points} points to unlock ${points(path.bonus)}`;
        setText(skill, `${pathName}: ${points(boost.pathBonus)} (${progress}).`);
        setText(combined, `Combined boost: ${points(boost.total)} (cap ${points(cap)}).`);
    };
}
