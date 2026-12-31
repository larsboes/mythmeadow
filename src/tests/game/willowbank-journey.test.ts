import { expect, test } from "bun:test";
import { createProgressSaver } from "../../client/net/progress";
import type { SavedProfile } from "../../client/storage/profile";
import { companionParts } from "../../client/views/companion-label";
import { DISHES } from "../../domain/dishes";
import { districtArena } from "../../domain/district-arenas";
import { Ferry, FerryAction, ferrySites } from "../../domain/ferry-quest";
import { GARDEN_PLOTS, RIVER_DYE_TERRACES, TOWN_BUILDINGS, TRAIL_GATE, Zone } from "../../domain/map";
import { Result, specimenCards, TrainingAction as T, wildNear } from "../../domain/progression";
import { species } from "../../domain/species";
import { Channel, Form, Stage, storyBeat, storyChoices } from "../../domain/story";
import { Market } from "../../domain/valley-events";
import { valleyGuidance } from "../../domain/valley-guidance";
import { routeTo, valleyAccess, type ValleyPosition } from "../../domain/valley-map";
import { courtApproach } from "../../domain/willowbank";
import { marketChecklist, willowbankStarterSite } from "../../domain/willowbank-guidance";
import type { FarmClient } from "../../game/schema";
import { openRoom, worldSave } from "./checkpoint-fixture";

const chapterDone = { ...worldSave,
    story: { stage: Stage.Complete, channel: Channel.Farm, form: Form.Rainmantle, experience: 2, proposal: Channel.Farm } };
const site = (zone: number, [x, z]: readonly [number, number]): ValleyPosition => ({ zone, x, z });
const farmTile = (x: number, z: number) => site(Zone.Farm, [x, z]);
const court = site(Zone.Willowbank, courtApproach);
const terraces = site(RIVER_DYE_TERRACES.zone, RIVER_DYE_TERRACES.tile);
const mossCourt = districtArena(Zone.Mistwood)!;
const pavilion = TOWN_BUILDINGS.findIndex(({ id }) => id === "pavilion");
const chowder = DISHES.findIndex(({ name }) => name === "Herb & Fish Chowder");
const restored = /Willowbank (market restored|night market is open)/;

const mosskip = species.find(({ key }) => key === "mosskip")!;

type Room = Awaited<ReturnType<typeof openRoom>>;

/** Drive one seat through the room the way the browser does, confirming every step on the room. */
function seat(room: Room, client: () => FarmClient) {
    const snap = () => client().snapshot()!;
    const own = () => snap().players.find(({ slot }) => slot === snap().ownSlot)!;
    const at = (): ValleyPosition => ({ zone: own().zone, x: own().x, z: own().z });
    const act = (send: (player: FarmClient) => void) => { send(client()); room.tick(); };
    const wild = () => wildNear(snap().zone, at().x, at().z, snap().atmosphere.weather, snap().atmosphere.time);
    return {
        snap, at, act,
        guide: () => valleyGuidance(snap(), wild(), at()),
        beat: () => storyBeat(snap().story, snap().crops > 0, snap().harvested),
        /** Press a story choice by the label Quest shows, which must be offered and enabled on this tile. */
        choose(label: string) {
            const choice = storyChoices(snap().story, at().x, at().z, snap().crops).find((entry) => entry.label === label);
            expect(choice, label).toMatchObject({ enabled: true });
            act((player) => player.storyAction(choice!.id));
        },
        guidance: () => valleyGuidance(snap(), -1, at())?.text ?? "",
        steps: () => marketChecklist(snap().market).map(({ label, done }) => [label, done]),
        go(target: ValleyPosition) {
            const { story, market, ferry, training } = snap();
            const path = routeTo(at(), target, valleyAccess(story, market, ferry, training.roster));
            expect(path, `route to ${JSON.stringify(target)}`).toBeDefined();
            for (const [dx, dz] of path!) act((player) => player.move(dx, dz));
            expect(at()).toEqual(target);
        },
        grow(crops: number) {
            for (let crop = 1; crop <= crops; crop++) {
                const plot = snap().nearPlot;
                expect(plot).toBeGreaterThanOrEqual(0);
                act((player) => player.plant(plot, 0));
                act((player) => player.water(plot));
                act((player) => player.harvestPlot(plot));
                expect(snap().crops).toBe(crop);
            }
        },
        fight(moves: readonly number[]) { for (const move of moves) act((player) => player.train(move)); },
        /** Strike until the bout ends; the opponent is a seeded roll, so only the outcome is fixed. */
        finish() {
            for (let turn = 0; turn < 12 && snap().training.result === Result.Active; turn++) act((player) => player.train(T.Strike));
            return snap().training;
        },
        save(profile: SavedProfile) { createProgressSaver("homestead", profile, () => {}, () => {})(snap(), own()); },
    };
}

