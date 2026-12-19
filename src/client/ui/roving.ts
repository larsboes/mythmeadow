const keys: Record<string, (index: number, count: number) => number> = {
    ArrowRight: (index, count) => (index + 1) % count,
    ArrowDown: (index, count) => (index + 1) % count,
    ArrowLeft: (index, count) => (index - 1 + count) % count,
    ArrowUp: (index, count) => (index - 1 + count) % count,
    Home: () => 0,
    End: (_, count) => count - 1,
};

/** Scroll a sideways row, and only that row, so `item` is fully inside it. */
export function revealInRow(row: HTMLElement, item: HTMLElement) {
    if (row.scrollWidth <= row.clientWidth) return;
    const box = row.getBoundingClientRect();
    const target = item.getBoundingClientRect();
    if (target.left < box.left) row.scrollLeft += target.left - box.left;
    else if (target.right > box.right) row.scrollLeft += target.right - box.right;
}

const visible = (group: HTMLElement) =>
    Array.from(group.querySelectorAll<HTMLButtonElement>(":scope > button")).filter(button => !button.hidden && !button.hasAttribute("data-unfitted"));

/**
 * Make a row of toggle buttons one tab stop. Arrow keys, Home and End move focus inside the row.
 * Call `sync` after the pressed button changes so Tab enters the row at the current choice
 * and a scrolling row shows it. Only the row scrolls, never the page.
 */
export function rovingGroup(group: HTMLElement) {
    group.addEventListener("keydown", event => {
        const move = keys[event.key];
        const buttons = visible(group);
        const index = buttons.indexOf(event.target as HTMLButtonElement);
        if (!move || index < 0) return;
        event.preventDefault();
        const next = buttons[move(index, buttons.length)]!;
        for (const button of buttons) button.tabIndex = button === next ? 0 : -1;
        next.focus();
    });
    return {
        sync() {
            const buttons = visible(group);
            const current = buttons.find(button => button.getAttribute("aria-pressed") === "true") ?? buttons[0];
            if (!current || group.contains(document.activeElement)) return;
            for (const button of buttons) button.tabIndex = button === current ? 0 : -1;
            revealInRow(group, current);
        },
    };
}
