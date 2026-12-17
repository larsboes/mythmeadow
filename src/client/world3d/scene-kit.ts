import {
    eulerToQuat, Materials, Meshes, type MeshHandle, MeshInstance, MeshMaterial, StandardMaterial, Transform,
    type World,
} from "@dylanebert/shallot";
import type { MaterialHandle } from "@dylanebert/shallot/standard/rendering";
import { FlowMaterial } from "./flow-material";
import type { Look } from "./palette";

export type Vec3 = [number, number, number];
/** Typed-array geometry in Shallot's packed vertex layout, as `Meshes.add` takes it. */
export type ShapeData = { readonly vertices: Float32Array; readonly indices: Uint32Array; readonly color?: Float32Array };

/** Shared materials, meshes and entity spawning for one Shallot world. Materials are cached by key. */
export function createSceneKit(world: World) {
    const materials = new Map<string, MaterialHandle>();
    const shapes = new Map<string, MeshHandle>();
    const meshes = world.resource(Meshes);

    const flowing: MaterialHandle[] = [];
    let flowSpeed = 1;

    function material(key: string, look: Look) {
        let handle = materials.get(key);
        if (handle === undefined) {
            const standard = StandardMaterial({ baseColor: look.color, perceptualRoughness: look.roughness });
            handle = look.flows ? world.resource(FlowMaterial).add({ ...standard, flowSpeed, flowShine: 0.45 }) : world.resource(Materials).add(standard);
            if (look.flows) flowing.push(handle);
            materials.set(key, handle);
        }
        return handle;
    }

    /** Run or hold the bands of every flowing material. Call it when reduced motion changes. */
    function flow(running: boolean) {
        if ((flowSpeed === 1) === running) return;
        flowSpeed = running ? 1 : 0;
        for (const handle of flowing) world.resource(FlowMaterial).update(handle, { flowSpeed });
    }

    /** A mesh shared by every instance with this name, built once on first use. */
    function shape(name: string, build: () => ShapeData) {
        let handle = shapes.get(name);
        if (handle === undefined) {
            handle = meshes.add({ name, ...build() });
            shapes.set(name, handle);
        }
        return handle;
    }

    function spawn(mesh: MeshHandle, look: MaterialHandle, translation: Vec3, scale: Vec3 = [1, 1, 1], yaw = 0) {
        const eid = world.create();
        world.add(eid, Transform, { translation, scale, rotation: yaw ? eulerToQuat(0, yaw, 0) : [0, 0, 0, 1] });
        world.add(eid, MeshInstance, { mesh });
        world.add(eid, MeshMaterial, look);
        return eid;
    }

    return { world, meshes, material, flow, shape, spawn };
}

export type SceneKit = ReturnType<typeof createSceneKit>;
