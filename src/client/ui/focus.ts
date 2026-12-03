const tabStops = "button, select, input, textarea, a[href], summary, [tabindex]";

function usable(element: HTMLElement) {
    return element.isConnected && !element.matches(":disabled") &&
        !element.closest("[hidden], [inert]") && element.getClientRects().length > 0;
}

/** Find the first visible, enabled tab stop in a list item or panel. */
export function firstTabStop(root: HTMLElement): HTMLElement | undefined {
    if (root.matches(tabStops) && root.tabIndex >= 0 && usable(root)) return root;
    return Array.from(root.querySelectorAll<HTMLElement>(tabStops)).find((node) => node.tabIndex >= 0 && usable(node));
}

/** Focus a usable control without disturbing focus if it has become unavailable. */
export function focusIfUsable(element: HTMLElement | undefined, options?: FocusOptions) {
    if (element && usable(element)) element.focus(options);
}

/** Restore focus after a synchronous update, or use the caller's fallback if the control is gone. */
export function retainFocus(
    root: HTMLElement,
    update: (focused?: HTMLElement) => void,
    fallback: () => HTMLElement | undefined,
) {
    const doc = root.ownerDocument;
    const before = doc.activeElement;
    const focused = before instanceof HTMLElement && root.contains(before) ? before : undefined;
    update(focused);
    if (!focused) return;
    const after = doc.activeElement;
    // Don't override a more specific focus move made inside this update.
    if (after && after !== focused && after !== doc.body && after !== doc.documentElement) return;
    if (root.contains(focused) && usable(focused)) {
        if (after !== focused) focused.focus({ preventScroll: true });
    } else {
        focusIfUsable(fallback());
    }
}
