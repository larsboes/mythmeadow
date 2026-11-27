import { Ferry, ferryDialogue, ferryObjective, ferryOptions } from "../../domain/ferry-quest";
import { ionaWelcome } from "../../domain/iona";
import { regionLandmarks, Zone } from "../../domain/map";
import { Result } from "../../domain/progression";
import { Market } from "../../domain/valley-events";
import { journalEntries, storyBeat, storyChoices, type StoryChoice } from "../../domain/story";
import type { FarmClient, FarmSnapshot, PlayerPosition } from "../../server/room/schema";
import { btn, el, setText } from "../ui/dom";

function renderStoryChoices(
    container: HTMLElement,
    choices: StoryChoice[],
    send: (id: number) => void,
) {
    const ids = choices.map(({ id }) => id).join(",");
    if (container.dataset.actions !== ids) {
        container.dataset.actions = ids;
        container.replaceChildren(...choices.map(({ id, label }) => btn(label, () => send(id))));
    }
    choices.forEach(({ enabled }, index) => {
        const button = container.children[index] as HTMLButtonElement;
        button.disabled = !enabled;
    });
}

/** Own the quest disclosure and only regenerate journal entries when story facts change. */
export function mountStoryView(root: HTMLDetailsElement) {
    const speaker = root.querySelector<HTMLElement>("#speaker")!;
    const dialogue = root.querySelector<HTMLElement>("#dialogue")!;
    const dialoguePortrait = root.querySelector<HTMLElement>("#dialogue-portrait")!;
    const portraitAtlas = new URL("../../../art/dialogue/ferry-portraits.webp", import.meta.url).href;
    dialoguePortrait.style.setProperty("--portrait-atlas", `url("${portraitAtlas}")`);
    const ferryButtons = root.querySelector<HTMLElement>("#ferry-actions")!;
    const ionaAside = root.querySelector<HTMLElement>("#iona-aside")!;
    const ionaLine = root.querySelector<HTMLElement>("#iona-line")!;
    const objective = root.querySelector<HTMLElement>("#objective")!;
    const storyActions = root.querySelector<HTMLElement>("#story-actions")!;
    const journal = root.querySelector<HTMLElement>("#journal")!;
    const entries = root.querySelector<HTMLUListElement>("#journal-entries")!;
    let lastJournal = "";

    function enterRoom() {
        root.hidden = false;
        delete storyActions.dataset.actions;
        delete ferryButtons.dataset.actions;
        lastJournal = "";
    }

    function update(snapshot: FarmSnapshot, client: FarmClient, own: PlayerPosition | undefined,
        context: { area: string; path: string; townCount: number; partnerName?: string }) {
        const { area, path, townCount, partnerName } = context;
        const onTrail = snapshot.zone !== Zone.Farm;
        const inMistwood = snapshot.zone === Zone.Mistwood;
        const inReach = snapshot.zone === Zone.LanternReach;
        const nextMarker = regionLandmarks.find((landmark, index) =>
            landmark.zone === snapshot.zone && !(snapshot.discovered & (1 << index)));
        const ferryTarget = ferryObjective(snapshot.ferry);
        const inQuestDistrict = snapshot.zone === ferryTarget.zone || snapshot.zone === Zone.LanternReach || snapshot.zone === Zone.Mistwood;
        const questInView = inQuestDistrict && (snapshot.ferry > Ferry.Waiting || snapshot.zone === Zone.LanternReach);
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
        const ferryKey = fOptions.map(({ action }) => action).join(",");
        if (ferryButtons.dataset.actions !== ferryKey) {
            ferryButtons.dataset.actions = ferryKey;
            ferryButtons.replaceChildren(...fOptions.map(({ action, label }) => btn(label, () => client.ferryAction(action))));
        }
        setText(speaker, beat.speaker);
        setText(dialogue, beat.line);
        const greeting = onTrail ? undefined : ionaWelcome(snapshot.story, {
            marketOpen: snapshot.market === Market.Open, bistro: Boolean(snapshot.town.bistro), bond: snapshot.bonds.iona, path,
        }) ?? snapshot.ionaAside;
        ionaAside.hidden = !greeting;
        setText(ionaLine, greeting ?? "");
        setText(objective, beat.objective);
        renderStoryChoices(storyActions, !onTrail && own ? storyChoices(snapshot.story, own.x, own.z, snapshot.crops) : [],
            (id) => client.storyAction(id));

        const journalKey = `${snapshot.story.stage}:${snapshot.story.channel}:${snapshot.story.form}:${snapshot.ferry}:${snapshot.discovered}`;
        if (journalKey === lastJournal) return beat.marker;
        lastJournal = journalKey;
        const log = [
            ...journalEntries(snapshot.story),
            ...(snapshot.ferry > Ferry.Waiting ? [`The Ferry Light. ${ferryDialogue(snapshot.ferry).objective}`] : []),
            ...regionLandmarks.flatMap(({ name, detail }, index) =>
                snapshot.discovered & (1 << index) ? [`${name}. ${detail}`] : []),
        ];
        journal.hidden = log.length === 0;
        entries.replaceChildren(...log.map((entry) => el("li", { text: entry })));
        return beat.marker;
    }

    return { enterRoom, update };
}
