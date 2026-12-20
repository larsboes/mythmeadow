import { Result } from "../../domain/progression";
import { canStartBook, lessonBook, schoolDoor, writtenLessons } from "../../domain/school";
import { Stage } from "../../domain/story";
import type { ValleyPosition } from "../../domain/valley-map";
import type { FarmClient, FarmSnapshot } from "../../game/schema";
import { buttonList, textList, type ButtonItem } from "../ui/keyed-list";
import { statusText } from "../ui/status";

/** Keep shared tips in Quest after the trainer leaves Companions. */
export function mountSchool(panel: HTMLDetailsElement, walkTo: (target: ValleyPosition) => void) {
    const root = panel.querySelector<HTMLElement>("#school-quest")!;
    const announce = statusText(root.querySelector("p")!);
    const pages = textList(root.querySelector("ul")!);
    const buttons = buttonList(root.querySelector(".actions")!, () => panel.querySelector("summary")!);
    return function update(snapshot: FarmSnapshot, client: FarmClient, own?: ValleyPosition) {
        root.hidden = snapshot.story.stage !== Stage.Complete;
        if (root.hidden) return;
        const actions: ButtonItem[] = [];
        const written = writtenLessons(snapshot.lessons);
        pages(written.map(({ id, tip, venue }) => ({ key: id, label: `${venue.name}: ${tip}` })));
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
        for (const { guided, venue, bit } of lessonBook) {
            if (!guided || snapshot.lessons & bit || snapshot.training.result !== Result.Idle) continue;
            const [x, z] = venue.tile;
            actions.push({ key: venue.mode, label: `Walk to ${venue.name}`, onClick: () => walkTo({ zone: venue.zone, x, z }) });
        }
        announce("Enter a ring in Companions. Keep choosing Brace until the rival lunges. Each ring teaches one lesson, win or lose.");
        buttons(actions);
    };
}
