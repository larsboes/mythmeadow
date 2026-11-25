import { signatureFor } from "./avatar-signatures";
import { mountAvatarPreview, paintAvatarPortrait } from "./avatar-render";
import { createApp, type App } from "@dylanebert/shallot/app";
import { client } from "@dylanebert/shallot/multiplayer";
import { characters, collectionClothes, collectionHair, collectionName, defaultWardrobe, isCharacter, isWardrobe,
    readWardrobe, shopFields, styleCollections, wardrobe, wardrobeFields, type Wardrobe, type WardrobeField } from "./characters";
import { farm, FarmSession } from "./farm";
import { landmarkNear, regionLandmarks, styleShopNear, styleShops, Zone, type Tile } from "./map";
import { mountFarmScene } from "./scene";
import { Result, wildNear } from "./progression";
import { mountTraining } from "./training-view";
import { journalEntries, storyBeat, storyChoices, type StoryChoice } from "./story";

const status = document.querySelector<HTMLParagraphElement>("#status")!;
const create = document.querySelector<HTMLButtonElement>("#create")!;
const picker = document.querySelector<HTMLElement>("#picker")!;
const looks = document.querySelector<HTMLElement>("#looks")!;
const dressing = document.querySelector<HTMLElement>(".dressing-room")!;
const shopDialog = document.querySelector<HTMLDialogElement>("#style-shop")!;
const visitShop = document.querySelector<HTMLButtonElement>("#visit-style-shop")!;
const shopTitle = document.querySelector<HTMLElement>("#style-shop-title")!;
const shopGreeting = document.querySelector<HTMLElement>("#style-shop-greeting")!;
const shopFitting = document.querySelector<HTMLElement>("#style-shop-fitting")!;
const shopApply = document.querySelector<HTMLButtonElement>("#apply-style")!;
const inviteHome = document.querySelector<HTMLAnchorElement>("#invite-home")!;
const placeName = document.querySelector<HTMLElement>("#place-name")!;
const explore = document.querySelector<HTMLButtonElement>("#explore")!;
const cropCount = document.querySelector<HTMLElement>(".inventory")!;
const pageParams = new URL(location.href).searchParams;
const invitedRoom = pageParams.get("room");
const field = document.querySelector<HTMLElement>("#field")!;
const copy = document.querySelector<HTMLButtonElement>("#copy")!;
const plot = document.querySelector<HTMLParagraphElement>("#plot")!;
const inventory = document.querySelector<HTMLOutputElement>("#inventory")!;
const harvest = document.querySelector<HTMLButtonElement>("#harvest")!;
const canvas = document.querySelector<HTMLCanvasElement>("#farm-scene")!;
const setScene = mountFarmScene(canvas, () => harvest.click());

const chapter = document.querySelector<HTMLElement>("#chapter")!;
const speaker = document.querySelector<HTMLElement>("#speaker")!;
const dialogue = document.querySelector<HTMLElement>("#dialogue")!;
const ionaAside = document.querySelector<HTMLElement>("#iona-aside")!;
const ionaLine = document.querySelector<HTMLElement>("#iona-line")!;
const objective = document.querySelector<HTMLElement>("#objective")!;
const storyActions = document.querySelector<HTMLElement>("#story-actions")!;
const journal = document.querySelector<HTMLElement>("#journal")!;
const entries = document.querySelector<HTMLUListElement>("#journal-entries")!;

const renderTraining = mountTraining(document.querySelector<HTMLElement>("#companions")!);
const turntable = document.querySelector<HTMLElement>("#turntable")!;
const preview = mountAvatarPreview(
    turntable,
    document.querySelector<HTMLCanvasElement>("#look-preview")!,
    document.querySelector<HTMLCanvasElement>("#look-fallback")!,
);
document.querySelector<HTMLButtonElement>("#turn-left")!.onclick = () => preview.turn(-Math.PI / 4);
document.querySelector<HTMLButtonElement>("#turn-right")!.onclick = () => preview.turn(Math.PI / 4);
document.querySelector<HTMLButtonElement>("#show-front")!.onclick = () => preview.showFront();
const closeUp = document.querySelector<HTMLButtonElement>("#face-zoom")!;
let lookingAtFace = false;
closeUp.onclick = () => {
    lookingAtFace = !lookingAtFace;
    closeUp.setAttribute("aria-pressed", String(lookingAtFace));
    preview.zoomFace(lookingAtFace);
};

