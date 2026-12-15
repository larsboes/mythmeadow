import {
    characters, chooseWardrobeItem, collectionClothes, collectionHair, collectionName, collectionWardrobe,
    decodeWardrobe, defaultWardrobe, encodeWardrobe, HOME_WARDROBE, isCharacter,
    lookFields, shoeChoices, shopFields, styleCollections, wardrobe, wardrobeFields,
    type Wardrobe, type WardrobeField,
} from "../../domain/characters";
import type { CloudSave } from "../../domain/cloud-save";
import { styleShops } from "../../domain/map";
import { playChime } from "../audio";
import { cast, castEnabled, signatureWardrobe } from "../render/avatar/avatar-cast";
import { loadLook, persistRestoredCloudState, readNamedLooks, type SavedProfile } from "../storage/profile";
import { btn, setPressed, setText } from "../ui/dom";
import { buttonList } from "../ui/keyed-list";
import { mountDialog } from "../ui/modal";
import { createBoutiqueController } from "./boutique-view";
import { editHistory, mountLookbook } from "./lookbook";
import { mountStudio } from "./studio";
import { mountNamedLooks } from "./named-looks";
import { mountTurntableView } from "./turntable-view";
import { buildWardrobePanels, WARDROBE_SECTIONS as SECTIONS } from "./wardrobe-panels";

