/** Build only player-facing material. Nothing under docs/project or in the game bundle goes to Pages. */
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { browserLaunch } from "../e2e/browser-launch";
import { characters } from "../src/domain/characters";
import { legendaryVenues } from "../src/domain/legendary";
import { species } from "../src/domain/species";
import { districts } from "../src/domain/valley-map";
import { paintCreature } from "../src/client/render/creature-view";
import { createTestRasterContext } from "../src/tests/render/raster-fixture";
import { startJob } from "./test-job";
import { runStage, testEnv } from "./test-resources";

const output = "site/src/lib/generated";

/** Keep the opening spoiler-free. Fail if the guide stops providing these two steps. */
export function opening(guide: string) {
    const chapter = guide.split(/^## The Waking Valley\s*$/m)[1]?.split(/^## /m)[0] ?? "";
    const steps = [...chapter.matchAll(/^([12])\. (.+)$/gm)];
    if (steps.length !== 2 || steps[0]![1] !== "1" || steps[1]![1] !== "2") throw new Error("Check the first two Waking Valley steps.");
    return steps.map(step => step[2]!);
}

/** Show only published versions, and only the opening items under Added. Render as text. */
export function journal(changelog: string) {
    const entries = changelog.split(/^## /m).flatMap(section => {
        const heading = /^\[(\d+\.\d+\.\d+)\] - (\d{4}-\d{2}-\d{2})\s*$/m.exec(section.split("\n", 1)[0]!);
        if (!heading) return [];
        const added = section.split(/^### Added\s*$/m)[1]?.split(/^### /m)[0] ?? "";
        const notes = [...added.matchAll(/^- (.+)$/gm)].slice(0, 2).map(item => item[1]!);
        return notes.length ? [{ version: heading[1]!, date: heading[2]!, notes }] : [];
    });
    if (!entries.length) throw new Error("No published changelog entries.");
    return entries;
}

async function generate() {
    await mkdir(output, { recursive: true });
    const data = {
        steps: opening(await Bun.file("docs/playing.md").text()),
        releases: journal(await Bun.file("CHANGELOG.md").text()),
        people: characters.map(({ name, role }) => ({ name, role })),
        places: districts.map(({ name }) => name),
        creatures: species.map(({ key, name, affinity, perk, move, zone }, id) => {
            const venue = legendaryVenues.find(entry => entry.opponent === id);
            const habitat = venue ? venue.name : zone === undefined ? "Farm hatch" : districts[zone]!.name;
            return { key, name, affinity, habitat, note: perk?.note ?? `Move: ${move}` };
        }),
    };
    await Bun.write(`${output}/guide.json`, JSON.stringify(data));
    await Bun.write(`${output}/cast.webp`, Bun.file("art/characters/ui/fitted-portraits.webp"));
    const browser = await chromium.launch(browserLaunch.software);
    try {
        const page = await browser.newPage();
        const raster = createTestRasterContext(176, 192);
        for (const key of ["rillkin", ...data.creatures.map(row => row.key)]) {
            paintCreature(raster.ctx, key, false);
            const { data: pixels, width, height } = raster.readOutput()!;
            const url = await page.evaluate(({ rgba, width, height }) => {
                const canvas = document.createElement("canvas");
                canvas.width = width;
                canvas.height = height;
                const bytes = Uint8ClampedArray.from(atob(rgba), c => c.charCodeAt(0));
                canvas.getContext("2d")!.putImageData(new ImageData(bytes, width, height), 0, 0);
                return canvas.toDataURL("image/webp", 0.94);
            }, { rgba: Buffer.from(pixels).toString("base64"), width, height });
            await Bun.write(`${output}/${key}.webp`, Buffer.from(url.split(",")[1]!, "base64"));
        }
        // Keep the README image intact. The website's inset uses the scene inside the HUD.
        const scene = await page.evaluate(async src => {
            const img = new Image();
            img.src = src;
            await img.decode();
            const canvas = document.createElement("canvas");
            canvas.width = 1440;
            canvas.height = 864;
            canvas.getContext("2d")!.drawImage(img, img.width * 0.1, img.height * 0.09, img.width * 0.8, img.height * 0.756, 0, 0, 1440, 864);
            return canvas.toDataURL("image/webp", 0.9);
        }, `data:image/webp;base64,${(await Bun.file("docs/images/home-farm.webp").bytes()).toBase64()}`);
        await Bun.write(`${output}/farm.webp`, Buffer.from(scene.split(",")[1]!, "base64"));
    } finally {
        await browser.close();
    }
    console.info(`Guide: ${data.places.length} districts, ${data.creatures.length} species, ${data.people.length} portraits, ${data.releases.length} releases.`);
}

if (import.meta.main) {
    const task = process.argv[2] ?? "build";
    if (!["build", "check"].includes(task)) throw new Error("Use bun run site [build|check].");
    startJob("background");
    await generate();
    const env = testEnv();
    for (const script of task === "check" ? ["check", "build", "smoke"] : ["build"]) {
        if ((await runStage([process.execPath, "run", script], env, "site")).status !== 0) process.exit(1);
    }
}
