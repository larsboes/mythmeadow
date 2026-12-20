import { nearbyArena } from "../../domain/district-arenas";
import { Result } from "../../domain/progression";
import { atBook, bookSite, canStartBook, lessonLine, schoolDoor, schoolLead, writtenLessons } from "../../domain/school";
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
        const { text, pinned, proposal, walks } = schoolLead(snapshot);
        const busy = snapshot.training.result !== Result.Idle;
        const here = own && nearbyArena(own);
        const local = walks.find(({ venue }) => venue === here);
        const prompt = busy ? " Finish the bout or choose Continue in the training panel."
            : local ? ` Open ${local.venue.name} here and choose Enter ${local.venue.name}.` : "";
        announce(text + prompt);
        if (!snapshot.lessons) {
            if (own && snapshot.training.result !== Result.Active) {
                actions.push(canStartBook(snapshot.story.stage, snapshot.lessons, own)
                    ? { key: "start", label: "Start the lesson book", onClick: () => client.startBook() }
                    : { key: "door", label: "Walk to Iona’s cottage", onClick: () => walkTo(schoolDoor) });
            }
            buttons(actions);
            return;
        }
        if (!own || busy) {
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
        for (const { venue } of walks) {
            if (venue === here) continue;
            const [x, z] = venue.tile;
            actions.push({ key: venue.mode, label: `Walk to ${venue.name}`, onClick: () => walkTo({ zone: venue.zone, x, z }) });
        }
        buttons(actions);
    };
}
