import * as frames from "@typegpu/kit/frames";
import * as passes from "@typegpu/kit/passes";
import tgpu from "typegpu";

export async function createFireflyPass(canvas: HTMLCanvasElement, count: number) {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter || adapter.info.isFallbackAdapter) throw new Error("No hardware WebGPU adapter.");
    const device = await adapter.requestDevice();
    const root = tgpu.initFromDevice({ device });
    try {
        const context = canvas.getContext("webgpu");
        if (!context) throw new Error("WebGPU could not configure the effect canvas.");
        const format = navigator.gpu.getPreferredCanvasFormat();
        context.configure({ device, format, alphaMode: "premultiplied" });
        const shader = device.createShaderModule({ code: `
            struct Vertex {
                @builtin(position) position: vec4f,
                @location(0) offset: vec2f,
                @location(1) radius: f32,
            }

            @vertex fn vertex(@builtin(vertex_index) corner: u32, @location(0) particle: vec4f) -> Vertex {
                let offset = vec2f(f32(corner & 1u), f32(corner >> 1u)) * 16.0 - 8.0;
                let pixel = particle.xy + offset;
                let clip = pixel / vec2f(${canvas.width}.0, ${canvas.height}.0) * vec2f(2, -2) + vec2f(-1, 1);
                return Vertex(vec4f(clip, 0.0, 1.0), offset, particle.z);
            }

            @fragment fn fragment(input: Vertex) -> @location(0) vec4f {
                let distance = length(input.offset);
                let halo = (1.0 - smoothstep(input.radius - 0.5, input.radius + 0.5, distance)) * (56.0 / 255.0);
                let core = (1.0 - smoothstep(1.9, 2.9, distance)) * (238.0 / 255.0);
                let outer = vec3f(1.0, 232.0 / 255.0, 138.0 / 255.0) * halo;
                let inner = vec3f(1.0, 246.0 / 255.0, 190.0 / 255.0) * core;
                return vec4f(inner + outer * (1.0 - core), core + halo * (1.0 - core));
            }
        ` });
        const pipeline = await device.createRenderPipelineAsync({
            layout: "auto",
            vertex: {
                module: shader,
                buffers: [{ arrayStride: 16, stepMode: "instance", attributes: [{ shaderLocation: 0, offset: 0, format: "float32x4" }] }],
            },
            fragment: { module: shader, targets: [{ format }] },
            primitive: { topology: "triangle-strip" },
        });
        const buffer = device.createBuffer({ size: count * 16, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
        const pass = passes.create(root, {
            format, width: canvas.width, height: canvas.height,
            view: () => context.getCurrentTexture().createView(),
        }, { label: "Storybook fireflies" });
        const loop = frames.create(root, (frame) => {
            const encoder = root.unwrap(pass.begin(frame));
            encoder.setPipeline(pipeline);
            encoder.setVertexBuffer(0, buffer);
            encoder.draw(4, count);
            encoder.end();
        });
        return {
            lost: device.lost,
            draw(now: number, particles: Float32Array<ArrayBuffer>) {
                device.queue.writeBuffer(buffer, 0, particles);
                loop.run(now / 1000);
            },
            dispose() {
                loop.destroy();
                pass.destroy();
                buffer.destroy();
                context.unconfigure();
                root.destroy();
                device.destroy();
            },
        };
    } catch (error) {
        root.destroy();
        device.destroy();
        throw error;
    }
}
