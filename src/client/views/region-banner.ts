import { Zone } from "../../domain/map";
import { el } from "../ui/dom";

/** Shows the district name for a few seconds after each crossing, then fades it out. */
export function mountRegionBanner(banner: HTMLElement) {
    let lastZone = -1;
    let timer = 0;
    return (zone: number, area: string) => {
        if (zone === lastZone) return;
        lastZone = zone;
        banner.replaceChildren(
            el("small", { text: zone === Zone.Farm ? "Homestead" : "Entering Region" }),
            el("strong", { text: area }),
        );
        banner.hidden = false;
        banner.classList.remove("is-fading");
        clearTimeout(timer);
        timer = window.setTimeout(() => {
            banner.classList.add("is-fading");
            timer = window.setTimeout(() => { banner.hidden = true; }, 450);
        }, 2400);
    };
}
