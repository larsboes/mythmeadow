import { boostedCatchOdds, type ActiveDishBoost } from "../../domain/dishes";
import { venueForMode, type DistrictArena } from "../../domain/district-arenas";
import {
    catchOdds, companionName, levelFor, nextLevelXp, partnerCapacity, Result, rivalCapacity,
    rivalWillCharge, species, TrainingAction, typeMultiplier, xpFor, type Training,
} from "../../domain/progression";
import { CATCH_CHARMS, getPacked } from "../../domain/valley-items";
import { creatureSprites, wildSprite } from "../render/creature-view";
import { badge, btn, el } from "../ui/dom";
import { spriteThumbnail } from "../ui/portrait";

export function mountTraining(panel: HTMLElement) {
    const sprites = creatureSprites();
    let previous = "";

    function profile(index: number, label: string, affinity: string, hp?: number, max?: number) {
        const unit = el("div", { className: "training-profile" },
            spriteThumbnail(sprites[wildSprite(index)]!, 94, 84),
            el("strong", { text: label }),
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
    ) => {
        panel.hidden = !state || (!state.owned && rival < 0 && !venue);
        if (panel.hidden || !state || !send) {
            previous = "";
            return;
        }
        const key = JSON.stringify([state, rival, crops, venue?.mode, pavilion, charmBag, boost?.dish.kind]);
        if (key === previous) return;
        previous = key;
        const roster = el("div", { className: "training-roster" });
        const notice = el("p");
        notice.setAttribute("role", "status");
        const actions = el("div", { className: "training-actions" });
        const add = (label: string, action: number, disabled = false, hint?: string) => {
            actions.append(btn(label, () => send(action), { disabled, title: hint }));
        };

        const partner = species[state.partner]!;
        const xp = xpFor(state);
        const level = levelFor(xp);
        const displayName = companionName(state.partner, level);
        if (state.owned) {
            const target = nextLevelXp(xp);
            const owned = el("div", {
                className: "training-party",
                text: `${displayName} · Lv. ${level} (${partner.affinity}) · ${target === undefined ? "Max level" : `${xp} / ${target} XP`} · Caught: ${state.caughtTotal}`,
            });
            for (const [index, creature] of species.entries()) {
                if (!(state.owned & (1 << index)) || index === state.partner) continue;
                const cLevel = levelFor(xpFor(state, index));
                const cName = companionName(index, cLevel);
                const adv = state.result === Result.Active && typeMultiplier(creature.affinity, species[state.opponent]!.affinity) > 1;
                owned.append(btn(
                    adv ? `Counter: ${cName} (1.5× +Focus)` : `Switch to ${cName}`,
                    () => send(TrainingAction.Switch, index),
                ));
            }
            roster.append(owned);
        }

        if (state.result === Result.Active) {
            const wild = species[state.opponent]!;
            const activeVenue = venueForMode(state.arenaMode);
            const mult = typeMultiplier(partner.affinity, wild.affinity);
            const vs = badge(
                `${state.arenaMode ? "ARENA " : ""}${mult > 1 ? "1.5×" : mult < 1 ? "0.75×" : "VS"}`,
                "training-vs",
            );
            const statusText = state.rivalStatus === 1 ? " · Burned" : state.rivalStatus === 2 ? " · Soaked" : state.rivalStatus === 3 ? " · Dazed" : "";
            const arena = el("div", { className: "training-arena" },
                profile(state.partner, `${displayName} · Lv. ${level}`, partner.affinity, state.stamina, partnerCapacity(level)),
                vs,
                profile(state.opponent, `${state.arenaMode ? "Arena " : "Wild "}${wild.name}${statusText}`, wild.affinity, state.rivalStamina, rivalCapacity(wild.rank, state.arenaMode ? level : 0)),
            );
            if (activeVenue) roster.append(el("small", { text: `${activeVenue.name} · ${activeVenue.description}` }));
            roster.append(arena);
            const effNote = mult > 1 ? " Super effective!" : mult < 1 ? " Resisted." : "";
            notice.textContent = state.turn > 0 ? `Last turn: dealt ${state.lastDamage}${effNote} Took ${state.lastReply}. ` : "";
            notice.textContent += rivalWillCharge(state) ? `${wild.name} is about to lunge. Brace or Daze to blunt it.` :
                state.focus ? "Your companion is focused. Its next attack is stronger." : `Choose a move.${effNote}`;
            add("Strike", TrainingAction.Strike);
            add("Brace", TrainingAction.Brace);
            add(partner.tactic, TrainingAction.Tactic, false, partner.tacticNote);
            add(partner.move, TrainingAction.Signature, level < 2 || Boolean(state.signatureUsed),
                level < 2 ? "Unlocked at level 2." : partner.technique);
            if (!state.arenaMode) {
                const baseOdds = catchOdds(state);
                add(`Throw Charm (${boostedCatchOdds(baseOdds, boost)}%)`, TrainingAction.Catch, false,
                    "Weakening HP, status effects, and counter-swaps raise catch odds.");
                CATCH_CHARMS.forEach((charm, tier) => {
                    const count = getPacked(charmBag, tier);
                    if (count <= 0) return;
                    const odds = boostedCatchOdds(baseOdds, boost, charm.bonus);
                    actions.append(btn(
                        `${charm.name} ×${count} (${odds}%)`,
                        () => send(TrainingAction.CatchCharm, tier),
                        { title: charm.note },
                    ));
                });
            }
            if (onSnack) {
                actions.append(btn("Crop snack (+6 HP)", onSnack, { disabled: crops <= 0 }));
            }
            add("Leave practice", TrainingAction.Leave);
        } else if (state.result === Result.Won || state.result === Result.Lost) {
            const wild = species[state.opponent]!;
            notice.textContent = state.result === Result.Won ?
                `${displayName} won${state.rewardXp ? ` and earned ${state.rewardXp} XP` : ""}.` +
                    (state.owned & (1 << state.opponent) ? "" : ` ${wild.name} will now join you if invited.`) :
                `${displayName} gained +${state.rewardXp} insight XP. No Crowns lost—ready to rematch anytime!`;
            add("Continue", TrainingAction.Leave);
        } else if (rival >= 0) {
            const wild = species[rival]!;
            roster.append(profile(rival, `Wild ${wild.name} · Lv. ${wild.rank}`, wild.affinity));
            notice.textContent = `${wild.affinity} creature`;
            const bit = 1 << rival;
            if (state.owned) {
                add("Practice match", TrainingAction.Challenge);
                actions.append(btn("Arena Trial (Scaled)", () => send(TrainingAction.Arena, rival)));
            }
            if (!(state.owned & bit) && (!state.owned || state.earned & bit))
                add(`Befriend ${wild.name}`, TrainingAction.Befriend);
        } else if (state.owned) {
            notice.textContent = "Companion ready. Challenge a scaled Valley Arena anytime:";
            actions.append(btn("Arena Trial (Scaled)", () => send(TrainingAction.Arena, (state.partner + 2) % species.length)));
        }

        if (venue && state.result === Result.Idle) {
            roster.append(el("p", { text: `${venue.name} — ${venue.description}` }));
            const locked = Boolean(venue.pavilion && !pavilion);
            if (!state.owned) notice.textContent = "Befriend a companion before entering the ring.";
            else if (locked) notice.textContent = "Build the Battle Pavilion in Town & Bonds to enter this trial.";
            add(`Enter ${venue.name}`, TrainingAction.DistrictArena, !state.owned || locked);
        }
        panel.replaceChildren(roster, notice, actions);
    };
}
