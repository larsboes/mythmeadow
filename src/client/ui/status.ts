import { setText } from "./dom";

/** Bind a polite, atomic text status. Leave its text node alone when the message hasn't changed. */
export function statusText(element: HTMLElement) {
    if (element.getAttribute("role") !== "status") element.setAttribute("role", "status");
    if (element.getAttribute("aria-atomic") !== "true") element.setAttribute("aria-atomic", "true");
    return (message: string) => setText(element, message);
}
