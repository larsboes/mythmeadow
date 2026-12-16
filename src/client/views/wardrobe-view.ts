import {
    characters, chooseWardrobeItem, collectionWardrobe,
    decodeWardrobe, encodeWardrobe, HOME_WARDROBE, isCharacter,
    lookFields, shopFields, styleCollections, wardrobe, wardrobeFields,
    type Wardrobe, type WardrobeField,
} from "../../domain/characters";
import type { CloudSave } from "../../domain/cloud-save";
import { styleShops } from "../../domain/map";
import { castEnabled, freshLook, offeredCast, signatureWardrobe } from "../render/avatar/avatar-cast";
import { loadLook, persistRestoredCloudState, readNamedLooks, type SavedProfile } from "../storage/profile";
import { setText } from "../ui/dom";
import { revealInRow } from "../ui/roving";
import { buttonList } from "../ui/keyed-list";
import { mountDialog } from "../ui/modal";
import { createBoutiqueController } from "./boutique-view";
import { editHistory, mountLookbook } from "./lookbook";
import { mountStudio } from "./studio";
import { mountNamedLooks } from "./named-looks";
import { mountOutfitViews } from "./outfit-views";
import { mountTryOn } from "./wardrobe-preview";
import { mountTurntableView } from "./turntable-view";
import { buildWardrobePanels, WARDROBE_SECTIONS as SECTIONS } from "./wardrobe-panels";

// Whole outfits first, then pieces by how often players change them. Studio fine-tunes, so it comes last.
const TABS = [{ name: "Looks", fields: [] }, ...SECTIONS, { name: "Studio", fields: [] }, { name: "Boutique", fields: [] }];
const tab = (name: string) => TABS.findIndex(entry => entry.name === name);

