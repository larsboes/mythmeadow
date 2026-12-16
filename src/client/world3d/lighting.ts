import { DirectionalLight, GlobalAmbientLight, lookAtRotation, Transform, type World } from "@dylanebert/shallot";
import type { ValleyTime } from "../../domain/valley-events";
import { skyPalettes } from "../render/scene/backdrop";

type Light = {
    /** Sun color as a hex number, and its illuminance in lux. */
    readonly sun: number;
    readonly lux: number;
    /** Direction the light travels, before normalization. A low sun gives long shadows. */
    readonly toward: readonly [number, number, number];
    readonly ambient: number;
    readonly ambientBrightness: number;
};

/** Light for each valley time. The clear color is the lower sky of the 2D backdrop at the same time. */
export const valleyLight: Readonly<Record<ValleyTime, Light>> = {
    day: { sun: 0xffe9c8, lux: 6200, toward: [-0.7, -1.25, -0.9], ambient: 0xcfdcff, ambientBrightness: 330 },
    golden: { sun: 0xffc98a, lux: 4800, toward: [-1.2, -0.7, -0.5], ambient: 0xffe2c2, ambientBrightness: 360 },
    dusk: { sun: 0xd8a6b8, lux: 1800, toward: [-1.3, -0.5, 0.2], ambient: 0x93a0c4, ambientBrightness: 300 },
    starlight: { sun: 0x9fb4e8, lux: 700, toward: [0.5, -1.2, -0.7], ambient: 0x5a6a99, ambientBrightness: 220 },
};

/** Warm, saturated grade with a little contrast and cool lifted shadows, for the soft diorama look. Identity is all defaults. */
export const dioramaGrade = {
    temperature: 0.01,
    postSaturation: 1.07,
    contrast: [1.08, 1.06, 1.03] as [number, number, number],
    lift: [0.012, 0.012, 0.022] as [number, number, number],
    gain: [1.02, 1.01, 0.99] as [number, number, number],
};

const hex = (color: string) => Number.parseInt(color.slice(1), 16);

/** Point `sun` and the ambient light at the look for `time`. Returns the matching clear color. */
export function applyValleyLight(world: World, sun: number, time: ValleyTime) {
    const light = valleyLight[time];
    Object.assign(world.resource(GlobalAmbientLight), { color: light.ambient, brightness: light.ambientBrightness });
    world.storage(Transform).rotation.set(sun, ...lookAtRotation(0, 0, 0, ...light.toward));
    world.storage(DirectionalLight).color.set(sun, light.sun);
    world.storage(DirectionalLight).illuminance.set(sun, light.lux);
    return hex(skyPalettes[time].skyLow);
}
