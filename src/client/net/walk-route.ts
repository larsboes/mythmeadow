import type { Tile } from "../../domain/map";
import { routeTo, sameTile, valleyStep, type ValleyAccess, type ValleyPosition } from "../../domain/valley-map";

const confirmTimeoutMs = 500;

type Plan = {
    target: ValleyPosition;
    access: ValleyAccess;
    at: ValleyPosition;
    steps: Tile[];
    index: number;
    pending?: { to: ValleyPosition; sentAt: number; cooldownRejected: () => boolean };
};
type NextStep = { direction: Tile; to: ValleyPosition };

function accessChanged(before: ValleyAccess, after: ValleyAccess) {
    for (const key in before) {
        const gate = key as keyof ValleyAccess;
        if (before[gate] !== after[gate]) return true;
    }
    return false;
}

/** Follow one plan using confirmed tiles. Replan only after interruption, stale confirmation, or changed access. */
export function createWalkRoute(findRoute = routeTo) {
    let plan: Plan | undefined;
    return {
        clear() { plan = undefined; },
        next(at: ValleyPosition, target: ValleyPosition, access: ValleyAccess, now: number): NextStep | "unreachable" | undefined {
            if (plan && sameTile(plan.target, target) && !accessChanged(plan.access, access)) {
                if (plan.pending && sameTile(plan.pending.to, at)) {
                    plan = { ...plan, at, index: plan.index + 1, pending: undefined };
                } else if (!sameTile(plan.at, at) || (plan.pending && now - plan.pending.sentAt >= confirmTimeoutMs)) {
                    plan = undefined;
                } else if (plan.pending) {
                    // A known refusal releases this step without waiting for the missing-confirmation timeout.
                    if (!plan.pending.cooldownRejected()) return;
                    plan.pending = undefined;
                }
            } else {
                plan = undefined;
            }
            if (sameTile(at, target)) return;
            if (!plan) {
                const steps = findRoute(at, target, access);
                if (!steps?.length) return "unreachable";
                plan = { at, target, access, steps, index: 0 };
            }
            const direction = plan.steps[plan.index];
            const to = direction && valleyStep(at, ...direction, access);
            return direction && to ? { direction, to } : "unreachable";
        },
        sent({ to }: NextStep, now: number, cooldownRejected: () => boolean) {
            if (plan) plan.pending = { to, sentAt: now, cooldownRejected };
        },
    };
}
