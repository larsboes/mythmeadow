import { defineRegion } from "../terrain/region";
import { isWillowCourt, isWillowParcel, willowParcels } from "../willowbank";

export const TRAIL_GATE = [6, 0] as const;
export const TRAIL_CROSSING = [12, 6] as const;
export const WILLOW_EXIT = [6, 23] as const;

const doors = [willowParcels.tailor.door, willowParcels.salon.door, willowParcels.bistro.door, willowParcels.atelier.door];

export const willowbank = defineRegion({
    name: "Willowbank",
    origin: [-3, 24],
    arrival: TRAIL_GATE,
    seed: 0x74a1102,
    terrain: {
        rows: [
            "####..=~..####....######",
            "##....=~................",
            "#.....=~................",
            "#.....=~................",
            "#..====~................",
            "#.....=~................",
            "#.....+b+++++===========",
            "#.....=~..=.............",
            "#.....=~~~=.............",
            "......=~~~..............",
            "......=~~~..............",
            "=======~~~..............",
            "......=~~~..............",
            "......=~~~..............",
            "#.....=~~~..............",
            "#.....=~~~..............",
            "##....=~~~..............",
            "##....=~~~..............",
            "##....=~~~..............",
            "##....=~~~..............",
            "##....=~~~..............",
            "##....=~~~..............",
            "##....=~~~..............",
            "##....=~~~..............",
        ],
    },
    targets: [
        WILLOW_EXIT, TRAIL_CROSSING, [0, 11], willowParcels.tailor.door, willowParcels.salon.door,
        [5, 3], [10, 8], [6, 10], [5, 2], [10, 9], [11, 14], [18, 6],
        [2, 6], [9, 3], [15, 14],
    ],
    reserved: [
        TRAIL_GATE, WILLOW_EXIT, TRAIL_CROSSING, [0, 11], [5, 3], [10, 8], [6, 10],
        [5, 2], [10, 9], [11, 14], [18, 6], [2, 6], [9, 3], [15, 14], ...doors,
    ],
    isBlocked: isWillowParcel,
    keepClear: isWillowCourt,
    scenery: { trees: 28, features: 8, hills: 4 },
});
