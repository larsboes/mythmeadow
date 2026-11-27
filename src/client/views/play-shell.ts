/** Switch from the character picker to the larger play layout and manage its disclosures. */
export function mountPlayShell(root: HTMLElement) {
    const menu = root.querySelector<HTMLDetailsElement>("#game-menu")!;
    const tools = root.querySelector<HTMLDetailsElement>("#tools-panel")!;
    const settings = root.querySelector<HTMLElement>("#game-settings")!;
    const panels = [...root.querySelectorAll<HTMLDetailsElement>("details[name='farm-hud']")];

    root.addEventListener("click", (event) => {
        if (!(event.target instanceof Node)) return;
        for (const panel of panels) {
            if (panel.open && !panel.contains(event.target)) panel.open = false;
        }
    });
    root.addEventListener("keydown", (event) => {
        if (event.key !== "Escape") return;
        const open = panels.find((panel) => panel.open);
        if (!open) return;
        open.open = false;
        open.querySelector("summary")?.focus();
    });

    return {
        enter() {
            root.classList.add("playing");
            settings.append(...root.querySelectorAll("[data-play-setting]"));
            menu.hidden = tools.hidden = false;
        },
    };
}
