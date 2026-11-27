import { expect, test } from "bun:test";
import { farmFedBanks, scatterFarmEdges } from "../../client/render/scene/farm-scatter";
import { COTTAGE, GARDEN_PLOTS, homeFarm } from "../../domain/map";

const { isPath, isWalkable } = homeFarm;
const isWater = (x: number, z: number) => homeFarm.terrain.is(x, z, "water");
import { Channel, FARM_CHANNEL, REED_BANK, Stage } from "../../domain/story";

test("farm scatter is seed-stable and follows the authored path, creek, and walls", () => {
    const details = scatterFarmEdges();
    expect(details).toEqual(scatterFarmEdges());
    expect(scatterFarmEdges(23)).toEqual(scatterFarmEdges(23));
    expect(scatterFarmEdges(23)).not.toEqual(details);
    expect(new Set(details.map(({ kind }) => kind))).toEqual(new Set(["stone", "grass", "reed", "flower"]));

    const directions = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;
    for (const { kind, position: [px, pz] } of details) {
        if (kind === "flower") {
            const front = pz > COTTAGE.z + COTTAGE.depth;
            expect(front ? px - COTTAGE.x <= .52 || px - COTTAGE.x >= 1.14 :
                px > COTTAGE.x + COTTAGE.width).toBe(true);
            continue;
        }
        const x = Math.floor(px), z = Math.floor(pz);
        expect(isWalkable(x, z)).toBe(true);
        expect(GARDEN_PLOTS.some(([gx, gz]) => gx === x && gz === z)).toBe(false);
        expect(isPath(x, z)).toBe(kind === "stone");
        if (kind === "reed") expect(directions.some(([dx, dz]) => isWater(x + dx, z + dz))).toBe(true);
        if (kind === "grass") expect(directions.some(([dx, dz]) => isPath(x + dx, z + dz))).toBe(true);
    }
});

test("morning scatter follows the selected channel and stays off a bank bordering open water", () => {
    expect(farmFedBanks({ stage: Stage.Dusk, channel: Channel.Clearing })).toEqual([]);
    expect(farmFedBanks({ stage: Stage.Morning, channel: Channel.Dry })).toEqual([]);

    for (const [channel, landing, alongX] of [
        [Channel.Clearing, REED_BANK, false], [Channel.Farm, FARM_CHANNEL, true],
    ] as const) {
        const banks = farmFedBanks({ stage: Stage.Morning, channel });
        expect(banks[0]?.tile).toEqual(landing);
        expect(banks).toEqual(farmFedBanks({ stage: Stage.Complete, channel }));
        for (const bank of banks) {
            expect(bank.alongX).toBe(alongX);
            expect(bank.details.some(({ kind }) => kind === "wet-stone")).toBe(true);
            expect(bank.details.some(({ kind }) => kind === "shoot")).toBe(true);
            const [x, z] = bank.tile;
            for (const { position: [px, pz] } of bank.details) {
                expect([Math.floor(px), Math.floor(pz)]).toEqual([x, z]);
                expect(alongX ? isWater(x, z + Math.sign(pz - z - .5)) :
                    isWater(x + Math.sign(px - x - .5), z)).toBe(false);
            }
        }
    }
});
