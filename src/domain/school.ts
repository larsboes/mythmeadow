import { venueForMode } from "./district-arenas";
import { rivalWillCharge, TrainingAction, type Training } from "./progression";
import { Stage } from "./story";

export type SchoolState = { lessons: number; practiced: number; pinnedLesson: number };

/** Append only. One-based IDs are also the bit positions in both masks. */
export const lessonBook = [
    { mode: 2, tip: "Brace as Dewfin lunges. You recover up to 3 stamina before it hits." },
].map(({ mode, tip }, index) => ({ venue: venueForMode(mode)!, tip, id: index + 1, bit: 1 << (index + 1) }));

const lessonBits = lessonBook.reduce((mask, lesson) => mask | lesson.bit, 0);

/** Validate the whole school tail, including the chapter gate. */
export function validSchool(stage: number, { lessons, practiced, pinnedLesson }: SchoolState) {
    return (!lessons || stage === Stage.Complete) && (lessons & lessonBits) === lessons && !practiced && !pinnedLesson;
}

/** Only an actual reply counts. A burn can finish the rival before the predicted lunge. */
export function resolvedLesson(stage: number, before: Training, action: number, after: Training) {
    if (stage !== Stage.Complete || action !== TrainingAction.Brace || !after.lastReply ||
        after.turn !== before.turn + 1 || !rivalWillCharge(before)) return;
    return lessonBook.find(({ venue }) => venue.mode === before.arenaMode);
}