const TABS = [{ name: "Looks", fields: [] }, { name: "Studio", fields: [] }, ...SECTIONS, { name: "Boutique", fields: [] }];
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
    const next = root.querySelector<HTMLButtonElement>("#next-style")!;
    const equipPrice = root.querySelector<HTMLElement>("#equip-price")!;
    const purse = root.querySelector<HTMLElement>(".boutique-bar")!;
    const more = root.querySelector<HTMLElement>(".preset-picker")!;
    const presets = root.querySelector<HTMLElement>("#style-collections")!;

    const remembered = loadLook();
    const requestedLook = characters.findIndex(({ name }) => name.toLowerCase() === options.pageParams.get("character"));
    let selectedLook = isCharacter(requestedLook) ? requestedLook : remembered.appearance;
    const requestedCollection = styleCollections.find(({ id }) => id === options.pageParams.get("look"));
    const style: Wardrobe = requestedCollection
        ? collectionWardrobe(requestedCollection, selectedLook)
        : isCharacter(requestedLook) ? signatureWardrobe(selectedLook) : remembered.style;

    const boutique = createBoutiqueController({
        shouldSave: options.shouldSave,
        status: options.status,
        fieldCrownsEl: options.fieldCrownsEl,
        crownsBalanceEl: crownsBalance,
        buySelectedEl: buySelected,
        catalogEl: boutiqueCatalog,
        fallbackFocus: () => tabs.querySelector<HTMLButtonElement>('[aria-pressed="true"]') ?? undefined,
        onQueueCloud: options.onQueueCloud,
        onStyleChanged: () => updateLook(),
    });
    let activeSection = 0;
    let openShop: (typeof styleShops)[number] | undefined;
    let beforeShop: { appearance: number; style: Wardrobe } | undefined;

    const drafts = new Map<number, Wardrobe>();
    const history = editHistory(dressing, style, updateLook);
    const turntableView = mountTurntableView({
        root,
        initialLook: selectedLook,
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

    const availableFields = (): readonly WardrobeField[] => openShop ? shopFields[openShop.kind] : wardrobeFields;

    const updateTabs = buttonList(tabs);

    const stylePanels = buildWardrobePanels({
        style, activeSection,
        price: (field, index) => boutique.itemPrice(field, index),
        owned: (field, index) => boutique.isOwned(field, index),
        onChange: () => updateLook(),
    });
    const optionPanels = stylePanels.panels;
    const studio = mountStudio(style, updateLook, turntableView.setCloseUp);
    const book = mountLookbook(root, style, updateLook);
    panels.replaceChildren(...optionPanels, studio.panel);
    const editableFields = () => openShop ? availableFields() : lookFields;

    function selectSection(index: number) {
        const available = availableFields();
        const visible = TABS.map(({ name, fields }) => fields.length
            ? fields.some(([field]) => available.includes(field)) : !openShop || name === "Boutique");
        activeSection = visible[index] ? index : visible.indexOf(true);
        updateTabs(TABS.map(({ name }, i) => ({
            key: i, label: name, pressed: i === activeSection, hidden: !visible[i], onClick: () => selectSection(i),
        })));
        const current = TABS[activeSection]!.name;
        optionPanels.forEach((panel, i) => { panel.hidden = SECTIONS[i]!.name !== current; });
        studio.panel.hidden = current !== "Studio";
        book.panel.hidden = current !== "Looks";
        boutiqueCatalog.hidden = current !== "Boutique";
        more.hidden = !openShop && book.panel.hidden;
        next.hidden = Boolean(openShop) || current === "Boutique";
        const step = TABS[activeSection + 1]?.name;
        setText(next, current === "Looks" ? "Next: Adjust the fit →" :
            current === "Accessories" ? "Review your look →" : `Next: ${step} →`);
        turntableView.setCloseUp(current === "Hair" || current === "Face" || (current === "Studio" && studio.hairSelected()));
        syncPurse();
    }
    next.onclick = () => {
        selectSection(activeSection === tab("Accessories") ? tab("Looks") : activeSection + 1);
        tabs.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
    };
    selectSection(activeSection);

    const collectionButtons = styleCollections.map((collection) => {
        const button = btn(collection.name, () => {
            if (openShop?.kind !== "salon") {
                const outfit: Partial<Wardrobe> = {
                    outerwear: 0, outerDye: 0, bottom: 0, onePiece: 0,
                    shoeDye: 0, hatDye: 0, eyewear: 0, earrings: 0, neckwear: 0, bag: 0, marks: 0,
                    ...collectionClothes(collection, selectedLook),
                };
                for (const field of availableFields()) style[field] = outfit[field] ?? style[field];
            }
            if (openShop?.kind !== "tailor") Object.assign(style, collectionHair(collection, selectedLook));
            void playChime("soft");
            updateLook();
        });
        presets.append(button);
        return { button, collection };
    });

    const namedLooks = mountNamedLooks({
        root,
        initial: readNamedLooks(),
        shouldSave: options.shouldSave,
        onQueueCloud: options.onQueueCloud,
        currentStyle: () => style,
        applyLook: (saved) => {
            for (const field of editableFields()) style[field] = saved[field];
            updateLook();
        },
    });

    function syncPurse() {
        const price = boutique.updateBuyButton(style, availableFields());
        purse.hidden = buySelected.hidden && boutiqueCatalog.hidden;
        equipPrice.hidden = buySelected.hidden || Boolean(beforeShop);
        if (!equipPrice.hidden) setText(equipPrice, `New items: ${price} Crowns`);
    }

    function updateLook(range = false) {
        history.record(range);
        turntableView.updatePreview(selectedLook, style, !picker.hidden || Boolean(beforeShop));
        stylePanels.sync(characters[selectedLook]!.name === "Mira" && castEnabled("Mira"));
        studio.sync(selectedLook);
        book.sync(selectedLook);
        syncPurse();
        collectionButtons.forEach(({ button, collection }) => {
            setText(button, collectionName(collection, selectedLook));
            const outfit = {
                ...(openShop?.kind !== "salon" ? collectionClothes(collection, selectedLook) : {}),
                ...(openShop?.kind !== "tailor" ? collectionHair(collection, selectedLook) : {}),
            };
            const selected = Object.entries(outfit).every(([field, value]) =>
                !availableFields().includes(field as WardrobeField) || style[field as WardrobeField] === value);
            setPressed(button, selected);
        });
        const personalOption = stylePanels.personalOption();
        if (personalOption) setText(personalOption, collectionName(styleCollections[3], selectedLook));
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
        const fitted = !openShop && castEnabled(character)
            ? cast.filter(study => study.character === character)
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
        for (const field of available) {
            // The random mix uses the illustrated catalog, not Mira’s fitted pairs.
            const count = wardrobe[field].length - (field === "footwear" ? shoeChoices.length : 0);
            style[field] = Math.floor(Math.random() * count);
        }
        // Avoid conflicting layered slots (one-piece vs separates, or duplicate glasses/neckwear/bags).
        for (const field of ["onePiece", "accessory"] as const) {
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
        openStyleShop(opener: HTMLElement, index: number, appearance: number, outfit: Wardrobe, apply: (style: Wardrobe) => void) {
            const shop = styleShops[index];
            if (!shop && index !== HOME_WARDROBE) return;
            shopModal.open(opener, () => {
                beforeShop = { appearance: selectedLook, style: { ...style } };
                openShop = shop;
                selectedLook = appearance;
                Object.assign(style, outfit);
                shopTitle.textContent = shop?.name ?? "Farm wardrobe";
                shopGreeting.textContent = shop ? `${shop.keeper} · ${shop.welcome}` : "";
                shopFitting.append(dressing);
                namedLooks.clearSelection();
                history.reset();
                selectSection(tab(shop?.kind === "salon" ? "Hair" : shop ? "Clothing" : "Looks"));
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
            const save = remote ?? {
                appearance: 0, style: encodeWardrobe(defaultWardrobe), looks: [],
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
            turntableView.syncSelected(selectedLook);
            updateLook();
        },
    };
}
