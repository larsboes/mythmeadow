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

/** Create a native button with text or child nodes and an optional initial pressed state. */
export function btn(
    content: string | readonly Node[],
    onClick: () => void,
    options?: { disabled?: boolean; className?: string; title?: string; pressed?: boolean },
): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    if (typeof content === "string") button.textContent = content;
    else button.append(...content);
    button.disabled = Boolean(options?.disabled);
    if (options?.className) button.className = options.className;
    if (options?.title) button.title = options.title;
    if (options?.pressed !== undefined) setPressed(button, options.pressed);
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

/** Update options by value, keeping the selection if it still exists. Simple labels use their index as value. */
export function setSelectOptions(
    select: HTMLSelectElement,
    entries: readonly (string | { label: string; value?: string; id?: string })[],
    defaultIndex = 0,
) {
    const selected = select.selectedOptions[0];
    const previous = new Map(Array.from(select.options, (option) => [option.value, option]));
    let cursor = select.firstChild;
    entries.forEach((entry, index) => {
        const { label, value = String(index), id = "" } = typeof entry === "string" ? { label: entry } : entry;
        const option = previous.get(value) ?? new Option("", value);
        previous.delete(value);
        if (option.text !== label) option.text = label;
        if (option.id !== id) option.id = id;
        if (option !== cursor) select.insertBefore(option, cursor);
        cursor = option.nextSibling;
    });
    for (const option of previous.values()) option.remove();
    if (selected?.parentElement === select) {
        if (!selected.selected) selected.selected = true;
    } else {
        select.selectedIndex = Math.min(defaultIndex, entries.length - 1);
    }
}
