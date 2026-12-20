import { atBellSite, bellJournal, bellLead } from "../../domain/bell";
import { Ferry, ferryDialogue, ferryObjective, ferryOptions } from "../../domain/ferry-quest";
import { ionaWelcome } from "../../domain/iona";
import { regionLandmarks, Zone } from "../../domain/map";
import { schoolJournal } from "../../domain/school";
import { Result } from "../../domain/progression";
import { journalEntries, Stage, storyBeat, storyChoices } from "../../domain/story";
import { supperJournal } from "../../domain/supper";
import { Market } from "../../domain/valley-events";
import type { ValleyPosition } from "../../domain/valley-map";
import { hasFerryLead, valleyGuidance } from "../../domain/valley-guidance";
import type { FarmClient, FarmSnapshot, PlayerPosition } from "../../game/schema";
import { btn, setText } from "../ui/dom";
import { retainFocus } from "../ui/focus";
import { buttonList, checkList, textList, type ButtonItem } from "../ui/keyed-list";
import { mountSchool } from "./school-view";
import { mountSupper } from "./supper-view";
import { statusText } from "../ui/status";

/** Own the quest disclosure and only regenerate journal entries when story facts change. */
export function mountStoryView(root: HTMLDetailsElement, navigation: {
    openMap: (opener: HTMLElement) => void;
    openTown: (opener: HTMLElement) => void;
    openCompanions: () => void;
    openTools: () => void;
    walkTo: (target: ValleyPosition) => void;
}) {
    const speaker = root.querySelector<HTMLElement>("#speaker")!;
    const dialogue = root.querySelector<HTMLElement>("#dialogue")!;
    const dialoguePortrait = root.querySelector<HTMLElement>("#dialogue-portrait")!;
    const portraitAtlas = new URL("../../../art/dialogue/ferry-portraits.webp", import.meta.url).href;
    dialoguePortrait.style.setProperty("--portrait-atlas", `url("${portraitAtlas}")`);
    const summary = root.querySelector<HTMLElement>(":scope > summary")!;
    const fallback = () => summary;
    const updateSchool = mountSchool(root, navigation.walkTo);
    const updateSupper = mountSupper(root, navigation.walkTo);
    const bellQuest = root.querySelector<HTMLElement>("#bell-quest")!;
    const announceBell = statusText(root.querySelector<HTMLElement>("#bell-lead")!);
    const updateBell = buttonList(root.querySelector<HTMLElement>("#bell-actions")!, fallback);
    const updateFerry = buttonList(root.querySelector<HTMLElement>("#ferry-actions")!, fallback);
    const updateChoices = buttonList(root.querySelector<HTMLElement>("#story-actions")!, fallback);
    const ionaAside = root.querySelector<HTMLElement>("#iona-aside")!;
    const ionaLine = root.querySelector<HTMLElement>("#iona-line")!;
    const announceObjective = statusText(root.querySelector<HTMLElement>("#objective")!);
    const marketStatus = root.querySelector<HTMLElement>("#market-status")!;
    const announceMarket = statusText(marketStatus.querySelector<HTMLElement>(".quest-guide-text")!);
    const updateSteps = checkList(marketStatus.querySelector<HTMLUListElement>(".quest-steps")!);
    const nextStep = btn("", () => {});
    marketStatus.after(nextStep);
    const journal = root.querySelector<HTMLElement>("#journal")!;
    const updateJournal = textList(root.querySelector<HTMLUListElement>("#journal-entries")!);
    const handoffs = {
        map: ["Open Valley map", navigation.openMap],
        companions: ["Open Companions", navigation.openCompanions],
        town: ["Open Town & Bonds", navigation.openTown],
        tools: ["Open Tools", navigation.openTools],
    } as const;
    let lastJournal = "";

    function enterRoom() {
        root.hidden = false;
        marketStatus.hidden = nextStep.hidden = true;
        lastJournal = "";
    }

    function update(snapshot: FarmSnapshot, client: FarmClient, own: PlayerPosition | undefined,
        context: { area: string; path: string; townCount: number; partnerName?: string; wild: number }) {
        const { area, path, townCount, partnerName, wild } = context;
        const onTrail = snapshot.zone !== Zone.Farm;
        const inMistwood = snapshot.zone === Zone.Mistwood;
        const inReach = snapshot.zone === Zone.LanternReach;
        const nextMarker = regionLandmarks.find((landmark, index) =>
            landmark.zone === snapshot.zone && !(snapshot.discovered & (1 << index)));
        const ferryTarget = ferryObjective(snapshot.ferry);
        const inQuestDistrict = snapshot.zone === ferryTarget.zone || snapshot.zone === Zone.LanternReach || snapshot.zone === Zone.Mistwood;
        const questInView = hasFerryLead(snapshot) && (onTrail || snapshot.story.stage === Stage.Complete) ||
            inQuestDistrict && (snapshot.ferry > Ferry.Waiting || inReach);
        const quest = questInView ? ferryDialogue(snapshot.ferry) : undefined;
        const beat = quest ? {
            ...quest,
            marker: snapshot.ferry < Ferry.Creek && snapshot.zone === ferryTarget.zone ? ferryTarget.tile : undefined,
        } : onTrail ? {
            speaker: area,
            line: nextMarker ? (inMistwood ? "Lantern stalls and a mossy sundial welcome valley travelers." :
                inReach ? "Old lanterns link a hillside cairn to the shrine across the creek." :
                "The trail forks through old waterworks and down to the ferry rope.") :
                "You've recorded every landmark on this stretch of the trail.",
            objective: nextMarker ? "Look for the trail's old markers." : "Return to Home Farm when you're ready.",
            marker: nextMarker?.tile,
        } : storyBeat(snapshot.story, snapshot.crops > 0, snapshot.harvested, { path, townCount, partnerName });

        const portrait = quest?.portrait ?? (!onTrail ? "iona" : "");
        dialoguePortrait.hidden = !portrait;
        if (dialoguePortrait.dataset.portrait !== portrait) dialoguePortrait.dataset.portrait = portrait;

        const fOptions = own && snapshot.training.result !== Result.Active ? ferryOptions(snapshot.ferry, own) : [];
        updateFerry(fOptions.map(({ action, label }) => ({ key: action, label, onClick: () => client.ferryAction(action) })));
        const choices = !onTrail && own ? storyChoices(snapshot.story, own.x, own.z, snapshot.crops) : [];
        updateChoices(choices.map(({ id, label, enabled }) => ({
            key: id, label, disabled: !enabled, onClick: () => client.storyAction(id),
        })));
        setText(speaker, beat.speaker);
        setText(dialogue, beat.line);
        const greeting = onTrail ? undefined : ionaWelcome(snapshot.story, {
            marketOpen: snapshot.market === Market.Open, bistro: Boolean(snapshot.town.bistro), bond: snapshot.bonds.iona, path,
        }) ?? snapshot.ionaAside;
        ionaAside.hidden = !greeting;
        setText(ionaLine, greeting ?? "");
        announceObjective(quest && snapshot.story.stage === Stage.Complete ? `The Ferry Light — ${beat.objective}` : beat.objective);
        const guide = valleyGuidance(snapshot, wild, own);
        marketStatus.hidden = !guide;
        announceMarket(guide?.text ?? "");
        updateSteps((guide?.steps ?? []).map(({ text, done }) => ({ key: text, label: text, done })));
        const action = guide?.action;
        retainFocus(nextStep, () => {
            nextStep.hidden = !action || !own;
            if (!action) nextStep.onclick = null;
            else if (action.kind === "walk") {
                setText(nextStep, action.label);
                nextStep.onclick = () => navigation.walkTo(action.target);
            } else {
                const [label, open] = handoffs[action.kind];
                setText(nextStep, label);
                nextStep.onclick = (event) => {
                    // Keep the outside-click handler from closing the newly opened disclosure.
                    event.stopPropagation();
                    open(nextStep);
                };
            }
        }, fallback);

        const bell = bellLead(snapshot.story, snapshot, snapshot.ownSlot);
        bellQuest.hidden = !bell;
        announceBell(bell?.text ?? "");
        const actions: ButtonItem[] = [];
        if (bell && own && snapshot.training.result !== Result.Active) {
            for (const { id, label, site } of bell.options) {
                if (!site || atBellSite(own, site)) {
                    actions.push({ key: id, label, onClick: () => client.bellAction(id) });
                } else if (!actions.some(action => action.key === site.name)) {
                    const { zone, tile: [x, z] } = site;
                    actions.push({ key: site.name, label: `Walk to ${site.name.replace(/^The /, "the ")}`, onClick: () => navigation.walkTo({ zone, x, z }) });
                }
            }
        }
        updateBell(actions);
        updateSupper(snapshot, client, own);
        updateSchool(snapshot, client, own);

        const journalKey = [snapshot.story.stage, snapshot.story.channel, snapshot.story.form, snapshot.ferry, snapshot.discovered,
            snapshot.bellClues, snapshot.bellSite, snapshot.callPending, snapshot.market, snapshot.supper, snapshot.supperSpot,
            snapshot.lessons, snapshot.practiced, snapshot.pinnedLesson].join(":");
        if (journalKey === lastJournal) return beat.marker;
        lastJournal = journalKey;
        const log = [
            ...journalEntries(snapshot.story),
            ...bellJournal(snapshot.story, snapshot),
            ...supperJournal(snapshot),
            ...schoolJournal(snapshot.story.stage, snapshot),
            ...(snapshot.ferry > Ferry.Waiting ? [`The Ferry Light. ${ferryDialogue(snapshot.ferry).objective}`] : []),
            ...regionLandmarks.flatMap(({ name, detail }, index) =>
                snapshot.discovered & (1 << index) ? [`${name}. ${detail}`] : []),
        ];
        journal.hidden = log.length === 0;
        updateJournal(log.map((label) => ({ key: label, label })));
        return beat.marker;
    }

    return { enterRoom, update };
}
