import { firstTabStop, focusIfUsable } from "./focus";

/** The DOM is the shared source of truth, including dialogs mounted later. */
export function isDialogOpen(document: Document): boolean {
    return document.querySelector("dialog[open]") !== null;
}

/** Bind a native modal and return focus to the activating control when it closes. */
export function mountDialog(
    dialog: HTMLDialogElement,
    options: {
        openButton?: HTMLButtonElement;
        closeButton?: HTMLButtonElement;
        onOpen?: () => void;
        onClose?: () => void;
    },
) {
    const { ownerDocument } = dialog;
    const { openButton, closeButton } = options;
    let opening: { opener?: HTMLElement } | undefined;

    function finishClose() {
        if (dialog.open || !opening) return;
        const { opener } = opening;
        opening = undefined;
        options.onClose?.();
        if (ownerDocument.activeElement !== opener) focusIfUsable(opener, { preventScroll: true });
    }

    function open(opener?: HTMLElement, prepare = options.onOpen) {
        if (dialog.open) return;
        // A native close event may still be queued if a caller closes and immediately reopens.
        finishClose();
        const focused = ownerDocument.activeElement;
        opening = { opener: opener ?? (focused instanceof HTMLElement ? focused : undefined) };
        prepare?.();
        dialog.showModal();
        // Keep native autofocus and let the browser dispatch Escape to the topmost modal.
        if (!dialog.contains(ownerDocument.activeElement)) focusIfUsable(firstTabStop(dialog) ?? dialog);
    }

    const close = () => dialog.close();
    if (openButton) openButton.onclick = () => open(openButton);
    if (closeButton) closeButton.onclick = close;
    dialog.addEventListener("close", finishClose);

    return { open, close, isOpen: () => dialog.open };
}
