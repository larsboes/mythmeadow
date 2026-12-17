import {
    applyPbrLighting, engineLayout, extendedMaterial, MaterialPlugin, Materials, pbrInputFromStandardMaterial,
} from "@dylanebert/shallot/standard/rendering";
import * as d from "typegpu/data";
import * as std from "typegpu/std";

const FlowParameters = d.struct({ flowSpeed: d.f32, flowShine: d.f32 });

/**
 * Standard shading with pale bands that run down the surface over time, for falling water and its
 * foam. The bands move on the GPU from the engine's frame clock, so a flowing fall costs no CPU work
 * per frame. `flowSpeed` 0 holds them still for reduced motion. `flowShine` sets how far a band
 * whitens the water's own color.
 */
export const FlowMaterial = extendedMaterial(Materials, {
    name: "MythmeadowFlow",
    parameters: FlowParameters,
    defaults: { flowSpeed: 1, flowShine: 0.45 },
    fragment: (ctx, flow) => {
        "use gpu";
        const pbr = pbrInputFromStandardMaterial(ctx);
        const time = engineLayout.$.frame.time * flow.flowSpeed;
        // Narrow columns across the fall, each with its own phase, so the streaks do not move as one sheet.
        const column = std.floor((ctx.world.x + ctx.world.z) * 9);
        const phase = std.fract(std.sin(column * 12.9898) * 43758.547);
        const band = std.fract(ctx.world.y * 1.4 + time * 0.9 + phase);
        const streak = std.smoothstep(0.5, 0.7, band) * (1 - std.smoothstep(0.78, 0.96, band));
        const color = std.mix(pbr.baseColor.xyz, d.vec3f(1), streak * flow.flowShine);
        pbr.baseColor = d.vec4f(color, pbr.baseColor.w);
        return applyPbrLighting(pbr);
    },
});

/** Register `FlowMaterial` with the world. */
export const FlowPlugin = MaterialPlugin(FlowMaterial);
