/**
 * How each kind of job starts Chromium. One table, so that a test, a capture and a benchmark
 * agree on which GPU path they draw with.
 */
import type { LaunchOptions } from "@playwright/test";

const mac = process.platform === "darwin";
/** Draw WebGL with the Mac GPU. Without these flags headless Chromium rasterizes in software on every core. */
const metal = ["--use-angle=metal", "--enable-gpu"];

export const browserLaunch = {
    /** SwiftShader. The same pixels on every host, for byte comparisons and baked sheets. */
    software: {},
    /**
     * Storybook on the GPU. The Metal flags alone also expose a hardware WebGPU adapter, and the game
     * then starts in 3D. Turning the WebGPU service off keeps the fallback view, as under software.
     * Other platforms have no GPU path here and stay on software.
     */
    storybook: mac ? { args: [...metal, "--disable-features=WebGPUService"] } : {},
    /** The 3D world, with the flags that Shallot's own browser tests use. Needs the full Chromium channel. */
    world3d: { channel: "chromium", args: ["--enable-unsafe-webgpu", "--enable-features=WebGPUDeveloperFeatures", "--enable-gpu"] },
} as const satisfies Record<string, LaunchOptions>;

export type BrowserGpu = keyof typeof browserLaunch;

/** The functional tests draw Storybook on the GPU. Set `E2E_GPU=software` to compare with the software rasterizer. */
export function functionalLaunch(setting = process.env.E2E_GPU): LaunchOptions {
    if (setting === undefined || setting === "hardware") return browserLaunch.storybook;
    if (setting === "software") return browserLaunch.software;
    throw new Error("E2E_GPU must be hardware or software.");
}
