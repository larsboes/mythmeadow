"""Autumn Edit (Chic): belted camel trench coat, burgundy knit scarf, slim trousers and oxblood ankle boots."""

from math import cos, exp, pi, sin, tau

import archivist
from figure import ARM, arms
from footwear import boots, dress_ankle
from garment_templates import section_surface
import hair
import mapmaker
from surface import Part, rgb
from trail import trousers
import waves


# Wool shell from the turned hem to the collar base. The rig lifts the hem over each thigh.
_COAT_SECTIONS = (
    (1.392, .384, .268, 0., -.006, .92),
    (1.418, .386, .270, 0., -.006, 1.06),
    (1.500, .374, .260, 0., -.005, 1.04),
    (1.610, .354, .246, 0., -.004, 1.03),
    (1.720, .330, .230, 0., -.003, 1.01),
    (1.835, .302, .208, 0., -.002, .99),
    (1.945, .262, .184, 0., .000, .96),
    (2.025, .222, .166, 0., .002, .92),
    (2.065, .212, .161, 0., .003, .90),
    (2.115, .214, .162, 0., .003, .96),
    (2.215, .210, .162, 0., .006, 1.02),
    (2.345, .232, .186, 0., .018, 1.05),
    (2.455, .252, .192, 0., .020, 1.10),
    (2.540, .264, .162, 0., .008, 1.08),
    (2.602, .218, .128, 0., .001, 1.00),
    (2.632, .112, .106, 0., .000, .86),
)


def _coat_front(x, y, lift=0.):
    return section_surface(_COAT_SECTIONS, x, y, side=1, lift=lift)


def _coat_back(x, y, lift=0.):
    return section_surface(_COAT_SECTIONS, x, y, side=-1, lift=lift)


