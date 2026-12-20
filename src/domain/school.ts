import { nearBreedingSpot } from "./breeding";
import { venueForMode } from "./district-arenas";
import { rivalWillCharge, TrainingAction, type Training } from "./progression";
import { distance, IONA, Stage } from "./story";
import { SPAWN_TILES, Zone } from "./map";
import type { ValleyPosition } from "./valley-map";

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
    { mode: 2, guided: true, tip: "Brace as Dewfin lunges. You recover up to 3 stamina before it hits." },
    { mode: 3, guided: true, tip: "Glowmoth lunges every other turn here. Brace on the second turn, a turn sooner than at Reed Ring." },
    { mode: 4, tip: "Brace against Bramblefox’s lunge. A tactic hits harder under the brambles on your next turn." },
    { mode: 5, tip: "When the crown comes loose, Graftcairn lunges more often. Watch for the warning and Brace." },
    { mode: 6, tip: "The hotter the pivot gets, the shorter the wait between lunges. Brace at the warning in each phase." },
    { mode: 7, tip: "The tide cups lunge together. Brace more often once the spring chorus begins." },
    { mode: 8, tip: "The sky changes the force of a strike, but Glowmoth still lunges every third turn. Brace then." },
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
    if (stage !== Stage.Complete || !(lessons & firstPage) || (lessons & lessonBits) !== lessons || practiced) return false;
    const written = writtenLessons(lessons);
    return !pinnedLesson || written.length >= 2 && written.some(lesson => lesson.id === pinnedLesson);
}

/** Only an actual reply counts. A burn can finish the rival before the predicted lunge. */
export function resolvedLesson(stage: number, before: Training, action: number, after: Training) {
    if (stage !== Stage.Complete || action !== TrainingAction.Brace || !after.lastReply ||
        after.turn !== before.turn + 1 || !rivalWillCharge(before)) return;
    return lessonBook.find(({ venue }) => venue.mode === before.arenaMode);
}
