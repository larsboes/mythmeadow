import {
    boutiquePrices, chooseWardrobeItem, deferredJewelry, wardrobe, type Wardrobe, type WardrobeField,
} from "../../domain/characters";
import type { TryOn } from "./wardrobe-preview";
import { itemArt } from "./outfit-art";
import { playChime } from "../audio";
import { loadBoutique, saveBoutiqueState, type BoutiqueState } from "../storage/profile";
import { btn, el, setText } from "../ui/dom";
import { retainFocus } from "../ui/focus";
import { keyedList, syncButton } from "../ui/keyed-list";

type CatalogItem = {
    key: string;
    label: string;
    tag: string;
    field: WardrobeField;
    index: number;
    appearance: number;
    priceLabel: string;
    pressed: boolean;
    onTry(): void;
};

export function createBoutiqueController(options: {
    tryOn: TryOn;
    shouldSave: () => boolean;
    status: (text: string) => void;
    fieldCrownsEl: HTMLElement;
    crownsBalanceEl: HTMLElement;
    buySelectedEl: HTMLButtonElement;
    catalogEl: HTMLElement;
    fallbackFocus: () => HTMLElement | undefined;
    onQueueCloud: () => void;
    onStyleChanged: (tried?: WardrobeField) => void;
}) {
    const boutique: BoutiqueState = loadBoutique();

    function syncPurse() {
        setText(options.crownsBalanceEl, String(boutique.crowns));
        setText(options.fieldCrownsEl, String(boutique.crowns));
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
        options.status(`+${amount} Crowns (${reason}) · Purse: ${boutique.crowns}`);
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
        const missing: { field: WardrobeField; index: number }[] = [];
        let total = 0;
        for (const field of fields) {
            const index = style[field];
            const info = itemPrice(field, index);
            if (!info || isOwned(field, index)) continue;
            missing.push({ field, index });
            total += info.price;
        }
        return { missing, total };
    }

    function buyMissingItems(style: Wardrobe, fields: readonly WardrobeField[]) {
        const { missing, total } = unownedInStyle(style, fields);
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

    let lastTried: HTMLButtonElement | undefined;
    const updateCatalog = keyedList<CatalogItem>(options.catalogEl, ({ tag, label, field, index }) => {
        const price = el("small");
        const picture = el("span", { className: "boutique-picture" });
        let pictured: number | undefined;
        const node = btn([
            picture, el("span", { className: "boutique-tag", text: tag }),
            el("strong", { text: label }),
            price,
        ], () => {}, { className: "boutique-item" });
        options.tryOn(node, copy => chooseWardrobeItem(copy, field, index));
        return { node, update(item) {
            if (pictured !== item.appearance) {
                pictured = item.appearance;
                picture.replaceChildren(itemArt(item.field, item.index, pictured));
            }
            syncButton(node, { pressed: item.pressed, onClick: () => {
                lastTried = node;
                item.onTry();
            } });
            setText(price, item.priceLabel);
        } };
    }, options.fallbackFocus);

    function renderCatalog(style: Wardrobe, fields: readonly WardrobeField[], appearance: number) {
        const items: CatalogItem[] = [];
        for (const field of fields) {
            const prices = boutiquePrices[field];
            if (!prices) continue;
            for (const [rawIndex, info] of Object.entries(prices)) {
                const index = Number(rawIndex);
                if (deferredJewelry(field, index)) continue;
                const entry = wardrobe[field][index];
                const label = typeof entry === "string" ? entry : entry?.name ?? "";
                items.push({
                    key: `${field}:${index}`, label, tag: info.tag, field, index, appearance,
                    priceLabel: isOwned(field, index) ? "Owned · Try on" : `${info.price} Crowns · Try on`,
                    pressed: style[field] === index,
                    onTry() {
                        chooseWardrobeItem(style, field, index);
                        options.onStyleChanged(field);
                    },
                });
            }
        }
        updateCatalog(items);
    }

    function updateBuyButton(style: Wardrobe, fields: readonly WardrobeField[], appearance: number) {
        syncPurse();
        const { missing, total } = unownedInStyle(style, fields);
        const buy = options.buySelectedEl;
        retainFocus(buy, () => {
            buy.hidden = missing.length === 0;
            buy.disabled = total > boutique.crowns;
            setText(buy, total > boutique.crowns ? `Need ${total} Crowns` : `Buy selected (${total}c)`);
            if (!options.catalogEl.hidden) renderCatalog(style, fields, appearance);
        }, () => {
            if (lastTried && !options.catalogEl.hidden && options.catalogEl.contains(lastTried) &&
                lastTried.getAttribute("aria-pressed") === "true") return lastTried;
            return options.fallbackFocus();
        });
        return total;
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
        updateBuyButton,
    };
}
