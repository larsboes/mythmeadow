"""Kit’s survey clothes: checked waistcoat, folded cravat, cuffed field trousers and a flush map case."""

from dataclasses import replace
from math import cos, sin, sqrt, tau

import numpy as np

from detail import stroke
from figure import arms
from footwear import boots
from seed_faire import sleeves
from surface import Part, rgb, section_at
from trail import trousers


# Tailored waistcoat sections from double-pointed tails to nape with a defined feminine waist.
VEST = [
    (1.826, .288, .204, 0, 0, .79), (1.862, .286, .201, 0, 0, 1.04),
    (1.949, .268, .191, 0, 0, 1.00), (2.027, .230, .168, 0, 0, .95),
    (2.095, .186, .146, 0, 0, .91), (2.171, .168, .137, 0, .002, 1.00),
    (2.253, .178, .145, 0, .005, 1.05), (2.361, .212, .173, 0, .017, 1.03),
    (2.453, .222, .175, 0, .021, 1.08), (2.540, .242, .145, 0, .009, 1.10),
    (2.602, .198, .112, 0, .002, 1.00), (2.653, .070, .080, 0, .001, .95),
]


def checks(u, v):
    """Warp, weft, fine windowpane tweed weave, princess seams and topstitching on Kit's waistcoat."""
    a = tau * (u - .5)
    x_dir = np.sin(a)
    x, y = 18 * tau * u, 12 * tau * v
    window = stroke(np.sin(.5 * x), .125) + stroke(np.sin(.5 * y), .132)
    stripe = stroke(np.sin(x - .36), .105) + stroke(np.sin(y - .34), .125)
    pinstripe = .028 * np.cos(u * tau * 46)
    princess = stroke(abs(x_dir) - .44, .014)
    p_stitch = stroke(abs(x_dir) - .410, .007) * np.clip(np.cos(v * tau * 54) * 2.5, 0., 1.)
    hem_stitch = stroke(v - .925, .006) * np.clip(np.cos(u * tau * 60) * 2.5, 0., 1.)
    waist_cinch = .16 * stroke(v - .54, .034)
    cloth = (1 + .056 * np.sin(x) * np.sin(y) + .022 * np.sin(92 * x + 15 * y) + pinstripe
             - .19 * window - .24 * princess - waist_cinch)
    return cloth[..., None] + (stripe[..., None] * [.13, .14, .12]
                               + (p_stitch + hem_stitch)[..., None] * [.22, .20, .17])


def front(x, y, lift=0):
    w, d, _, z, _ = section_at(VEST, y)
    return x, y, z + d * sqrt(max(0., 1. - (x / w) ** 2)) + lift


def back(x, y, lift=0):
    w, d, _, z, _ = section_at(VEST, y)
    return x, y, z - d * sqrt(max(0., 1. - (x / w) ** 2)) - lift


