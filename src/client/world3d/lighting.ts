import { DirectionalLight, GlobalAmbientLight, lookAtRotation, Transform, type World } from "@dylanebert/shallot";
import type { ValleyTime, ValleyWeather } from "../../domain/valley-events";

type Light = {
    /** Sun color as a hex number, and its illuminance in lux. */
    readonly sun: number;
    readonly lux: number;
    /** Direction the light travels, before normalization. A low sun gives long shadows. */
    readonly toward: readonly [number, number, number];
    readonly ambient: number;
    readonly ambientBrightness: number;
    /** The sky color behind the valley, as a hex number. */
    readonly sky: number;
};

/** Light and sky color for each valley time. */
export const valleyLight: Readonly<Record<ValleyTime, Light>> = {
    // A low, warm afternoon sun with long soft shadows and a cool sky fill, as in a diorama.
    day: { sun: 0xffebcc, lux: 6600, toward: [-1.1, -1.05, -0.7], ambient: 0xb9d8fa, ambientBrightness: 570, sky: 0xdfe9e2 },
    golden: { sun: 0xffc98a, lux: 4800, toward: [-1.2, -0.7, -0.5], ambient: 0xffe2c2, ambientBrightness: 360, sky: 0xf1dcc0 },
    dusk: { sun: 0xd8a6b8, lux: 1800, toward: [-1.3, -0.5, 0.2], ambient: 0x93a0c4, ambientBrightness: 300, sky: 0x8a93a6 },
    starlight: { sun: 0xa9bdf0, lux: 1100, toward: [0.5, -1.2, -0.7], ambient: 0x7f93c8, ambientBrightness: 520, sky: 0x2f3c52 },
};

/** Warm, saturated grade with a little contrast and cool lifted shadows, for the soft diorama look. Identity is all defaults. */
export const dioramaGrade = {
    temperature: 0.02,
    postSaturation: 1.0,
    contrast: [1.08, 1.06, 1.03] as [number, number, number],
    lift: [0.02, 0.02, 0.035] as [number, number, number],
    gain: [1.02, 1.01, 0.99] as [number, number, number],
};

/** A faint wide glow, so sunlit roofs and water bleed a little light into their surroundings. */
export const softGlow = { intensity: 0.1, lowFrequencyBoost: 0.55 };

/** Cloud cover softens direct sun more than the sky fill. Keep the clock's colors and direction. */
export function lightFor(time: ValleyTime, weather: ValleyWeather): Light {
    const light = valleyLight[time];
    return weather === "rain" ? { ...light, lux: light.lux * 0.74, ambientBrightness: light.ambientBrightness * 0.9 } : light;
}

/** Apply the current light to the world and return the matching clear color. */
export function applyValleyLight(world: World, sun: number, light: Light) {
    Object.assign(world.resource(GlobalAmbientLight), { color: light.ambient, brightness: light.ambientBrightness });
    world.storage(Transform).rotation.set(sun, ...lookAtRotation(0, 0, 0, ...light.toward));
    world.storage(DirectionalLight).color.set(sun, light.sun);
    world.storage(DirectionalLight).illuminance.set(sun, light.lux);
    return light.sky;
}
