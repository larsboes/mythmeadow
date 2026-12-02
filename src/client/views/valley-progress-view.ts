import { countBits } from "../../domain/bits";
import { FORAGE_SPOTS, regionLandmarks } from "../../domain/map";
import { species } from "../../domain/progression";
import { Form, Stage } from "../../domain/story";
import type { FarmSnapshot } from "../../game/schema";
import { el, setText } from "../ui/dom";

/** The route strip, the collection counts, and the keepsake shown after the chapter ends. */
export function mountValleyProgress(root: HTMLElement) {
    const routeStops = root.querySelectorAll<HTMLElement>("#valley-route span[data-zone]");
    const stats = root.querySelector<HTMLElement>("#valley-stats")!;
    const keepsake = root.querySelector<HTMLElement>("#valley-keepsake")!;
    let lastZone: number | undefined;
    let keepsakeKey = "";

    return (snapshot: FarmSnapshot) => {
        if (lastZone !== snapshot.zone) {
            lastZone = snapshot.zone;
            for (const span of routeStops) {
                if (Number(span.dataset.zone) === snapshot.zone) span.setAttribute("aria-current", "location");
                else span.removeAttribute("aria-current");
            }
        }
        const landmarks = countBits(snapshot.discovered);
        const forage = countBits(snapshot.collectedForage);
        const companions = new Set(snapshot.training.roster.entries.map(({ species }) => species)).size;
        setText(stats, `Landmarks ${landmarks}/${regionLandmarks.length} · Forage ${forage}/${FORAGE_SPOTS.length} · Species ${companions}/${species.length}`);
        const chapterDone = snapshot.story.stage === Stage.Complete;
        keepsake.hidden = !chapterDone;
        const nextKey = chapterDone ? `${snapshot.story.form}:${landmarks}:${forage}:${companions}` : "";
        if (chapterDone && keepsakeKey !== nextKey) {
            const branch = snapshot.story.form === Form.Reedwake ? "Reedwake" : "Rainmantle";
            keepsake.replaceChildren(
                el("strong", { text: `The Waking Valley Complete · ${branch} Path` }),
                el("span", { text: `Discovered ${landmarks}/${regionLandmarks.length} landmarks, ${forage}/${FORAGE_SPOTS.length} valley forageables, and ${companions}/${species.length} companion species.` }),
            );
        }
        keepsakeKey = nextKey;
    };
}