const lookStorageKey = "fablefurrow:wardrobe";
function loadLook() {
    try {
        const saved = JSON.parse(localStorage.getItem(lookStorageKey) ?? "null");
        if (isCharacter(saved?.appearance) && Array.isArray(saved.style) && isWardrobe(saved.style)) {
            return {
                appearance: saved.appearance,
                style: readWardrobe(Object.fromEntries(
                    wardrobeFields.map((field, index) => [field, saved.style[index]]),
                )),
            };
        }
    } catch {
        // The dressing room also works in browsers that block local storage.
    }
    return { appearance: 0, style: { ...defaultWardrobe } };
}

const remembered = loadLook();
const requestedLook = characters.findIndex(({ name }) => name.toLowerCase() === pageParams.get("character"));
let selectedLook = isCharacter(requestedLook) ? requestedLook : remembered.appearance;
const requestedCollection = styleCollections.find(({ id }) => id === pageParams.get("look"));
const style: Wardrobe = requestedCollection
    ? { ...defaultWardrobe, ...collectionClothes(requestedCollection, selectedLook), ...collectionHair(requestedCollection, selectedLook) }
    : isCharacter(requestedLook) ? { ...defaultWardrobe } : remembered.style;
const lookArtwork = document.querySelector<HTMLAnchorElement>("#look-artwork")!;
lookArtwork.href = new URL("./art/characters/concepts/mira-autumn-illustration.webp", import.meta.url).href;
const sections: { name: string; fields: [WardrobeField, string][] }[] = [
    { name: "Face", fields: [["skin", "Skin tone"], ["face", "Face shape"], ["eyes", "Eye color"], ["marks", "Face details"]] },
    { name: "Hair", fields: [["hairStyle", "Hairstyle"], ["hair", "Hair color"]] },
    { name: "Clothing", fields: [["top", "Top"], ["coat", "Top color"], ["trousers", "Trousers"], ["footwear", "Shoes"]] },
    { name: "Accessories", fields: [["headwear", "Headwear"], ["accessory", "Extra accessory"]] },
];
const tabs = document.querySelector<HTMLElement>("#wardrobe-tabs")!;
const panels = document.querySelector<HTMLElement>("#wardrobe-panels")!;
const controls = new Map<WardrobeField, HTMLSelectElement>();
let activeSection = 0;
let openShop: (typeof styleShops)[number] | undefined;
let beforeShop: { appearance: number; style: Wardrobe } | undefined;
const resetLook = document.querySelector<HTMLButtonElement>("#reset-look")!;

function updateLook() {
    preview.setLook(selectedLook, style);
    controls.forEach((control, field) => { control.value = String(style[field]); });
    resetLook.setAttribute("aria-pressed", String(availableFields().every((field) => style[field] === 0)));
    collectionButtons.forEach(({ button, collection }) => {
        button.textContent = collectionName(collection, selectedLook);
        const outfit = { ...collectionClothes(collection, selectedLook), ...collectionHair(collection, selectedLook) } as Partial<Wardrobe>;
        const selected = Object.entries(outfit).every(([field, value]) =>
            !availableFields().includes(field as WardrobeField) || style[field as WardrobeField] === value);
        button.setAttribute("aria-pressed", String(selected));
    });
    const character = characters[selectedLook]!;
    const personalOption = controls.get("top")?.options?.namedItem("personal-outfit");
    if (personalOption) personalOption.textContent = collectionName(styleCollections[3], selectedLook);
    lookArtwork.hidden = signatureFor(selectedLook, style) !== "mira-autumn";
    turntable.setAttribute("aria-label", `${character.name} in your chosen wardrobe`);
}

const tabButtons = sections.map(({ name }, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    button.setAttribute("aria-pressed", String(index === activeSection));
    button.onclick = () => selectSection(index);
    return button;
});
tabs.replaceChildren(...tabButtons);

const optionPanels = sections.map(({ fields }, index) => {
    const panel = document.createElement("div");
    panel.className = "style-panel";
    panel.hidden = index !== activeSection;
    for (const [field, name] of fields) {
        const label = document.createElement("label");
        label.textContent = name;
        const control = document.createElement("select");
        control.id = `style-${field}`;
        const list = wardrobe[field];
        control.replaceChildren(...list.map((entry, index) => {
            const option = document.createElement("option");
            option.textContent = typeof entry === "string" ? entry : entry.name;
            option.value = String(index);
            if (field === "top" && index === styleCollections[3].clothes.top) option.id = "personal-outfit";
            return option;
        }));
        control.onchange = () => {
            style[field] = Number(control.value);
            updateLook();
        };
        controls.set(field, control);
        label.append(control);
        panel.append(label);
    }
    return panel;
});
panels.replaceChildren(...optionPanels);