def vest(look, *, bow=False):
    wool = Part("Checked waistcoat", "coat", "vest")
    braid = Part("Wine piping", binding="sprigs")
    brass = Part("Vest buttons", binding="clasp")
    silk = Part("Linen and cravat")
    trim, claret = rgb("c28159"), rgb("8e2c36")

    def hem(p, c, a, i):
        if i < 3:
            p.y += .093 * abs(abs(sin(a)) - .52) * max(0, 1 - i * .5)
        return p, c

    wool.loft(VEST, look.coat, 64, hem, "shirt")
    # Classic tailored back waist-cinch belt tab with twin brass buttons (matching kit-turnaround).
    back_tab = [back(x, 2.096, .009) for x in (-.118, -.060, 0., .060, .118)]
    wool.stroke(back_tab, [.010, .016, .016, .016, .010], look.coat * 1.14, depth=.38, sides=8)
    braid.stroke([(px, py + .009, pz - .002) for px, py, pz in back_tab], .0020, trim * .92, sides=5)
    braid.stroke([(px, py - .009, pz - .002) for px, py, pz in back_tab], .0020, trim * .92, sides=5)
    for s in (-1, 1):
        brass.oval(back(s * .058, 2.096, .015), (.011, .011, .005), look.gold, 10, 5)
        # Center-back waist dart seams.
        braid.stroke([back(s * x, y, .003) for x, y in ((.082, 1.90), (.068, 2.10), (.078, 2.34), (.096, 2.52))],
                     .0018, look.coat * .58, sides=5)

    for s in (-1, 1):
        # The lapels sit on the rounded vest. Their notches turn out from the cravat.
        rows = []
        for y, inner, outer in [(2.352, .001, .008), (2.443, .043, .091), (2.521, .084, .160),
                                (2.545, .092, .126), (2.558, .096, .152), (2.610, .086, .116)]:
            rows.append([(front(s * (inner + (outer - inner) * i / 10), y, .008 + .005 * sin(i * .314)),
                          look.coat * (1.12 + .14 * cos(i * .314))) for i in range(11)][::s])
        wool.patch(rows)
        braid.stroke([row[0 if s == 1 else -1][0] for row in rows], .0024, trim, steps=1)
        # Sculpted angled pocket flaps with stitched outline and brass snaps.
        for k in range(2):
            x = s * (.130 + .034 * k)
            y = 2.116 - .108 * k
            flap = [front(x + s * d, y - .22 * d, .012) for d in (-.044, 0., .044)]
            wool.stroke(flap, [.009, .015, .010], look.coat * 1.20, depth=.44, sides=8)
            braid.stroke([(px, py - .007, pz + .002) for px, py, pz in flap], .0020, trim * .92, sides=5)
            brass.oval(front(x, y, .020), (.009, .009, .005), look.gold, 9, 5)
        # Starched collar points and tucked cream shirt front.
        panel = []
        for y, inner, outer in [(2.365, .001, .002), (2.46, .001, .052), (2.55, .001, .090), (2.622, .001, .080)]:
            panel.append([(front(s * (inner + (outer - inner) * i / 10), y, .004), look.skirt) for i in range(11)][::s])
        silk.patch(panel)
        silk.stroke([(s * .062, 2.656, .050), (s * .054, 2.620, .098), (s * .052, 2.548, .148)],
                    [.011, .034, .004], look.skirt * 1.08, depth=.26, sides=8, steps=5)
        braid.stroke([front(s * .014, y, .004) for y in (1.89, 1.96, 2.046, 2.17, 2.25, 2.35)], .0018, trim * .84)
        # Double-breasted brass waistcoat buttons (two crisp rows matching the tailored vest).
        for k in range(4):
            y = 2.312 - k * .088
            bx = s * .052
            brass.oval(front(bx, y, .010), (.014, .014, .006), look.gold, 12, 6)
            brass.oval(front(bx - s * .002, y + .003, .0155), (.0048, .0048, .0024), look.gold * 1.36, 8, 4)
        # Crisp contrast piping along the outer lapel edge.
        braid.stroke([row[-1 if s == 1 else 0][0] for row in rows], .0022, trim * 1.04, steps=1)

    # Gold botanical leaf brooch on the left lapel.
    brass.stroke([front(.092, 2.468, .015), front(.110, 2.495, .016), front(.124, 2.522, .015)],
                 [.003, .006, .003], look.gold * 1.12, depth=.5, sides=6, steps=2)
    brass.oval(front(.112, 2.496, .018), (.007, .011, .004), look.gold * 1.24, 8, 4)
    # Shirt collar band.
    silk.loft([(2.605, .079, .097, 0, .006, .84), (2.652, .072, .090, 0, .005, 1.00),
               (2.677, .069, .087, 0, .006, 1.13)], look.skirt, 36)
    if bow:
        # Sculpted claret silk ribbon bow at the collar (matching kit-personal-turnaround).
        knot_pos = front(0., 2.592, .013)
        silk.oval(knot_pos, (.016, .014, .010), claret * 1.12, 12, 6)
        for s in (-1, 1):
            loop = [
                front(0., 2.594, .012),
                front(s * .034, 2.608, .018),
                front(s * .060, 2.586, .019),
                front(s * .038, 2.562, .015),
                front(0., 2.590, .011),
            ]
            silk.stroke(loop, [.007, .014, .016, .012, .007], claret * (1.06 if s < 0 else .98), depth=.38, sides=8, steps=3)
            silk.stroke([
                front(s * .006, 2.584, .013),
                front(s * .018, 2.526, .015),
                front(s * .026, 2.456, .013),
                front(s * .022, 2.412, .009),
            ], [.008, .015, .018, .006], claret * (.96 if s < 0 else .88), depth=.24, sides=8, steps=3)
    else:
        # Sculpted folded claret silk cravat (flat tucked knot + overlapping pleated blades, never a protruding ball).
        knot_pos = front(0., 2.586, .012)
        silk.oval(knot_pos, (.020, .017, .010), claret * 1.14, 12, 6)
        silk.stroke([front(-.018, 2.596, .011), front(0., 2.582, .016), front(.018, 2.596, .011)],
                    [.006, .010, .006], claret * .88, depth=.45, sides=8)
        for s, shade, lift in ((-1, 1.06, .014), (1, .94, .011)):
            silk.stroke([
                front(s * .004, 2.580, lift),
                front(s * .014, 2.528, lift + .004),
                front(s * .020, 2.456, lift + .003),
                front(s * .010, 2.382, .007),
            ], [.010, .022, .026, .006], claret * shade, depth=.24, sides=8, steps=4)
    return wool, braid, brass, silk


