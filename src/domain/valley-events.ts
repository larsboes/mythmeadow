export const Market = { Produce: 1, Dye: 2, Trial: 4, Open: 7 } as const;

export const times = ["day", "golden", "dusk", "starlight"] as const;
export type ValleyTime = typeof times[number];
export type ValleyWeather = "clear" | "rain" | "petals";

export function valleyAtmosphere(tick: number): { phase: number; time: ValleyTime; weather: ValleyWeather; label: string } {
    const phase = Math.floor(tick / 3600) % 4;
    const day = Math.floor(tick / 14_400);
    const weather = day % 2 === 1 && phase < 2 ? "rain" : phase === 1 ? "petals" : "clear";
    const time = times[phase]!;
    const label = ["Day", "Golden hour", "Dusk", "Starlight"][phase]!;
    return { phase, time, weather, label: `${label} · ${weather === "clear" ? "Clear" : weather === "rain" ? "Rain" : "Petals"}` };
}
