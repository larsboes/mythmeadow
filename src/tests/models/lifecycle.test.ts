import { expect, test } from "bun:test";
import * as delivery from "./delivery.tla";
import * as showcase from "./showcase.tla";

// Exercise the model entry points in Bun without running the external checker.
test("delivery model keeps promises with the sender through withdrawal and reuse", () => {
    delivery.join(1);
    delivery.join(0);
    delivery.volunteerOrWithdraw(1, true);
    delivery.volunteerOrWithdraw(0, false);
    expect(delivery.noInheritedPromise()).toBe(true);
    delivery.leave(1);
    expect(delivery.seatedOrNobody()).toBe(true);
    delivery.join(2);
    expect(delivery.noInheritedPromise()).toBe(true);
    delivery.volunteerOrWithdraw(2, true);
    delivery.donate(0);
    expect(delivery.noInheritedPromise()).toBe(true);
});

test("showcase model keeps the replacement author's name and restarts the deadline", () => {
    showcase.join(2);
    showcase.join(0);
    showcase.markOrReplace(0, 0);
    showcase.tick(false);
    showcase.markOrReplace(2, 1);
    showcase.leave(2);
    showcase.join(1);
    expect(showcase.atMostOne()).toBe(true);
    expect(showcase.namesSetter()).toBe(true);
    showcase.approachDeadline();
    showcase.tick(true); // No send at the original deadline. The replacement is still current.
    expect(showcase.goneAtDeadline()).toBe(true);
    showcase.tick(false);
    expect(showcase.goneAtDeadline()).toBe(true);
});