function selectSection(index: number) {
    activeSection = index;
    tabButtons.forEach((tab, i) => tab.setAttribute("aria-pressed", String(i === index)));
    optionPanels.forEach((panel, i) => { panel.hidden = i !== index; });
}

function availableFields(): readonly WardrobeField[] {
    return openShop ? shopFields[openShop.kind] : wardrobeFields;
}

function updateShopTabs() {
    const available = availableFields();
    tabButtons.forEach((tab, i) => { tab.hidden = !sections[i]!.fields.some(([field]) => available.includes(field)); });
    if (tabButtons[activeSection]!.hidden) selectSection(tabButtons.findIndex((tab) => !tab.hidden));
}

const presets = document.querySelector<HTMLElement>("#style-collections")!;
const collectionButtons = styleCollections.map((collection) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = collection.name;
    button.onclick = () => {
        if (openShop?.kind !== "salon") Object.assign(style, collectionClothes(collection, selectedLook));
        if (openShop?.kind !== "tailor") Object.assign(style, collectionHair(collection, selectedLook));
        updateLook();
    };
    presets.append(button);
    return { button, collection };
});

function openStyleShop(index: number, appearance: number, outfit: Wardrobe, apply: (style: Wardrobe) => void) {
    const shop = styleShops[index];
    if (!shop || shopDialog.open) return;
    beforeShop = { appearance: selectedLook, style: { ...style } };
    openShop = shop;
    selectedLook = appearance;
    Object.assign(style, outfit);
    shopTitle.textContent = shop.name;
    shopGreeting.textContent = `${shop.keeper} · ${shop.welcome}`;
    shopFitting.append(dressing);
    selectSection(shop.kind === "salon" ? 1 : 2);
    updateShopTabs();
    if (lookingAtFace !== (shop.kind === "salon")) closeUp.click();
    updateLook();
    shopApply.onclick = () => {
        apply({ ...style });
        shopDialog.close();
    };
    shopDialog.showModal();
}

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
document.querySelector<HTMLButtonElement>("#close-style-shop")!.onclick = () => shopDialog.close();

updateLook();
const lookButtons = characters.map((character, id) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "look";
    button.setAttribute("aria-pressed", String(id === selectedLook));
    const portrait = document.createElement("canvas");
    portrait.width = 100;
    portrait.height = 90;
    portrait.setAttribute("aria-hidden", "true");
    paintAvatarPortrait(portrait.getContext("2d")!, id);
    const name = document.createElement("strong");
    name.textContent = character.name;
    const role = document.createElement("small");
    role.textContent = character.role;
    button.append(portrait, name, role);
    button.onclick = () => {
        const outfit = signatureFor(selectedLook, style);
        if (outfit?.endsWith("-autumn")) Object.assign(style, collectionHair(styleCollections[0], id));
        if (outfit?.endsWith("-personal")) {
            const personal = styleCollections[3];
            Object.assign(style, collectionClothes(personal, id), collectionHair(personal, id), { coat: style.coat });
        }
        selectedLook = id;
        updateLook();
        lookButtons.forEach((option, index) => option.setAttribute("aria-pressed", String(index === id)));
    };
    return button;
});
looks.replaceChildren(...lookButtons);
resetLook.onclick = () => {
    for (const field of availableFields()) style[field] = defaultWardrobe[field];
    updateLook();
};
document.querySelector<HTMLButtonElement>("#surprise-look")!.onclick = () => {
    for (const field of availableFields()) style[field] = Math.floor(Math.random() * wardrobe[field].length);
    updateLook();
};
if (invitedRoom) {
    status.textContent = "Choose your character to join your friend's farm.";
    create.textContent = "Join farm";
    inviteHome.hidden = false;
}

function text(element: HTMLElement, value: string) {
    if (element.textContent !== value) element.textContent = value;
}

function renderChoices(choices: StoryChoice[], send: (id: number) => void) {
    const ids = choices.map(({ id }) => id).join(",");
    if (storyActions.dataset.actions !== ids) {
        storyActions.dataset.actions = ids;
        storyActions.replaceChildren(...choices.map(({ id, label }) => {
            const button = document.createElement("button");
            button.type = "button";
            button.textContent = label;
            button.onclick = () => send(id);
            return button;
        }));
    }
    choices.forEach(({ enabled }, index) => {
        const button = storyActions.children[index] as HTMLButtonElement;
        button.disabled = !enabled;
    });
}

