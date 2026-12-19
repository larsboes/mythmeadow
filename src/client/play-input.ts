import type { ValleyPosition } from "../domain/valley-map";
import { mountMovementInput } from "./net/room";
import { mountKeyboardShortcuts } from "./shortcuts";
import { isDialogOpen } from "./ui/modal";
import { mountTouchControls } from "./views/touch-controls";

/** Share click-to-walk, movement keys, and touch controls across room sessions. */
export function mountPlayInput(
    options: Parameters<typeof mountKeyboardShortcuts>[0],
    farmSection: HTMLElement,
) {
    let walkTarget: ValleyPosition | undefined;
    function walkTo(tile?: ValleyPosition) { walkTarget = tile; }
    const canMove = () => options.isRoomActive() && !isDialogOpen(options.root.ownerDocument);
    const movementInput = mountMovementInput(canMove, () => walkTo());
    const shortcuts = mountKeyboardShortcuts(options);
    mountTouchControls(farmSection, movementInput, shortcuts.interact);

    return {
        walkTo,
        reset() {
            walkTo();
            movementInput.clear();
            movementInput.resumeHeld();
        },
        sessionInput: {
            canMove,
            movementInput,
            getWalkTarget: () => walkTarget,
            clearWalkTarget: () => walkTo(),
        },
    };
}
