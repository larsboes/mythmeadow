import {
    Camera, capsule, DirectionalLight, GlobalAmbientLight, lookAtRotation, runApp, ScreenSpaceAmbientOcclusion,
    StandardRenderer, Transform, type Plugin, type World,
} from "@dylanebert/shallot";
import { Orbit, OrbitPlugin } from "@dylanebert/shallot/extras";
import { attachCanvas, viewportToWorld } from "@dylanebert/shallot/rendering";
import { districts, districtTile, type ValleyPosition, worldTile } from "../../domain/valley-map";
import { avatarLift, avatarPosition } from "../render/scene/avatar-motion";
import { displayAvatar, LEVEL_HEIGHT, type SceneState } from "../render/scene/projection";
import { districtSampler } from "./district-meshes";
import { seatColors } from "./palette";
import { pickTile } from "./picking";
import { qualityTier } from "./quality";
import { createDistrictResidency } from "./residency";
import { createSceneKit, type SceneKit } from "./scene-kit";
import { LEVEL_RISE } from "./terrain-mesh";

const avatarHeight = 0.9;

/** A Shallot world that draws the valley in 3D from the same scene state as the 2D view. */
export type World3d = { dispose(): void };

/**
 * Start the 3D view on `canvas`. It reads avatars and the active district from `state` every frame,
 * and reports a clicked tile through `onTileClick`. Resolves after the first build; rejects without WebGPU.
 */
export async function mountWorld3d(
    canvas: HTMLCanvasElement,
    state: SceneState,
    onTileClick: (tile: ValleyPosition) => void,
): Promise<World3d> {
    const tier = qualityTier();
    let world: World | undefined;
    let kit: SceneKit | undefined;
    let residency: ReturnType<typeof createDistrictResidency> | undefined;
    let camera = -1;
    let focus = -1;
    const avatarEntities = new Map<number, number>();

    function syncAvatars(now: number) {
        const transforms = world!.storage(Transform);
        const reduced = state.motion.matches;
        const body = kit!.shape("avatar", () => capsule(0.22, avatarHeight - 0.44));
        for (const [slot, confirmed] of state.avatars) {
            const track = displayAvatar(state, slot, confirmed);
            let eid = avatarEntities.get(slot);
            if (eid === undefined) {
                const look = { color: seatColors[slot % seatColors.length]!, roughness: 0.6 };
                eid = kit!.spawn(body, kit!.material(`seat-${slot}`, look), [0, 0, 0]);
                avatarEntities.set(slot, eid);
            }
            const [wx, wz] = avatarPosition(track, now, reduced);
            const y = (avatarLift(track, now, reduced) / LEVEL_HEIGHT) * LEVEL_RISE + avatarHeight / 2;
            transforms.translation.set(eid, wx + 0.5, y, wz + 0.5);
            if (slot === state.ownSlot) transforms.translation.set(focus, wx + 0.5, y, wz + 0.5);
        }
        for (const [slot, eid] of avatarEntities) {
            if (state.avatars.has(slot)) continue;
            world!.destroy(eid);
            avatarEntities.delete(slot);
        }
    }

    function addLights(created: World) {
        Object.assign(created.resource(GlobalAmbientLight), { color: 0xdfe8ff, brightness: 420 });
        const sun = created.create();
        created.add(sun, Transform, { rotation: lookAtRotation(0, 0, 0, -0.6, -1.4, -0.9) });
        created.add(sun, DirectionalLight, {
            color: 0xffe6c4, illuminance: 6500, shadowMapsEnabled: tier.shadows ? 1 : 0, maximumDistance: 60,
        });
    }

    function addCamera(created: World) {
        const [ax, az] = worldTile(state.zone, ...districts[state.zone]!.arrival);
        focus = created.create();
        created.add(focus, Transform, { translation: [ax + 0.5, 0, az + 0.5] });
        camera = created.create();
        created.add(camera, Camera, { clearColor: 0x9cc8e0, fov: tier.fov, near: 0.3, far: 400 });
        created.add(camera, StandardRenderer);
        if (tier.ambientOcclusion) created.add(camera, ScreenSpaceAmbientOcclusion);
        created.add(camera, Transform);
        attachCanvas(created, camera, canvas);
        created.add(camera, Orbit, {
            target: focus, yaw: Math.PI / 4, pitch: 0.78, distance: 30, minDistance: 8, maxDistance: 60,
            minPitch: 0.35, maxPitch: 1.35, smoothness: 0.2,
            // Right drag orbits. Left click walks; arrow keys and WASD move the player, not the camera.
            orbitButton: 2, panButton: 255, flyButton: 255, zoomButton: 255, keyRate: 0,
        });
    }

    const scenePlugin: Plugin = {
        name: "MythmeadowWorld3d",
        dependencies: [OrbitPlugin],
        initialize(created) {
            world = created;
            kit = createSceneKit(created);
            residency = createDistrictResidency(kit);
            addLights(created);
            addCamera(created);
            residency.follow(state.zone);
        },
        systems: [{
            name: "MythmeadowWorld3d/Sync",
            update() {
                residency!.follow(state.zone);
                syncAvatars(performance.now());
            },
        }],
    };

    canvas.addEventListener("contextmenu", (event) => event.preventDefault());
    canvas.addEventListener("click", (event) => {
        if (!world || camera < 0) return;
        const bounds = canvas.getBoundingClientRect();
        const ray = viewportToWorld(world, camera, event.clientX - bounds.left, event.clientY - bounds.top);
        const tile = ray ? pickTile(districtSampler, ray.origin, ray.dir) : undefined;
        const position = tile && districtTile(tile[0], tile[1]);
        if (position) onTileClick(position);
    });

    // The game shows its own entry screens, so Shallot's loading overlay stays hidden.
    const loading = { show() {}, update() {} };
    const app = await runApp({ plugins: [scenePlugin], loading, pixelRatio: tier.pixelRatio });
    return {
        dispose() {
            residency?.dispose();
            app.dispose();
        },
    };
}
