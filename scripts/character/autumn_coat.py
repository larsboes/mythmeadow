"""Autumn Edit (Chic): belted camel trench coat and burgundy knit scarf.

Kit and Mei tuck their trousers into buckled boots. Mira wears a knee-length skirt with sheer tights.
"""

from math import cos, exp, pi, sin, tau

import archivist
import hair
import mapmaker
import waves
from figure import ARM, arms, bust_light
from garment_templates import contour_rows, open_hem_skirt, section_surface
from heels import BUCKLE, heels
from kit_insignia import compass, contours
from surface import Part, mix, rgb
from tapered import tapered_trousers

# Wool shell from the turned hem to the collar base. The rig lifts the hem over each thigh.
_COAT_SECTIONS = (
    (1.392, .390, .274, 0., -.006, .92),
    (1.418, .392, .276, 0., -.006, 1.06),
    (1.500, .378, .264, 0., -.005, 1.04),
    (1.610, .356, .248, 0., -.004, 1.03),
    (1.720, .332, .232, 0., -.003, 1.01),
    (1.835, .308, .212, 0., -.002, .99),
    (1.945, .270, .190, 0., .000, .96),
    (2.025, .218, .164, 0., .002, .92),
    (2.065, .202, .156, 0., .003, .90),
    (2.115, .204, .157, 0., .003, .96),
    (2.215, .206, .160, 0., .006, 1.02),
    (2.345, .230, .184, 0., .018, 1.05),
    (2.455, .248, .190, 0., .020, 1.10),
    (2.540, .260, .160, 0., .008, 1.08),
    (2.602, .216, .126, 0., .001, 1.00),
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
    seam = camel * .72
    soft_seam = camel * .80
    leather = rgb("4a2e22")
    tortoise = rgb("4e331e")

    # Main tailored wool shell with a turned-under bottom hem edge, waist cinch and soft A-line drape.
    # Turn the wool back far enough to show lining, not sky, under a raised front edge.
    shell_sections = (
        (1.580, .352, .243, 0., -.004, .43),
        (1.500, .366, .253, 0., -.005, .51),
        (1.408, .374, .262, 0., -.006, .62),
        *(contour_rows(_COAT_SECTIONS) if look.soft_contours else _COAT_SECTIONS),
    )

    def wool_sculpt(p, color, a, i):
        front = max(0., cos(a))
        cinch = exp(-((p.y - 2.062) / .042) ** 2)
        flare = max(0., (2.02 - p.y) / .63)
        drape = (.0058 * sin(6. * a + .3) + .0032 * cos(4. * a - .4)) * flare
        radial = drape - .0085 * cinch
        p.x += radial * sin(a)
        p.z += radial * cos(a)
        # Subtle chest V-ease behind the scarf opening so the knit scarf sits cleanly inside the lapels.
        if p.y > 2.34 and front > .55:
            v_width = .095 * min(1., (p.y - 2.34) / .28)
            in_v = exp(-(p.x / max(v_width, .02)) ** 2) * ((front - .55) / .45)
            p.z -= .012 * in_v
        shade = 1. + .050 * sin(6. * a + .3) * flare - .10 * cinch
        if look.soft_contours:
            shade *= bust_light(look, p.x, p.y, front)
        return p, color * shade

    trench.loft(shell_sections, camel, 56, wool_sculpt, panel="shirt", open_hem=True)

    # Tailored fold-over wool collar sitting snugly around the scarf and opening into notched lapels.
    collar_rows = []
    for height, width, depth, gap, light in (
        (2.575, .132, .128, .44, .70),
        (2.616, .122, .118, .48, .88),
        (2.670, .128, .114, .54, 1.04),
        (2.686, .132, .118, .56, 1.12),
        (2.688, .124, .110, .56, .78),
        (2.676, .116, .104, .54, .70),
        (2.620, .110, .100, .48, .64),
        (2.578, .120, .112, .44, .56),
    ):
        row = []
        for i in range(41):
            a = gap + (tau - 2. * gap) * i / 40.
            front = max(0., cos(a))
            y = height - .034 * front**4
            z = depth * cos(a) - .006 + .016 * front**4
            row.append(((width * sin(a), y, z), camel * light))
        collar_rows.append(row)
    trench.patch(collar_rows, "canvas")

    # Wide notched lapels flanking the front V-opening, plus slanted hip welt pockets and tailored seams.
    lapel_profile = (
        (2.315, .002, .016),
        (2.385, .028, .100),
        (2.465, .054, .162),
        (2.515, .070, .184),
        (2.536, .078, .144),
        (2.556, .084, .172),
        (2.610, .086, .130),
    )
    if look.soft_contours:
        lapel_profile = tuple(contour_rows(lapel_profile))
    for s in (-1, 1):
        lapel_rows = []
        for y, inner, outer in lapel_profile:
            row = []
            for j in range(11):
                u = j / 10.
                lx = s * (inner + (outer - inner) * u)
                lift = .007 + .008 * sin(pi * u)
                shade = 1.05 + .09 * sin(pi * u) - .04 * u
                if look.soft_contours:
                    shade *= bust_light(look, lx, y, 1.)
                row.append((_coat_front(lx, y, lift), camel * shade))
            lapel_rows.append(row[::s])
        trench.patch(lapel_rows, "canvas")

        # Refined lapel topstitch and roll highlight (soft tone-on-tone rather than heavy dark outline).
        outer_edge = [row[-1 if s > 0 else 0][0] for row in lapel_rows]
        inner_edge = [row[0 if s > 0 else -1][0] for row in lapel_rows]
        trench.stroke(outer_edge, .0020, soft_seam, depth=.45, sides=6, steps=1)
        trench.stroke(inner_edge, .0022, camel * 1.12, depth=.45, sides=6, steps=1)

        # Slanted hip welt pocket (raised camel lip + recessed shadow opening).
        pocket_pts = [
            _coat_front(s * .128, 1.848, .005),
            _coat_front(s * .152, 1.788, .005),
            _coat_front(s * .176, 1.728, .005),
            _coat_front(s * .198, 1.672, .005),
        ]
        trench.stroke(pocket_pts, [.007, .010, .010, .007], camel * 1.09, depth=.42, sides=8)
        trench.stroke(
            [(px - s * .006, py + .002, pz + .001) for px, py, pz in pocket_pts],
            [.0018, .0030, .0030, .0018], seam, depth=.50, sides=6,
        )

        # Tailored front and back princess seams.
        trench.stroke(
            [_coat_front(s * x_p, y_p, .002) for x_p, y_p in (
                (.122, 2.48), (.102, 2.28), (.092, 2.06), (.124, 1.82), (.160, 1.58), (.182, 1.41),
            )],
            .0018, soft_seam, depth=.45, sides=5,
        )
        trench.stroke(
            [_coat_back(s * x_p, y_p, .002) for x_p, y_p in (
                (.116, 2.50), (.094, 2.28), (.086, 2.06), (.118, 1.82), (.148, 1.58), (.168, 1.41),
            )],
            .0018, soft_seam, depth=.45, sides=5,
        )

    # Double-breasted front overlap edge, upper-back storm yoke seam, and center-back vent seam.
    trench.stroke(
        [_coat_front(.036, y, .0035) for y in (2.315, 2.18, 2.06, 1.90, 1.72, 1.54, 1.402)],
        .0022, seam, depth=.50, sides=6,
    )
    trench.stroke(
        [_coat_back(0., y, .002) for y in (2.56, 2.34, 2.06, 1.80, 1.56, 1.402)],
        .0020, soft_seam, depth=.45, sides=5,
    )
    trench.stroke(
        [_coat_back(x_y, 2.445 - .025 * (x_y / .22) ** 2, .003) for x_y in (-.21, -.12, 0., .12, .21)],
        .0022, soft_seam, depth=.45, sides=5,
    )

    # Dark-brown leather waist belt hugging the cinched waist (y = 2.028..2.096), keeper loop and wool belt loops.
    trench.loft([
        (2.028, .216, .165, 0., .002, .68),
        (2.036, .220, .169, 0., .002, 1.06),
        (2.088, .213, .164, 0., .003, 1.12),
        (2.096, .209, .160, 0., .003, .72),
    ], leather, 36, panel="strap")
    # Leather keeper loop beside the brass buckle and camel wool belt loops around the waist.
    trench.stroke([_coat_front(.056, 2.022, .012), _coat_front(.056, 2.100, .012)], .009, leather * 1.16, depth=.52)
    for s in (-1, 1):
        trench.stroke([_coat_front(s * .128, 2.022, .011), _coat_front(s * .128, 2.102, .011)],
                      .009, camel * .94, depth=.52)
        trench.stroke([_coat_back(s * .118, 2.022, .011), _coat_back(s * .118, 2.102, .011)],
                      .009, camel * .94, depth=.52)

    # Rectangular brass waist belt buckle + center prong.
    bz = _coat_front(0., 2.062, .017)[2]
    clasp.stroke([
        (-.034, 2.094, bz), (.034, 2.094, bz), (.034, 2.030, bz),
        (-.034, 2.030, bz), (-.034, 2.094, bz),
    ], .0058, look.gold, depth=.85, sides=8, steps=1)
    clasp.stroke([(-.034, 2.062, bz + .003), (.012, 2.062, bz + .003)], .0045, look.gold * 1.06, depth=.8, sides=6)

    # 8 double-breasted round buttons (2 columns of 4: 2 rows above the belt, 2 rows below).
    for y, x_abs in ((2.285, .064), (2.165, .060), (1.925, .065), (1.745, .072)):
        for s in (-1, 1):
            bx = s * x_abs
            clasp.oval(_coat_front(bx, y, .007), (.016, .016, .0055), tortoise, 12, 5)
            clasp.oval(_coat_front(bx, y, .0105), (.0125, .0125, .0055), look.gold, 12, 5)
            clasp.oval(_coat_front(bx - .0025, y + .0025, .015), (.0042, .0042, .0028), look.gold * 1.30, 8, 4)

    # Tailored shoulder epaulettes with brass buttons (classic trench detail).
    for s in (-1, 1):
        epaulette = [
            (s * .140, 2.604, .010),
            (s * .180, 2.594, .009),
            (s * .222, 2.576, .007),
            (s * .250, 2.554, .004),
        ]
        trench.stroke(epaulette, [.009, .013, .014, .012], camel * 1.09, depth=.36, sides=8, steps=2)
        trench.stroke([(px, py - .002, pz + .011) for px, py, pz in epaulette],
                      .0018, soft_seam, depth=.45, sides=5, steps=1)
        clasp.oval((s * .146, 2.611, .014), (.0085, .0048, .0085), look.gold, 10, 4)

    return trench, clasp


def _scarf_and_turtleneck(look):
    """Build the charcoal turtleneck collar and draped deep-burgundy knit scarf tucked inside the lapels."""
    scarf = Part("Burgundy scarf and turtleneck", binding="scarf")
    charcoal = rgb("363844")
    burgundy = look.skirt
    nw = look.neck_width
    nd = .5 + .5 * nw

    # Snug charcoal ribbed turtleneck with a soft rolled lip, so the top reads as knit, not a cut tube.
    def rib(p, color, a, i):
        return p, color * (1. + .055 * cos(24. * a))

    scarf.loft([
        (2.565, .088 * nw, .096 * nd, 0., .005, .78),
        (2.620, .080 * nw, .089 * nd, 0., .005, .94),
        (2.690, .076 * nw, .086 * nd, 0., .004, 1.00),
        (2.728, .083 * nw, .092 * nd, 0., .004, 1.10),
        (2.752, .081 * nw, .090 * nd, 0., .004, 1.02),
        (2.764, .071 * nw, .082 * nd, 0., .004, .80),
    ], charcoal, 32, rib, panel="gaiter")

    # Soft burgundy knit scarf wrapped around the collar base and tucked neatly in a V-bib inside the lapels.
    def knit_fold(p, color, a, i):
        fold = sin(5. * a + 10. * p.y) + .45 * cos(11. * a - 6. * p.y)
        p.x += .0030 * fold * sin(a)
        p.z += .0030 * fold * cos(a)
        return p, color * (1. + .08 * fold)

    scarf.loft([
        (2.558, .108, .112, 0., .008, .82),
        (2.592, .114, .119, 0., .012, 1.05),
        (2.634, .108, .114, 0., .010, 1.08),
        (2.664, .096, .102, 0., .008, .96),
        (2.676, .086, .092, 0., .006, .76),
    ], burgundy, 36, knit_fold, panel="gaiter")

    # Smooth V-shaped tucked knit scarf bib seated inside the lapel opening (clean diagonal wraps, no protruding blob).
    bib_rows = []
    for y, hw in ((2.355, .006), (2.405, .034), (2.460, .058), (2.520, .076), (2.575, .084)):
        row = []
        for k in range(-10, 11):
            u = k / 10.
            lx = hw * u
            # Subtle crossed diagonal knit fold shading across the tucked scarf.
            diag = sin(12. * (y - 2.45) + 3.2 * u)
            lift = -.001 + .004 * (1. - u * u) + .0025 * diag
            shade = .96 + .10 * diag - .08 * u * u
            row.append((_coat_front(lx, y, lift), burgundy * shade))
        bib_rows.append(row)
    scarf.patch(bib_rows, "gaiter")

    # Crisp diagonal fold crease across the front scarf wrap.
    def scarf_rib(t, a, pigment):
        return pigment * (.96 + .08 * cos(6. * a + 14. * t))

    scarf.stroke([
        _coat_front(-.068, 2.572, .006), _coat_front(-.028, 2.522, .009),
        _coat_front(.018, 2.462, .008), _coat_front(.042, 2.418, .005),
    ], [.009, .016, .014, .006], burgundy * 1.12, depth=.38, sides=8, steps=3, brush=scarf_rib)
    scarf.stroke([
        _coat_front(.066, 2.566, .005), _coat_front(.024, 2.512, .007),
        _coat_front(-.022, 2.448, .006), _coat_front(-.036, 2.408, .004),
    ], [.008, .014, .012, .005], burgundy * .86, depth=.36, sides=8, steps=3, brush=scarf_rib)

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
        def cuff_tilt(p, pigment, a, i, s=s):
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


def _trench_outfit(look, lower=None):
    """Build the shared Autumn Edit outfit: belted trench coat, burgundy scarf and sleeves over `lower`.

    `lower` is the list of parts below the coat. The default is slim trousers with buckled ankle boots.
    """
    trench, clasp = _trench_coat(look)
    scarf = _scarf_and_turtleneck(look)
    sleeves = _trench_sleeves(look)
    if lower is None:
        lower = [tapered_trousers(look), *heels(look, BUCKLE)]
    return [trench, scarf, clasp, sleeves, arms(look, rolled=False), *lower]


def _knee_skirt_and_tights(look):
    """Build a burgundy A-line wool skirt that shows below the trench, sheer dark tights and heeled ankle boots."""
    # The skirt starts just under the trench hem (y = 1.408) and is deep enough at the front to clear
    # the thigh in a sprint. Nothing of it shows above the hem, so it has no waistband.
    skirt = Part("Burgundy wool skirt", "coat", "skirt")
    wool = look.skirt
    skirt_sections = (
        (.990, .392, .338, 0., .004, .62),
        (1.010, .396, .342, 0., .004, .98),
        (1.120, .378, .336, 0., .006, 1.02),
        (1.260, .354, .322, 0., .008, 1.03),
        (1.360, .334, .300, 0., .006, 1.00),
        (1.400, .324, .282, 0., .004, .96),
        (1.430, .314, .266, 0., .002, .90),
    )
    sides = 56

    def ring(section, t):
        y, w, d, _, z, light = section
        row = []
        for j in range(sides):
            a = tau * j / sides
            fold = (.006 * sin(8. * a + .3) + .003 * cos(5. * a)) * t ** 1.2
            row.append((((w + fold) * sin(a), y, z + (d + fold) * cos(a)), wool * light * (1 + .05 * sin(8. * a + .3) * t)))
        return row

    open_hem_skirt(skirt, skirt_sections, ring, clamp_level=True)
    tights = Part("Sheer dark tights", binding="leg")
    sheer = mix(look.skin, look.trousers * .55, .78)
    for s in (-1, 1):
        tights.loft([(y, w, w * 1.12, s * look.stance * shift, z, v) for y, w, shift, z, v in (
            (.340, .059, 1.00, -.010, .96), (.500, .066, .99, -.018, 1.04), (.680, .080, .97, -.026, 1.00),
            (.820, .085, .94, -.020, .92), (.960, .076, .88, .004, .80), (1.060, .082, .85, .018, .76),
            (1.240, .098, .80, .006, .70), (1.520, .112, .75, -.008, .64), (1.760, .098, .64, -.014, .58),
        )], sheer, 24, panel="neutral", mirror=s < 0)
    return [skirt, tights, *heels(look, BUCKLE)]


def mei_chic(look):
    """Pair the camel trench with tucked trousers and tall oxblood boots."""
    cap, lengths, _, pins = archivist.locks(look)
    return [cap, lengths, *_trench_outfit(look)], [(pins,)]


def mira_chic(look):
    """Build Mira's Chic (Autumn Edit) look: swept crown with loose waves and belted camel trench coat."""
    crown, _, _ = hair.hair(look)
    loose = waves.waves(look)
    loose.binding = "body"
    return [crown, loose, *_trench_outfit(look, _knee_skirt_and_tights(look))], []


def kit_chic(look):
    """Build Kit's Chic (Autumn Edit) look: full cascading auburn spirals, bronze spectacles and belted camel trench coat."""
    trench, scarf, *rest = _trench_outfit(look)
    # Kit folds the scarf across the collar. The two edges tuck behind the lapel rolls.
    for s, lift in ((1, .012), (-1, .021)):
        rows = []
        for y, center, width in ((2.437, -.025, .014), (2.498, .002, .040), (2.565, .035, .043),
                                 (2.606, .047, .033), (2.634, .058, .017)):
            row = []
            for j in range(-8, 9):
                u = j / 8
                fold = cos(2 * pi * u + 8 * (y - 2.5))
                tuck = max(0., y - 2.586) * .70
                p = _coat_front(s * center + width * u, y, lift + .004 * fold - tuck)
                row.append((p, look.skirt * (1.05 + .14 * fold - .13 * u*u)))
            rows.append(row)
        scarf.patch(rows, "gaiter", [1., .70, .38, .16, 0.])
        scarf.stroke([row[0][0] for row in rows], .0024, look.skirt * 1.28, sides=5)
        for x, y in ((.133, 1.834), (.192, 1.689)):
            trench.stroke([_coat_front(s * (x + dx), y + .38 * dx, .012) for dx in (-.011, .011)],
                          .003, look.coat * .64, sides=5, steps=1)
    contours(trench, _coat_front, -.185, 1.85, .006, look.coat * 1.31)
    return [*mapmaker.chic_hair(look, _coat_front), trench, scarf, compass(_coat_front, look.gold), *rest], []
