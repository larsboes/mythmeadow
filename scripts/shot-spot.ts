import { Database } from "bun:sqlite";
import type { Page } from "@playwright/test";
import { echoed } from "../src/domain/bell";
import { accountKeyStorage } from "../src/domain/cloud-save";
import { Ferry } from "../src/domain/ferry-quest";
import { saveHomestead } from "../src/domain/homestead-save";
import { dewfinIndex } from "../src/domain/offshore";
import { firstPage, lessonBook } from "../src/domain/school";
import { species } from "../src/domain/species";
import { Channel, Form, Stage } from "../src/domain/story";
import { SupperStep, supperWord } from "../src/domain/supper";
import { Market } from "../src/domain/valley-events";
import { districts, type ValleyPosition } from "../src/domain/valley-map";
import { hashAccountKey } from "../src/server/cloud-api";
import { personalFixture } from "../src/tests/fixtures/personal";

/** The creatures whose presence opens every biome gate in `valleyAccess`. */
const gateKeepers = ["bramblefox", "cindernewt", "glowmoth"].map((key) => species.findIndex((entry) => entry.key === key));

/** Parse `"<District> x,z"`, for example `"Saltmarrow Coast 9,12"`. */
export function parseSpot(text: string): ValleyPosition {
    const match = /^(.+?)\s+(\d+),(\d+)$/u.exec(text.trim());
    const zone = match ? districts.findIndex(({ name }) => name === match[1]) : -1;
    if (!match || zone < 0) throw new Error(`--at needs "<District> x,z" with a known district; got "${text}".`);
    return { zone, x: Number(match[2]), z: Number(match[3]) };
}

/**
 * Seed a finished homestead that resumes at `spot`, owned by a fresh account key in this page.
 * Every story route, ferry and biome gate is open, so the room's restore route check passes.
 */
export async function seedSpot(databasePath: string, page: Page, spot: ValleyPosition, bellSite = 0, supper = false, school = false) {
    const key = `home:${crypto.randomUUID()}`;
    const homestead = saveHomestead({
        garden: [0, 0, 0, 0, 0], decor: [0, 0, 0, 0], town: { bistro: 0, atelier: 0, greenhouse: 0, pavilion: 1 },
        discovered: 2 ** districts.length - 1, collectedForage: 0, market: Market.Open, ferry: Ferry.Ridge,
        story: { stage: Stage.Complete, channel: Channel.Farm, form: Form.Reedwake, experience: 3, proposal: Channel.Farm },
        harvested: true,
        ...(school ? { lessons: firstPage | lessonBook[0]!.bit | lessonBook[1]!.bit, practiced: 0, pinnedLesson: lessonBook[0]!.id } : {}),
        ...(supper ? { supper: SupperStep.Hosted, supperSpot: supperWord(3, 5) } : {}),
        ...(bellSite ? { bellClues: echoed, bellSite, callPending: 0 } : {}),
    });
    {
        using db = new Database(databasePath);
        db.run("CREATE TABLE IF NOT EXISTS homesteads (owner TEXT PRIMARY KEY, data TEXT, revision INTEGER NOT NULL)");
        db.run("INSERT INTO homesteads (owner, data, revision) VALUES (?, ?, 1)",
            [hashAccountKey(key), JSON.stringify({ ...homestead, writtenAt: Date.now(), resume: spot })]);
    }
    const entries = [...gateKeepers, dewfinIndex].map((id) => ({ species: id, xp: 0, shiny: false }));
    const personal = personalFixture({ caughtTotal: entries.length, roster: { entries, activeSlot: 0 } });
    await page.addInitScript(({ storage, key, personal }) => {
        localStorage.setItem(storage, key);
        localStorage.setItem("mythmeadow:profile", JSON.stringify({ hasHomestead: true, personal }));
    }, { storage: accountKeyStorage, key, personal });
}
