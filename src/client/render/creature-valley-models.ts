import { ellipsoid, rings, thread, type Mesh, type Part, type Vec3 } from "./mesh";

const compactParts = (parts: readonly Part[]) => parts.map((part) => ellipsoid(part, { rings: 4, sides: 8 }));

const cobblecoilBody: Part[] = [
    ["#515b60", [.04, .36, -.09], [.61, .34, .72]],
    ["#876747", [.08, .61, -.17], [.66, .35, .72]],
    ["#668a99", [-.26, .39, .66], [.29, .21, .30], -.03],
    ["#bfd0b5", [-.31, .32, .80], [.19, .13, .16]],
    ["#40545d", [-.56, .13, .40], [.19, .13, .23]],
    ["#485b63", [.39, .14, .42], [.22, .13, .20]],
    ["#40545d", [-.50, .14, -.38], [.19, .13, .22]],
    ["#485b63", [.56, .12, -.36], [.18, .12, .19]],
    ["#273741", [-.40, .43, .84], [.055, .065, .060]],
    ["#273741", [-.13, .45, .87], [.060, .064, .057]],
];

// The beveled plates step sideways and down around the tail, leaving the slate face under a low brow.
const cobblecoilPlates: Part[] = [
    ["#d9aa72", [-.16, .71, .40], [.56, .15, .26]],
    ["#e6bb86", [-.05, .88, .13], [.66, .20, .24]],
    ["#c5915c", [.08, .92, -.17], [.64, .19, .25]],
    ["#b98354", [.25, .79, -.44], [.50, .17, .25]],
    ["#ae744d", [.44, .57, -.64], [.34, .14, .24]],
];

function sandstonePlate([color, [x, y, z], [width, height, depth]]: Part) {
    return rings(color, [
        [y - height, width * .68, depth * .64, z, x],
        [y - height * .64, width, depth, z, x],
        [y + height * .25, width * .96, depth * .92, z, x],
        [y + height, width * .58, depth * .54, z + .025, x - .04],
    ], 8);
}

const bellstiltBody: Part[] = [
    ["#377479", [0, 1.02, .04], [.38, .32, .40]],
    ["#579b91", [.04, 1.04, .35], [.28, .20, .22]],
    ["#284447", [-.08, 1.07, .54], [.055, .063, .056]],
    ["#284447", [.19, 1.07, .51], [.054, .063, .057]],
    ["#b68c50", [.04, .72, .24], [.09, .12, .09]],
];

const bellstiltLegs: readonly { color: string; points: [Vec3, Vec3, Vec3] }[] = [
    { color: "#3d777a", points: [[-.23, 1.00, -.06], [-.49, .49, -.15], [-.66, .115, .11]] },
    { color: "#4b8c86", points: [[.04, .94, .30], [.06, .48, .57], [.10, .115, .71]] },
    { color: "#326468", points: [[.24, .98, -.16], [.51, .51, -.39], [.66, .115, -.51]] },
];

// Flared ivory above a shadowed rim; narrow legs leave open space between the three feet.
const bellstiltShell = [
    rings("#ac8b5d", [
        [1.17, .47, .38, .01],
        [1.22, .59, .47],
        [1.28, .53, .42],
    ], 10),
    rings("#e8dabb", [
        [1.24, .55, .44],
        [1.34, .59, .46],
        [1.51, .44, .36, -.02],
        [1.73, .31, .27, -.04],
        [1.86, .21, .19, -.04],
        [1.92, .12, .11, -.04],
    ], 10),
];

/** Valley wildlife assembled from the game's compact creature meshes. */
export const valleyCreatureModels = {
    cobblecoil: [...compactParts(cobblecoilBody), ...cobblecoilPlates.map(sandstonePlate)],
    bellstilt: [
        ...compactParts(bellstiltBody),
        ...bellstiltLegs.flatMap(({ color, points }) =>
            [thread(color, points, .069), ellipsoid([color, points[2], [.14, .108, .16]], { rings: 4, sides: 8 })]),
        ...bellstiltShell,
    ],
} satisfies Record<string, Mesh[]>;
