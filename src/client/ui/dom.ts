/** Create an HTML element with optional className, textContent, and children. */
export function el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    options?: { className?: string; text?: string },
    ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (options?.className) node.className = options.className;
    if (options?.text !== undefined) node.textContent = options.text;
    if (children.length > 0) node.append(...children);
    return node;
}

/** Create a typed `<button type="button">` with optional disabled state and tooltip. */
export function btn(
    label: string,
    onClick: () => void,
    options?: { disabled?: boolean; className?: string; title?: string },
): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.disabled = Boolean(options?.disabled);
    if (options?.className) button.className = options.className;
    if (options?.title) button.title = options.title;
    button.onclick = onClick;
    return button;
}

/** Create a small pill badge element. */
export function badge(label: string, className = ""): HTMLSpanElement {
    return el("span", { className, text: label });
}

/** Keep an unchanged label (and its accessible text node) intact. */
export function setText(element: HTMLElement, value: string) {
    if (element.textContent !== value) element.textContent = value;
}

/** Reflect a toggle's visual selection to assistive technology. */
export function setPressed(button: HTMLButtonElement, pressed: boolean) {
    const value = String(pressed);
    if (button.getAttribute("aria-pressed") !== value) button.setAttribute("aria-pressed", value);
}

/** Replace a select's options; simple labels use their index as the value. */
export function setSelectOptions(select: HTMLSelectElement, entries: readonly (string | { label: string; value?: string; id?: string })[]) {
    select.replaceChildren(...entries.map((entry, index) => {
        if (typeof entry === "string") return new Option(entry, String(index));
        const option = new Option(entry.label, entry.value ?? String(index));
        if (entry.id) option.id = entry.id;
        return option;
    }));
}
