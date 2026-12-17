import { Result } from "../../domain/progression";
import { gateHint } from "../../domain/valley-gates";
import {
    gateAhead, routeTo, sameTile, stepLength, valleyAccess, valleyStep, type ValleyAccess, type ValleyPosition,
} from "../../domain/valley-map";
import type { FarmClient, FarmSnapshot, MoveRequest } from "../../game/schema";
import { movementSent, sceneMeasure, traceScene } from "../scene-performance";
import { confirmedStepAnimationMs, manualStepInterval, previewWindowMs, routeStepIntervalMs } from "../movement-timing";
import { predictStep, previewContinuousStep, previewResolved, type MovePreview, type PendingMovePreview, type PreviewEnd } from "./movement-preview";
import type { RetryTap, Step } from "./movement-intent";
import type { mountMovementInput } from "./room";
import { createWalkRoute } from "./walk-route";

type Own = FarmSnapshot["players"][number] | undefined;

/**
 * Keep a blocked diagonal moving: take its newest straight part that the room would accept, else the
 * newest one, so a gate ahead still explains itself. Other steps pass unchanged.
 */
export function slideAlongWall(from: ValleyPosition, step: Step, access: ValleyAccess): Step {
    if (!step.slide || valleyStep(from, step.dx, step.dz, access)) return step;
    const [dx, dz] = step.slide.find(([x, z]) => valleyStep(from, x, z, access)) ?? step.slide[0];
    return { dx, dz, running: step.running, ...(step.pressedAt !== undefined && { pressedAt: step.pressedAt }) };
}

/**
 * Pace keyboard and click-route steps, predict them locally and keep the walk feedback text.
 * The room validates every step; this only decides when to send one and what to show meanwhile.
 */
export function createStepSender(options: {
    movementInput: ReturnType<typeof mountMovementInput>;
    setMovePreview: (step?: MovePreview, end?: PreviewEnd) => void;
    canMove: () => boolean;
    getWalkTarget: () => ValleyPosition | undefined;
    clearWalkTarget: () => void;
}) {
    let pendingPreview: PendingMovePreview | undefined;
    let pendingTap: { request: MoveRequest; retry: RetryTap; expiresAt: number } | undefined;
    let lastMove = -Infinity;
    /** The length of the last step sent (`stepLength`); the next route step waits in proportion. */
    let lastLength = 1;
    let nextManualMoveAt = -Infinity;
    let walkFeedback = "";
    const predictionEnabled = new URLSearchParams(location.search).get("prediction") !== "0";
    const walkRoute = createWalkRoute((from, to, access) => {
        const started = traceScene ? performance.now() : 0;
        const path = routeTo(from, to, access);
        if (traceScene) sceneMeasure("route-plan", started, { from: from.zone, to: to.zone });
        return path;
    });

    function startPreview(preview: MovePreview, now: number, request: MoveRequest) {
        pendingPreview = { ...preview, expiresAt: now + previewWindowMs, request };
        options.setMovePreview(preview);
    }

    function sendManualStep(snapshot: FarmSnapshot, session: FarmClient, now: number) {
        let step = options.movementInput.currentStep(now, pendingTap !== undefined);
        if (snapshot.training.result === Result.Active) {
            options.movementInput.discardTap();
            pendingTap = undefined;
            return;
        }
        if (now < nextManualMoveAt) return;
        if (pendingTap) {
            if (now >= pendingTap.expiresAt || !pendingTap.request.connectionCurrent()) pendingTap = undefined;
            else if (pendingTap.request.cooldownRejected()) {
                const retried = pendingTap.retry(now);
                pendingTap = undefined;
                if (retried) {
                    if (traceScene) sceneMeasure("movement-tap-retry", now);
                    step = options.movementInput.currentStep(now);
                }
            }
        }
        if (!step) return;
        const own = snapshot.players.find(({ slot }) => slot === snapshot.ownSlot);
        const access = valleyAccess(snapshot.story, snapshot.market, snapshot.ferry, snapshot.training.roster);
        if (own) step = slideAlongWall(own, step, access);
        const gate = own && gateAhead(own, step.dx, step.dz, access);
        if (gate) {
            // The room would refuse the step anyway; say what opens the way instead.
            options.movementInput.discardTap();
            nextManualMoveAt = now + manualStepInterval(step.running);
            walkFeedback = gateHint(gate);
            return;
        }
        const request = session.move(step.dx, step.dz, step.running);
        if (!request) return;
        lastMove = performance.now();
        const retry = options.movementInput.consumeTap(step.running);
        pendingTap = retry && { request, retry, expiresAt: lastMove + previewWindowMs };
        lastLength = stepLength(step.dx, step.dz);
        nextManualMoveAt = lastMove + manualStepInterval(step.running, lastLength);
        walkFeedback = "";
        if (traceScene) sceneMeasure("manual-step-send", lastMove);
        movementSent(step.dx, step.dz, step.pressedAt);
        if (!predictionEnabled || pendingPreview || !own) return;
        const preview = predictStep(own, step.dx, step.dz, step.running, access);
        if (preview) startPreview(preview, lastMove, request);
    }

    function sendRouteStep(snapshot: FarmSnapshot, own: Own, session: FarmClient, now: number) {
        const target = options.getWalkTarget();
        if (!target) { walkRoute.clear(); return; }
        options.movementInput.discardTap();
        if (!own || options.movementInput.currentStep(now) || !options.canMove()) return;
        walkFeedback = "";
        if (sameTile(own, target) || snapshot.training.result === Result.Active) {
            options.clearWalkTarget();
            walkRoute.clear();
            return;
        }
        if (now - lastMove < routeStepIntervalMs * lastLength) return;
        const step = walkRoute.next(own, target, valleyAccess(snapshot.story, snapshot.market, snapshot.ferry, snapshot.training.roster), now);
        if (step === "unreachable") {
            walkFeedback = "No walking route to that spot.";
            options.clearWalkTarget();
            walkRoute.clear();
            return;
        }
        if (!step) return;
        const [dx, dz] = step.direction;
        const request = session.move(dx, dz);
        if (!request) return;
        lastMove = performance.now();
        lastLength = stepLength(dx, dz);
        nextManualMoveAt = lastMove + manualStepInterval(false, lastLength);
        walkRoute.sent(step, lastMove, request.cooldownRejected);
        movementSent(dx, dz);
        if (!predictionEnabled || pendingPreview) return;
        const preview = previewContinuousStep(own, step.to, dx, dz, false);
        if (preview) startPreview({ ...preview, durationMs: confirmedStepAnimationMs(false, lastLength) }, lastMove, request);
    }

    return {
        sendManualStep,
        sendRouteStep,
        /** Clear the confirmed or expired preview before either input path predicts another step. */
        resolvePreview(own: Own, now: number) {
            const end = pendingPreview && previewResolved(pendingPreview, own, now);
            if (!end) return;
            pendingPreview = undefined;
            options.setMovePreview(undefined, end);
        },
        /** Drop buffered input and the preview when the local avatar is deselected. */
        reset() {
            options.movementInput.discardTap();
            pendingTap = undefined;
            if (!pendingPreview) return;
            pendingPreview = undefined;
            options.setMovePreview(undefined, "reset");
        },
        feedback: () => walkFeedback,
        /** Keep a gate hint only until the player walks again or follows a route. */
        settleFeedback(now: number) {
            if (walkFeedback && (options.getWalkTarget() || now - lastMove < 220)) walkFeedback = "";
        },
    };
}