def map_case(look):
    """Build a flush-seated crossbody harness and stitched leather map case that stay clean during a sprint."""
    hide = rgb("854a37")
    edge = hide * .55
    strap = Part("Diagonal harness")
    case = Part("Leather map case", binding="case")

    # Seat the strap snugly against the tailored vest front, shoulder cap and back so it never floats or gaps.
    front_guide = [
        (-.142, 2.598, -.086), (-.140, 2.634, -.002), (-.140, 2.598, .084),
        *[front(x, y, .009) for x, y in (
            (-.112, 2.528), (-.066, 2.450), (-.008, 2.368),
            (.054, 2.264), (.114, 2.164), (.172, 2.060), (.226, 1.966),
        )],
        (.262, 1.918, .054),
    ]
    back_guide = [
        (-.142, 2.598, -.086),
        *[back(x, y, .009) for x, y in (
            (-.096, 2.500), (-.002, 2.350), (.084, 2.200),
            (.154, 2.060), (.214, 1.946),
        )],
        (.262, 1.894, .022),
    ]
    strap.stroke(front_guide, .024, edge, depth=.30, sides=10, steps=4)
    strap.stroke([(x, y, z + .004) for x, y, z in front_guide], .019, hide * 1.04, depth=.24, sides=10, steps=4, panel="strap")
    strap.stroke(back_guide, .023, edge, depth=.32, sides=10, steps=4)
    strap.stroke([(x, y, z - .004) for x, y, z in back_guide], .018, hide, depth=.26, sides=10, steps=4, panel="strap")

    # Brass chest adjustment buckle seated flush on the diagonal strap.
    bx, by, bz = front(-.062, 2.448, .019)
    strap.stroke([(bx - .024, by + .002, bz), (bx + .024, by + .032, bz + .002),
                  (bx + .042, by - .002, bz + .005), (bx - .006, by - .032, bz + .005),
                  (bx - .024, by + .002, bz)], .0046, look.gold, depth=.8, sides=6, steps=1)
    # Brass D-ring attaching the harness to the top of the leather map case.
    strap.oval((.268, 1.920, .038), (.012, .014, .018), look.gold, 10, 5)

    # Compact stitched leather survey satchel tucked cleanly at the left hip (y=1.60..1.93, centered at z=.055).
    cx, cz = .274, .055
    case.loft([(y, w, d, cx, cz, v) for y, w, d, v in (
        (1.602, .042, .068, .72), (1.622, .052, .084, 1.00), (1.816, .053, .086, .94),
        (1.836, .058, .092, .74), (1.856, .059, .092, 1.14), (1.922, .054, .084, 1.04),
        (1.936, .044, .074, .80),
    )], hide, 24, panel="leather")
    # Overhanging flap edge seam & dual buckled leather closure straps.
    case.stroke([(cx + .056, 1.842, cz - .072), (cx + .060, 1.836, cz), (cx + .056, 1.842, cz + .072)],
                .0036, edge, depth=.6, sides=6)
    for dz in (-.036, .036):
        case.stroke([(cx + .056, 1.918, cz + dz), (cx + .062, 1.848, cz + dz), (cx + .056, 1.772, cz + dz)],
                    .0075, hide * .72, depth=.45, sides=6)
        case.oval((cx + .064, 1.824, cz + dz), (.005, .011, .009), look.gold, 9, 5)
    return strap, case


