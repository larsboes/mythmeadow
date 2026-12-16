import { availableParallelism, loadavg } from "node:os";

/** One budget for local checks. Never create more workers than the host has cores. */
export function testResources(profile = process.env.MYTHMEADOW_TEST_PROFILE ?? "auto",
    cores = availableParallelism(), load = loadavg()[0]!, mac = process.platform === "darwin") {
    if (profile === "unrestricted") return { profile, units: cores, browsers: Math.min(3, cores) };
    if (profile !== "auto" && profile !== "quiet") throw new Error("MYTHMEADOW_TEST_PROFILE must be auto, quiet or unrestricted.");
    // Load averages lag behind completed jobs. Back off under pressure without serializing an idle host.
    const share = load >= cores * .75 ? 4 : 2;
    const limit = profile === "quiet" ? 2 : mac ? 4 : 6;
    const units = Math.max(1, Math.min(limit, Math.floor(cores / share)));
    return { profile, units, browsers: !mac && units >= 4 ? 2 : 1 };
}

/** Limit native build and lint pools as well as the test runner. Honor smaller explicit limits. */
export function testEnv({ units, profile } = testResources()) {
    const env = { ...process.env };
    if (profile !== "unrestricted") {
        for (const key of ["RAYON_NUM_THREADS", "GOMAXPROCS"]) {
            const value = Number(env[key]);
            if (!Number.isInteger(value) || value <= 0 || value > units) env[key] = String(units);
        }
    }
    return env;
}

/** Bun reports CPU time in microseconds. Peak RSS is not the sum of simultaneous workers. */
export function usageLabel(usage: Bun.ResourceUsage | undefined) {
    if (!usage) return "";
    return ` · ${(Number(usage.cpuTime.total) / 1e6).toFixed(2)} CPU s · ${Math.round(usage.maxRSS / 1024 ** 2)} MiB peak RSS`;
}
