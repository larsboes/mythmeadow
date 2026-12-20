import { nearBreedingSpot } from "./breeding";
import { venueForMode } from "./district-arenas";
import { rivalWillCharge, TrainingAction, type Training } from "./progression";
import { distance, IONA, Stage, type StoryState } from "./story";
import { SPAWN_TILES, Zone } from "./map";
import { gateInfo } from "./valley-gates";
import { valleyAccess, type ValleyPosition } from "./valley-map";

/** Iona writes the question on page zero. The other bits belong to ring lessons. */
export const firstPage = 1;
export const schoolDoor = { zone: Zone.Farm, x: IONA[0], z: IONA[1] + 1 };

export function canStartBook(stage: number, lessons: number, pos: ValleyPosition) {
    return stage === Stage.Complete && !lessons && pos.zone === Zone.Farm && distance(pos.x, pos.z, IONA) <= 1;
}

export const bookSite = { zone: Zone.Farm, x: SPAWN_TILES[0][0], z: SPAWN_TILES[0][1] };
export const atBook = ({ zone, x, z }: ValleyPosition) => nearBreedingSpot(zone, x, z);

type Progress = { lessons: number; practiced: number; pinnedLesson: number };
export type SchoolState = Progress & { lessonProposal: number };

/** Append only. One-based IDs are also the bit positions in both masks. */
export const lessonBook = [
    { mode: 2, guided: true, tip: "Brace as Dewfin lunges. You recover up to 3 stamina before it hits.",
        pupil: "I felt the creek carry some of the weight." },
    { mode: 3, guided: true, tip: "Glowmoth lunges every other turn here. Brace on the second turn, a turn sooner than at Reed Ring.",
        pupil: "I counted to two instead of three. My little partner stood firm." },
    { mode: 4, tip: "Brace against Bramblefox’s lunge. A tactic hits harder under the brambles on your next turn.",
        pupil: "We ducked into the brambles and came out with a trick of our own." },
    { mode: 5, tip: "When the crown comes loose, Graftcairn lunges more often. Watch for the warning and Brace.",
        pupil: "The crown slipped. We planted our feet again just in time." },
    { mode: 6, tip: "The hotter the pivot gets, the shorter the wait between lunges. Brace at the warning in each phase.",
        pupil: "We watched the pivot turn white and braced for the next swing." },
    { mode: 7, tip: "The tide cups lunge together. Brace more often once the spring chorus begins.",
        pupil: "When the cups rose together, we held our ground." },
    { mode: 8, tip: "The sky changes the force of a strike, but Glowmoth still lunges every third turn. Brace then.",
        pupil: "I watched Glowmoth instead of the clouds. We were ready on three." },
].map(({ mode, ...page }, index) => ({ ...page, venue: venueForMode(mode)!, id: index + 1, bit: 1 << (index + 1) }));

export const writtenLessons = (lessons: number) => lessonBook.filter(({ bit }) => lessons & bit);

export const lessonById = (id: number) => lessonBook.find(lesson => lesson.id === id);

/** Any reader can suggest a page. Only the matching proposal can be pinned at home. */
export function chooseLesson(state: SchoolState, pos: ValleyPosition, id: number, confirm: boolean) {
    const written = writtenLessons(state.lessons);
    if (written.length < 2 || !written.some(lesson => lesson.id === id) || state.pinnedLesson === id) return;
    if (!confirm) return { ...state, lessonProposal: id };
    if (state.lessonProposal === id && atBook(pos)) return { ...state, pinnedLesson: id, lessonProposal: 0 };
}

const lessonBits = lessonBook.reduce((mask, lesson) => mask | lesson.bit, firstPage);

/** Validate the whole school tail, including the chapter gate. */
export function validSchool(stage: number, { lessons, practiced, pinnedLesson }: Progress) {
    if (!lessons) return !practiced && !pinnedLesson;
    if (stage !== Stage.Complete || !(lessons & firstPage) || (lessons & lessonBits) !== lessons) return false;
    if (!pinnedLesson) return !practiced;
    const written = writtenLessons(lessons);
    return written.length >= 2 && written.some(lesson => lesson.id === pinnedLesson) &&
        !(practiced & firstPage) && (practiced & lessons) === practiced;
}

/** A new ring writes a page. Only the pinned ring takes a pupil’s note. */
export function recordLesson(state: SchoolState, lesson: typeof lessonBook[number]) {
    if (!state.lessons) return;
    if (!(state.lessons & lesson.bit)) return { ...state, lessons: state.lessons | lesson.bit };
    if (lesson.id === state.pinnedLesson && !(state.practiced & lesson.bit)) {
        return { ...state, practiced: state.practiced | lesson.bit };
    }
}

