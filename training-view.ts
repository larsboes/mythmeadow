import { creatureSprites, wildSprite } from "./creature-view";
import {
    levelFor, nextLevelXp, partnerCapacity, Result, rivalCapacity, rivalWillCharge,
    species, TrainingAction, xpFor, type Training,
} from "./progression";

export function mountTraining(panel: HTMLElement) {
    const sprites = creatureSprites();
    let previous = "";

    function button(label: string, action: () => void, disabled = false) {
        const item = document.createElement("button");
        item.type = "button";
        item.textContent = label;
        item.disabled = disabled;
        item.onclick = action;
        return item;
    }

    function profile(index: number, label: string, hp?: number, max?: number) {
        const unit = document.createElement("div");
        unit.className = "training-profile";
        const portrait = document.createElement("canvas");
        portrait.width = 94;
        portrait.height = 84;
        portrait.setAttribute("aria-hidden", "true");
        portrait.getContext("2d")!.drawImage(sprites[wildSprite(index)]!, 0, 0, 94, 84);
        const title = document.createElement("strong");
        title.textContent = label;
        unit.append(portrait, title);
        if (hp !== undefined && max !== undefined) {
            const meter = document.createElement("progress");
            meter.max = max;
            meter.value = hp;
            meter.setAttribute("aria-label", `${label} stamina`);
            const value = document.createElement("small");
            value.textContent = `Stamina ${hp} / ${max}`;
            unit.append(meter, value);
        }
        return unit;
    }

    return (state?: Training, rival = -1, send?: (action: number, target?: number) => void) => {
        panel.hidden = !state || (!state.owned && rival < 0);
        if (panel.hidden || !state || !send) {
            previous = "";
            return;
        }
        const key = JSON.stringify([state, rival]);
        if (key === previous) return;
        previous = key;
        const roster = document.createElement("div");
        roster.className = "training-roster";
        const notice = document.createElement("p");
        notice.setAttribute("role", "status");
        const actions = document.createElement("div");
        actions.className = "training-actions";
        const add = (label: string, action: number, disabled = false, hint?: string) => {
            const item = button(label, () => send(action), disabled);
            if (hint) item.title = hint;
            actions.append(item);
        };

        const partner = species[state.partner]!;
        const xp = xpFor(state);
        const level = levelFor(xp);
        if (state.owned) {
            const target = nextLevelXp(xp);
            const owned = document.createElement("div");
            owned.className = "training-party";
            owned.textContent = `${partner.name} · Lv. ${level} · ${target === undefined ? "Max level" : `${xp} / ${target} XP`}`;
            for (const [index, creature] of species.entries()) {
                if (!(state.owned & (1 << index)) || index === state.partner) continue;
                owned.append(button(`Choose ${creature.name}`, () => send(TrainingAction.Switch, index),
                    state.result === Result.Active));
            }
            roster.append(owned);
        }

        if (state.result === Result.Active) {
            const wild = species[state.opponent]!;
            roster.append(
                profile(state.partner, `${partner.name} · Lv. ${level}`, state.stamina, partnerCapacity(level)),
                profile(state.opponent, `Wild ${wild.name} · Lv. ${wild.rank}`, state.rivalStamina, rivalCapacity(wild.rank)),
            );
            notice.textContent = state.turn > 0 ? `Last turn: dealt ${state.lastDamage}, took ${state.lastReply}. ` : "";
            notice.textContent += rivalWillCharge(state) ? `${wild.name} is about to lunge. Brace to absorb the hit.` :
                state.focus ? "Your companion is focused. Its next attack is stronger." : "Choose a move.";
            add("Strike", TrainingAction.Strike);
            add("Brace", TrainingAction.Brace);
            add(partner.move, TrainingAction.Signature, level < 2 || Boolean(state.signatureUsed),
                level < 2 ? "Unlocked at level 2." : partner.technique);
            add("Leave practice", TrainingAction.Leave);
        } else if (state.result === Result.Won || state.result === Result.Lost) {
            const wild = species[state.opponent]!;
            notice.textContent = state.result === Result.Won ?
                `${partner.name} won${state.rewardXp ? ` and earned ${state.rewardXp} XP` : ""}.` +
                    (state.owned & (1 << state.opponent) ? "" : ` ${wild.name} will now join you if invited.`) :
                `${partner.name} is tired. You can try again with full stamina.`;
            add("Continue", TrainingAction.Leave);
        } else if (rival >= 0) {
            const wild = species[rival]!;
            roster.append(profile(rival, `Wild ${wild.name} · Lv. ${wild.rank}`));
            notice.textContent = `${wild.affinity} creature`;
            const bit = 1 << rival;
            if (state.owned) add("Practice match", TrainingAction.Challenge);
            if (!(state.owned & bit) && (!state.owned || state.earned & bit))
                add(`Befriend ${wild.name}`, TrainingAction.Befriend);
        }

        panel.replaceChildren(roster, notice, actions);
    };
}
