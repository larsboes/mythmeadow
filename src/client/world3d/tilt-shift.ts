import { Camera, component, CorePipelinePlugin, type EffectPass, EffectPasses, f32, type Plugin, TonemappingSystem, type World } from "@dylanebert/shallot";

/**
 * Miniature-lens blur for a camera. What stands at `focus` world units from the camera stays sharp; the
 * picture softens with distance in front of it and behind it. Add Shallot's `DepthPrepass` to the camera,
 * so the pass can read the scene depth. Without that depth, the pass blurs by screen height instead: the
 * middle rows stay sharp and the top and bottom edge soften.
 */
export const TiltShift = component(
    "TiltShift",
    { radius: f32, band: f32, falloff: f32, focus: f32 },
    // radius: blur radius at full blur, as a fraction of the view height. band: the sharp range and
    // falloff: the ramp after it, both as a share of the focus distance.
    { defaults: () => ({ radius: 0.004, band: 0.14, falloff: 0.32, focus: 16 }) },
);

/** Sample count of the blur disc. The taps follow a golden-angle spiral, so the disc has no visible rings. */
const TAPS = 20;

// Only the radius changes per pixel. Build the spiral once, in the original sample order.
const discSamples = Array.from({ length: TAPS }, (_, i) => {
    const turn = (i + 1) * 2.39996323, ring = Math.sqrt((i + 1) / TAPS);
    const offset = `vec2f(${Math.cos(turn) * ring}, ${Math.sin(turn) * ring})`;
    return `sum += textureSampleLevel(image, linear, uv + ${offset} * reach, 0.0);`;
}).join("\n    ");

/** Where the pass reads how far a pixel is from the focus. */
type Source = "height" | "depth" | "multisampled";

/**
 * Shallot draws depth as Bevy does: reversed and without a far plane, so a depth sample is the near
 * distance over the view distance, and the sky is 0.
 */
const fromDepth = "abs(settings.near / max(textureLoad(scene, vec2i(at.xy), 0), 1e-6) - settings.focus) / settings.focus";
const away: Readonly<Record<Source, string>> = { height: "abs(uv.y - 0.5)", depth: fromDepth, multisampled: fromDepth };
const depthBinding: Readonly<Record<Source, string>> = {
    height: "",
    depth: "@group(0) @binding(3) var scene: texture_depth_2d;",
    multisampled: "@group(0) @binding(3) var scene: texture_depth_multisampled_2d;",
};

const shader = (source: Source) => /* wgsl */ `
struct Settings { texel: vec2f, radius: f32, band: f32, falloff: f32, near: f32, focus: f32 }
@group(0) @binding(0) var image: texture_2d<f32>;
@group(0) @binding(1) var linear: sampler;
@group(0) @binding(2) var<uniform> settings: Settings;
${depthBinding[source]}

@vertex fn vertex(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
    let corner = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
    return vec4f(corner * 2.0 - 1.0, 0.0, 1.0);
}

@fragment fn fragment(@builtin(position) at: vec4f) -> @location(0) vec4f {
    let uv = at.xy * settings.texel;
    let sharp = textureSampleLevel(image, linear, uv, 0.0);
    let amount = smoothstep(settings.band, settings.band + settings.falloff, ${away[source]});
    // The radius is a fraction of the view height; texel.y is one pixel of it.
    let reach = amount * settings.radius * vec2f(settings.texel.x / settings.texel.y, 1.0);
    if (amount <= 0.0) { return sharp; }
    var sum = sharp;
    ${discSamples}
    return sum / ${TAPS + 1}.0;
}`;

/** Without depth, the sharp band and its ramp are shares of the view height. */
const HEIGHT_BAND = 0.25, HEIGHT_FALLOFF = 0.34;

type CameraState = { readonly buffer: GPUBuffer; readonly effect: EffectPass };
type Bound = { readonly depth: GPUTextureView | null; readonly group: GPUBindGroup };

