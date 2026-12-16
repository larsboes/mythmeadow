/** Shallot's fixed simulation rate, used for room-clock durations. */
export const TICKS_PER_SECOND = 60;

export const Market = { Produce: 1, Dye: 2, Trial: 4, Open: 7 } as const;

export const times = ["day", "golden", "dusk", "starlight"] as const;
export type ValleyTime = typeof times[number];
/** HUD names of the four phases, in `times` order. */
export const timeLabels = ["Day", "Golden hour", "Dusk", "Starlight"] as const;
export type ValleyWeather = "clear" | "rain" | "petals";

export function valleyAtmosphere(tick: number): { phase: number; time: ValleyTime; weather: ValleyWeather; label: string } {
    const phase = Math.floor(tick / 3600) % 4;
    const day = Math.floor(tick / 14_400);
    const weather = day % 2 === 1 && phase < 2 ? "rain" : phase === 1 ? "petals" : "clear";
    const time = times[phase]!;
    const label = timeLabels[phase]!;
    return { phase, time, weather, label: `${label} · ${weather === "clear" ? "Clear" : weather === "rain" ? "Rain" : "Petals"}` };
}

/** The four play paths. Each action grants points to one path (see `grantPath` on the server). */
export const PATHS = ["steward", "tactician", "explorer", "patron"] as const;
export type PathKey = typeof PATHS[number];

export type ValleyWorldEvent = {
    readonly path: PathKey;
    readonly title: string;
    /** Amount added to the reward named in `perk`. */
    readonly bonus: number;
    readonly perk: string;
    readonly line: string;
};

/**
 * Points a path needs before its world event starts. Each path counts on its own, so a player
 * can run several events at once and is never locked to the dominant path (issue #1).
 */
export const WORLD_EVENT_THRESHOLD = 20;

/** One world event per play path. Derived from path points, so no save field is needed. */
export const VALLEY_WORLD_EVENTS: Readonly<Record<PathKey, ValleyWorldEvent>> = {
    steward: {
        path: "steward",
        title: "Harvest Lantern Festival",
        bonus: 1,
        perk: "crop per garden harvest",
        line: "Golden lanterns sway above the furrows — Iona says the whole valley smells of fresh wheat.",
    },
    tactician: {
        path: "tactician",
        title: "Sunlit Sparring Circuit",
        bonus: 4,
        perk: "companion XP per training victory",
        line: "Travelers gather around the mossy rings to watch your companion's footwork.",
    },
    explorer: {
        path: "explorer",
        title: "Starfall Dew Tide",
        bonus: 1,
        perk: "wild seed per plant gathered",
        line: "Dew glistens across the outer ridges — rare seeds are shaking loose along every trail.",
    },
    patron: {
        path: "patron",
        title: "Willowbank Grand Fair",
        bonus: 5,
        perk: "bond per villager gift",
        line: "Ellis and Vera have strung ribbons across the square in honor of your patronage.",
    },
};

/** The world events a player's path points have started, in `PATHS` order. */
export function activeWorldEvents(stats: Readonly<Record<PathKey, number>>): ValleyWorldEvent[] {
    return PATHS.filter((path) => stats[path] >= WORLD_EVENT_THRESHOLD).map((path) => VALLEY_WORLD_EVENTS[path]);
}

/** The bonus a path's world event adds, or 0 while the event has not started. */
export function worldEventBonus(stats: Readonly<Record<PathKey, number>>, path: PathKey): number {
    return stats[path] >= WORLD_EVENT_THRESHOLD ? VALLEY_WORLD_EVENTS[path].bonus : 0;
}

export const PATH_NAMES: Readonly<Record<PathKey, string>> = {
    steward: "Steward", tactician: "Tactician", explorer: "Explorer", patron: "Patron",
};

/** Valley rank shown in the HUD: one level per 40 rank XP, starting at 1. */
export const valleyRank = (rankXp: number) => 1 + Math.floor(rankXp / 40);

/** Name of the path with the most points. Ties go to the earlier path; "Balanced" while all are 0. */
export function dominantPathName(stats: Readonly<Record<PathKey, number>>): string {
    let best: PathKey | undefined;
    for (const path of PATHS) if (stats[path] > (best ? stats[best] : 0)) best = path;
    return best ? PATH_NAMES[best] : "Balanced";
}
