import { Result, specimenCards } from "../../domain/progression";
import type { FarmSnapshot } from "../../game/schema";
import { companionSprite } from "../render/creature-view";
import { landmarkSilhouette } from "../render/landmark-silhouette";
import { btn, el, setText } from "../ui/dom";
import { keyedList } from "../ui/keyed-list";
import { spriteThumbnail } from "../ui/portrait";

type Card = ReturnType<typeof specimenCards>[number];
type CardItem = { key: number; card: Card; pinged: boolean };

/** Bake portraits only when the player opens the field cards. Pings mark districts, not tiles. */
export function mountSpecimenCards(root: HTMLElement, onPing: (zone: number) => void) {
    const list = el("ul", { className: "specimen-cards" });
    list.id = "specimen-cards";
    const toggle = btn("Field cards", () => expand(Boolean(list.hidden)), { className: "specimen-toggle" });
    toggle.setAttribute("aria-controls", list.id);
    root.prepend(toggle, list);

    const render = keyedList<CardItem>(list, ({ card }) => {
        const { id, name, zone, place, landmark } = card;
        const sprite = companionSprite(id);
        const action = el("small");
        const ping = btn([el("span", { text: place }), action], () => onPing(zone));
        if (landmark !== undefined) ping.prepend(landmarkSilhouette(landmark));
        const node = el("li", undefined,
            spriteThumbnail(sprite, sprite.width, sprite.height),
            el("strong", { text: name }), ping,
        );
        return { node, update({ pinged }) {
            setText(action, pinged ? `${card.district} pinged` : `Ping ${card.district}`);
        } };
    }, () => toggle);

    let current: FarmSnapshot | undefined;
    function showCards() {
        if (!current) return;
        const { waypoints, ownSlot, training } = current;
        const ping = waypoints.find(({ slot }) => slot === ownSlot);
        render(specimenCards(training.roster).map((card) => ({
            key: card.id, card, pinged: ping?.zone === card.zone,
        })));
    }

    function expand(open: boolean) {
        list.hidden = !open;
        toggle.setAttribute("aria-expanded", String(open));
        if (open) showCards();
    }
    expand(false);

    return (snapshot?: FarmSnapshot) => {
        current = snapshot;
        toggle.hidden = !snapshot?.training.roster.entries.length || snapshot.training.result === Result.Active;
        if (!snapshot) render([]);
        if (toggle.hidden) expand(false);
        else if (!list.hidden) showCards();
    };
}