test("Rainmantle leads through the shared market, the Ferry Light, and Moss Court", async () => {
    const room = await openRoom(chapterDone, true);
    const profile: SavedProfile = {};
    let checkpoint: unknown;
    try {
        const guestClient = await room.join();
        room.tick();
        const owner = seat(room, room.player), guest = seat(room, guestClient);
        owner.act((player) => player.chooseAppearance(0));
        guest.act((player) => player.chooseAppearance(1));
        for (const farmer of [owner, guest]) {
            expect(farmer.snap().story.stage).toBe(Stage.Complete);
            expect(farmer.guidance()).toContain("Follow the south farm path to Willowbank");
        }

        owner.go(willowbankStarterSite);
        expect(owner.guidance()).toContain("Befriend Mosskip in Companions");
        owner.act((player) => player.train(T.Befriend));
        expect(owner.snap().training.roster.entries).toHaveLength(1);
        expect(owner.guidance()).toContain("Choose Practice match near Mosskip");
        owner.fight([T.Challenge, T.Signature]);
        expect(owner.finish()).toMatchObject({ result: Result.Won, rewardXp: 10 });
        owner.act((player) => player.train(T.Leave));
        for (const farmer of [owner, guest]) {
            expect(farmer.steps()).toEqual([["Crops donated: 0/2", false], [`Inspect the ${RIVER_DYE_TERRACES.name}`, false],
                ["Win a Willowbank practice match", true]]);
        }

        // The volunteer's claim follows them home and clears for both seats once two crops are donated.
        owner.go(court);
        owner.act((player) => player.volunteerCrops(true));
        expect(guest.snap().cropVolunteer).toBe(owner.snap().ownSlot);
        owner.go(farmTile(3, 5));
        expect(guest.snap().cropVolunteer).toBe(owner.snap().ownSlot);
        owner.grow(2);
        owner.go(court);
        owner.act((player) => player.donate());
        for (const farmer of [owner, guest]) {
            expect(farmer.snap()).toMatchObject({ cropVolunteer: -1, market: Market.Produce | Market.Trial });
            expect(farmer.steps().filter(([, done]) => !done)).toEqual([[`Inspect the ${RIVER_DYE_TERRACES.name}`, false]]);
        }
        expect(owner.snap().crops).toBe(0);

        owner.go(terraces);
        owner.act((player) => player.explore());
        for (const farmer of [owner, guest]) {
            expect(farmer.snap().market).toBe(Market.Open);
            expect(farmer.guidance()).toMatch(restored);
        }
        owner.save(profile);
        checkpoint = JSON.parse(room.writes.at(-1)!);
    } finally { room.close(); }

    // Restart the server and Continue: the checkpoint keeps the market and the tile, the browser keeps the roster.
    const later = await openRoom(checkpoint, true);
    try {
        later.tick();
        const owner = seat(later, later.player);
        owner.act((player) => player.loadProfile(profile.personal!));
        owner.act((player) => player.chooseAppearance(0));
        expect(owner.at()).toEqual(terraces);
        expect(owner.guidance()).toMatch(restored);
        const [mosskip] = owner.snap().training.roster.entries;
        expect(companionParts(mosskip!, 0).tags).toEqual(["Lv. 2", "10 XP"]);

        const { nessa, lens, alder } = ferrySites;
        for (const [where, action, ferry] of [
            [nessa, FerryAction.Speak, Ferry.Search], [lens, FerryAction.Recover, Ferry.FoundLens],
            [alder, FerryAction.Test, Ferry.Ready], [nessa, FerryAction.Creek, Ferry.Creek],
        ] as const) {
            owner.go(site(where.zone, where.tile));
            owner.act((player) => player.ferryAction(action));
            expect(owner.snap().ferry).toBe(ferry);
        }
        expect(owner.guidance()).toContain("Build the Battle Pavilion");
        owner.act((player) => player.buildTown(pavilion));
        expect(owner.snap().town.pavilion).toBe(1);

        const [x, z] = GARDEN_PLOTS[0]!;
        owner.go(farmTile(x - 1, z));
        owner.grow(1);
        owner.act((player) => player.cook(chowder));
        expect(owner.snap().crops).toBe(0);

        owner.go(site(mossCourt.zone, mossCourt.tile));
        expect(companionParts(owner.snap().training.roster.entries[0]!, 0).tags).toEqual(["Lv. 3", "30 XP"]);
        // Without bracing at the closing lunge the first bout is lost; the rematch wins with the signature move.
        owner.fight([T.DistrictArena, T.Strike, T.Brace, T.Strike, T.Brace, T.Brace, T.Strike]);
        expect(owner.snap().training).toMatchObject({ result: Result.Lost, turn: 6, lastReply: 10 });
        owner.fight([T.Leave, T.DistrictArena, T.Signature, T.Strike, T.Strike, T.Strike]);
        expect(owner.snap().training).toMatchObject({ result: Result.Won, arenaMode: mossCourt.mode });
        expect(owner.guidance()).toContain("You won at Moss Court");
    } finally { later.close(); }
});

