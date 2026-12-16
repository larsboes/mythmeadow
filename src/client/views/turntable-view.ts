import { characters, styleCollections, type Wardrobe } from "../../domain/characters";
import type { TryOn } from "./wardrobe-preview";
import { playChime } from "../audio";
import { mountAvatarPreview, paintAvatarPortrait, type PreviewFocus } from "../render/avatar/avatar-render";
import { signatureFor } from "../render/avatar/avatar-signatures";
import { btn, el, setPressed, setText } from "../ui/dom";

const POSES = [
    { id: "calm", label: "Pose: Calm" },
    { id: "poised", label: "Pose: Poised" },
    { id: "heroic", label: "Pose: Heroic" },
] as const;

/** Manage the 3D avatar turntable, pose/zoom controls, and character portrait picker. */
export function mountTurntableView(options: {
    root: HTMLElement;
    initialLook: number;
    tryOn: TryOn;
    draft: (id: number) => Wardrobe;
    onSelectCharacter: (id: number) => void;
}) {
    const { root, onSelectCharacter } = options;
    const looks = root.querySelector<HTMLElement>("#looks")!;
    const turntable = root.querySelector<HTMLElement>("#turntable")!;
    const closeUp = root.querySelector<HTMLButtonElement>("#face-zoom")!;
    const fullLength = root.querySelector<HTMLButtonElement>("#full-length")!;
    const cameraToggle = root.querySelector<HTMLButtonElement>("#camera-toggle")!;
    const cameraOptions = root.querySelector<HTMLElement>("#camera-options")!;
    cameraToggle.onclick = () => {
        cameraOptions.hidden = !cameraOptions.hidden;
        cameraToggle.setAttribute("aria-expanded", String(!cameraOptions.hidden));
    };
    const poseToggle = root.querySelector<HTMLButtonElement>("#pose-toggle")!;
    const modelName = root.querySelector<HTMLElement>("#model-name")!;
    const role = root.querySelector<HTMLElement>("#model-role")!;
    const lookArtwork = root.querySelector<HTMLAnchorElement>("#look-artwork")!;

    lookArtwork.href = new URL("../../../art/characters/concepts/mira-autumn-illustration.webp", import.meta.url).href;

    let preview: ReturnType<typeof mountAvatarPreview> | undefined;
    const torso = root.querySelector<HTMLButtonElement>("#detail-zoom")!;
    const shoes = root.querySelector<HTMLButtonElement>("#shoe-zoom")!;
    let focus: PreviewFocus = "full";
    let poseIndex = 0;

    function dressingPreview() {
        return preview ??= mountAvatarPreview(
            turntable,
            root.querySelector<HTMLCanvasElement>("#look-preview")!,
            root.querySelector<HTMLCanvasElement>("#look-fallback")!,
            next => {
                focus = next;
                setPressed(closeUp, next === "face");
                setPressed(fullLength, next === "full");
                setPressed(shoes, next === "shoes");
                setPressed(torso, next === "torso");
            },
        );
    }

    root.querySelector<HTMLButtonElement>("#turn-left")!.onclick = () => dressingPreview().turn(-Math.PI / 4);
    root.querySelector<HTMLButtonElement>("#turn-right")!.onclick = () => dressingPreview().turn(Math.PI / 4);
    root.querySelector<HTMLButtonElement>("#show-back")!.onclick = () => dressingPreview().showFront(true);
    root.querySelector<HTMLButtonElement>("#show-front")!.onclick = () => dressingPreview().showFront();
    root.querySelector<HTMLButtonElement>("#zoom-out")!.onclick = () => dressingPreview().zoomBy(1 / 1.3);
    root.querySelector<HTMLButtonElement>("#zoom-in")!.onclick = () => dressingPreview().zoomBy(1.3);
    // A synthetic click during dialog teardown would dismiss the HUD menu that owns focus.
    function setCloseUp(enabled: boolean) {
        if (enabled) dressingPreview().frame("face");
        else if (focus === "face" || focus === "shoes") dressingPreview().frame("full");
    }
    fullLength.onclick = () => {
        dressingPreview().frame("full");
        dressingPreview().showFront();
    };
    closeUp.onclick = () => dressingPreview().frame(focus === "face" ? "full" : "face");
    torso.onclick = () => dressingPreview().frame("torso");
    shoes.onclick = () => dressingPreview().frame("shoes");
    poseToggle.onclick = () => {
        poseIndex = (poseIndex + 1) % POSES.length;
        const next = POSES[poseIndex]!;
        setText(poseToggle, next.label);
        dressingPreview().setPose(next.id);
    };

    const lookButtons = characters.map((character, id) => {
        const portrait = document.createElement("canvas");
        portrait.width = 160;
        portrait.height = 144;
        portrait.setAttribute("aria-hidden", "true");
        const button = btn([
            portrait,
            el("strong", { text: character.name }),
            el("small", { text: character.role }),
        ], () => {
            void playChime("soft");
            onSelectCharacter(id);
        }, { className: "look", pressed: id === options.initialLook });
        return options.tryOn(button, copy => {
            if (button.ariaPressed !== "true") Object.assign(copy, options.draft(id));
        }, id);
    });
    looks.replaceChildren(...lookButtons);
    const groups = root.querySelector<HTMLElement>("#cast-groups")!;
    type Group = typeof characters[number]["group"];
    const last = new Map<Group, number>();
    const groupButtons = (["Female", "Male"] as const).map(group => {
        const first = characters.findIndex(row => row.group === group);
        const button = btn(group, () => onSelectCharacter(last.get(group) ?? first));
        button.setAttribute("aria-controls", "looks");
        groups.append(button);
        return { group, button };
    });
    let painted = false;
    function drawPortrait(button: HTMLButtonElement, index: number) {
        const portrait = button.querySelector("canvas")!;
        paintAvatarPortrait(portrait.getContext("2d", { willReadFrequently: true })!, index, button.ariaPressed === "true");
    }
    function syncSelected(selected: number) {
        const current = characters[selected]!.group;
        last.set(current, selected);
        for (const { group, button } of groupButtons) setPressed(button, current === group);
        lookButtons.forEach((button, index) => {
            button.hidden = characters[index]!.group !== current;
            const active = selected === index;
            if (button.ariaPressed === String(active)) return;
            setPressed(button, active);
            if (painted) drawPortrait(button, index);
        });
    }

    return {
        focusGroup() {
            groups.querySelector<HTMLButtonElement>('[aria-pressed="true"]')!.focus();
        },
        leaveShoes() {
            if (focus === "shoes") dressingPreview().frame("full");
        },
        showShoes() {
            dressingPreview().frame("shoes");
        },
        setCloseUp,
        tryLook(id: number, draft: Wardrobe) {
            dressingPreview().setLook(id, draft);
        },
        updatePreview(selectedLook: number, style: Wardrobe, active: boolean) {
            syncSelected(selectedLook);
            if (active) dressingPreview().setLook(selectedLook, style);
            const character = characters[selectedLook]!;
            setText(modelName, character.name);
            setText(role, character.role);
            const autumn = styleCollections[0].clothes;
            lookArtwork.hidden = !(signatureFor(selectedLook, style) === "mira-autumn" &&
                style.top === autumn.top && !style.onePiece && !style.bottom);
            turntable.setAttribute("aria-label", `${character.name} in your chosen wardrobe`);
        },
        paintPortraits() {
            if (painted) return;
            painted = true;
            lookButtons.forEach(drawPortrait);
        },
    };
}