def laced(pair, trim, x, s, look, dark):
    pair.loft([(h, w, d, x, 0, v) for h, w, d, v in [
        (.21, .076, .094, .84), (.273, .079, .094, 1.00), (.35, .076, .092, .89), (.53, .093, .104, 1.15),
        (.647, .099, .112, .95), (.66, .107, .116, 1.17), (.693, .104, .116, .86)]], dark, 28, panel="leather")
    # Stitched top boot cuff collar rim.
    pair.stroke([(x + .106 * sin(tau * j / 28), .678, .115 * cos(tau * j / 28)) for j in range(29)],
                .0026, dark * .64, sides=5, steps=1)
    for i in range(9):
        y = .253 + .044 * i
        for sign in (-1, 1):
            guide = []
            for t in (0, .5, 1.):
                h = y + .044 * t
                dx = sign * .037 * (1 - 2 * t)
                guide.append((x + dx, h, .103 + .068 * (h - .32) - .009 * abs(1 - 2 * t)))
            trim.stroke(guide, .0036, look.gold * .79, steps=2)
            trim.oval(guide[0], (.006, .006, .004), look.gold, 7, 4)


def oxford_low(pair, trim, x, s, look, dark):
    """Low laced leather brogue oxford collar sitting neatly below the ankle."""
    pair.loft([
        (.206, .073, .092, x, .002, .84),
        (.224, .075, .094, x, .002, 1.08),
        (.242, .072, .090, x, .001, .92),
        (.246, .064, .082, x, .000, .70),
    ], dark, 24, panel="leather")
    pair.stroke([(x + .074 * sin(tau * j / 24), .238, .001 + .092 * cos(tau * j / 24)) for j in range(25)],
                .0024, dark * .60, sides=5, steps=1)


def evening(look):
    """Build Kit's Archive Evening (Légère) look: curly bob with gold pins, tweed waistcoat, ribbon bow and brogues."""
    from mapmaker import evening_hair
    head_parts, choices = evening_hair(look)
    linen = replace(look, coat=look.skirt)
    pants, _, _ = trousers(look, knee_pads=False, cargo_pockets=True, slim=True)
    # Bare ankles peeking cleanly between the cuffed trousers (y = 0.34) and low brogue oxfords (y = 0.22).
    ankles = Part("Bare ankles", "skin", "leg")
    for s in (-1, 1):
        x = s * look.stance
        ankles.loft([
            (.224, .056, .066, x, -.004, .90),
            (.285, .058, .068, x, -.006, 1.00),
            (.355, .062, .072, x, -.008, .96),
            (.410, .066, .076, x, -.008, .82),
        ], look.skin, 20, panel="neutral", mirror=s < 0)
        # Rolled trouser cuffs resting above the bare ankles with outer brass buttons.
        pants.loft([
            (.336, .088, .098, x, -.004, .76), (.348, .096, .105, x, -.004, 1.08),
            (.384, .096, .105, x, -.004, 1.04), (.396, .090, .099, x, -.004, .80),
        ], look.trousers * 1.06, 28, panel="leg", mirror=s < 0)
        pants.oval((x + s * .097, .366, .006), (.006, .011, .011), look.gold, 9, 4)
    return [*head_parts, *vest(look, bow=True), *sleeves(linen, look.skirt, lace=False), arms(look, rolled=True),
            *map_case(look), pants, ankles, *boots(look, oxford_low, "6e3628", style="oxford")], choices


def survey(look):
    from mapmaker import millinery
    linen = replace(look, coat=look.skirt)
    pants, _, _ = trousers(look, knee_pads=False, cargo_pockets=True)
    # Crisp rolled trouser cuff bands with outer brass cuff buttons resting neatly above her tall laced boots.
    for s in (-1, 1):
        x = s * look.stance
        pants.loft([
            (.672, .102, .112, x, .001, .78), (.684, .109, .118, x, .001, 1.08),
            (.714, .108, .117, x, .001, 1.04), (.726, .101, .111, x, .001, .80),
        ], look.trousers * 1.06, 28, panel="leg", mirror=s < 0)
        pants.oval((x + s * .110, .700, .010), (.006, .011, .011), look.gold, 9, 4)
    return [*millinery(look), *vest(look), *sleeves(linen, look.skirt, lace=False), arms(look, rolled=True),
            *map_case(look), pants, *boots(look, laced, "773e30", style="oxford")], []
