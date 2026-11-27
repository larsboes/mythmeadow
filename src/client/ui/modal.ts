/** Bind open/close buttons and optional close callback to a `<dialog>` element. */
export function bindModal(
    dialog: HTMLDialogElement,
    options: {
        openButton?: HTMLButtonElement;
        closeButton?: HTMLButtonElement;
        onOpen?: () => void;
        onClose?: () => void;
    },
) {
    if (options.openButton) {
        options.openButton.onclick = () => {
            if (dialog.open) return;
            options.onOpen?.();
            dialog.showModal();
        };
    }
    if (options.closeButton) {
        options.closeButton.onclick = () => dialog.close();
    }
    if (options.onClose) {
        dialog.addEventListener("close", options.onClose);
    }
    return {
        open: () => {
            if (!dialog.open) {
                options.onOpen?.();
                dialog.showModal();
            }
        },
        close: () => dialog.close(),
        isOpen: () => dialog.open,
    };
}
