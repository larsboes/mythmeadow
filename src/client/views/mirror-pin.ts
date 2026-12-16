/** The layout where the mirror is pinned above the choices. Keep in step with the phone media query in wardrobe.css. */
const pinnedLayout = "(max-width: 760px) and (min-height: 531px)";
/** Scroll this far into the choices before the mirror shortens; it returns to full size above half of it. */
const compactAfter = 48;

/**
 * Phones pin the mirror; choices and shortcuts scroll to just below it (`--portrait-height`).
 * Once the player scrolls into the choices, `data-compact` shortens the mirror so more choices fit.
 * `--mirror-lost` keeps the mirror's place in the page the same size, so nothing below it moves
 * and the change cannot feed back into the scroll position that triggers it.
 */
export function pinMirror(dressing: HTMLElement, portrait: HTMLElement) {
    new ResizeObserver(() => dressing.style.setProperty("--portrait-height", `${portrait.offsetHeight}px`)).observe(portrait);
    const layout = matchMedia(pinnedLayout);
    let frame = 0;
    const update = () => {
        frame = 0;
        // How far the pinned mirror sits below its place in the page: zero until it sticks.
        const start = dressing.getBoundingClientRect().top + parseFloat(getComputedStyle(dressing).paddingTop);
        const past = portrait.getBoundingClientRect().top - start;
        const compact = dressing.hasAttribute("data-compact");
        if (compact && (!layout.matches || past <= compactAfter / 2)) dressing.removeAttribute("data-compact");
        if (compact || !layout.matches || past <= compactAfter) return;
        const full = portrait.offsetHeight;
        dressing.setAttribute("data-compact", "");
        dressing.style.setProperty("--mirror-lost", `${full - portrait.offsetHeight}px`);
    };
    const schedule = () => { frame ||= requestAnimationFrame(update); };
    // Capture sees the page and the shop dialog scrolling alike.
    addEventListener("scroll", schedule, { capture: true, passive: true });
    // A new viewport changes both heights: measure again from the full mirror.
    addEventListener("resize", () => {
        dressing.removeAttribute("data-compact");
        schedule();
    });
    layout.addEventListener("change", schedule);
}
