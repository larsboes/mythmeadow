import { shinyBoost, SHINY_BOOSTS, shinyOdds } from "../../domain/breeding";
import { SEEDS } from "../../domain/map";
import { PATH_NAMES } from "../../domain/valley-events";
import type { FarmSnapshot } from "../../game/schema";
import { el, setText } from "../ui/dom";

const { garden, path } = SHINY_BOOSTS;
const sources = [["catch", "Catch"], ["hatch", "Hatch"]] as const;
type OddsSnapshot = Pick<FarmSnapshot, "garden" | "stats">;

/** The four lines the Shiny odds panel shows for a confirmed snapshot. */
export function formatShinyOdds({ garden: plots, stats }: OddsSnapshot) {
    const { mature, pathBonus, total } = shinyBoost(plots, stats);
    const odds = sources.map(([source, label]) =>
        `${label} 1 in ${Math.round(1 / shinyOdds(source, total))}`).join(" · ");
    const progress = pathBonus ? `unlocked at ${path.points} points` : `${stats[path.key]}/${path.points} points to unlock`;
    return [
        odds,
        `Garden: ${mature} ripe ${SEEDS[garden.seed]!.name}`,
        `${PATH_NAMES[path.key]} bonus: ${progress}`,
        "Boosts are capped",
    ] as const;
}

/** Show the per-acquisition odds and both sources from the confirmed room snapshot. */
export function mountShinyOdds(root: HTMLElement) {
    const lines = [el("p"), el("p"), el("p"), el("p")];
    const panel = el("section", { className: "shiny-odds" },
        el("strong", { text: "Shiny odds per catch or hatch" }), ...lines);
    panel.setAttribute("aria-label", "Shiny odds");
    root.append(panel);
    return (snapshot: OddsSnapshot) => {
        formatShinyOdds(snapshot).forEach((text, index) => setText(lines[index]!, text));
    };
}