def _trench_coat(look):
    """Build the belted double-breasted camel wool trench coat, notched lapels, welt pockets and brass hardware."""
    trench = Part("Camel trench coat", "coat", binding="trench")
    clasp = Part("Trench buttons and buckle", binding="clasp")
    camel = look.coat
    seam = camel * .62
    leather = rgb("4a2e22")
    tortoise = rgb("4e331e")

    # Main tailored wool shell with a turned-under bottom hem edge, waist cinch and soft A-line drape.
    # Turn the wool back far enough to show lining, not sky, under a raised front edge.
    shell_sections = (
        (1.580, .348, .239, 0., -.004, .43),
        (1.500, .362, .249, 0., -.005, .51),
        (1.408, .368, .256, 0., -.006, .62),
        *_COAT_SECTIONS,
    )

    def wool_sculpt(p, color, a, i):
        front = max(0., cos(a))
        cinch = exp(-((p.y - 2.062) / .042) ** 2)
        flare = max(0., (2.02 - p.y) / .63)
        drape = (.0052 * sin(6. * a + .3) + .0030 * cos(4. * a - .4)) * flare
        radial = drape - .0075 * cinch
        p.x += radial * sin(a)
        p.z += radial * cos(a)
        # Subtle chest V-ease behind the scarf opening so the knit scarf sits cleanly inside the lapels.
        if p.y > 2.34 and front > .55:
            v_width = .095 * min(1., (p.y - 2.34) / .28)
            in_v = exp(-(p.x / max(v_width, .02)) ** 2) * ((front - .55) / .45)
            p.z -= .010 * in_v
        shade = 1. + .045 * sin(6. * a + .3) * flare - .09 * cinch
        return p, color * shade

    trench.loft(shell_sections, camel, 56, wool_sculpt, panel="shirt", open_hem=True)

    # Fold-over wool collar around the back and sides of the neck, opening cleanly into the notched lapels.
    collar_rows = []
    for height, width, depth, gap, light in (
        (2.575, .138, .134, .40, .68),
        (2.620, .126, .122, .45, .86),
        (2.684, .134, .118, .52, 1.02),
        (2.702, .138, .122, .54, 1.10),
        (2.705, .130, .114, .54, .76),
        (2.692, .120, .106, .52, .68),
        (2.624, .112, .102, .45, .62),
        (2.578, .124, .116, .40, .54),
    ):
        row = []
        for i in range(41):
            a = gap + (tau - 2. * gap) * i / 40.
            front = max(0., cos(a))
            y = height - .036 * front**4
            z = depth * cos(a) - .008 + .018 * front**4
            row.append(((width * sin(a), y, z), camel * light))
        collar_rows.append(row)
    trench.patch(collar_rows, "canvas")

    # Wide notched lapels flanking the front V-opening, plus slanted hip welt pockets and tailored seams.
    lapel_profile = (
        (2.315, .002, .016),
        (2.385, .028, .102),
        (2.465, .054, .168),
        (2.515, .072, .192),
        (2.536, .080, .148),
        (2.556, .086, .178),
        (2.612, .088, .134),
    )
    for s in (-1, 1):
        lapel_rows = []
        for y, inner, outer in lapel_profile:
            row = []
            for j in range(11):
                u = j / 10.
                lx = s * (inner + (outer - inner) * u)
                lift = .008 + .009 * sin(pi * u)
                shade = 1.06 + .10 * sin(pi * u) - .05 * u
                row.append((_coat_front(lx, y, lift), camel * shade))
            lapel_rows.append(row[::s])
        trench.patch(lapel_rows, "canvas")

        # Crisp lapel outer-edge seam and crease line.
        outer_edge = [row[-1 if s > 0 else 0][0] for row in lapel_rows]
        inner_edge = [row[0 if s > 0 else -1][0] for row in lapel_rows]
        trench.stroke(outer_edge, .0028, seam, depth=.55, sides=6, steps=1)
        trench.stroke(inner_edge, .0024, camel * 1.12, depth=.55, sides=6, steps=1)

        # Slanted hip welt pocket (raised camel bar + recessed shadow opening).
        pocket_pts = [
            _coat_front(s * .132, 1.845, .006),
            _coat_front(s * .156, 1.785, .006),
            _coat_front(s * .180, 1.725, .006),
            _coat_front(s * .202, 1.668, .006),
        ]
        trench.stroke(pocket_pts, [.008, .011, .011, .008], camel * 1.08, depth=.45, sides=8)
        trench.stroke(
            [(px - s * .007, py + .002, pz + .001) for px, py, pz in pocket_pts],
            [.002, .0034, .0034, .002], seam, depth=.55, sides=6,
        )

        # Tailored front and back princess seams.
        trench.stroke(
            [_coat_front(s * x_p, y_p, .002) for x_p, y_p in (
                (.125, 2.48), (.106, 2.28), (.098, 2.06), (.128, 1.82), (.162, 1.58), (.182, 1.41),
            )],
            .0022, seam, depth=.5, sides=5,
        )
        trench.stroke(
            [_coat_back(s * x_p, y_p, .002) for x_p, y_p in (
                (.118, 2.50), (.098, 2.28), (.092, 2.06), (.120, 1.82), (.150, 1.58), (.168, 1.41),
            )],
            .0022, seam, depth=.5, sides=5,
        )

    # Double-breasted front overlap edge and center-back seam.
    trench.stroke(
        [_coat_front(.036, y, .004) for y in (2.315, 2.18, 2.06, 1.90, 1.72, 1.54, 1.402)],
        .0028, seam, depth=.55, sides=6,
    )
    trench.stroke(
        [_coat_back(0., y, .002) for y in (2.56, 2.34, 2.06, 1.80, 1.56, 1.402)],
        .0024, seam, depth=.5, sides=5,
    )

    # Dark-brown leather waist belt hugging the waist (y = 2.022..2.098), keeper loop and wool belt loops.
    trench.loft([
        (2.022, .221, .167, 0., .002, .68),
        (2.032, .226, .172, 0., .002, 1.06),
        (2.088, .222, .169, 0., .003, 1.12),
        (2.098, .217, .165, 0., .003, .72),
    ], leather, 36, panel="strap")
    # Leather keeper loop beside the brass buckle and camel wool belt loops around the waist.
    trench.stroke([_coat_front(.058, 2.018, .012), _coat_front(.058, 2.102, .012)], .010, leather * 1.16, depth=.52)
    for s in (-1, 1):
        trench.stroke([_coat_front(s * .135, 2.016, .011), _coat_front(s * .135, 2.104, .011)],
                      .010, camel * .94, depth=.52)
        trench.stroke([_coat_back(s * .122, 2.016, .011), _coat_back(s * .122, 2.104, .011)],
                      .010, camel * .94, depth=.52)

    # Rectangular brass waist belt buckle + center prong.
    bz = _coat_front(0., 2.060, .017)[2]
    clasp.stroke([
        (-.036, 2.096, bz), (.036, 2.096, bz), (.036, 2.024, bz),
        (-.036, 2.024, bz), (-.036, 2.096, bz),
    ], .0062, look.gold, depth=.85, sides=8, steps=1)
    clasp.stroke([(-.036, 2.060, bz + .003), (.014, 2.060, bz + .003)], .0048, look.gold * 1.06, depth=.8, sides=6)

    # 8 double-breasted round buttons (2 columns of 4: 2 rows above the belt, 2 rows below).
    for y, x_abs in ((2.285, .068), (2.165, .064), (1.925, .068), (1.745, .074)):
        for s in (-1, 1):
            bx = s * x_abs
            clasp.oval(_coat_front(bx, y, .007), (.017, .017, .006), tortoise, 12, 5)
            clasp.oval(_coat_front(bx, y, .011), (.013, .013, .006), look.gold, 12, 5)
            clasp.oval(_coat_front(bx - .003, y + .003, .016), (.0045, .0045, .003), look.gold * 1.28, 8, 4)

    # Tailored shoulder epaulettes with brass buttons (classic trench detail).
    for s in (-1, 1):
        epaulette = [
            (s * .142, 2.606, .010),
            (s * .182, 2.596, .009),
            (s * .224, 2.578, .007),
            (s * .254, 2.556, .004),
        ]
        trench.stroke(epaulette, [.010, .014, .015, .013], camel * 1.09, depth=.38, sides=8, steps=2)
        trench.stroke([(px, py - .003, pz + .012) for px, py, pz in epaulette],
                      .0022, seam, depth=.5, sides=5, steps=1)
        clasp.oval((s * .148, 2.613, .014), (.009, .005, .009), look.gold, 10, 4)

    return trench, clasp


