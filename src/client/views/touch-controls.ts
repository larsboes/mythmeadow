import type { CardinalKey } from "../net/movement-intent";
import type { mountMovementInput } from "../net/room";
import { btn, el, setPressed } from "../ui/dom";

const directions = [
    ["arrowup", "↑", "North"], ["arrowleft", "←", "West"],
    ["arrowdown", "↓", "South"], ["arrowright", "→", "East"],
] as const satisfies readonly (readonly [CardinalKey, string, string])[];

type TouchInput = Pick<ReturnType<typeof mountMovementInput>, "pressTouch" | "releaseTouch" | "setTouchRun">;

/** Hold to move, tap to step, and release captured pointers even if a thumb slides off the pad. */
export function mountTouchControls(host: HTMLElement, input: TouchInput, onInteract: () => void) {
    const pad = el("div", { className: "touch-pad" });
    const active = new Map<number, HTMLButtonElement>();
    let running = false;
    const run = btn("Run", () => {
        running = !running;
        input.setTouchRun(running);
        setPressed(run, running);
    });
    setPressed(run, false);
    const interact = btn("Interact", onInteract);
    const controls = el("div", { className: "touch-controls" }, pad, el("div", { className: "touch-actions" }, run, interact));
    controls.setAttribute("role", "group");
    controls.setAttribute("aria-label", "Touch controls");
    controls.addEventListener("click", (event) => event.stopPropagation());

    const source = (id: number) => `pointer:${id}`;
    function release(id: number, canceled: boolean) {
        const button = active.get(id);
        if (!button) return;
        active.delete(id);
        input.releaseTouch(source(id), canceled);
        if (![...active.values()].includes(button)) delete button.dataset.held;
    }
    function releaseAll() { for (const id of active.keys()) release(id, true); }
    window.addEventListener("blur", releaseAll);
    document.addEventListener("visibilitychange", () => { if (document.hidden) releaseAll(); });

    for (const [key, glyph, direction] of directions) {
        const button = btn(glyph, () => {}, { className: `touch-${direction.toLowerCase()}` });
        button.setAttribute("aria-label", `Walk ${direction.toLowerCase()}`);
        button.onpointerdown = (event) => {
            if (event.button !== 0 || !input.pressTouch(key, source(event.pointerId), event.timeStamp)) return;
            active.set(event.pointerId, button);
            button.dataset.held = "true";
            button.setPointerCapture(event.pointerId);
        };
        button.onpointerup = ({ pointerId }) => release(pointerId, false);
        button.onpointercancel = ({ pointerId }) => release(pointerId, true);
        button.onlostpointercapture = ({ pointerId }) => release(pointerId, true);
        button.onclick = (event) => {
            // Keyboard and assistive activations have no preceding pointerdown.
            if (event.detail !== 0) return;
            if (input.pressTouch(key, "activate", event.timeStamp)) input.releaseTouch("activate");
        };
        pad.append(button);
    }
    host.querySelector(".hud-top")?.after(controls);
}