let movePlayer: ((dx: number, dz: number) => void) | undefined;
let lastMove = -Infinity;
const movement: Record<string, Tile> = {
    w: [0, -1], arrowup: [0, -1],
    a: [-1, 0], arrowleft: [-1, 0],
    s: [0, 1], arrowdown: [0, 1],
    d: [1, 0], arrowright: [1, 0],
};
window.addEventListener("keydown", (event) => {
    if (!movePlayer || shopDialog.open || event.metaKey || event.ctrlKey || event.altKey) return;
    const direction = movement[event.key.toLowerCase()];
    if (!direction) return;
    event.preventDefault();
    const now = performance.now();
    if (now - lastMove < 155) return;
    lastMove = now;
    movePlayer(...direction);
});

async function join(code: string, appearance: number, clothing: Wardrobe, creator?: string) {
    create.disabled = true;
    status.textContent = "Joining the farm…";
    const endpoint = new URL("/game", location.origin);
    endpoint.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    endpoint.searchParams.set("intent", "join");
    endpoint.searchParams.set("code", code);
    if (creator) endpoint.searchParams.set("creator", creator);
    let app: App | undefined;
    let stopped = false;
    const timeout = window.setTimeout(() => {
        stop("The farm took too long to join. Please try again.");
    }, 8000);

    function stop(message: string) {
        if (stopped) return;
        stopped = true;
        clearTimeout(timeout);
        movePlayer = undefined;
        app?.dispose();
        field.hidden = true;
        chapter.hidden = true;
        visitShop.hidden = true;
        if (shopDialog.open) shopDialog.close();
        setScene("preview");
        renderTraining();
        showError(message);
    }

    const joined = await createApp({
        defaults: false,
        plugins: [
            client(farm, {
                url: endpoint.href,
                onError() {
                    stop("The farm closed or refused the connection. You can create a new farm.");
                },
            }),
        ],
    }).catch((error: unknown) => {
        console.error(error);
        stop("Could not connect to the farm. Please try again.");
    });
    if (!joined) return;
    if (stopped) {
        joined.dispose();
        return;
    }
    app = joined;
    const url = new URL(location.href);
    url.search = new URLSearchParams({ room: code }).toString();
    copy.onclick = async () => {
        try {
            await navigator.clipboard.writeText(url.href);
            copy.textContent = "Copied";
        } catch {
            window.prompt("Copy this invite link", url.href);
        }
    };
    let previous: number | undefined;
    let roomShown = false;
    let appearanceSent = false;
    let savedLook: string | undefined;
    const update = (now: number) => {
        if (stopped) return;
        let snapshot;
        try {
            // The first frame's timestamp can precede the code that registered it.
            joined.world.step(previous === undefined ? 0 : (now - previous) / 1000);
            previous = now;
            const session = joined.world.resource(FarmSession).client;
            session?.update();
            snapshot = session?.snapshot();
            if (snapshot && !snapshot.selected && !appearanceSent) {
                appearanceSent = true;
                session?.chooseAppearance(appearance, clothing);
            }
        } catch (error) {
            console.error(error);
            stop("The farm stopped updating. Please try again.");
            return;
        }
        if (snapshot?.selected) {
            if (!roomShown) {
                roomShown = true;
                clearTimeout(timeout);
                create.hidden = true;
                picker.hidden = true;
                field.hidden = false;
                chapter.hidden = false;
                delete storyActions.dataset.actions;
                delete entries.dataset.count;
                status.textContent = "Walk with WASD or the arrow keys.";
                lastMove = -Infinity;
                movePlayer = (dx, dz) => joined.world.resource(FarmSession).client?.move(dx, dz);
                copy.textContent = "Copy invite";
            }
            const onTrail = snapshot.zone !== Zone.Farm;
            const inReach = snapshot.zone === Zone.LanternReach;
            const area = inReach ? "Lantern Reach" : onTrail ? "Willowbank Trail" : "Home Farm";
            const own = snapshot.players.find((player) => player.slot === snapshot.ownSlot);
            if (own) {
                const look = JSON.stringify({ appearance: own.appearance, style: wardrobeFields.map((field) => own[field]) });
                if (look !== savedLook) {
                    savedLook = look;
                    try { localStorage.setItem(lookStorageKey, look); } catch { /* Storage is optional. */ }
                }
            }
            const nearbyShop = own && snapshot.training.result !== Result.Active
                ? styleShopNear(snapshot.zone, own.x, own.z) : -1;
            visitShop.hidden = nearbyShop < 0;
            if (nearbyShop >= 0) {
                text(visitShop, `Visit ${styleShops[nearbyShop]!.name}`);
                visitShop.onclick = () => openStyleShop(nearbyShop, own!.appearance, readWardrobe(own!), (outfit) =>
                    joined.world.resource(FarmSession).client?.restyle(nearbyShop, outfit));
            }
            const landmark = onTrail && own ? landmarkNear(snapshot.zone, own.x, own.z, snapshot.discovered) : -1;
            const wild = own ? wildNear(snapshot.zone, own.x, own.z) : -1;
            const markers = regionLandmarks.filter((entry, index) =>
                entry.zone === snapshot.zone && !(snapshot.discovered & (1 << index)));
            const nextPlot = inReach ? "Follow the lanterns to the shrine. North leads back to Willowbank." :
                onTrail ? "The tailor and salon are on the west side of the north path. South leads to Lantern Reach." :
                "Follow the south path to Willowbank Trail.";
            text(placeName, area);
            text(plot, nextPlot);
            explore.hidden = landmark === -1;
            if (landmark >= 0) text(explore, `Inspect ${regionLandmarks[landmark]!.name}`);
            const nextInventory = String(snapshot.crops);
            if (inventory.value !== nextInventory) inventory.value = nextInventory;
            cropCount.hidden = onTrail;
            harvest.hidden = onTrail;
            harvest.disabled = snapshot.harvested || !snapshot.canReachCrop;
            const beat = onTrail ? {
                speaker: area,
                line: markers.length ? (inReach ? "Old lanterns link a hillside cairn to the shrine across the creek." : "The trail forks through old waterworks and down to the ferry rope.") :
                    "You've recorded every landmark on this stretch of the trail.",
                objective: markers.length ? "Look for the trail's old markers." : "Return to Home Farm when you're ready.",
                marker: markers[0]?.tile,
            } : storyBeat(snapshot.story, snapshot.crops > 0, snapshot.harvested);
            text(speaker, beat.speaker);
            text(dialogue, beat.line);
            ionaAside.hidden = onTrail || !snapshot.ionaAside;
            text(ionaLine, onTrail ? "" : snapshot.ionaAside ?? "");
            text(objective, beat.objective);
            renderChoices(!onTrail && own ? storyChoices(snapshot.story, own.x, own.z, snapshot.crops) : [],
                (id) => joined.world.resource(FarmSession).client?.storyAction(id));
            const log = [
                ...journalEntries(snapshot.story),
                ...regionLandmarks.flatMap(({ name, detail }, index) =>
                    snapshot.discovered & (1 << index) ? [`${name}. ${detail}`] : []),
            ];
            journal.hidden = log.length === 0;
            if (entries.dataset.count !== String(log.length)) {
                entries.dataset.count = String(log.length);
                entries.replaceChildren(...log.map((entry) => {
                    const row = document.createElement("li");
                    row.textContent = entry;
                    return row;
                }));
            }
            renderTraining(snapshot.training, wild,
                (action, target) => joined.world.resource(FarmSession).client?.train(action, target));
            setScene(snapshot.harvested ? "harvested" : "ready",
                snapshot.players, snapshot.ownSlot, snapshot.canReachCrop, snapshot.story, beat.marker,
                snapshot.zone, snapshot.discovered);
        }
        requestAnimationFrame(update);
    };
    explore.onclick = () => joined.world.resource(FarmSession).client?.explore();
    harvest.onclick = () => joined.world.resource(FarmSession).client?.harvest();
    requestAnimationFrame(update);
}

function showError(message: string) {
    status.textContent = message;
    create.hidden = false;
    picker.hidden = false;
    picker.inert = false;
    create.disabled = false;
}

create.onclick = async () => {
    create.disabled = true;
    picker.inert = true;
    const appearance = selectedLook;
    const clothing = { ...style };
    try {
        if (invitedRoom) {
            await join(invitedRoom, appearance, clothing);
        } else {
            const response = await fetch("/rooms", { method: "POST" });
            if (!response.ok) throw new Error("Could not reserve a room.");
            const { code, creator } = await response.json();
            await join(code, appearance, clothing, creator);
        }
    } catch {
        showError(invitedRoom ? "Could not join that farm. Please try again." :
            "Could not create a farm. Please try again.");
    }
};
