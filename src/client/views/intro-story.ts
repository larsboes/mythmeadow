import { motion } from "../motion";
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
        from: { x: 0.5, y: 0.39, zoom: 1.32 },
        to: { x: 0.5, y: 0.48, zoom: 1.02 },
    },
    {
        title: "The Spring",
        caption: "An old spring threads past the reeds.",
        focus: "spring",
        mood: { sunLift: 0.04, beamAlpha: 0.8, lanternGlow: 0.6, mistAlpha: 0.12, fireflyBoost: 0.7 },
        from: { x: 0.25, y: 0.56, zoom: 2.04 },
        to: { x: 0.30, y: 0.55, zoom: 1.74 },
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
        from: { x: 0.74, y: 0.45, zoom: 1.94 },
        to: { x: 0.50, y: 0.50, zoom: 1.0 },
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

/** Drive camera, actors and captions from one pausable clock. */
export function mountIntroStory(host: HTMLElement, autoplay: boolean, redraw: () => void) {
    let index = 0;
    let cinema = autoplay && !motion.matches && !hasSeenIntro();
    if (cinema) markIntroSeen();
    let paused = false;
    let previous = 0;
    let elapsed = 0;
    let age = 0;
    const caption = el("p", { className: "intro-cinema-caption" });
    const dots = INTRO_SHOTS.map((shot, i) => {
        const dot = btn("", () => select(i), { className: "intro-story-dot", title: shot.title });
        dot.setAttribute("aria-label", `Scene ${i + 1}: ${shot.title}`);
        return dot;
    });
    const pause = btn("Pause", () => { paused = !paused; refresh(); });
    const skip = btn("Skip intro", () => stop(), { className: "intro-cinema-skip" });
    const replay = btn("Replay story", () => {
        cinema = true;
        paused = false;
        select(0);
        dots[0]!.focus();
    }, { className: "intro-cinema-replay" });
    const bar = el("div", { className: "intro-cinema-bar" },
        el("div", { className: "intro-cinema-meta" }, el("div", { className: "intro-story-dots" }, ...dots), caption),
        pause, skip);
    host.querySelector<HTMLElement>(".intro-footer")!.prepend(bar, replay);

    function refresh() {
        previous = 0;
        host.classList.toggle("is-cinema", cinema);
        bar.hidden = !cinema;
        replay.hidden = cinema;
        pause.hidden = motion.matches;
        setText(pause, paused ? "Resume" : "Pause");
        redraw();
    }
    function select(i: number) {
        index = i;
        elapsed = 0;
        setText(caption, INTRO_SHOTS[i]!.caption);
        dots.forEach((dot, n) => setPressed(dot, n === i));
        refresh();
    }
    function stop() {
        const restore = bar.contains(host.ownerDocument.activeElement);
        cinema = false;
        paused = false;
        refresh();
        if (restore) replay.focus();
    }
    motion.addEventListener("change", refresh);
    select(0);
    const running = () => cinema && !paused && !motion.matches;
    return {
        running,
        get age() { return age; },
        frame(now: number) {
            // Opening another tab must not skip the rest of the film.
            const delta = previous && running() ? Math.min(100, Math.max(0, now - previous)) : 0;
            previous = now;
            elapsed += delta;
            age += delta;
            if (cinema && elapsed >= SHOT_DURATION_MS) {
                if (index + 1 === INTRO_SHOTS.length) stop();
                else select(index + 1);
            }
            return { cinema, shot: INTRO_SHOTS[cinema ? index : INTRO_SHOTS.length - 1]!,
                progress: motion.matches || !cinema ? 1 : elapsed / SHOT_DURATION_MS, age };
        },
        destroy() {
            motion.removeEventListener("change", refresh);
            bar.remove();
            replay.remove();
            host.classList.remove("is-cinema");
        },
    };
}
