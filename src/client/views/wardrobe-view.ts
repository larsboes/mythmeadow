import {
    characters, collectionClothes, collectionHair, collectionName,
    decodeWardrobe, defaultWardrobe, encodeWardrobe, HOME_WARDROBE, isCharacter,
    shopFields, styleCollections, wardrobe, wardrobeFields,
    type Wardrobe, type WardrobeField,
} from "../../domain/characters";
import type { CloudSave } from "../../domain/cloud-save";
import { styleShops } from "../../domain/map";
import { playChime } from "../audio";
import {
    loadLook, persistRestoredCloudState, readNamedLooks,
    writeNamedLooks, type NamedLook, type SavedProfile,
} from "../storage/profile";
import { btn, el, setPressed, setSelectOptions } from "../ui/dom";
import { createBoutiqueController } from "./boutique-view";
import { mountTurntableView } from "./turntable-view";

const SECTIONS: { name: string; fields: [WardrobeField, string][] }[] = [
    { name: "Face", fields: [["skin", "Skin tone"], ["face", "Face shape"], ["eyes", "Eye color"], ["brows", "Brows"], ["marks", "Face details"]] },
    { name: "Hair", fields: [["hairStyle", "Hairstyle"], ["hair", "Hair color"]] },
    { name: "Clothing", fields: [
        ["top", "Top"], ["coat", "Top dye"], ["outerwear", "Outerwear"], ["outerDye", "Outerwear dye"],
        ["bottom", "Bottoms"], ["trousers", "Bottom dye"], ["onePiece", "One-piece"],
        ["footwear", "Shoes"], ["shoeDye", "Shoe dye"],
    ] },
    { name: "Accessories", fields: [
        ["headwear", "Headwear"], ["hatDye", "Hat dye"], ["eyewear", "Eyewear"], ["earrings", "Earrings"],
        ["neckwear", "Neckwear"], ["bag", "Bag"], ["accessory", "Signature accessory"],
    ] },
];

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
    const savedLookSelect = root.querySelector<HTMLSelectElement>("#named-looks")!;
    const lookName = root.querySelector<HTMLInputElement>("#look-name")!;
    const saveLookBtn = root.querySelector<HTMLButtonElement>("#save-look")!;
    const removeLook = root.querySelector<HTMLButtonElement>("#remove-look")!;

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
    let namedLooks: NamedLook[] = readNamedLooks();
    let activeSection = 0;
    let openShop: (typeof styleShops)[number] | undefined;
    let beforeShop: { appearance: number; style: Wardrobe } | undefined;

    const controls = new Map<WardrobeField, HTMLSelectElement>();
    const swatchGroups = new Map<WardrobeField, HTMLButtonElement[]>();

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

    const optionPanels = SECTIONS.map(({ fields }, index) => {
        const panel = el("div", { className: "style-panel" });
        panel.hidden = index !== activeSection;
        for (const [field, name] of fields) {
            const label = el("label", { text: name });
            const control = document.createElement("select");
            control.id = `style-${field}`;
            const list = wardrobe[field];
            setSelectOptions(control, list.map((entry, idx) => {
                const baseLabel = typeof entry === "string" ? entry : entry.name;
                const info = boutique.itemPrice(field, idx);
                return {
                    label: info && !boutique.isOwned(field, idx) ? `${baseLabel} (${info.price}c)` : baseLabel,
                    id: field === "top" && idx === styleCollections[3].clothes.top ? "personal-outfit" : undefined,
                };
            }));
            control.onchange = () => {
                style[field] = Number(control.value);
                updateLook();
            };
            controls.set(field, control);
            label.append(control);
            if (field === "skin" || field === "hair" || field === "coat") {
                const row = el("div", { className: "swatches" });
                const buttons = list.map((entry, idx) => {
                    const swatch = btn("", () => {
                        style[field] = idx;
                        updateLook();
                    }, { className: "swatch", title: typeof entry === "string" ? entry : entry.name });
                    const color = typeof entry === "string" ? "" : entry.color;
                    swatch.style.background = color || "linear-gradient(135deg, #e7d9b8, #7e977b)";
                    swatch.setAttribute("aria-label", `${name}: ${swatch.title}`);
                    setPressed(swatch, style[field] === idx);
                    return swatch;
                });
                swatchGroups.set(field, buttons);
                row.append(...buttons);
                label.append(row);
            }
            panel.append(label);
        }
        return panel;
    });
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

    function updateNamedLooks(selected = "") {
        setSelectOptions(savedLookSelect, [{ label: "Saved looks", value: "" },
            ...namedLooks.map(({ name }) => ({ label: name, value: name }))]);
        savedLookSelect.value = selected;
        removeLook.disabled = !savedLookSelect.value;
    }

    function storeNamedLooks(selected = "") {
        updateNamedLooks(selected);
        if (options.shouldSave()) {
            writeNamedLooks(namedLooks);
            options.onQueueCloud();
        }
    }

    savedLookSelect.onchange = () => {
        const saved = namedLooks.find(({ name }) => name === savedLookSelect.value);
        removeLook.disabled = !saved;
        if (!saved) return;
        lookName.value = saved.name;
        for (const field of availableFields()) style[field] = saved.style[field];
        updateLook();
    };
    saveLookBtn.onclick = () => {
        const name = lookName.value.trim().slice(0, 32);
        if (!name) { lookName.focus(); return; }
        const existing = namedLooks.findIndex((look) => look.name === name);
        const look = { name, style: { ...style } };
        if (existing >= 0) namedLooks[existing] = look;
        else if (namedLooks.length < 12) namedLooks.push(look);
        else {
            lookName.setCustomValidity("Remove a saved look before adding another.");
            lookName.reportValidity();
            return;
        }
        storeNamedLooks(name);
    };
    lookName.oninput = () => lookName.setCustomValidity("");
    removeLook.onclick = () => {
        namedLooks = namedLooks.filter(({ name }) => name !== savedLookSelect.value);
        lookName.value = "";
        lookName.setCustomValidity("");
        storeNamedLooks();
    };
    updateNamedLooks();

    function updateLook() {
        turntableView.updatePreview(selectedLook, style, !picker.hidden || Boolean(beforeShop));
        controls.forEach((control, field) => { control.value = String(style[field]); });
        swatchGroups.forEach((buttons, field) => {
            buttons.forEach((button, index) => setPressed(button, style[field] === index));
        });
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
        const personalOption = controls.get("top")?.options?.namedItem("personal-outfit");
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
                looks: namedLooks.map((look) => ({ name: look.name, style: encodeWardrobe(look.style) })),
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
            namedLooks = save.looks.map((look) => ({ name: look.name, style: decodeWardrobe(look.style)! }));
            options.savedProfile.personal = save.personal;
            if (!preserveLocalWorld) delete options.savedProfile.homestead;
            options.savedProfile.hasHomestead = hasHomestead || undefined;
            Object.assign(boutique.getState(), save.boutique);
            persistRestoredCloudState(save.appearance, save.style, save.looks, options.savedProfile, boutique.getState());
            updateNamedLooks();
            turntableView.syncSelected(selectedLook);
            updateLook();
        },
    };
}
