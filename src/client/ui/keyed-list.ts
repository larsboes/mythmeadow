import { btn, el, setPressed, setText } from "./dom";
import { firstTabStop, retainFocus } from "./focus";

type Key = string | number;
type Item = { key: Key };
type Mounted<T> = { node: HTMLElement; update(item: T): void };

/** Reconcile direct children by unique key, after any static children already mounted in the root. */
export function keyedList<T extends Item>(
    root: HTMLElement,
    mount: (item: T) => Mounted<T>,
    fallback: () => HTMLElement | undefined = () => undefined,
) {
    const prefix = root.lastChild;
    let mounted = new Map<Key, Mounted<T>>();

    return (items: readonly T[]) => {
        let neighbours: Mounted<T>[] = [];
        retainFocus(root, (focused) => {
            const previous = [...mounted.values()];
            const index = focused ? previous.findIndex(({ node }) => node.contains(focused)) : -1;
            const next = new Map<Key, Mounted<T>>();
            for (const item of items) {
                const entry = mounted.get(item.key) ?? mount(item);
                entry.update(item);
                next.set(item.key, entry);
            }
            const ordered = [...next.values()];
            if (index >= 0) {
                // Prefer the same row, then the next surviving row, then the previous one.
                const rest = [previous[index]!, ...previous.slice(index + 1), ...previous.slice(0, index).reverse()];
                const surviving = new Set(ordered);
                neighbours = [...rest.filter((entry) => surviving.has(entry)), ...ordered];
            }
            for (const [key, { node }] of mounted) {
                if (!next.has(key)) node.remove();
            }
            let cursor = prefix ? prefix.nextSibling : root.firstChild;
            for (const { node } of ordered) {
                if (node !== cursor) root.insertBefore(node, cursor);
                cursor = node.nextSibling;
            }
            mounted = next;
        }, () => {
            for (const { node } of neighbours) {
                const target = firstTabStop(node);
                if (target) return target;
            }
            return fallback();
        });
    };
}

type ButtonState = {
    onClick(): void;
    disabled?: boolean;
    hidden?: boolean;
    pressed?: boolean;
    title?: string;
};

/** Update a native button without replacing its content or rewriting unchanged attributes. */
export function syncButton(button: HTMLButtonElement, state: ButtonState) {
    button.onclick = state.onClick;
    const { disabled = false, hidden = false, pressed, title = "" } = state;
    if (button.disabled !== disabled) button.disabled = disabled;
    if (button.hidden !== hidden) button.hidden = hidden;
    if (button.title !== title) button.title = title;
    if (pressed !== undefined) setPressed(button, pressed);
    else if (button.hasAttribute("aria-pressed")) button.removeAttribute("aria-pressed");
}

/** Data for a keyed action or toggle with a text label. */
export type ButtonItem = Item & ButtonState & { label: string };

/** Mount a list of text buttons; a lost button falls back to a nearby available item. */
export function buttonList(root: HTMLElement, fallback?: () => HTMLElement | undefined) {
    return keyedList<ButtonItem>(root, () => {
        const node = btn("", () => {});
        return { node, update(item) { setText(node, item.label); syncButton(node, item); } };
    }, fallback);
}

/** Update labels in a journal or other plain list without replacing existing entries. */
/** Mount checklist items whose `data-done` state is styled and whose text reads "Done:" to assistive technology. */
export function checkList(root: HTMLUListElement) {
    return keyedList<Item & { label: string; done: boolean }>(root, () => {
        const state = el("span", { className: "visually-hidden" });
        const label = el("span");
        const node = el("li", undefined, state, label);
        return { node, update: ({ label: text, done }) => {
            node.dataset.done = String(done);
            setText(state, done ? "Done: " : "");
            setText(label, text);
        } };
    });
}

export function textList(root: HTMLUListElement) {
    return keyedList<Item & { label: string }>(root, () => {
        const node = el("li");
        return { node, update: ({ label }) => setText(node, label) };
    });
}
