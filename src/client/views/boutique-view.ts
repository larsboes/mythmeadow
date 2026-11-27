import {
    boutiquePrices, wardrobe, type Wardrobe, type WardrobeField,
} from "../../domain/characters";
import { playChime } from "../audio";
import { loadBoutique, saveBoutiqueState, type BoutiqueState } from "../storage/profile";
import { el, setPressed } from "../ui/dom";

export function createBoutiqueController(options: {
    shouldSave: () => boolean;
    statusEl: HTMLElement;
    fieldCrownsEl: HTMLElement;
    crownsBalanceEl: HTMLElement;
    buySelectedEl: HTMLButtonElement;
    catalogEl: HTMLElement;
    onQueueCloud: () => void;
    onStyleChanged: () => void;
}) {
    const boutique: BoutiqueState = loadBoutique();

    function syncPurse() {
        options.crownsBalanceEl.textContent = String(boutique.crowns);
        options.fieldCrownsEl.textContent = String(boutique.crowns);
    }

    function saveBoutique() {
        if (!options.shouldSave()) return;
        saveBoutiqueState(boutique);
        options.onQueueCloud();
    }

    function awardCrowns(amount: number, reason: string) {
        if (amount <= 0) return;
        boutique.crowns += amount;
        saveBoutique();
        void playChime("reward");
        syncPurse();
        options.statusEl.textContent = `+${amount} Crowns (${reason}) · Purse: ${boutique.crowns}`;
    }

    function spendCrowns(amount: number) {
        if (amount <= 0 || boutique.crowns < amount) return false;
        boutique.crowns -= amount;
        saveBoutique();
        syncPurse();
        return true;
    }

    const itemPrice = (field: WardrobeField, index: number) => boutiquePrices[field]?.[index];
    const isOwned = (field: WardrobeField, index: number) =>
        !itemPrice(field, index) || (boutique.owned[field]?.includes(index) ?? false);

    function unownedInStyle(style: Wardrobe, fields: readonly WardrobeField[]) {
        const missing: { field: WardrobeField; index: number; price: number }[] = [];
        for (const field of fields) {
            const index = style[field];
            const info = itemPrice(field, index);
            if (info && !isOwned(field, index)) missing.push({ field, index, price: info.price });
        }
        return missing;
    }

    function buyMissingItems(style: Wardrobe, fields: readonly WardrobeField[]) {
        const missing = unownedInStyle(style, fields);
        const total = missing.reduce((sum, item) => sum + item.price, 0);
        if (!missing.length || total > boutique.crowns) return false;
        boutique.crowns -= total;
        for (const { field, index } of missing) {
            const list = boutique.owned[field] ?? [];
            if (!list.includes(index)) list.push(index);
            boutique.owned[field] = list;
        }
        saveBoutique();
        void playChime("buy");
        options.onStyleChanged();
        return true;
    }

    function renderCatalog(style: Wardrobe, fields: readonly WardrobeField[]) {
        const entries: HTMLElement[] = [];
        for (const field of fields) {
            const prices = boutiquePrices[field];
            if (!prices) continue;
            for (const [rawIndex, info] of Object.entries(prices)) {
                const index = Number(rawIndex);
                const entry = wardrobe[field][index];
                const label = typeof entry === "string" ? entry : entry?.name ?? "";
                const owned = isOwned(field, index);
                const button = el("button", { className: "boutique-item" },
                    el("span", { className: "boutique-tag", text: info.tag }),
                    el("strong", { text: label }),
                    el("small", { text: owned ? "Owned · Try on" : `${info.price} Crowns · Try on` }),
                );
                button.type = "button";
                setPressed(button, style[field] === index);
                button.onclick = () => {
                    style[field] = index;
                    options.onStyleChanged();
                };
                entries.push(button);
            }
        }
        options.catalogEl.replaceChildren(...entries);
    }

    function updateBuyButton(style: Wardrobe, fields: readonly WardrobeField[]) {
        syncPurse();
        const missing = unownedInStyle(style, fields);
        const total = missing.reduce((sum, item) => sum + item.price, 0);
        options.buySelectedEl.hidden = missing.length === 0;
        options.buySelectedEl.disabled = total > boutique.crowns;
        options.buySelectedEl.textContent = total > boutique.crowns ? `Need ${total} Crowns` : `Buy selected (${total}c)`;
        if (!options.catalogEl.hidden) renderCatalog(style, fields);
    }

    return {
        getState: () => boutique,
        getCrowns: () => boutique.crowns,
        itemPrice,
        isOwned,
        awardCrowns,
        spendCrowns,
        unownedInStyle,
        buyMissingItems,
        renderCatalog,
        updateBuyButton,
    };
}
