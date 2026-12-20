import { venueForMode } from "./district-arenas";
import { rivalWillCharge, TrainingAction, type Training } from "./progression";
import { distance, IONA, Stage } from "./story";
import { Zone } from "./map";
import type { ValleyPosition } from "./valley-map";

/** Iona writes the question on page zero. The other bits belong to ring lessons. */
export const firstPage = 1;
export const schoolDoor = { zone: Zone.Farm, x: IONA[0], z: IONA[1] + 1 };

export function canStartBook(stage: number, lessons: number, pos: ValleyPosition) {
    return stage === Stage.Complete && !lessons && pos.zone === Zone.Farm && distance(pos.x, pos.z, IONA) <= 1;
}

export type SchoolState = { lessons: number; practiced: number; pinnedLesson: number };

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

const lessonBits = lessonBook.reduce((mask, lesson) => mask | lesson.bit, firstPage);

/** Validate the whole school tail, including the chapter gate. */
export function validSchool(stage: number, { lessons, practiced, pinnedLesson }: SchoolState) {
    return (!lessons || stage === Stage.Complete && Boolean(lessons & firstPage)) && (lessons & lessonBits) === lessons && !practiced && !pinnedLesson;
}

/** Only an actual reply counts. A burn can finish the rival before the predicted lunge. */
export function resolvedLesson(stage: number, before: Training, action: number, after: Training) {
    if (stage !== Stage.Complete || action !== TrainingAction.Brace || !after.lastReply ||
        after.turn !== before.turn + 1 || !rivalWillCharge(before)) return;
    return lessonBook.find(({ venue }) => venue.mode === before.arenaMode);
}