const stateKey = {
    create: () => ({
        pipelines: new Map<Source, GPURenderPipeline>(),
        sampler: undefined as GPUSampler | undefined,
        cameras: new Map<number, CameraState>(),
    }),
};

function createEffect(world: World, eid: number, buffer: GPUBuffer): EffectPass {
    const state = world.resource(stateKey), settings = world.storage(TiltShift), cameras = world.storage(Camera);
    const groups = new Map<Source, WeakMap<GPUTextureView, Bound>>();
    const bytes = new Float32Array(8);
    return (drawn, _eid, view, input, output) => {
        // An antialiased camera stores its depth with several samples per pixel.
        const source: Source = !view.depth ? "height" : cameras.antialias.get(eid) !== 0 ? "multisampled" : "depth";
        const pipeline = state.pipelines.get(source)!;
        const byHeight = source === "height";
        bytes.set([
            1 / view.width, 1 / view.height, settings.radius.get(eid),
            byHeight ? HEIGHT_BAND : settings.band.get(eid), byHeight ? HEIGHT_FALLOFF : settings.falloff.get(eid),
            cameras.near.get(eid), settings.focus.get(eid),
        ]);
        drawn.gpu.device.queue.writeBuffer(buffer, 0, bytes);
        const cache = groups.get(source) ?? new WeakMap<GPUTextureView, Bound>();
        groups.set(source, cache);
        let bound = cache.get(input);
        if (!bound || bound.depth !== view.depth) {
            const entries: GPUBindGroupEntry[] = [{ binding: 0, resource: input }, { binding: 1, resource: state.sampler! }, { binding: 2, resource: { buffer } }];
            if (view.depth) entries.push({ binding: 3, resource: view.depth });
            bound = { depth: view.depth, group: drawn.gpu.device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries }) };
            cache.set(input, bound);
        }
        const pass = drawn.frameEncoder()!.beginRenderPass({
            label: "tilt-shift", colorAttachments: [{ view: output, loadOp: "clear", storeOp: "store" }],
        });
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, bound.group);
        pass.draw(3);
        pass.end();
    };
}

/** Draws `TiltShift` cameras through one blur pass on linear color, before tone mapping. */
export const TiltShiftPlugin: Plugin = {
    name: "MythmeadowTiltShift",
    gpu: {},
    dependencies: [CorePipelinePlugin],
    components: [TiltShift],
    systems: [{
        name: "MythmeadowTiltShift/Register",
        group: "draw",
        before: [TonemappingSystem],
        update(world) {
            const state = world.resource(stateKey);
            if (!state.pipelines.size) return;
            const effects = world.resource(EffectPasses);
            for (const eid of world.query([Camera, TiltShift])) {
                let camera = state.cameras.get(eid);
                if (!camera) {
                    const buffer = world.gpu.device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
                    camera = { buffer, effect: createEffect(world, eid, buffer) };
                    state.cameras.set(eid, camera);
                }
                const stack = effects.get(eid) ?? { before: [], after: [] };
                effects.set(eid, stack);
                if (!stack.before.includes(camera.effect)) stack.before.push(camera.effect);
            }
        },
    }],
    async warm(world) {
        const state = world.resource(stateKey), device = world.gpu.device;
        state.sampler = device.createSampler({ minFilter: "linear", magFilter: "linear" });
        for (const source of ["height", "depth", "multisampled"] as const) {
            const module = device.createShaderModule({ label: `tilt-shift ${source}`, code: shader(source) });
            state.pipelines.set(source, await device.createRenderPipelineAsync({
                label: `tilt-shift ${source}`, layout: "auto",
                vertex: { module, entryPoint: "vertex" },
                fragment: { module, entryPoint: "fragment", targets: [{ format: "rgba16float" }] },
            }));
        }
    },
    dispose(world) {
        const state = world.resource(stateKey);
        for (const camera of state.cameras.values()) camera.buffer.destroy();
        state.cameras.clear();
        state.pipelines.clear();
    },
};
