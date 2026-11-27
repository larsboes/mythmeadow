import { hasSeenIntro, markIntroSeen } from "../storage/profile";
import { btn, el, setPressed, setText } from "../ui/dom";

export interface IntroMood {
    sunLift: number;
    beamAlpha: number;
    lanternGlow: number;
    mistAlpha: number;
    fireflyBoost: number;
}

export interface CameraKeyframe {
    x: number;
    y: number;
    zoom: number;
}

export type StoryFocus = "sky" | "spring" | "tracks" | "cottage";

export interface IntroShot {
    title: string;
    caption: string;
    focus: StoryFocus;
    mood: IntroMood;
    from: CameraKeyframe;
    to: CameraKeyframe;
}

const SHOT_DURATION_MS = 4200;

export const INTRO_SHOTS: readonly IntroShot[] = [
    {
        title: "Dawn",
        caption: "Beyond the mist, a quiet valley wakes.",
        focus: "sky",
        mood: { sunLift: 0.08, beamAlpha: 0.55, lanternGlow: 0.5, mistAlpha: 0.24, fireflyBoost: 0.55 },
        from: { x: 0.5, y: 0.26, zoom: 1.12 },
        to: { x: 0.5, y: 0.48, zoom: 1.02 },
    },
    {
        title: "The Spring",
        caption: "An old spring threads past the reeds.",
        focus: "spring",
        mood: { sunLift: 0.04, beamAlpha: 0.8, lanternGlow: 0.6, mistAlpha: 0.12, fireflyBoost: 0.7 },
        from: { x: 0.25, y: 0.56, zoom: 1.68 },
        to: { x: 0.30, y: 0.55, zoom: 1.56 },
    },
    {
        title: "Small Neighbors",
        caption: "Wild creatures follow a warm harvest.",
        focus: "tracks",
        mood: { sunLift: 0.01, beamAlpha: 1.0, lanternGlow: 1.2, mistAlpha: 0.06, fireflyBoost: 1.2 },
        from: { x: 0.49, y: 0.54, zoom: 1.55 },
        to: { x: 0.58, y: 0.51, zoom: 1.45 },
    },
    {
        title: "Home",
        caption: "Iona is waiting by the cottage door.",
        focus: "cottage",
        mood: { sunLift: -0.02, beamAlpha: 1.15, lanternGlow: 1.05, mistAlpha: 0.04, fireflyBoost: 1.0 },
        from: { x: 0.75, y: 0.45, zoom: 1.52 },
        to: { x: 0.52, y: 0.50, zoom: 1.0 },
    },
] as const;

export function lerpMood(current: IntroMood, target: IntroMood, alpha: number): IntroMood {
    const mix = (a: number, b: number) => a + (b - a) * alpha;
    return {
        sunLift: mix(current.sunLift, target.sunLift),
        beamAlpha: mix(current.beamAlpha, target.beamAlpha),
        lanternGlow: mix(current.lanternGlow, target.lanternGlow),
        mistAlpha: mix(current.mistAlpha, target.mistAlpha),
        fireflyBoost: mix(current.fireflyBoost, target.fireflyBoost),
    };
}

export function mountIntroStory(host: HTMLElement, reducedMotion: boolean) {
    host.querySelector(".intro-cinema-bar")?.remove();

    let index = 0;
    // First opening only; returning players get the still card and a Replay button.
    let cinemaMode = !reducedMotion && !hasSeenIntro();
    if (cinemaMode) markIntroSeen();
    let shotStartedAt = performance.now();

    host.classList.toggle("is-cinema", cinemaMode);

    const captionEl = el("p", { className: "intro-cinema-caption" });
    const dots = INTRO_SHOTS.map((shot, i) => {
        const dot = btn("", () => select(i, true), { className: "intro-story-dot", title: shot.title });
        dot.setAttribute("aria-label", `Scene ${i + 1}: ${shot.title}`);
        return dot;
    });

    const skipBtn = btn("Skip intro", () => exitCinema(), { className: "intro-cinema-skip" });
    const replayBtn = btn("Replay story", () => startCinema(), { className: "intro-cinema-replay" });
    replayBtn.hidden = cinemaMode;

    const bar = el("div", { className: "intro-cinema-bar" },
        el("div", { className: "intro-cinema-meta" },
            el("div", { className: "intro-story-dots" }, ...dots),
            captionEl,
        ),
        el("div", { className: "intro-cinema-actions" }, skipBtn),
    );
    bar.hidden = !cinemaMode;
    host.append(bar);

    const footer = host.querySelector<HTMLElement>(".intro-footer");
    footer?.prepend(replayBtn);

    function select(nextIndex: number, resetTimer = true) {
        index = nextIndex;
        if (resetTimer) shotStartedAt = performance.now();
        const shot = INTRO_SHOTS[index]!;
        setText(captionEl, shot.caption);
        dots.forEach((dot, i) => setPressed(dot, i === index));
    }

    function exitCinema() {
        cinemaMode = false;
        host.classList.remove("is-cinema");
        bar.hidden = true;
        replayBtn.hidden = false;
    }

    function startCinema() {
        cinemaMode = true;
        host.classList.add("is-cinema");
        bar.hidden = false;
        replayBtn.hidden = true;
        select(0, true);
    }

    select(0, true);

    const timer = window.setInterval(() => {
        if (!cinemaMode || reducedMotion || host.closest("[hidden]")) return;
        if (index + 1 >= INTRO_SHOTS.length) {
            exitCinema();
        } else {
            select(index + 1, true);
        }
    }, SHOT_DURATION_MS);

    return {
        isCinema: () => cinemaMode,
        currentShot: () => INTRO_SHOTS[index]!,
        shotProgress: (now: number) => reducedMotion ? 1 : Math.min(1, (now - shotStartedAt) / SHOT_DURATION_MS),
        destroy: () => {
            window.clearInterval(timer);
            bar.remove();
            replayBtn.remove();
            host.classList.remove("is-cinema");
        },
    };
}
