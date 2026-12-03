import { focusIfUsable } from "./focus";

/** Change a native disclosure and focus its summary unless the change is passive. */
export function setDisclosureOpen(
    panel: HTMLDetailsElement,
    open: boolean,
    { focusSummary = true } = {},
) {
    panel.open = open;
    if (focusSummary) focusIfUsable(panel.querySelector<HTMLElement>(":scope > summary") ?? undefined);
}