def _scarf_and_turtleneck(look):
    """Build the charcoal turtleneck collar and draped deep-burgundy knit scarf tucked inside the lapels."""
    scarf = Part("Burgundy scarf and turtleneck", binding="scarf")
    charcoal = rgb("363844")
    burgundy = look.skirt
    nw = look.neck_width
    nd = .5 + .5 * nw

    # Snug charcoal ribbed turtleneck wrapping the neck above the scarf.
    def rib(p, color, a, i):
        return p, color * (1. + .055 * cos(24. * a))

    scarf.loft([
        (2.565, .086 * nw, .094 * nd, 0., .005, .78),
        (2.620, .078 * nw, .088 * nd, 0., .005, .96),
        (2.675, .074 * nw, .085 * nd, 0., .004, 1.04),
        (2.712, .073 * nw, .084 * nd, 0., .004, 1.06),
        (2.724, .069 * nw, .081 * nd, 0., .004, .82),
    ], charcoal, 32, rib, panel="gaiter")

    # Soft burgundy knit scarf wrapped around the collar base.
    def knit_fold(p, color, a, i):
        fold = sin(5. * a + 10. * p.y) + .45 * cos(11. * a - 6. * p.y)
        p.x += .0035 * fold * sin(a)
        p.z += .0035 * fold * cos(a)
        return p, color * (1. + .08 * fold)

    scarf.loft([
        (2.558, .112, .114, 0., .008, .80),
        (2.592, .118, .122, 0., .012, 1.04),
        (2.636, .112, .116, 0., .010, 1.08),
        (2.668, .100, .105, 0., .008, .96),
        (2.680, .088, .095, 0., .006, .74),
    ], burgundy, 36, knit_fold, panel="gaiter")

    # Crossed V-drape scarf folds tucked smoothly inside the camel lapels (no protruding horn tips).
    def scarf_rib(t, a, pigment):
        return pigment * (.96 + .08 * cos(6. * a + 14. * t))

    scarf.stroke([
        (-.062, 2.605, .096), (-.050, 2.555, .140), (-.024, 2.488, .178),
        (.004, 2.425, .192), (.024, 2.365, .186),
    ], [.018, .032, .034, .026, .008], burgundy * 1.04, depth=.42, sides=10, steps=4, brush=scarf_rib)
    scarf.stroke([
        (.062, 2.605, .096), (.048, 2.552, .144), (.020, 2.484, .182),
        (-.010, 2.422, .193), (-.028, 2.368, .184),
    ], [.018, .032, .034, .024, .008], burgundy * .94, depth=.42, sides=10, steps=4, brush=scarf_rib)
    # Soft diagonal knit crease shadow across the scarf crossing.
    scarf.stroke([
        (.046, 2.562, .148), (.016, 2.494, .190), (-.014, 2.432, .198),
    ], [.002, .0045, .002], burgundy * .56, depth=.55, sides=6)

    return scarf


