import {
    characters, collectionClothes, collectionHair, collectionName,
    decodeWardrobe, defaultWardrobe, encodeWardrobe, HOME_WARDROBE, isCharacter,
    shopFields, styleCollections, wardrobe, wardrobeFields,
    type Wardrobe, type WardrobeField,
} from "../../domain/characters";
import type { CloudSave } from "../../domain/cloud-save";
import { styleShops } from "../../domain/map";
import { playChime } from "../audio";
import { loadLook, persistRestoredCloudState, readNamedLooks, type SavedProfile } from "../storage/profile";
import { btn, setPressed } from "../ui/dom";
import { createBoutiqueController } from "./boutique-view";
import { mountNamedLooks } from "./named-looks";
import { mountTurntableView } from "./turntable-view";
import { buildWardrobePanels, WARDROBE_SECTIONS as SECTIONS } from "./wardrobe-panels";

export function mountWardrobeView(options: {
    root: HTMLElement;
    pageParams: URLSearchParams;
    savedProfile: SavedProfile;
    shouldSave: () => boolean;
    statusEl: HTMLElement;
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
    const presets = root.querySelector<HTMLElement>("#style-collections")!;

    const remembered = loadLook();
    const requestedLook = characters.findIndex(({ name }) => name.toLowerCase() === options.pageParams.get("character"));
    let selectedLook = isCharacter(requestedLook) ? requestedLook : remembered.appearance;
    const requestedCollection = styleCollections.find(({ id }) => id === options.pageParams.get("look"));
    const style: Wardrobe = requestedCollection
        ? { ...defaultWardrobe, ...collectionClothes(requestedCollection, selectedLook), ...collectionHair(requestedCollection, selectedLook) }
        : isCharacter(requestedLook) ? { ...defaultWardrobe } : remembered.style;

    const boutique = createBoutiqueController({
        shouldSave: options.shouldSave,
        statusEl: options.statusEl,
        fieldCrownsEl: options.fieldCrownsEl,
        crownsBalanceEl: crownsBalance,
        buySelectedEl: buySelected,
        catalogEl: boutiqueCatalog,
        onQueueCloud: options.onQueueCloud,
        onStyleChanged: () => updateLook(),
    });
    let activeSection = 0;
    let openShop: (typeof styleShops)[number] | undefined;
    let beforeShop: { appearance: number; style: Wardrobe } | undefined;

    const turntableView = mountTurntableView({
        root,
        initialLook: selectedLook,
        onSelectCharacter: (id) => {
            selectedLook = id;
            updateLook();
        },
    });

    const availableFields = (): readonly WardrobeField[] => openShop ? shopFields[openShop.kind] : wardrobeFields;

    const tabButtons = [
        ...SECTIONS.map(({ name }, index) => {
            const button = btn(name, () => selectSection(index));
            setPressed(button, index === activeSection);
            return button;
        }),
        (() => {
            const button = btn("Boutique", () => selectSection(SECTIONS.length));
            setPressed(button, false);
            return button;
        })(),
    ];
    tabs.replaceChildren(...tabButtons);

    const stylePanels = buildWardrobePanels({
        style, activeSection,
        price: (field, index) => boutique.itemPrice(field, index),
        owned: (field, index) => boutique.isOwned(field, index),
        onChange: () => updateLook(),
    });
    const optionPanels = stylePanels.panels;
    panels.replaceChildren(...optionPanels);

    function selectSection(index: number) {
        activeSection = index;
        tabButtons.forEach((tab, i) => setPressed(tab, i === index));
        const showBoutique = index === SECTIONS.length;
        optionPanels.forEach((panel, i) => { panel.hidden = showBoutique || i !== index; });
        boutiqueCatalog.hidden = !showBoutique;
        if (showBoutique) boutique.renderCatalog(style, availableFields());
    }

    function updateShopTabs() {
        const available = availableFields();
        tabButtons.forEach((tab, i) => {
            if (i === SECTIONS.length) { tab.hidden = false; return; }
            tab.hidden = !SECTIONS[i]!.fields.some(([field]) => available.includes(field));
        });
        if (tabButtons[activeSection]!.hidden) selectSection(tabButtons.findIndex((tab) => !tab.hidden));
    }

    const collectionButtons = styleCollections.map((collection) => {
        const button = btn(collection.name, () => {
            if (openShop?.kind !== "salon") {
                Object.assign(style, { outerwear: 0, outerDye: 0, bottom: 0, onePiece: 0,
                    shoeDye: 0, hatDye: 0, eyewear: 0, earrings: 0, neckwear: 0, bag: 0 },
                    collectionClothes(collection, selectedLook));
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
            for (const field of availableFields()) style[field] = saved[field];
            updateLook();
        },
    });

    function updateLook() {
        turntableView.updatePreview(selectedLook, style, !picker.hidden || Boolean(beforeShop));
        stylePanels.sync();
        boutique.updateBuyButton(style, availableFields());
        collectionButtons.forEach(({ button, collection }) => {
            button.textContent = collectionName(collection, selectedLook);
            const outfit = {
                ...(openShop?.kind !== "salon" ? collectionClothes(collection, selectedLook) : {}),
                ...(openShop?.kind !== "tailor" ? collectionHair(collection, selectedLook) : {}),
            };
            const selected = Object.entries(outfit).every(([field, value]) =>
                !availableFields().includes(field as WardrobeField) || style[field as WardrobeField] === value);
            setPressed(button, selected);
        });
        const personalOption = stylePanels.personalOption();
        if (personalOption) personalOption.textContent = collectionName(styleCollections[3], selectedLook);
    }

    buySelected.onclick = () => { boutique.buyMissingItems(style, availableFields()); };

    resetLook.onclick = () => {
        for (const field of availableFields()) style[field] = defaultWardrobe[field];
        updateLook();
    };
    root.querySelector<HTMLButtonElement>("#surprise-look")!.onclick = () => {
        for (const field of availableFields()) style[field] = Math.floor(Math.random() * wardrobe[field].length);
        updateLook();
    };

    shopDialog.addEventListener("close", () => {
        if (!beforeShop) return;
        picker.insertBefore(dressing, inviteHome);
        selectedLook = beforeShop.appearance;
        Object.assign(style, beforeShop.style);
        beforeShop = undefined;
        openShop = undefined;
        updateShopTabs();
        updateLook();
    });
    root.querySelector<HTMLButtonElement>("#close-style-shop")!.onclick = () => shopDialog.close();
    updateLook();

    return {
        getSelection: () => ({ appearance: selectedLook, style: { ...style } }),
        getCrowns: () => boutique.getCrowns(),
        spendCrowns: (amount: number) => boutique.spendCrowns(amount),
        awardCrowns: (amount: number, reason: string) => boutique.awardCrowns(amount, reason),
        hasUnownedInStyle: () => boutique.unownedInStyle(style, availableFields()).length > 0,
        buyMissingItems: () => boutique.buyMissingItems(style, availableFields()),
        isShopOpen: () => shopDialog.open,
        closeShop: () => { if (shopDialog.open) shopDialog.close(); },
        paintPortraits: () => {
            turntableView.paintPortraits();
            updateLook();
        },
        openStyleShop(index: number, appearance: number, outfit: Wardrobe, apply: (style: Wardrobe) => void) {
            const shop = styleShops[index];
            if ((!shop && index !== HOME_WARDROBE) || shopDialog.open) return;
            beforeShop = { appearance: selectedLook, style: { ...style } };
            openShop = shop;
            selectedLook = appearance;
            Object.assign(style, outfit);
            shopTitle.textContent = shop?.name ?? "Farm wardrobe";
            shopGreeting.textContent = shop ? `${shop.keeper} · ${shop.welcome}` : "";
            shopFitting.append(dressing);
            selectSection(shop?.kind === "salon" ? 1 : 2);
            updateShopTabs();
            if (turntableView.isLookingAtFace() !== (shop?.kind === "salon")) turntableView.toggleCloseUp();
            updateLook();
            shopApply.onclick = () => {
                if (boutique.unownedInStyle(style, availableFields()).length && !boutique.buyMissingItems(style, availableFields())) return;
                apply({ ...style });
                shopDialog.close();
            };
            shopDialog.showModal();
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
            turntableView.syncSelected(selectedLook);
            updateLook();
        },
    };
}
