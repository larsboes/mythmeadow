import {
    Camera, DirectionalLight, DirectionalLightShadowMap, runApp, ScreenSpaceAmbientOcclusion,
    StandardRenderer, Transform, type Plugin, type World,
} from "@dylanebert/shallot";
import { Bloom, BloomPlugin, Orbit, OrbitPlugin } from "@dylanebert/shallot/extras";
import { attachCanvas, ColorGrading, DepthPrepass, viewportToWorld, worldToViewport } from "@dylanebert/shallot/rendering";
import type { ValleyTime, ValleyWeather } from "../../domain/valley-events";
import { districts, districtTile, type ValleyPosition, worldTile } from "../../domain/valley-map";
import { characters } from "../../domain/characters";
import { type Villager, villagers } from "./villagers";
import { willowBuildings } from "./willow-houses";
import { displayAvatar, type SceneState } from "./scene-state";
import { createAvatarActors, paintedLook } from "./avatar-actors";
import { avatarHeight, type AvatarLooks, createAvatarLooks } from "./avatar-looks";
import { districtSampler } from "./district-meshes";
import { framePolicy, fullShadows, needsWideView, shadowRange } from "./frame-policy";
import { groundHeight } from "./ground-mesh";
import { createWorldLabels } from "./labels";
import { carriesLamp, createLamps } from "./lamps";
import { applyValleyLight, dioramaGrade, lightFor, softGlow } from "./lighting";
import type { LivePiece } from "./live";
import { createLiveActors } from "./live-actors";
import { world3dProfile } from "../scene-performance";
import { pickTile } from "./picking";
import { playerOrbit, qualityTier } from "./quality";
import { createDistrictResidency } from "./residency";
import { playerRing } from "./soft-shapes";
import { createSceneKit, type SceneKit } from "./scene-kit";
import { createWeather } from "./weather";
import { createSmoke } from "./smoke";
import { TiltShift, TiltShiftPlugin } from "./tilt-shift";
import { FlowPlugin } from "./flow-material";
import { partsSwitch } from "../render/avatar/avatar-parts-switch";

/** A villager shows a name this many tiles from the player, and a badge floats this far above a head. */
const VILLAGER_NAME_RANGE = 3, LABEL_GAP = 0.12;
/** A shop sign shows this many tiles from the player, this far above the ground at the house. */
const SIGN_RANGE = 7, SIGN_HEIGHT = 2.3, WILLOW_HOUSE = "prop:willow-";
/** Shared wait for the starting looks. Late downloads still feed the pose queue. */
const START_LOOK_WAIT_MS = 3000;
/** How long a reward note stays. */
const NOTE_DURATION_MS = 1450;
/** Live piece filters. Each is one function, so the live actors keep its list between refreshes. */
const isVillager = (piece: LivePiece) => piece.mesh.startsWith("villager:");
const isWillowHouse = (piece: LivePiece) => piece.mesh.startsWith(WILLOW_HOUSE);
const hasLabel = (piece: LivePiece) => Boolean(piece.label);
const isGoldenCrop = (piece: LivePiece) => piece.mesh === "prop:golden-crop";

/** A Shallot world that draws the valley in 3D from the scene state. */
export type World3d = { dispose(): void };

/**
 * Start the 3D view on `canvas`. It reads avatars and the active district from `state` every frame,
 * reports a clicked tile through `onTileClick`, and calls `afterStep` after each synced frame.
 * Resolves after the first build. Rejects without WebGPU.
 */
