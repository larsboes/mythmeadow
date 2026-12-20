import { Result } from "../../domain/progression";
import { lessonBook } from "../../domain/school";
import { Stage } from "../../domain/story";
import type { ValleyPosition } from "../../domain/valley-map";
import type { FarmSnapshot } from "../../game/schema";
import { buttonList, type ButtonItem } from "../ui/keyed-list";
import { statusText } from "../ui/status";

/** Keep shared tips in Quest after the trainer leaves Companions. */
export function mountSchool(panel: HTMLDetailsElement, walkTo: (target: ValleyPosition) => void) {
    const root = panel.querySelector<HTMLElement>("#school-quest")!;
    const announce = statusText(root.querySelector("p")!);
    const buttons = buttonList(root.querySelector(".actions")!, () => panel.querySelector("summary")!);
    return function update(snapshot: FarmSnapshot) {
        root.hidden = snapshot.story.stage !== Stage.Complete;
        if (root.hidden) return;
        const actions: ButtonItem[] = [];
        const { venue, bit, tip } = lessonBook[0]!;
        const [x, z] = venue.tile;
        if (snapshot.training.result === Result.Idle) {
            actions.push({ key: venue.mode, label: `Walk to ${venue.name}`, onClick: () => walkTo({ zone: venue.zone, x, z }) });
        }
        announce(snapshot.lessons & bit ? `${venue.name}: ${tip}` :
            "Enter Reed Ring in Companions. Keep choosing Brace until Dewfin lunges.");
        buttons(actions);
    };
}
