import { defineRegion } from "../terrain/region";

export const SHELLBANK_PIER = [4, 4] as const;
export const SHELLBANK_FORAGE = [6, 7] as const;

/** A low island south of Saltmarrow, with one marked channel and no other approach. */
export const shellbank = defineRegion({
    name: "Shellbank",
    origin: [-68, 28],
    arrival: SHELLBANK_PIER,
    seed: 0x5e11ba,
    terrain: {
        rows: [
            "~~o~~~~~~~~~~~~",
            "~~o~~~~~~~~~~~~",
            "~~ooo~~~~~~~~~~",
            "~~~~o~~~~~~~~~~",
            "~~~~bss~~~~~~~~",
            "~~~s=ss~ss~~~~~",
            "~~~s=..sss~~~~~",
            "~~ss==.sss~~~~~",
            "~~~sssss.ss~~~~",
            "~~~~~~sss.ss~~~",
            "~~~~~~~ss..s~~~",
            "~~~~~~~~sssss~~",
            "~~~~~~~~~sss~~~",
            "~~~~~~~~~~~~~~~",
            "~~~~~~~~~~~~~~~",
        ],
    },
    targets: [SHELLBANK_FORAGE],
    scenery: { trees: 0, bushes: 2 },
});
