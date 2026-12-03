import { activeCreature, levelFor, nextLevelXp, ROSTER_CAP } from "../../domain/creature-roster";
import { boostedCatchOdds, type ActiveDishBoost } from "../../domain/dishes";
import { venueForMode, type DistrictArena } from "../../domain/district-arenas";
import { canClaimLegendary, isLegendarySpecies } from "../../domain/legendary";
import {
    canBefriend, catchOdds, companionName, partnerCapacity, Result, rivalCapacity,
    rivalWillCharge, sparringOpponent, species, TrainingAction, typeMultiplier, type Training,
} from "../../domain/progression";
import { CATCH_CHARMS, getPacked } from "../../domain/valley-items";
import { companionSprite } from "../render/creature-view";
import { badge, btn, el, setText } from "../ui/dom";
import { listRow } from "../ui/list-row";
import { spriteThumbnail } from "../ui/portrait";
import { mountBreeding, type BreedingControls } from "./breeding-view";
import { companionLabel } from "./companion-label";

/** Keep the current move and the live battle announcement available across confirmed turns. */
export function mountTraining(panel: HTMLElement, summary: HTMLElement) {
    const breeding = mountBreeding();
    const roster = el("div", { className: "training-roster" });
    const notice = el("p");
    notice.setAttribute("role", "status");
    notice.setAttribute("aria-atomic", "true");
    const actions = el("div", { className: "training-actions" });
    panel.append(roster, breeding.panel, notice, actions);
    let controls = new Map<string, HTMLButtonElement>();
    let previous = "";

    function keepFocus(focused: HTMLElement | undefined) {
        if (!focused) return;
        if (panel.contains(focused) && !focused.closest("[hidden]") && !focused.matches(":disabled")) {
            if (panel.ownerDocument.activeElement !== focused) focused.focus();
            return;
        }
        const next = panel.hidden ? null : actions.querySelector<HTMLButtonElement>("button:enabled");
        (next ?? summary).focus();
    }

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

    return (
        state?: Training, rival = -1, send?: (action: number, target?: number) => void,
        crops = 0, onSnack?: () => void, venue?: DistrictArena, pavilion = false, charmBag = 0, boost?: ActiveDishBoost,
        breedingControls?: BreedingControls,
    ) => {
        const activeElement = panel.ownerDocument.activeElement;
        const focused = activeElement instanceof HTMLElement && panel.contains(activeElement) ? activeElement : undefined;
        panel.hidden = !state || (!state.roster.entries.length && rival < 0 && !venue && !breedingControls?.egg);
        if (panel.hidden || !state || !send) {
            previous = "";
            setText(notice, "");
            keepFocus(focused);
            return;
        }
        const inBout = state.result === Result.Active;
        if (inBout) breeding.panel.hidden = true;
        else breeding.update(state.roster, breedingControls);
        const key = JSON.stringify([state, rival, crops, venue?.mode, pavilion, charmBag, boost?.dish.kind]);
        if (key === previous) {
            keepFocus(focused);
            return;
        }
        previous = key;
        const nextControls = new Map<string, HTMLButtonElement>();
        const nextRoster: HTMLElement[] = [];
        const nextActions: HTMLButtonElement[] = [];
        let message = "";
        function control(action: number, label: string, onClick: () => void, disabled = false, hint = "", target?: number) {
            const id = target === undefined ? String(action) : `${action}:${target}`;
            const button = controls.get(id) ?? btn(label, onClick);
            setText(button, label);
            button.disabled = disabled;
            button.title = hint;
            button.onclick = onClick;
            nextControls.set(id, button);
            return button;
        }
        const add = (label: string, action: number, disabled = false, hint?: string, target?: number) => {
            nextActions.push(control(action, label, () => send(action, target), disabled, hint, target));
        };

        const { entries, activeSlot } = state.roster;
        const active = activeCreature(state.roster);
        const partnerId = active?.species ?? 0;
        const xp = active?.xp ?? 0;
        const partner = species[partnerId]!;
        const level = levelFor(xp);
        const displayName = companionName(partnerId, level);
        const full = entries.length >= ROSTER_CAP;
        if (active) {
            const target = nextLevelXp(xp);
            nextRoster.push(el("strong", { text: `Roster ${entries.length}/${ROSTER_CAP} · Caught: ${state.caughtTotal}` }),
                el("div", { className: "training-party" }, ...entries.map((creature, slot) => {
                    const affinity = species[creature.species]!.affinity;
                    const label = `${companionLabel(creature, slot)} · ${affinity}`;
                    if (slot === activeSlot) {
                        return listRow(`${label} · Active · ${target === undefined ? "Max level" : `Next level at ${target} XP`}`, [], "warm");
                    }
                    const counter = inBout && typeMultiplier(affinity, species[state.opponent]!.affinity) > 1;
                    return listRow(label, [control(TrainingAction.Switch,
                        counter ? `Counter with #${slot + 1} (1.5× +Focus)` : `Switch to #${slot + 1}`,
                        () => send(TrainingAction.Switch, slot), false, "", slot,
                    )]);
                })));
        }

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
                nextActions.push(control(TrainingAction.Snack, "Crop snack (+6 HP)", onSnack, crops <= 0));
            }
            add("Leave practice", TrainingAction.Leave);
        } else if (state.result === Result.Won || state.result === Result.Lost) {
            const wild = species[state.opponent]!;
            message = state.result === Result.Won ?
                `${displayName} won${state.rewardXp ? ` and earned ${state.rewardXp} XP` : ""}.` +
                    (canBefriend(state, state.opponent) ? ` ${wild.name} will now join you if invited.` : "") :
                `${displayName} gained +${state.rewardXp} insight XP. No Crowns lost—ready to rematch anytime!`;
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
        if (active && !inBout) {
            nextRoster.unshift(profile(partnerId, `${displayName} · Active`, partner.affinity, undefined, undefined, active.shiny));
        }
        roster.replaceChildren(...nextRoster);
        const remaining = new Set<Element>(nextActions);
        for (const child of Array.from(actions.children)) {
            if (!remaining.has(child)) child.remove();
        }
        nextActions.forEach((button, index) => {
            const current = actions.children[index];
            if (button !== current) actions.insertBefore(button, current ?? null);
        });
        controls = nextControls;
        setText(notice, message);
        keepFocus(focused);
    };
}
