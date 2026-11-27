import { groundHeight, projectWorld } from "./projection";

export type PopupTone = "wood" | "seed" | "charm" | "gold" | "forage";

export type FloatingPopup = {
    text: string;
    tone: PopupTone;
    x: number;
    z: number;
    zone: number;
    localX: number;
    localZ: number;
    startedAt: number;
    stack: number;
};

const POPUP_DURATION_MS = 1450;

const TONE_STYLES: Record<PopupTone, { bg: string; border: string; fg: string }> = {
    wood: { bg: "rgba(56, 38, 24, 0.9)", border: "#c89660", fg: "#fff0d6" },
    seed: { bg: "rgba(35, 62, 39, 0.9)", border: "#93c979", fg: "#eefce3" },
    charm: { bg: "rgba(34, 59, 64, 0.92)", border: "#7ec8bc", fg: "#e9fffb" },
    gold: { bg: "rgba(74, 52, 18, 0.92)", border: "#f2ca63", fg: "#fff7d1" },
    forage: { bg: "rgba(53, 44, 66, 0.9)", border: "#c4a3e0", fg: "#f7efff" },
};

/** Queue a world-space loot toast above a player tile, staggering simultaneous drops. */
export function addLootPopup(
    popups: FloatingPopup[],
    text: string,
    tone: PopupTone,
    x: number,
    z: number,
    zone: number,
    localX: number,
    localZ: number,
    now: number,
) {
    const recent = popups.filter((p) => now - p.startedAt < 450).length;
    popups.push({ text, tone, x, z, zone, localX, localZ, startedAt: now, stack: recent });
    if (popups.length > 8) popups.splice(0, popups.length - 8);
}

/** Paint active world-space popups in Storybook projection; returns true while any remain active. */
export function paintFloatingPopups(
    ctx: CanvasRenderingContext2D,
    popups: FloatingPopup[],
    now: number,
    reducedMotion: boolean,
): boolean {
    if (!popups.length) return false;
    let write = 0;
    for (let i = 0; i < popups.length; i++) {
        const p = popups[i]!;
        const age = now - p.startedAt;
        if (age >= POPUP_DURATION_MS) continue;
        popups[write++] = p;
        const t = Math.max(0, Math.min(1, age / POPUP_DURATION_MS));
        const alpha = t < 0.14 ? t / 0.14 : t > 0.72 ? (1 - t) / 0.28 : 1;
        const rise = reducedMotion ? 0 : t * 28;
        const lift = groundHeight(p.zone, p.localX, p.localZ) + 56 + p.stack * 18 + rise;
        const [px, py] = projectWorld(p.x + 0.5, p.z + 0.5, lift);
        const style = TONE_STYLES[p.tone];
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.font = "600 11px system-ui, sans-serif";
        const padX = 8;
        const width = Math.ceil(ctx.measureText(p.text).width) + padX * 2;
        const height = 20;
        ctx.fillStyle = style.bg;
        ctx.strokeStyle = style.border;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.roundRect(px - width / 2, py - height / 2, width, height, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = style.fg;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(p.text, px, py + 0.5);
        ctx.restore();
    }
    popups.length = write;
    return write > 0;
}
