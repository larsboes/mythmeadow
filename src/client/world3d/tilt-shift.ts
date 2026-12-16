import { Camera, component, CorePipelinePlugin, type EffectPass, EffectPasses, f32, type Plugin, TonemappingSystem, type World } from "@dylanebert/shallot";

/**
 * Miniature-lens blur for a camera. The middle of the picture, where the orbit camera holds the player,
 * stays sharp; the picture softens toward its top and bottom edge. All sizes are fractions of the view
 * height, so the look is the same at every resolution.
 */
export const TiltShift = component(
    "TiltShift",
    { radius: f32, band: f32, falloff: f32 },
    // radius: blur radius at the edge. band: half height of the sharp middle. falloff: height of the ramp.
    { defaults: () => ({ radius: 0.009, band: 0.25, falloff: 0.34 }) },
);

/** Sample count of the blur disc. The taps follow a golden-angle spiral, so the disc has no visible rings. */
const TAPS = 20;

const shader = /* wgsl */ `
struct Settings { texel: vec2f, radius: f32, band: f32, falloff: f32 }
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var linear: sampler;
@group(0) @binding(2) var<uniform> settings: Settings;

@vertex fn vertex(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
    let corner = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
    return vec4f(corner * 2.0 - 1.0, 0.0, 1.0);
}

@fragment fn fragment(@builtin(position) at: vec4f) -> @location(0) vec4f {
    let uv = at.xy * settings.texel;
    let sharp = textureSampleLevel(source, linear, uv, 0.0);
    let amount = smoothstep(settings.band, settings.band + settings.falloff, abs(uv.y - 0.5));
    // The radius is a fraction of the view height; texel.y is one pixel of it.
    let reach = amount * settings.radius * vec2f(settings.texel.x / settings.texel.y, 1.0);
    if (amount <= 0.0) { return sharp; }
    var sum = sharp;
    for (var tap = 1; tap <= ${TAPS}; tap++) {
        let turn = f32(tap) * 2.39996323;
        let ring = sqrt(f32(tap) / ${TAPS}.0);
        sum += textureSampleLevel(source, linear, uv + vec2f(cos(turn), sin(turn)) * ring * reach, 0.0);
    }
    return sum / ${TAPS + 1}.0;
}`;

type CameraState = { readonly buffer: GPUBuffer; readonly effect: EffectPass };

const stateKey = {
    create: () => ({
        pipeline: undefined as GPURenderPipeline | undefined,
        sampler: undefined as GPUSampler | undefined,
        cameras: new Map<number, CameraState>(),
    }),
};

function createEffect(world: World, eid: number, buffer: GPUBuffer): EffectPass {
    const state = world.resource(stateKey), settings = world.storage(TiltShift);
    const groups = new WeakMap<GPUTextureView, GPUBindGroup>();
    const bytes = new Float32Array(8);
    return (drawn, _eid, view, input, output) => {
        bytes.set([1 / view.width, 1 / view.height, settings.radius.get(eid), settings.band.get(eid), settings.falloff.get(eid)]);
        drawn.gpu.device.queue.writeBuffer(buffer, 0, bytes);
        let group = groups.get(input);
        if (!group) {
            group = drawn.gpu.device.createBindGroup({
                layout: state.pipeline!.getBindGroupLayout(0),
                entries: [{ binding: 0, resource: input }, { binding: 1, resource: state.sampler! }, { binding: 2, resource: { buffer } }],
            });
            groups.set(input, group);
        }
        const pass = drawn.frameEncoder()!.beginRenderPass({
            label: "tilt-shift", colorAttachments: [{ view: output, loadOp: "clear", storeOp: "store" }],
        });
        pass.setPipeline(state.pipeline!);
        pass.setBindGroup(0, group);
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
            if (!state.pipeline) return;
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
        const module = device.createShaderModule({ label: "tilt-shift", code: shader });
        state.sampler = device.createSampler({ minFilter: "linear", magFilter: "linear" });
        state.pipeline = await device.createRenderPipelineAsync({
            label: "tilt-shift", layout: "auto",
            vertex: { module, entryPoint: "vertex" },
            fragment: { module, entryPoint: "fragment", targets: [{ format: "rgba16float" }] },
        });
    },
    dispose(world) {
        const state = world.resource(stateKey);
        for (const camera of state.cameras.values()) camera.buffer.destroy();
        state.cameras.clear();
        state.pipeline = undefined;
    },
};