export function lessonLine(lesson: typeof lessonBook[number], practiced: number) {
    const note = practiced & lesson.bit ? ` Pupil’s note: “${lesson.pupil}”` : "";
    return `${lesson.venue.name}: ${lesson.tip}${note}`;
}

const question = "Iona: “How does a little Mosskip stand its ground against a lunge?”";
const practice = "At a ring, open its panel and enter. Choose Brace from the first turn and again when you read “about to lunge”. Win or lose, the lesson stays.";

/** The farm's next step never depends on which pupil is reading. */
function nextPage({ lessons, practiced, pinnedLesson }: Progress) {
    if (!lessons) return `${question} Start a lesson book with her at Home Farm.`;
    const pinned = lessonById(pinnedLesson);
    if (pinned) {
        const title = `Pinned: ${pinned.venue.name}.`;
        if (!(practiced & pinned.bit)) return `${title} Enter that ring. Brace when you read “about to lunge” to add a pupil’s note. Bring any companion, even a hatched Siltwhorl. No egg needed.`;
        const waiting = writtenLessons(lessons).filter(page => !(practiced & page.bit));
        const more = waiting.length ? `Still waiting for a pupil: ${waiting.map(page => page.venue.name).join(", ")}.`
            : lessons === lessonBits ? "Every page has a pupil’s note." : "Try another ring on the Valley map for a new page.";
        return `${title} A pupil left a note. ${more}`;
    }
    const written = writtenLessons(lessons);
    if (written.length >= 2) return "Compare the pages. Which lesson would you teach first? Propose one, then pin it at the cottage.";
    const rings = lessonBook.filter(page => page.guided && !(lessons & page.bit)).map(page => page.venue.name);
    const lead = written.length ? "A different ring will give us a second page." : "Take a ring each, or visit both yourself.";
    return `${lead} Try ${rings.join(" or ")}. ${practice}`;
}

/** Keep live proposals and personal battle state out of the saved story. */
export function schoolJournal(stage: number, state: Progress) {
    if (stage !== Stage.Complete) return [];
    const notes = state.lessons ? ["We opened a lesson book on the cottage path. " + question] : [];
    for (const page of writtenLessons(state.lessons)) notes.push(lessonLine(page, state.practiced));
    return [...notes, `The cottage school. ${nextPage(state)}`];
}

type Reader = SchoolState & {
    story: StoryState; market: number; ferry: number; town: { pavilion: number };
    training: Pick<Training, "roster" | "legendary">;
};

/** A reader who cannot enter a pinned ring can still suggest another page. */
function entryHint({ training, story, market, ferry, town }: Reader, { venue }: typeof lessonBook[number]) {
    if (!training.roster.entries.length) return "Befriend a companion first. Mosskip waits by Willowbank’s north path.";
    if (venue.pavilion && !town.pavilion) return "Build the Battle Pavilion in Town & Bonds first.";
    if (venue.rule !== "legendary") return;
    if (training.legendary.defeated & venue.bit) return "You’ve already won this legendary bout. Ask another pupil or change the pin.";
    if (!valleyAccess(story, market, ferry, training.roster)[venue.gate]) {
        return `Bring ${gateInfo[venue.gate].ability} to open the way, or propose another lesson.`;
    }
}

/** Quest shows the current pin until the group confirms a replacement. */
export function schoolLead(state: Reader) {
    const { lessons, practiced, pinnedLesson, lessonProposal } = state;
    const pinned = lessonById(pinnedLesson);
    const proposal = lessonById(lessonProposal);
    let text = nextPage(state);
    if (proposal) {
        const effect = practiced & proposal.bit ? "This page already has a pupil’s note." : "The next pupil will practice there.";
        text = `Proposed: ${proposal.venue.name}. ${effect} Confirm at the cottage. Every page stays in the book.`;
        if (pinned) text += ` Still pinned: ${pinned.venue.name}.`;
    }
    const targets = lessonBook.filter(page => pinned ? page === pinned && !(practiced & page.bit)
        : lessons && page.guided && !(lessons & page.bit));
    const hint = targets[0] && entryHint(state, targets[0]);
    if (hint) text += " " + hint;
    return { text, proposal, pinned, walks: hint ? [] : targets };
}

/** Only an actual reply counts. A burn can finish the rival before the predicted lunge. */
export function resolvedLesson(stage: number, before: Training, action: number, after: Training) {
    if (stage !== Stage.Complete || action !== TrainingAction.Brace || !after.lastReply ||
        after.turn !== before.turn + 1 || !rivalWillCharge(before)) return;
    return lessonBook.find(({ venue }) => venue.mode === before.arenaMode);
}
