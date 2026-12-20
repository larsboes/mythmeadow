import { activeCreature, levelFor, levelProgress, nextLevelXp, ROSTER_CAP } from "../../domain/creature-roster";
import { boostedCatchOdds, type ActiveDishBoost } from "../../domain/dishes";
import { venueForMode, type DistrictArena } from "../../domain/district-arenas";
import { canClaimLegendary, isLegendarySpecies } from "../../domain/legendary";
import {
    arenaRematchNote, canBefriend, catchOdds, companionName, partnerCapacity, Result, rivalCapacity,
    rivalWillCharge, sparringOpponent, species, TrainingAction, typeMultiplier, type Training,
} from "../../domain/progression";
import { CATCH_CHARMS, getPacked } from "../../domain/valley-items";
import { companionSprite } from "../render/creature-view";
import { badge, el, setText } from "../ui/dom";
import { firstTabStop, retainFocus } from "../ui/focus";
import { buttonList, type ButtonItem } from "../ui/keyed-list";
import { rowList } from "../ui/list-row";
import { spriteThumbnail } from "../ui/portrait";
import { statusText } from "../ui/status";
import { mountBreeding, type BreedingControls } from "./breeding-view";
import { companionParts } from "./companion-label";

/** Keep the current move and the live battle announcement available across confirmed turns. */
export function mountTraining(panel: HTMLElement, summary: HTMLElement) {
    const breeding = mountBreeding();
    const rosterTitle = el("strong");
    const party = el("div", { className: "training-party" });
    const roster = el("div", { className: "training-roster" }, rosterTitle, party);
    const notice = el("p");
    const announce = statusText(notice);
    const actions = el("div", { className: "training-actions" });
    panel.append(roster, breeding.panel, notice, actions);
    const updateParty = rowList(party);
    const updateMoves = buttonList(actions, () => summary);
    const fallback = () => firstTabStop(actions) ?? summary;
    let previous = "";
    let activeProfile: HTMLElement | undefined;

    function profile(index: number, label: string, affinity: string, hp?: number, max?: number, shiny = false) {
        const sprite = companionSprite(index, shiny);
        const unit = el("div", { className: isLegendarySpecies(index) ? "training-profile legendary-profile" : "training-profile" },
            spriteThumbnail(sprite, sprite.width, sprite.height),
            el("strong", { text: shiny ? `${label} · Shiny` : label }),
            badge(affinity, `affinity-badge affinity-${affinity.toLowerCase()}`),
        );
        if (hp !== undefined && max !== undefined) {
            const meter = document.createElement("progress");
            meter.max = max;
            meter.value = hp;
            const ratio = max > 0 ? hp / max : 0;
            meter.className = ratio <= .2 ? "hp-low" : ratio <= .5 ? "hp-mid" : "hp-high";
            meter.setAttribute("aria-label", `${label} stamina`);
            unit.append(meter, el("small", { text: `HP ${hp} / ${max}` }));
        }
        return unit;
    }

    function update(
        state?: Training, rival = -1, send?: (action: number, target?: number) => void,
        crops = 0, onSnack?: () => void, venue?: DistrictArena, pavilion = false, charmBag = 0, boost?: ActiveDishBoost,
        breedingControls?: BreedingControls,
    ) {
        panel.hidden = !state || (!state.roster.entries.length && rival < 0 && !venue && !breedingControls?.egg);
        if (panel.hidden || !state || !send) {
            previous = "";
            announce("");
            return;
        }
        const inBout = state.result === Result.Active;
        if (inBout) breeding.panel.hidden = true;
        else breeding.update(state.roster, breedingControls);
        const key = JSON.stringify([state, rival, crops, venue?.mode, pavilion, charmBag, boost?.dish.kind]);
        if (key === previous) return;
        previous = key;
        const nextRoster: HTMLElement[] = [];
        const nextActions: ButtonItem[] = [];
        let message = "";
        const add = (label: string, action: number, disabled = false, title?: string, target?: number) => {
            nextActions.push({
                key: target === undefined ? action : `${action}:${target}`,
                label, disabled, title, onClick: () => send(action, target),
            });
        };

        const { entries, activeSlot } = state.roster;
        const active = activeCreature(state.roster);
        const partnerId = active?.species ?? 0;
        const xp = active?.xp ?? 0;
        const partner = species[partnerId]!;
        const level = levelFor(xp);
        const displayName = companionName(partnerId, level);
        const full = entries.length >= ROSTER_CAP;
        rosterTitle.hidden = party.hidden = !active;
        setText(rosterTitle, `Roster ${entries.length}/${ROSTER_CAP} · Caught: ${state.caughtTotal}`);
        const target = nextLevelXp(xp);
        updateParty(entries.map((creature, slot) => {
            const affinity = species[creature.species]!.affinity;
            const { name, tags } = companionParts(creature, slot);
            if (slot === activeSlot) {
                const { gained, span } = levelProgress(creature.xp);
                return { key: slot, tone: "warm", label: name, tags: [...tags, affinity, "Active"],
                    progress: span === undefined ? { value: 1, max: 1, label: "Max level" }
                        : { value: gained, max: span, label: `Next level at ${target} XP` } };
            }
            const counter = inBout && typeMultiplier(affinity, species[state.opponent]!.affinity) > 1;
            return { key: slot, label: name, tags: [...tags, affinity], actions: [{
                key: TrainingAction.Switch,
                label: counter ? `Counter with #${slot + 1} (1.5× +Focus)` : `Switch to #${slot + 1}`,
                onClick: () => send(TrainingAction.Switch, slot),
            }] };
        }));

        if (active && inBout) {
            const wild = species[state.opponent]!;
            const activeVenue = venueForMode(state.arenaMode);
            const phase = activeVenue?.rule === "legendary" ? activeVenue.phases[state.phase]! : undefined;
            const mult = typeMultiplier(partner.affinity, wild.affinity);
            const vs = badge(
                `${state.arenaMode ? "ARENA " : ""}${mult > 1 ? "1.5×" : mult < 1 ? "0.75×" : "VS"}`,
                "training-vs",
            );
            const statusText = state.rivalStatus === 1 ? " · Burned" : state.rivalStatus === 2 ? " · Soaked" : state.rivalStatus === 3 ? " · Dazed" : "";
            const arena = el("div", { className: "training-arena" },
                profile(partnerId, `${displayName} · Lv. ${level}`, partner.affinity, state.stamina, partnerCapacity(level), active.shiny),
                vs,
                profile(state.opponent, `${phase ? "" : state.arenaMode ? "Arena " : "Wild "}${wild.name}${statusText}`,
                    wild.affinity, state.rivalStamina, phase?.stamina ?? rivalCapacity(wild.rank, state.arenaMode ? level : 0)),
            );
            if (activeVenue) nextRoster.push(el("small", { text: `${activeVenue.name} · ${activeVenue.description}` }));
            if (activeVenue?.rule === "legendary" && phase) {
                nextRoster.push(badge(`Phase ${state.phase + 1}/${activeVenue.phases.length} · ${phase.name}`, "legendary-phase"));
            }
            nextRoster.push(arena);
            const effNote = mult > 1 ? " Super effective!" : mult < 1 ? " Resisted." : "";
            message = state.turn > 0 ? `Turn ${state.turn} · Dealt ${state.lastDamage}. Took ${state.lastReply}.${effNote} ` : "";
            message += rivalWillCharge(state) ? `${wild.name} is about to lunge. Brace or Daze to blunt it.` :
                state.focus ? "Your companion is focused. Its next attack is stronger." : `Choose a move.${effNote}`;
            add("Strike", TrainingAction.Strike);
            add("Brace", TrainingAction.Brace);
            add(partner.tactic, TrainingAction.Tactic, false, partner.tacticNote);
            add(partner.move, TrainingAction.Signature, level < 2 || Boolean(state.signatureUsed),
                level < 2 ? "Unlocked at level 2." : partner.technique);
            if (!state.arenaMode && full) message += " Your roster is full; you can still practice.";
            if (!state.arenaMode && !full) {
                const baseOdds = catchOdds(state);
                add(`Throw Charm (${boostedCatchOdds(baseOdds, boost)}%)`, TrainingAction.Catch, false,
                    "Weakening HP, status effects, and counter-swaps raise catch odds.");
                CATCH_CHARMS.forEach((charm, tier) => {
                    const count = getPacked(charmBag, tier);
                    if (count <= 0) return;
                    const odds = boostedCatchOdds(baseOdds, boost, charm.bonus);
                    add(`${charm.name} ×${count} (${odds}%)`, TrainingAction.CatchCharm, false, charm.note, tier);
                });
            }
            if (onSnack) {
                nextActions.push({ key: TrainingAction.Snack, label: "Crop snack (+6 HP)", onClick: onSnack, disabled: crops <= 0 });
            }
            add("Leave practice", TrainingAction.Leave);
        } else if (state.result === Result.Won || state.result === Result.Lost) {
            const wild = species[state.opponent]!;
            message = state.result === Result.Won ?
                `${displayName} won${state.rewardXp ? ` and earned ${state.rewardXp} XP` : ""}.` +
                    (canBefriend(state, state.opponent) ? ` ${wild.name} will now join you if invited.` : "") :
                `${displayName} gained +${state.rewardXp} insight XP. No Crowns lost—ready to rematch anytime!`;
            const note = arenaRematchNote(state);
            if (note) message += ` ${note}`;
            add("Continue", TrainingAction.Leave);
        } else if (rival >= 0) {
            const wild = species[rival]!;
            nextRoster.push(profile(rival, `Wild ${wild.name} · Lv. ${wild.rank}`, wild.affinity));
            message = `${wild.affinity} creature`;
            if (active) {
                add("Practice match", TrainingAction.Challenge);
                add("Arena Trial (Scaled)", TrainingAction.Arena, false, undefined, rival);
            }
            if (canBefriend(state, rival)) add(`Befriend ${wild.name}`, TrainingAction.Befriend);
        } else if (active) {
            message = "Companion ready. Challenge a scaled Valley Arena anytime:";
            add("Arena Trial (Scaled)", TrainingAction.Arena, false, undefined, sparringOpponent(partnerId));
        }

        if (venue?.rule === "legendary" && (state.legendary.defeated & venue.bit) && !inBout) {
            const name = species[venue.opponent]!.name;
            if (canClaimLegendary(state.legendary, venue.bit)) {
                nextRoster.push(el("p", { text: full ? `${name} is waiting, but your roster is full.` : `${name} is ready to join you.` }));
                add(`Catch ${name}`, TrainingAction.ClaimLegendary, full);
            } else {
                nextRoster.push(el("p", { text: `${name} has already joined your roster.` }));
            }
        } else if (venue && state.result === Result.Idle) {
            nextRoster.push(el("p", { text: `${venue.name} — ${venue.description}` }));
            if (venue.rule === "legendary") {
                const rival = species[venue.opponent]!;
                nextRoster.push(profile(venue.opponent, rival.name, rival.affinity),
                    el("small", { text: `Recommended level ${venue.recommendedLevel} · ${venue.phases.length} phases` }));
            }
            const locked = Boolean(venue.pavilion && !pavilion);
            if (!active) message = "Befriend a companion before entering the ring.";
            else if (locked) message = "Build the Battle Pavilion in Town & Bonds to enter this trial.";
            add(`Enter ${venue.name}`, TrainingAction.DistrictArena, !active || locked);
        }
        // Profiles have no controls. Refresh them without moving the scrollable party or its rows.
        activeProfile?.remove();
        activeProfile = active && !inBout
            ? profile(partnerId, `${displayName} · Active`, partner.affinity, undefined, undefined, active.shiny) : undefined;
        if (activeProfile) roster.prepend(activeProfile);
        while (party.nextElementSibling) party.nextElementSibling.remove();
        roster.append(...nextRoster);
        updateMoves(nextActions);
        announce(message);
    }

    return (...args: Parameters<typeof update>) => retainFocus(panel, () => update(...args), fallback);
}
