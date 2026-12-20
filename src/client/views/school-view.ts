import { Result } from "../../domain/progression";
import { canStartBook, lessonBook, schoolDoor } from "../../domain/school";
import { Stage } from "../../domain/story";
import type { ValleyPosition } from "../../domain/valley-map";
import type { FarmClient, FarmSnapshot } from "../../game/schema";
import { buttonList, type ButtonItem } from "../ui/keyed-list";
import { statusText } from "../ui/status";

/** Keep shared tips in Quest after the trainer leaves Companions. */
export function mountSchool(panel: HTMLDetailsElement, walkTo: (target: ValleyPosition) => void) {
    const root = panel.querySelector<HTMLElement>("#school-quest")!;
    const announce = statusText(root.querySelector("p")!);
    const buttons = buttonList(root.querySelector(".actions")!, () => panel.querySelector("summary")!);
    return function update(snapshot: FarmSnapshot, client: FarmClient, own?: ValleyPosition) {
        root.hidden = snapshot.story.stage !== Stage.Complete;
        if (root.hidden) return;
        const actions: ButtonItem[] = [];
        if (!snapshot.lessons) {
            announce("Iona: “How does a little Mosskip stand its ground against a lunge?” Start a lesson book with her at Home Farm.");
            if (own && snapshot.training.result !== Result.Active) {
                actions.push(canStartBook(snapshot.story.stage, snapshot.lessons, own)
                    ? { key: "start", label: "Start the lesson book", onClick: () => client.startBook() }
                    : { key: "door", label: "Walk to Iona’s cottage", onClick: () => walkTo(schoolDoor) });
            }
            buttons(actions);
            return;
        }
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
