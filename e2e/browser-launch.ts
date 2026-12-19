/**
 * How each kind of job starts Chromium. One table, so that a test, a capture and a benchmark
 * agree on which GPU path they draw with.
 */
import type { LaunchOptions } from "@playwright/test";

/**
 * Request WebGPU on the host GPU in the headless shell. On macOS the Metal flags expose a hardware adapter.
 * Elsewhere Chromium needs unsafe WebGPU and Vulkan. The game refuses a software fallback adapter, so a
 * host without a GPU shows the screen for unsupported browsers instead of the world.
 */
const gpuArgs = process.platform === "darwin"
    ? ["--use-angle=metal", "--enable-gpu"]
    : ["--enable-unsafe-webgpu", "--enable-features=Vulkan", "--use-angle=vulkan", "--enable-gpu"];

export const browserLaunch = {
    /** SwiftShader without WebGPU. The same pixels on every host, for byte comparisons and baked sheets. */
    software: {},
    /** The 3D world on the host GPU, for the browser tests and the first-play benchmark. */
    gpu: { args: gpuArgs },
    /** The 3D world, with the flags that Shallot's own browser tests use. Needs the full Chromium channel. */
    world3d: { channel: "chromium", args: ["--enable-unsafe-webgpu", "--enable-features=WebGPUDeveloperFeatures", "--enable-gpu"] },
} as const satisfies Record<string, LaunchOptions>;
