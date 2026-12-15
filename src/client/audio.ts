import { readStorage, writeStorage } from "./storage/local";

/** Sound starts off. A player who turns it on keeps that choice on this browser. */
const soundStorageKey = "mythmeadow:sound";
let soundEnabled = readStorage(soundStorageKey) === "on";
let retroAudio = false;
let audioCtx: AudioContext | undefined;
let ambienceGain: GainNode | undefined;

export function isSoundEnabled() {
    return soundEnabled;
}

export function setRetroAudio(enabled: boolean) {
    retroAudio = enabled;
}

function updateAmbience() {
    if (!audioCtx || !ambienceGain) return;
    ambienceGain.gain.setTargetAtTime(soundEnabled ? 0.018 : 0, audioCtx.currentTime, 0.2);
}

export function setSoundEnabled(enabled: boolean) {
    soundEnabled = enabled;
    writeStorage(soundStorageKey, enabled ? "on" : "off");
    updateAmbience();
    if (soundEnabled) void playChime("soft");
}

export async function startAmbience() {
    if (!soundEnabled || ambienceGain || typeof AudioContext === "undefined") return;
    try {
        audioCtx ??= new AudioContext();
        if (audioCtx.state === "suspended") await audioCtx.resume();
        const length = audioCtx.sampleRate * 2;
        const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
        const data = buffer.getChannelData(0);
        let last = 0;
        for (let i = 0; i < length; i++) {
            const white = Math.random() * 2 - 1;
            last = (last + 0.02 * white) / 1.02;
            data[i] = last * 3.0;
        }
        const source = audioCtx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const filter = audioCtx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 380;
        ambienceGain = audioCtx.createGain();
        ambienceGain.gain.value = soundEnabled ? 0.018 : 0;
        source.connect(filter).connect(ambienceGain).connect(audioCtx.destination);
        source.start();
    } catch { /* Ambience is optional. */ }
}

export async function playChime(kind: "soft" | "reward" | "buy" | "fanfare") {
    if (!soundEnabled || typeof AudioContext === "undefined") return;
    try {
        audioCtx ??= new AudioContext();
        if (audioCtx.state === "suspended") await audioCtx.resume();
        const notes = kind === "fanfare" ? [523.25, 659.25, 783.99, 1046.5]
            : kind === "buy" ? [659.25, 880]
            : kind === "reward" ? [523.25, 659.25, 783.99]
            : [440, 523.25];
        const now = audioCtx.currentTime;
        notes.forEach((freq, i) => {
            const osc = audioCtx!.createOscillator();
            const gain = audioCtx!.createGain();
            osc.type = retroAudio ? "square" : "triangle";
            osc.frequency.value = freq;
            gain.gain.setValueAtTime(0.001, now + i * 0.065);
            gain.gain.exponentialRampToValueAtTime(retroAudio ? 0.08 : 0.16, now + i * 0.065 + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.065 + 0.28);
            osc.connect(gain).connect(audioCtx!.destination);
            osc.start(now + i * 0.065);
            osc.stop(now + i * 0.065 + 0.30);
        });
    } catch { /* Audio is optional. */ }
}
