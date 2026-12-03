import { expect, test } from "bun:test";
import { cloudHomesteadState } from "../../client/views/cloud-view";
import { invalidCheckpointReason } from "../../game/checkpoint";

test("cloud homestead status separates a damaged checkpoint from a readable or missing one", () => {
    expect(cloudHomesteadState({ homestead: false })).toBe("missing");
    expect(cloudHomesteadState({ homestead: true })).toBe("ready");
    expect(cloudHomesteadState({ homestead: true, homesteadError: invalidCheckpointReason })).toBe("damaged");
});