export async function mountWorld3d(
    canvas: HTMLCanvasElement,
    state: SceneState,
    onTileClick: (tile: ValleyPosition) => void,
    harvest: () => void,
    afterStep: () => void,
): Promise<World3d> {
    const tier = qualityTier();
    const labels = createWorldLabels(canvas);
    const weather = createWeather(canvas);
    let radius = tier.walkingReach;
    let world: World | undefined;
    let kit: SceneKit | undefined;
    let actors: ReturnType<typeof createAvatarActors> | undefined;
    let residency: ReturnType<typeof createDistrictResidency> | undefined;
    let looks: AvatarLooks | undefined;
    let live: ReturnType<typeof createLiveActors> | undefined;
    let lamps: ReturnType<typeof createLamps> | undefined;
    let smoke: ReturnType<typeof createSmoke> | undefined;
    let camera = -1;
    let sun = -1;
    let litTime: ValleyTime | undefined;
    let litWeather: ValleyWeather | undefined;
    let focus = -1;
    let focusAt: readonly number[] | undefined;
    let cropBase: readonly [number, number] | null = null;

    const held = new Set<string>();
    const pacing = framePolicy(state, () => held.size > 0 || !looks?.idle() || !!residency?.dressing());
    let lastEye: readonly number[] | undefined;
    let shadows = fullShadows;
    const halfFovTangent = Math.tan(tier.fov * Math.PI / 360);

    // Whether the local seat has left its spawn tile since its look was drawn.
    let ownStart: string | undefined;
    let walked = false;
    function ownMoved() {
        if (walked || state.ownSlot === undefined) return walked;
        const own = state.avatars.get(state.ownSlot);
        if (!own || !actors!.shows(state.ownSlot)) return false;
        const at = `${own.zone}:${own.x}:${own.z}`;
        ownStart ??= at;
        walked = at !== ownStart;
        return walked;
    }

    function syncAvatars(now: number) {
        const transforms = world!.storage(Transform);
        const still = state.motion.matches;
        kit!.flow(!still);
        const feet = new Map<number, readonly [number, number, number]>();
        for (const [slot, confirmed] of state.avatars) {
            const at = actors!.place(slot, displayAvatar(state, slot, confirmed), now, still);
            feet.set(slot, at);
            if (slot !== state.ownSlot) continue;
            // The orbit follows the ring. A ring at rest needs no write.
            if (focusAt && at.every((value, i) => value === focusAt![i])) {
                if (world3dProfile) world3dProfile.skippedWrites++;
            } else transforms.translation.set(focus, ...at);
            focusAt = at;
        }
        actors!.finish(state.avatars);
        // Before the first step, only the player's own district loads villager looks, so far districts
        // never compete with the player's look and first move.
        const walked = ownMoved();
        const ownZone = state.ownSlot === undefined ? undefined : state.avatars.get(state.ownSlot)?.zone;
        live!.sync(state, residency!.zones(), now, still, tier.warmVillagers && walked, zone => walked || zone === ownZone);
        const place = (eid: number) => [transforms.translation.x.get(eid), transforms.translation.y.get(eid), transforms.translation.z.get(eid)] as const;
        const [px, py, pz] = place(focus);
        if (!still) residency!.sway(now, px, pz);
        const eye = place(camera);
        if (!lastEye || eye.some((value, i) => value !== lastEye![i])) pacing.wake(now);
        lastEye = eye;
        // The orbit camera has no roll. Rotate its forward axis by the actual smoothed orientation.
        const q = transforms.rotation;
        const down = 2 * (q.y.get(camera) * q.z.get(camera) - q.x.get(camera) * q.w.get(camera));
        const range = shadowRange(eye[1], down, halfFovTangent, shadows === fullShadows);
        // Expand once on a wide view. Never churn distant entities during repeated zooms.
        if (radius < tier.districtReach && needsWideView(eye[1], down, canvas.width, canvas.height)) {
            radius = tier.districtReach;
        }
        if (range !== shadows) {
            const light = world!.storage(DirectionalLight);
            light.numCascades.set(sun, range.numCascades);
            light.maximumDistance.set(sun, range.maximumDistance);
            shadows = range;
        }
        residency!.reveal([px, py + avatarHeight / 2, pz], eye);
        // The lens focuses on the player.
        if (tier.lens) world!.storage(TiltShift).focus.set(camera, Math.hypot(eye[0] - px, eye[1] - py, eye[2] - pz));
        const houses = live!.where(carriesLamp);
        lamps!.sync(houses, px, pz, state.timeMode);
        smoke!.sync(houses, px, pz, now, still);
        looks!.buildNext();
        syncLabels(now, feet);
        if (world3dProfile) world3dProfile.steps++;
    }

    /** Name badges over other players and nearby villagers, shop signs, the harvest cue, and reward notes that rise and fade. */
    function syncLabels(now: number, feet: ReadonlyMap<number, readonly [number, number, number]>) {
        const at = (x: number, y: number, z: number) => worldToViewport(world!, camera, [x, y, z]);
        const own = state.ownSlot === undefined ? undefined : feet.get(state.ownSlot);
        labels.begin();
        for (const [slot, [x, y, z]] of feet) {
            if (slot === state.ownSlot) continue;
            labels.show(`seat:${slot}`, characters[state.avatars.get(slot)!.appearance]?.name ?? "Friend", "name", at(x, y + avatarHeight + LABEL_GAP, z));
        }
        for (const { piece, y } of live!.where(isVillager)) {
            if (!own || Math.max(Math.abs(own[0] - piece.x), Math.abs(own[2] - piece.z)) > VILLAGER_NAME_RANGE) continue;
            const role = piece.mesh.slice("villager:".length) as Villager;
            labels.show(piece.key, villagers[role].name, "name", at(piece.x, y + avatarHeight + LABEL_GAP, piece.z));
        }
        const near = (x: number, z: number, range: number) => !!own && Math.max(Math.abs(own[0] - x), Math.abs(own[2] - z)) <= range;
        for (const { piece, y } of live!.where(isWillowHouse)) {
            // The mesh name ends in the building's index and its stage, as `live.ts` writes it.
            const [index, stage] = piece.mesh.slice(WILLOW_HOUSE.length).split("-").map(Number) as [number, number];
            const house = willowBuildings[index]?.[stage ? 2 : 1];
            const sign = house && "sign" in house ? house.sign : undefined;
            if (sign && near(piece.x, piece.z, SIGN_RANGE)) labels.show(`sign:${piece.mesh}`, sign, "sign", at(piece.x, y + SIGN_HEIGHT, piece.z));
        }
        for (const { piece, y } of live!.where(hasLabel)) {
            const base = at(piece.x, y + (piece.labelHeight ?? 0), piece.z);
            if (base && piece.label) labels.show(piece.key, piece.label, "gold", [base[0], base[1] + (piece.labelOffset ?? 0)]);
        }
        // The harvest cue: a badge that bobs over the golden crop while the player can reach it.
        cropBase = null;
        if (state.view === "ready" && state.canReachCrop) {
            for (const { piece, y } of live!.where(isGoldenCrop)) {
                const bob = state.motion.matches ? 0 : Math.sin(now / 540) * 0.05;
                cropBase = at(piece.x, y, piece.z);
                labels.show("harvest", "Harvest", "gold", at(piece.x, y + 0.95 + bob, piece.z));
            }
        }
        for (const note of state.popups) {
            const age = (now - note.startedAt) / NOTE_DURATION_MS;
            if (age < 0 || age >= 1) continue;
            const rise = state.motion.matches ? 0 : age * 0.5;
            const ground = groundHeight(districtSampler, note.x + 0.5, note.z + 0.5);
            const opacity = age < 0.14 ? age / 0.14 : age > 0.72 ? (1 - age) / 0.28 : 1;
            labels.show(`note:${note.startedAt}:${note.stack}`, note.text, note.tone, at(note.x + 0.5, ground + avatarHeight + 0.35 + note.stack * 0.3 + rise, note.z + 0.5), opacity);
        }
        labels.end();
    }

    function addSun(created: World) {
        // Only the orbit camera samples the sun atlas. Keep the raster grid, narrow the caster search.
        created.resource(DirectionalLightShadowMap).cullToMainView = true;
        sun = created.create();
        created.add(sun, Transform);
        created.add(sun, DirectionalLight, { shadowMapsEnabled: tier.shadows ? 1 : 0, ...fullShadows });
    }

    /** Update the sky and weather layer together when the atmosphere changes. */
    function syncLight(created: World) {
        if (state.timeMode === litTime && state.weatherMode === litWeather) return;
        litTime = state.timeMode;
        litWeather = state.weatherMode;
        weather.sync(litWeather);
        created.storage(Camera).clearColor.set(camera, applyValleyLight(created, sun, lightFor(litTime, litWeather)));
    }

    function addCamera(kit: SceneKit) {
        const created = kit.world;
        const [ax, az] = worldTile(state.zone, ...districts[state.zone]!.arrival);
        // The orbit target already follows the local seat's feet, including on raised decks.
        focus = kit.spawn(kit.shape("player-ring", playerRing), kit.material("painted", paintedLook), [ax + 0.5, 0, az + 0.5]);
        camera = created.create();
        created.add(camera, Camera, { fov: tier.fov, near: 0.3, far: 400 });
        created.add(camera, StandardRenderer);
        created.add(camera, ColorGrading, dioramaGrade);
        if (tier.ambientOcclusion) created.add(camera, ScreenSpaceAmbientOcclusion);
        if (tier.lens) {
            created.add(camera, TiltShift);
            created.add(camera, DepthPrepass);
            created.add(camera, Bloom, softGlow);
        }
        created.add(camera, Transform);
        attachCanvas(created, camera, canvas);
        created.add(camera, Orbit, {
            ...playerOrbit, target: focus, pan: [0, avatarHeight * 0.43, 0], smoothness: 0.2,
            // Right drag orbits. Left click walks; arrow keys and WASD move the player, not the camera.
            orbitButton: 2, panButton: 255, flyButton: 255, zoomButton: 255, keyRate: 0,
        });
    }

    const scenePlugin: Plugin = {
        name: "MythmeadowWorld3d",
        dependencies: tier.lens ? [OrbitPlugin, FlowPlugin, TiltShiftPlugin, BloomPlugin] : [OrbitPlugin, FlowPlugin],
        async initialize(created) {
            world = created;
            kit = createSceneKit(created);
            residency = createDistrictResidency(kit, tier);
            looks = createAvatarLooks(kit, tier.avatarDetail);
            actors = createAvatarActors(kit, looks);
            live = createLiveActors(kit, looks);
            lamps = createLamps(created);
            smoke = createSmoke(kit);
            addSun(created);
            addCamera(kit);
            residency.follow(state.zone, radius);
            // Fetch in player-first order while terrain meshes. Pose builds still run one step per frame.
            const own = state.ownSlot === undefined ? undefined : state.avatars.get(state.ownSlot);
            if (own) {
                const deadline = Promise.withResolvers<void>();
                const timer = window.setTimeout(deadline.resolve, START_LOOK_WAIT_MS);
                try {
                    await Promise.race([looks.lookFor(own.appearance, own.style, true).loading, deadline.promise]);
                    await Promise.race([live.loadVillagers(state, own.zone), deadline.promise]);
                } finally {
                    window.clearTimeout(timer);
                }
            }
        },
        systems: [{
            name: "MythmeadowWorld3d/Sync",
            update() {
                residency!.follow(state.zone, radius);
                residency!.fell(state.felled);
                syncLight(world!);
                syncAvatars(performance.now());
                afterStep();
            },
        }],
    };

    canvas.addEventListener("contextmenu", (event) => event.preventDefault());
    canvas.addEventListener("click", (event) => {
        if (!world || camera < 0) return;
        const bounds = canvas.getBoundingClientRect();
        // The bloom projects above its tile. Hit-test from the badge to the soil before picking ground.
        if (cropBase && state.view === "ready" && state.canReachCrop) {
            const badge = labels.bounds("harvest");
            if (badge && event.clientX >= badge.left && event.clientX <= badge.right &&
                event.clientY >= badge.top && event.clientY <= bounds.top + cropBase[1]) {
                harvest();
                return;
            }
        }
        const ray = viewportToWorld(world, camera, event.clientX - bounds.left, event.clientY - bounds.top);
        const tile = ray ? pickTile(districtSampler, ray.origin, ray.dir) : undefined;
        const position = tile && districtTile(tile[0], tile[1]);
        if (position) onTileClick(position);
    });

    // The game shows its own entry screens, so Shallot's loading overlay stays hidden.
    const loading = { show() {}, update() {} };
    const plugins = [scenePlugin];
    // Dev-only modular prototype (#32): skinned avatars need Shallot's glTF plugin.
    if (partsSwitch) plugins.push((await import("@dylanebert/shallot/gltf")).GltfPlugin);
    if (new URLSearchParams(location.search).has("profile3d")) {
        const { profileCanvas } = await import("./profile");
        plugins.push(profileCanvas(canvas));
    }
    const app = await runApp({ plugins, loading, shouldStep: pacing.shouldStep, pixelRatio: tier.pixelRatio }).catch((error: unknown) => {
        residency?.dispose();
        weather.dispose();
        labels.dispose();
        throw error;
    });
    const input = new AbortController();
    const wake = () => pacing.wake(performance.now());
    for (const event of ["pointerdown", "wheel", "resize"]) {
        window.addEventListener(event, wake, { capture: true, passive: true, signal: input.signal });
    }
    const capture = { capture: true, signal: input.signal };
    window.addEventListener("keydown", event => { held.add(event.code); wake(); }, capture);
    window.addEventListener("keyup", event => held.delete(event.code), capture);
    window.addEventListener("blur", () => held.clear(), capture);
    window.addEventListener("pointermove", event => { if (event.buttons) wake(); }, { signal: input.signal });
    return {
        dispose() {
            input.abort();
            residency?.dispose();
            weather.dispose();
            labels.dispose();
            app.dispose();
        },
    };
}