def _trench_sleeves(look):
    """Build full-length tailored camel wool coat sleeves with folded cuff bands at the wrist."""
    sleeves = Part("Trench sleeves", "coat", binding="sleeves")
    camel = look.coat
    seam = camel * .62

    for s in (-1, 1):
        def sleeve_drape(p, pigment, a, i):
            roll = sin(4. * a + i * .72) + .4 * cos(7. * a - i * .8)
            elbow = exp(-((p.y - 2.16) / .085) ** 2)
            strength = .020 + .032 * elbow
            p.y += strength * .08 * roll
            p.x += strength * .065 * sin(a) * roll
            return p, pigment * (1. + strength * roll)

        shell = [(y, w + .016, d + .015, s * x, z, v) for y, x, w, d, z, v in ARM[4:] if y <= 2.473]
        shell.extend([
            (2.524, .084, .090, s * .232, .001, 1.06),
            (2.564, .070, .078, s * .214, .002, 1.08),
            (2.592, .050, .060, s * .190, .002, 1.04),
            (2.606, .024, .032, s * .158, .001, .96),
        ])
        sleeves.loft(shell, camel, 32, sleeve_drape, panel="sleeve", mirror=s < 0)

        # Wide folded wrist cuff band tilted cleanly along the forearm angle.
        def cuff_tilt(p, pigment, a, i):
            p.y += .015 * s * sin(a)
            return p, pigment

        sleeves.loft([
            (1.724, .048, .053, s * .484, .009, .70),
            (1.736, .056, .060, s * .480, .008, 1.06),
            (1.786, .058, .062, s * .463, .006, 1.08),
            (1.834, .060, .065, s * .441, .003, 1.02),
            (1.844, .054, .059, s * .436, .002, .74),
        ], camel * 1.02, 28, cuff_tilt, panel="canvas", mirror=s < 0)

        # Top cuff seam line and brass cuff-strap button (matching the illustrated Autumn Edit).
        ring = [
            (s * .439 + .059 * sin(tau * j / 24), 1.838 + .015 * s * sin(tau * j / 24), .003 + .064 * cos(tau * j / 24))
            for j in range(25)
        ]
        sleeves.stroke(ring, .0024, seam, depth=.6, sides=6, steps=1)
        # Raised sleeve-cuff tab + tortoiseshell/brass button on the outer wrist.
        tab = [
            (s * .464 + s * .058, 1.778, .026),
            (s * .468 + s * .061, 1.786, .006),
            (s * .464 + s * .058, 1.792, -.022),
        ]
        sleeves.stroke(tab, [.007, .009, .007], camel * 1.10, depth=.48, sides=8, steps=1)
        sleeves.oval((s * (.468 + .064), 1.785, .016), (.006, .011, .011), rgb("4e331e"), sides=10, steps=5)
        sleeves.oval((s * (.468 + .068), 1.787, .018), (.003, .0045, .0045), look.gold * 1.15, sides=8, steps=4)

    return sleeves


def _extend_slim_trousers(pants, look):
    """Extend slim dark-navy trousers cleanly down over the oxblood ankle boot cuff."""
    tone = look.trousers
    for s in (-1, 1):
        x = look.stance * s
        pants.loft([
            (.292, .084, .094, x, .002, .76),
            (.312, .088, .098, x, .002, 1.00),
            (.410, .090, .100, x, .002, 1.03),
            (.520, .092, .102, x, .002, 1.02),
            (.625, .094, .104, x, .002, .98),
            (.680, .096, .106, x, .003, .90),
        ], tone, 28, panel="leg", mirror=s < 0)
        # Subtle tailored front trouser press crease along the lower shin.
        pants.stroke(
            [(x, y, .098 + .018 * (y - .31)) for y in (.31, .42, .53, .63)],
            .0020, tone * 1.16, depth=.5, sides=5,
        )


def _trench_outfit(look):
    """Build the shared Autumn Edit outfit: belted trench coat, burgundy scarf, sleeves, slim trousers and boots."""
    trench, clasp = _trench_coat(look)
    scarf = _scarf_and_turtleneck(look)
    sleeves = _trench_sleeves(look)
    pants, _, _ = trousers(look, knee_pads=False, cargo_pockets=False)
    _extend_slim_trousers(pants, look)
    return [
        trench,
        scarf,
        clasp,
        sleeves,
        arms(look, rolled=False),
        pants,
        *boots(look, dress_ankle, "5a262e", style="dress"),
    ]


def mei_chic(look):
    """Build Mei's Chic (Autumn Edit) look: centre-part hair, gold barrettes and belted camel trench coat."""
    cap, lengths, _, pins = archivist.locks(look)
    return [cap, lengths, *_trench_outfit(look)], [(pins,)]


def mira_chic(look):
    """Build Mira's Chic (Autumn Edit) look: swept crown with loose waves and belted camel trench coat."""
    crown, _, _ = hair.hair(look)
    loose = waves.waves(look)
    loose.binding = "body"
    return [crown, loose, *_trench_outfit(look)], []


def kit_chic(look):
    """Build Kit's Chic (Autumn Edit) look: full cascading auburn curls, bronze spectacles and belted camel trench coat."""
    curls = mapmaker._hair(look, cap=False)
    glasses = mapmaker._glasses(look)
    curls.fit_head(look.head_scale)
    glasses.fit_head(look.head_scale)
    return [curls, glasses, *_trench_outfit(look)], []
