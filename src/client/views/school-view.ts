import { Result } from "../../domain/progression";
import { atBook, bookSite, canStartBook, lessonBook, lessonById, lessonLine, schoolDoor, writtenLessons } from "../../domain/school";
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
        pages(written.map(lesson => ({ key: lesson.id, label: lessonLine(lesson, snapshot.practiced) })));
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
        const pinned = lessonById(snapshot.pinnedLesson);
        const proposal = lessonById(snapshot.lessonProposal);
        const lead = proposal ? `Proposed: ${proposal.venue.name}. Confirm at the cottage to send the next pupil there. Every page stays in the book.`
            : pinned && snapshot.practiced & pinned.bit ? `Pinned: ${pinned.venue.name}. A pupil left a note. Choose another page for the next outing.`
            : pinned ? `Pinned: ${pinned.venue.name}. Brace against a lunge there to add a pupil’s note. Bring any companion, even a hatched Siltwhorl. No egg needed.`
            : written.length >= 2 ? "Compare the pages. Which lesson would you teach first?"
            : "Enter a ring in Companions. Keep choosing Brace until the rival lunges. Each ring teaches one lesson, win or lose.";
        announce(lead);
        if (!own || snapshot.training.result !== Result.Idle) {
            buttons([]);
            return;
        }
        if (proposal) {
            actions.push(atBook(own) ? { key: `pin:${proposal.id}`, label: `Pin ${proposal.venue.name}`, onClick: () => client.pinLesson(proposal.id) }
                : { key: "book", label: "Walk to the lesson book", onClick: () => walkTo(bookSite) });
        }
        if (written.length >= 2) {
            for (const { id, venue } of written) {
                if (id === proposal?.id || id === pinned?.id) continue;
                actions.push({ key: `propose:${id}`, label: `Propose ${venue.name}`, onClick: () => client.proposeLesson(id) });
            }
        }
        for (const { guided, venue, bit } of lessonBook) {
            if (pinned ? bit !== pinned.bit || snapshot.practiced & bit : !guided || snapshot.lessons & bit) continue;
            const [x, z] = venue.tile;
            actions.push({ key: venue.mode, label: `Walk to ${venue.name}`, onClick: () => walkTo({ zone: venue.zone, x, z }) });
        }
        buttons(actions);
    };
}
