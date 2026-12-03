import {
    boutiquePrices, wardrobe, type Wardrobe, type WardrobeField,
} from "../../domain/characters";
import { playChime } from "../audio";
import { loadBoutique, saveBoutiqueState, type BoutiqueState } from "../storage/profile";
import { btn, el, setPressed, setText } from "../ui/dom";

type CatalogItem = {
    field: WardrobeField;
    index: number;
    price: number;
    button: HTMLButtonElement;
    priceLabel: HTMLElement;
};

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

    function buildCatalog(style: Wardrobe, fields: readonly WardrobeField[]) {
        const items: CatalogItem[] = [];
        for (const field of fields) {
            const prices = boutiquePrices[field];
            if (!prices) continue;
            for (const [rawIndex, info] of Object.entries(prices)) {
                const index = Number(rawIndex);
                const entry = wardrobe[field][index];
                const label = typeof entry === "string" ? entry : entry?.name ?? "";
                const priceLabel = el("small");
                const button = btn([
                    el("span", { className: "boutique-tag", text: info.tag }),
                    el("strong", { text: label }),
                    priceLabel,
                ], () => {
                    style[field] = index;
                    options.onStyleChanged();
                }, { className: "boutique-item" });
                items.push({ field, index, price: info.price, button, priceLabel });
            }
        }
        options.catalogEl.replaceChildren(...items.map(({ button }) => button));
        return { style, fields, items };
    }

    let catalog: ReturnType<typeof buildCatalog> | undefined;

    function renderCatalog(style: Wardrobe, fields: readonly WardrobeField[]) {
        // Keep focused buttons mounted while a selection or purchase updates their state.
        if (catalog?.style !== style || catalog.fields !== fields) catalog = buildCatalog(style, fields);
        for (const { field, index, price, button, priceLabel } of catalog.items) {
            setPressed(button, style[field] === index);
            setText(priceLabel, isOwned(field, index) ? "Owned · Try on" : `${price} Crowns · Try on`);
        }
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