export function mountWardrobeView(options: {
    root: HTMLElement;
    pageParams: URLSearchParams;
    savedProfile: SavedProfile;
    shouldSave: () => boolean;
    status: (text: string) => void;
    fieldCrownsEl: HTMLElement;
    onQueueCloud: () => void;
    isRoomActive: () => boolean;
}) {
    const { root } = options;
    const picker = root.querySelector<HTMLElement>("#picker")!;
    const dressing = root.querySelector<HTMLElement>(".dressing-room")!;
    const inviteHome = root.querySelector<HTMLAnchorElement>("#invite-home")!;
    const shopDialog = root.querySelector<HTMLDialogElement>("#style-shop")!;
    const shopTitle = root.querySelector<HTMLElement>("#style-shop-title")!;
    const shopGreeting = root.querySelector<HTMLElement>("#style-shop-greeting")!;
    const shopFitting = root.querySelector<HTMLElement>("#style-shop-fitting")!;
    const shopApply = root.querySelector<HTMLButtonElement>("#apply-style")!;
    const tabs = root.querySelector<HTMLElement>("#wardrobe-tabs")!;
    const panels = root.querySelector<HTMLElement>("#wardrobe-panels")!;
    const boutiqueCatalog = root.querySelector<HTMLElement>("#boutique-catalog")!;
    const crownsBalance = root.querySelector<HTMLElement>("#crowns-balance")!;
    const buySelected = root.querySelector<HTMLButtonElement>("#buy-selected")!;
    const resetLook = root.querySelector<HTMLButtonElement>("#reset-look")!;
    const previous = root.querySelector<HTMLButtonElement>("#previous-style")!;
    const next = root.querySelector<HTMLButtonElement>("#next-style")!;
    const equipPrice = root.querySelector<HTMLElement>("#equip-price")!;
    const purse = root.querySelector<HTMLElement>(".boutique-bar")!;
    const more = root.querySelector<HTMLDetailsElement>(".preset-picker")!;
    const content = root.querySelector<HTMLElement>(".wardrobe-content")!;
    const portrait = root.querySelector<HTMLElement>(".portrait")!;
    // Phones pin the mirror; choices and shortcuts scroll to just below it.
    new ResizeObserver(() => dressing.style.setProperty("--portrait-height", `${portrait.offsetHeight}px`)).observe(portrait);

    const remembered = loadLook();
    const requestedLook = characters.findIndex(({ name }) => name.toLowerCase() === options.pageParams.get("character"));
    let selectedLook = isCharacter(requestedLook) ? requestedLook : remembered.appearance;
    const requestedCollection = styleCollections.find(({ id }) => id === options.pageParams.get("look"));
    const style: Wardrobe = requestedCollection
        ? collectionWardrobe(requestedCollection, selectedLook)
        : isCharacter(requestedLook) ? signatureWardrobe(selectedLook) : remembered.style;

    const preview = mountTryOn(root, style, () => selectedLook, (id, draft) => turntableView.tryLook(id, draft));
    const boutique = createBoutiqueController({
        tryOn: preview.bind,
        shouldSave: options.shouldSave,
        status: options.status,
        fieldCrownsEl: options.fieldCrownsEl,
        crownsBalanceEl: crownsBalance,
        buySelectedEl: buySelected,
        catalogEl: boutiqueCatalog,
        fallbackFocus: () => tabs.querySelector<HTMLButtonElement>('[aria-pressed="true"]') ?? undefined,
        onQueueCloud: options.onQueueCloud,
        onStyleChanged: (field) => {
            if (field === "footwear") turntableView.showShoes();
            else if (field) turntableView.setCloseUp(field === "hairStyle" || field === "headwear");
            updateLook();
        },
    });
    let activeSection = 0;
    let mirror = false;
    const saved = root.querySelector<HTMLDetailsElement>(".saved-picker")!;
    const mirrorFields = SECTIONS.filter(row => row.name === "Hair" || row.name === "Face")
        .flatMap(row => row.fields.map(([field]) => field));
    let openShop: (typeof styleShops)[number] | undefined;
    let beforeShop: { appearance: number; style: Wardrobe } | undefined;

    const drafts = new Map<number, Wardrobe>();
    const history = editHistory(dressing, style, updateLook);
    mountOutfitViews(root, () => ({ appearance: selectedLook, style }));
    const turntableView = mountTurntableView({
        root,
        initialLook: selectedLook,
        tryOn: preview.bind,
        draft: id => drafts.get(id) ?? signatureWardrobe(id),
        onSelectCharacter: (id) => {
            if (id === selectedLook) return;
            drafts.set(selectedLook, { ...style });
            selectedLook = id;
            Object.assign(style, drafts.get(id) ?? signatureWardrobe(id));
            namedLooks.clearSelection();
            history.reset();
            updateLook();
        },
    });

    const availableFields = (): readonly WardrobeField[] => mirror ? mirrorFields : openShop ? shopFields[openShop.kind] : wardrobeFields;

    const updateTabs = buttonList(tabs);

    const stylePanels = buildWardrobePanels({
        style, tryOn: preview.bind, showShoes: turntableView.showShoes, leaveShoes: turntableView.leaveShoes,
        price: (field, index) => boutique.itemPrice(field, index),
        owned: (field, index) => boutique.isOwned(field, index),
        onChange: () => updateLook(),
    });
    const optionPanels = stylePanels.panels;
    const studio = mountStudio(style, updateLook, turntableView.setCloseUp, turntableView.showShoes, preview.bind);
    const book = mountLookbook(root, style, updateLook, preview.bind);
    panels.replaceChildren(...optionPanels, studio.panel);
    const editableFields = () => {
        if (!openShop && !mirror) return lookFields;
        const fields = availableFields();
        return fields.includes("hairStyle") ? [...fields, "independentHair" as const] : fields;
    };

    function selectSection(index: number) {
        preview.clear();
        const available = availableFields();
        const visible = TABS.map(({ name, fields }) => {
            if (fields.length) return fields.some(([field]) => available.includes(field));
            if (mirror) return false;
            if (!openShop) return true;
            return name === "Boutique" && available.some(field => wardrobe[field].some((_, i) => boutique.itemPrice(field, i)));
        });
        activeSection = visible[index] ? index : visible.indexOf(true);
        updateTabs(TABS.map(({ name }, i) => ({
            key: i, label: name, pressed: i === activeSection, hidden: !visible[i], onClick: () => {
                selectSection(i);
                if (dressing.offsetHeight <= window.innerHeight) dressing.scrollIntoView({ block: "nearest" });
                else revealTabsBelowMirror();
            },
        })));
        content.scrollTop = 0;
        const pressed = tabs.querySelector<HTMLElement>('[aria-pressed="true"]');
        if (pressed) revealInRow(tabs, pressed);
        const current = TABS[activeSection]!.name;
        optionPanels.forEach((panel, i) => { panel.hidden = SECTIONS[i]!.name !== current; });
        studio.panel.hidden = current !== "Studio";
        book.panel.hidden = current !== "Looks";
        boutiqueCatalog.hidden = current !== "Boutique";
        stylePanels.reveal();
        more.hidden = current !== "Looks" && !(openShop?.kind === "tailor" && current === "Clothing");
        saved.hidden = !!openShop || mirror;
        dressing.dataset.room = openShop?.kind ?? (mirror ? "mirror" : current === "Boutique" ? "boutique"
            : beforeShop ? "home" : "entry");
        setText(resetLook, mirror ? "Reset face & hair" : openShop ? "Reset selection" : "Reset all");
        const first = visible.indexOf(true);
        const last = visible.lastIndexOf(true);
        previous.hidden = activeSection === first && !!beforeShop;
        next.hidden = first === last;
        const back = visible.lastIndexOf(true, activeSection - 1);
        const forward = activeSection === last || (!openShop && current === "Studio")
            ? first : visible.indexOf(true, activeSection + 1);
        setText(previous, activeSection === first ? "← Characters" : `← ${TABS[back]!.name}`);
        setText(next, forward === first ? `Back to ${TABS[first]!.name}` : `Next: ${TABS[forward]!.name} →`);
        previous.onclick = () => activeSection === first ? turntableView.focusGroup() : goTo(back);
        next.onclick = () => goTo(forward);
        turntableView.setCloseUp(openShop?.kind === "salon" || current === "Hair" || current === "Face" || (current === "Studio" && studio.hairSelected()));
        syncPurse();
    }
    /** In the stacked phone layout, bring the tabs back up to the pinned mirror after a long list. */
    function revealTabsBelowMirror() {
        const bar = tabs.getBoundingClientRect();
        const mirrorBox = portrait.getBoundingClientRect();
        const stacked = bar.left < mirrorBox.right && bar.right > mirrorBox.left;
        if (stacked && bar.top < mirrorBox.bottom) tabs.scrollIntoView({ block: "start" });
    }
    function goTo(section: number) {
        selectSection(section);
        tabs.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
    }
    selectSection(activeSection);

    const namedLooks = mountNamedLooks({
        root,
        initial: readNamedLooks(),
        tryOn: preview.bind,
        appearance: () => selectedLook,
        shouldSave: options.shouldSave,
        onQueueCloud: options.onQueueCloud,
        currentStyle: () => style,
        applyLook: (saved) => {
            for (const field of editableFields()) style[field] = saved[field];
            updateLook();
        },
    });

    function syncPurse() {
        const price = boutique.updateBuyButton(style, availableFields(), selectedLook);
        if (beforeShop) {
            setText(shopApply, price ? `Buy & apply (${price}c)` : "Apply look");
            shopApply.disabled = price > boutique.getCrowns();
        }
        purse.hidden = buySelected.hidden && boutiqueCatalog.hidden;
        equipPrice.hidden = buySelected.hidden || Boolean(beforeShop);
        if (!equipPrice.hidden) setText(equipPrice, `New items: ${price} Crowns`);
    }

    function updateLook(range = false) {
        preview.clear(false);
        history.record(range);
        turntableView.updatePreview(selectedLook, style, !picker.hidden || Boolean(beforeShop));
        stylePanels.sync(selectedLook);
        namedLooks.sync();
        studio.sync(selectedLook);
        book.sync(selectedLook, openShop?.kind, mirror);
        syncPurse();
    }

    buySelected.onclick = () => { boutique.buyMissingItems(style, availableFields()); };

    resetLook.onclick = () => {
        const initial = signatureWardrobe(selectedLook);
        for (const field of editableFields()) style[field] = initial[field];
        updateLook();
    };
    root.querySelector<HTMLButtonElement>("#surprise-look")!.onclick = () => {
        const available = availableFields();
        const character = characters[selectedLook]!.name;
        const fitted = !openShop && !mirror && castEnabled(character)
            ? offeredCast.filter(study => study.character === character)
            : [];
        if (fitted.length) {
            const pick = fitted[Math.floor(Math.random() * fitted.length)]!;
            pick.dress(style);
            for (const field of ["coat", "hair", "skin", "shoeDye"] as const) {
                if (available.includes(field)) style[field] = Math.floor(Math.random() * wardrobe[field].length);
            }
            updateLook();
            return;
        }
        for (const field of available) style[field] = stylePanels.pick(field);
        // Avoid conflicting layered slots (one-piece vs separates, or duplicate glasses/neckwear/bags).
        for (const field of ["onePiece", "accessory", "hairStyle"] as const) {
            if (available.includes(field)) chooseWardrobeItem(style, field, style[field]);
        }
        updateLook();
    };

    const shopModal = mountDialog(shopDialog, {
        closeButton: root.querySelector<HTMLButtonElement>("#close-style-shop")!,
        onClose: () => {
            if (!beforeShop) return;
            picker.insertBefore(dressing, inviteHome);
            selectedLook = beforeShop.appearance;
            Object.assign(style, beforeShop.style);
            beforeShop = undefined;
            mirror = false;
            openShop = undefined;
            history.reset();
            selectSection(tab("Looks"));
            updateLook();
        },
    });
    updateLook();

    return {
        getSelection: () => ({ appearance: selectedLook, style: { ...style } }),
        getCrowns: () => boutique.getCrowns(),
        spendCrowns: (amount: number) => boutique.spendCrowns(amount),
        awardCrowns: (amount: number, reason: string) => boutique.awardCrowns(amount, reason),
        hasUnownedInStyle: () => boutique.unownedInStyle(style, availableFields()).missing.length > 0,
        buyMissingItems: () => boutique.buyMissingItems(style, availableFields()),
        closeShop: shopModal.close,
        paintPortraits: () => {
            turntableView.paintPortraits();
            updateLook();
        },
        openStyleShop(opener: HTMLElement, index: number, appearance: number, outfit: Wardrobe, apply: (style: Wardrobe) => void, quick = false) {
            const shop = styleShops[index];
            if (!shop && index !== HOME_WARDROBE) return;
            shopModal.open(opener, () => {
                beforeShop = { appearance: selectedLook, style: { ...style } };
                openShop = shop;
                mirror = quick && index === HOME_WARDROBE;
                more.open = false;
                selectedLook = appearance;
                Object.assign(style, outfit);
                shopTitle.textContent = mirror ? "Bedroom mirror" : shop?.name ?? "Farm wardrobe";
                shopGreeting.textContent = shop ? `${shop.keeper} · ${shop.welcome}` : "";
                shopFitting.append(dressing);
                namedLooks.clearSelection();
                history.reset();
                saved.open = !shop && !mirror && namedLooks.list().length > 0;
                selectSection(tab(mirror || shop?.kind === "salon" ? "Hair" : shop ? "Clothing" : "Looks"));
                updateLook();
                shopApply.onclick = () => {
                    if (boutique.unownedInStyle(style, availableFields()).missing.length && !boutique.buyMissingItems(style, availableFields())) return;
                    apply({ ...style });
                    shopModal.close();
                };
            });
        },
        readCloudData() {
            const equipped = options.isRoomActive() ? loadLook() : { appearance: selectedLook, style };
            return {
                appearance: equipped.appearance,
                style: encodeWardrobe(equipped.style),
                looks: namedLooks.list().map((look) => ({ name: look.name, style: encodeWardrobe(look.style) })),
                personal: options.savedProfile.personal,
                boutique: boutique.getState(),
            };
        },
        restoreCloudData(remote: CloudSave | undefined, hasHomestead: boolean, preserveLocalWorld: boolean) {
            const fresh = freshLook();
            const save = remote ?? {
                appearance: fresh.appearance, style: encodeWardrobe(fresh.style), looks: [],
                personal: undefined, boutique: { crowns: 600, owned: {} },
            };
            selectedLook = save.appearance;
            Object.assign(style, decodeWardrobe(save.style));
            namedLooks.replace(save.looks.map((look) => ({ name: look.name, style: decodeWardrobe(look.style)! })));
            options.savedProfile.personal = save.personal;
            if (!preserveLocalWorld) delete options.savedProfile.homestead;
            options.savedProfile.hasHomestead = hasHomestead || undefined;
            Object.assign(boutique.getState(), save.boutique);
            persistRestoredCloudState(save.appearance, save.style, save.looks, options.savedProfile, boutique.getState());
            drafts.clear();
            history.reset();
            updateLook();
        },
    };
}
