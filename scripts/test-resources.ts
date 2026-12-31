import { availableParallelism, loadavg } from "node:os";

/** True when a Mac draws from its battery. Other hosts and a failed query count as mains power. */
function onBattery(mac = process.platform === "darwin") {
    if (!mac) return false;
    const result = Bun.spawnSync(["/usr/bin/pmset", "-g", "batt"]);
    return result.success && result.stdout.toString().includes("'Battery Power'");
}

/** One budget for local checks. Never create more workers than the host has cores. */
export function testResources(requested = process.env.MYTHMEADOW_TEST_PROFILE ?? "auto",
    cores = availableParallelism(), load = loadavg()[0]!, mac = process.platform === "darwin", battery = onBattery(mac)) {
    if (requested === "unrestricted") return { profile: requested, units: cores, browsers: Math.min(3, cores) };
    if (requested !== "auto" && requested !== "quiet") throw new Error("MYTHMEADOW_TEST_PROFILE must be auto, quiet or unrestricted.");
    // On battery, `auto` runs as `quiet`: parallel browsers and Blender heat a laptop and drain it.
    const profile = battery ? "quiet" : requested;
    // Load averages lag behind completed jobs. Back off under pressure without serializing an idle host.
    const share = load >= cores * .75 ? 4 : 2;
    const limit = profile === "quiet" ? 2 : mac ? 4 : 6;
    // Round up: a CPU quota can leave an odd count, such as 7 of 12 threads in the homelab sandbox.
    const units = Math.max(1, Math.min(limit, Math.ceil(cores / share)));
    // Two browser workers once four units are free. The Mac draws the functional tests on the GPU, so a second
    // worker costs about one core (docs/project/design/check-cost.md). `quiet` and a loaded host keep one.
    return { profile, units, browsers: units >= 4 ? 2 : 1 };
}

/** Cap an explicit `--jobs` for browsers or Blender to the host budget. Leave invalid values to the caller's check. */
export function jobBudget(requested: number, resources = testResources()) {
    if (resources.profile === "unrestricted" || !Number.isInteger(requested) || requested <= resources.browsers) return requested;
    console.info(`Capped --jobs ${requested} to ${resources.browsers} for the ${resources.profile} profile. ` +
        "MYTHMEADOW_TEST_PROFILE=unrestricted keeps the request.");
    return resources.browsers;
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

/** Bun reports CPU time in microseconds, for the stage and the children it waited for. */
export const cpuSeconds = (usage: Bun.ResourceUsage | undefined) => usage && Number(usage.cpuTime.total) / 1e6;

/** Peak RSS is not the sum of simultaneous workers. */
export function usageLabel(usage: Bun.ResourceUsage | undefined) {
    if (!usage) return "";
    return ` · ${cpuSeconds(usage)!.toFixed(2)} CPU s · ${Math.round(usage.maxRSS / 1024 ** 2)} MiB peak RSS`;
}

/** Run one stage with inherited output. Report its exit status, elapsed time and resource use. */
export async function runStage(command: readonly string[], env: Record<string, string | undefined>, cwd?: string) {
    const start = performance.now();
    const child = Bun.spawn([...command], { env, cwd, stdout: "inherit", stderr: "inherit" });
    const status = await child.exited;
    return { status, ms: performance.now() - start, usage: child.resourceUsage() };
}