test("Reedwake’s fresh chapter points to Willowbank and Mosskip, whose card pings the district", async () => {
    const room = await openRoom(undefined, true);
    let checkpoint: unknown;
    try {
        room.tick();
        const owner = seat(room, room.player);
        owner.act((player) => player.chooseAppearance(0));
        /** Play one story choice from its tile. Quest keeps to the chapter and offers no lead beyond it. */
        const play = (x: number, z: number, ...labels: string[]) => {
            owner.go(farmTile(x, z));
            for (const label of labels) {
                expect(owner.guide(), label).toBeUndefined();
                owner.choose(label);
            }
        };
        play(2, 4, "Talk to Iona");
        play(5, 4, "Examine tracks");
        owner.go(farmTile(6, 4));
        owner.act((player) => player.harvest());
        play(5, 2, "Leave the golden crop");
        expect(owner.beat().objective).toBe("Everyone step back from the flat stone.");
        play(7, 4, "Water the clearing", "Confirm channel");
        play(2, 4, "Rest until morning");
        play(7, 4, "Inspect the new channel", "Practice wading", "Evolve into Reedwake", "Lay a reed crossing");
        expect(owner.beat()).toMatchObject({ objective: "Chapter complete", line: expect.stringContaining("Reedwake made a crossing") });
        checkpoint = JSON.parse(room.writes.at(-1)!);
    } finally { room.close(); }

    // The finished chapter still leads south after Continue.
    const later = await openRoom(checkpoint, true);
    try {
        later.tick();
        const owner = seat(later, later.player);
        owner.act((player) => player.chooseAppearance(0));
        expect(owner.at()).toEqual(farmTile(7, 4));
        expect(owner.guide()).toMatchObject({ action: { kind: "map" },
            text: expect.stringContaining("Follow the south farm path to Willowbank") });

        const [x, z] = mosskip.tile!;
        owner.go(site(Zone.Willowbank, TRAIL_GATE));
        expect(owner.guide()?.action).toEqual({ kind: "walk", label: "Walk to Mosskip", target: { zone: Zone.Willowbank, x, z } });
        owner.go(site(Zone.Willowbank, mosskip.tile!));
        expect(owner.guide()).toMatchObject({ action: { kind: "companions" },
            text: expect.stringContaining("Befriend Mosskip in Companions") });

        const cards = () => specimenCards(owner.snap().training.roster);
        expect(cards()).toEqual([]);
        owner.act((player) => player.train(T.Befriend));
        expect(cards()).toMatchObject([{ name: "Mosskip", district: "Willowbank", place: "The flood marker" }]);
        expect(owner.snap().waypoints).toEqual([]);
        owner.act((player) => player.ping(cards()[0]!.zone));
        expect(owner.snap().waypoints).toEqual([{ slot: owner.snap().ownSlot, zone: Zone.Willowbank }]);
    } finally { later.close(); }
});
