import { el, setText } from "./dom";
import { buttonList, keyedList, type ButtonItem } from "./keyed-list";

type ListRowTone = "default" | "muted" | "warm";

/** Data for a list row with optional tags, a progress bar, keyed actions and a label tone. */
export type RowItem = {
    key: string | number;
    label: string;
    /** A quieter second line, such as a description or an effect. */
    detail?: string;
    /** Short facts shown as chips after the label, such as a level or an affinity. */
    tags?: readonly string[];
    /** Progress toward a goal, with the text that names it. */
    progress?: { value: number; max: number; label: string };
    actions?: readonly ButtonItem[];
    tone?: ListRowTone;
};

/** Mount list rows and update their labels and action buttons without replacing either. */
export function rowList(root: HTMLElement, fallback?: () => HTMLElement | undefined) {
    return keyedList<RowItem>(root, () => {
        const label = el("span", { className: "list-row-label" });
        const detail = el("span", { className: "list-row-detail" });
        const tags = el("span", { className: "list-row-tags" });
        const meter = el("progress", { className: "list-row-progress" });
        const meterLabel = el("span", { className: "list-row-progress-label" });
        // The bar carries the same text as its accessible name.
        meterLabel.setAttribute("aria-hidden", "true");
        const progress = el("span", { className: "list-row-meter" }, meter, meterLabel);
        const actions = el("span", { className: "list-row-actions" });
        const node = el("div", undefined, label, tags, detail, progress, actions);
        const updateActions = buttonList(actions);
        return {
            node,
            update(item) {
                const className = `list-row list-row-${item.tone ?? "default"}`;
                if (node.className !== className) node.className = className;
                setText(label, item.label);
                detail.hidden = !item.detail;
                setText(detail, item.detail ?? "");
                const tagText = item.tags ?? [];
                tags.hidden = tagText.length === 0;
                if (tags.textContent !== tagText.join("")) tags.replaceChildren(...tagText.map((text) => el("span", { className: "tag", text })));
                progress.hidden = !item.progress;
                if (item.progress) {
                    meter.max = item.progress.max;
                    meter.value = item.progress.value;
                    meter.setAttribute("aria-label", item.progress.label);
                    setText(meterLabel, item.progress.label);
                }
                updateActions(item.actions ?? []);
            },
        };
    }, fallback);
}
