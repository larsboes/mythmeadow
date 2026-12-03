import { el, setText } from "./dom";
import { buttonList, keyedList, type ButtonItem } from "./keyed-list";

export type ListRowTone = "default" | "muted" | "warm";

/** Data for a list row with optional keyed actions and a label tone. */
export type RowItem = {
    key: string | number;
    label: string;
    actions?: readonly ButtonItem[];
    tone?: ListRowTone;
};

/** Mount list rows and update their labels and action buttons without replacing either. */
export function rowList(root: HTMLElement, fallback?: () => HTMLElement | undefined) {
    return keyedList<RowItem>(root, () => {
        const label = el("span");
        const actions = el("span", { className: "list-row-actions" });
        const node = el("div", undefined, label, actions);
        const updateActions = buttonList(actions);
        return {
            node,
            update(item) {
                const className = `list-row list-row-${item.tone ?? "default"}`;
                if (node.className !== className) node.className = className;
                setText(label, item.label);
                updateActions(item.actions ?? []);
            },
        };
    }, fallback);
}
