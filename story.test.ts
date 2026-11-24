import { expect, test } from "bun:test";
import { createApp } from "@dylanebert/shallot/app";
import { Time } from "@dylanebert/shallot/ecs";
import { local } from "@dylanebert/shallot/multiplayer";
import { farm, FarmSession } from "./farm";
import { Channel, Form, journalEntries, Stage, StoryAction } from "./story";

for (const wetland of [true, false]) {
    const route = wetland ? "clearing and Reedwake" : "farm and Rainmantle";
    test(`The Waking Valley plays through the ${route} branch`, async () => {
        const host = await local(farm, {
            rooms: true,
            seed: 129,
            faults: { minDelay: 0, maxDelay: 0, loss: 0, duplication: 0 },
        });
        const room = host.create()!;
        const firstSeat = await host.join(room.code, room.creator);
        const secondSeat = await host.join(room.code);
        const first = await createApp({ defaults: false, plugins: [firstSeat.plugin] });
        const second = await createApp({ defaults: false, plugins: [secondSeat.plugin] });
        try {
            const step = () => {
                for (let i = 0; i < 20; i++) {
                    host.pump(Time.FIXED_DT);
                    for (const app of [first, second]) {
                        app.world.step(Time.FIXED_DT);
                        app.world.resource(FarmSession).client?.update();
                    }
                }
            };
            step();
            const player = first.world.resource(FarmSession).client!;
            const observer = second.world.resource(FarmSession).client!;
            const snapshot = () => player.snapshot()!;
            const position = () => snapshot().players.find(({ slot }) => slot === snapshot().ownSlot);
            const move = (dx: number, dz: number, repeat = 1) => {
                for (let i = 0; i < repeat; i++) {
                    const current = position()!;
                    player.move(dx, dz);
                    step();
                    expect(position()).toMatchObject({ x: current.x + dx, z: current.z + dz });
                }
            };
            const action = (id: number, stage: number) => {
                player.storyAction(id);
                step();
                expect(snapshot().story.stage).toBe(stage);
                expect(observer.snapshot()!.story).toEqual(snapshot().story);
            };

            action(StoryAction.Rest, Stage.Arrival);
            move(-1, 0);
            action(StoryAction.Talk, Stage.Tracks);
            move(1, 0, 3);
            action(StoryAction.Tracks, Stage.Offering);
            move(1, 0);
            player.harvest();
            step();
            expect(snapshot().crops).toBe(1);
            move(-1, 0);
            move(0, -1, 2);
            action(StoryAction.Offer, Stage.Waiting);
            expect(snapshot().crops).toBe(0);
            move(0, 1);
            expect(snapshot().story.stage).toBe(Stage.Sluice);
            move(0, 1);
            move(1, 0, 2);
            action(StoryAction.ConfirmWater, Stage.Sluice);
            action(wetland ? StoryAction.Clearing : StoryAction.Farm, Stage.Sluice);
            expect(snapshot().story.channel).toBe(Channel.Dry);
            action(StoryAction.ConfirmWater, Stage.Dusk);
            expect(snapshot().story.channel).toBe(wetland ? Channel.Clearing : Channel.Farm);

            move(-1, 0, 5);
            action(StoryAction.Rest, Stage.Morning);
            move(1, 0, wetland ? 4 : 2);
            action(StoryAction.SeeMorning, Stage.Bond);
            action(wetland ? StoryAction.Reedwake : StoryAction.Rainmantle, Stage.Bond);
            action(wetland ? StoryAction.ScoutReeds : StoryAction.TendBeds, Stage.Bond);
            action(wetland ? StoryAction.Reedwake : StoryAction.Rainmantle, Stage.Evolved);
            expect(snapshot().story.form).toBe(wetland ? Form.Reedwake : Form.Rainmantle);
            if (!wetland) move(0, 1);
            action(StoryAction.UseGift, Stage.Complete);
            expect(journalEntries(snapshot().story)).toHaveLength(4);
            if (wetland) move(1, 0, 2);
        } finally {
            first.dispose();
            second.dispose();
            host.dispose();
        }
    });
}
