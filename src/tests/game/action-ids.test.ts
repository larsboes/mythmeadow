import { expect, test } from "bun:test";
import { TrainingAction } from "../../domain/progression";
import { StoryAction } from "../../domain/story";
import { Action } from "../../game/schema";

// Room, training and story actions share the first value of one intent, so their ids must not overlap.
test("room, training and story action ids are unique", () => {
    const ids = [Action, TrainingAction, StoryAction].flatMap(table => Object.values(table));
    expect(ids.length).toBe(new Set(ids).size);
});
