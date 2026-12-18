import { DiagnosticsStore, type Plugin, ProfilePlugin } from "@dylanebert/shallot";
import { sessionProfile, world3dProfile } from "../scene-performance";

/** Load the GPU recorder only for a profiling URL. The shot tool reads this canvas, not a global. */
export function profileCanvas(canvas: HTMLCanvasElement): Plugin {
    return {
        name: "MythmeadowProfile",
        dependencies: [ProfilePlugin],
        initialize(world) {
            Object.assign(canvas, { diagnostics: world.resource(DiagnosticsStore), sessionProfile, world3dProfile });
        },
    };
}
