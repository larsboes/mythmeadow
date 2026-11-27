import { el } from "./dom";

export type ListRowTone = "default" | "muted" | "warm";

/** Unified action/status row used across hub, map, and catalog panels. */
export function listRow(
    label: string,
    actions: HTMLElement[],
    tone: ListRowTone = "default",
): HTMLDivElement {
    const row = el("div", { className: `list-row list-row-${tone}` });
    const info = el("span", { text: label });
    const controls = el("span", { className: "list-row-actions" }, ...actions);
    row.append(info, controls);
    return row;
}
