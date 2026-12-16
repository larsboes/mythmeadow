"""Mei's signature Seed Archivist outfit: plum embroidered waistcoat, periwinkle blouse, coral arm ribbon and charcoal trousers."""

from dataclasses import replace
from math import asin, cos, sin, sqrt, tau

from archivist import locks
from figure import arms, bust_light
from garment_templates import contour_rows
from heels import BUTTON, heels
from seed_faire import sleeves
from surface import Part, rgb, section_at
from tapered import tapered_trousers

# Tailored waistcoat sections from double-pointed hem to shoulder nape, with a defined feminine waist.
_VEST_PROFILE = (
    (1.860, .276, .194, 0.,  .000,  .82, .000),
    (1.910, .270, .190, 0.,  .000, 1.02, .000),
    (1.970, .250, .178, 0.,  .000, 1.00, .000),
    (2.035, .222, .164, 0.,  .000,  .96, .000),
    (2.105, .186, .145, 0.,  .000,  .94, .000),
    (2.180, .170, .137, 0.,  .002, 1.00, .000),
    (2.260, .180, .146, 0.,  .005, 1.05, .000),
    (2.345, .206, .168, 0.,  .014, 1.04, .001),
    (2.365, .210, .171, 0.,  .016, 1.04, .015),
    (2.385, .214, .174, 0.,  .018, 1.05, .030),
    (2.405, .218, .175, 0.,  .019, 1.06, .043),
    (2.428, .220, .176, 0.,  .020, 1.07, .056),
    (2.455, .222, .175, 0.,  .021, 1.08, .068),
    (2.515, .236, .158, 0.,  .014, 1.10, .092),
    (2.565, .226, .132, 0.,  .006, 1.06, .100),
    (2.610, .186, .108, 0.,  .002, 1.00, .088),
    (2.648, .092, .084, 0.,  .001,  .94, .062),
)

_VEST_SECTIONS = tuple(row[:6] for row in _VEST_PROFILE)


def _front(x, y, lift=0.):
    w, d, _, z, _ = section_at(_VEST_SECTIONS, y)
    return x, y, z + d * sqrt(max(0., 1. - (x / w) ** 2)) + lift


def _hem_offset(a, i):
    """Shape the double-pointed front hem and subtle center-back vent on the lower waistcoat."""
    fade = max(0., 1. - i * .45)
    if fade <= 0.:
        return 0.
    front = max(0., cos(a))
    back = max(0., -cos(a))
    side = abs(sin(a))
    # Inverted-V front notch peaking at center front, dipping to twin front points near |sin(a)| = 0.46.
    front_cut = (.085 * max(0., 1. - side / .46) ** 1.35 - .022 * max(0., 1. - abs(side - .46) / .38)) * front
    # Subtle side rise and neat inverted-V vent at center back.
    side_rise = .028 * (side ** 2)
    back_vent = .052 * max(0., 1. - side / .28) ** 1.3 * back
    return (front_cut + side_rise + back_vent) * fade


def _bodice_and_blouse(look):
    """Build the periwinkle mandarin-collar blouse, plum embroidered waistcoat, sprigs and buttons."""
    vest = Part("Archivist waistcoat", "coat", "bodice")
    blouse = Part("Mandarin blouse", binding="body")
    buttons = Part("Waistcoat buttons", binding="clasp")
    sprigs = Part("Botanical sprigs", binding="sprigs")

    plum = look.coat
    slate = look.skirt
    gold = look.gold
    trim = plum * .76

    # Tailored plum waistcoat shell with open V-neckline and double-pointed hem.
    vest_rows, vest_levels, chest_rows = [], [], []
    y_lo, y_hi = _VEST_PROFILE[0][0], _VEST_PROFILE[-1][0]
    # Keep the first three hem rows intact: their index controls the cut of the points.
    for i, (y, w, d, _, z, light, edge) in enumerate(contour_rows(_VEST_PROFILE, low=1.97)):
        if edge < .001:
            edge = 0.
        angle = asin(edge / w)
        row = []
        for j in range(73):
            a = angle + (tau - 2. * angle) * j / 72.
            dy = _hem_offset(a, i)
            fold = .025 * sin(8. * a + 9. * y) * sin(2. * a) ** 2
            shade = light * (.95 + .09 * cos(a + .4) + fold)
            shade *= bust_light(look, w * sin(a), y, cos(a))
            row.append(((w * sin(a), y + dy, z + d * cos(a)), plum * shade))
        vest_rows.append(row)
        vest_levels.append((y_hi - y) / (y_hi - y_lo))

        if edge > 0.:
            chest_rows.append([
                (_front(edge * k / 18., y, -.001),
                 slate * (.96 + .05 * cos(k * .9) - .14 * (k / 18.) ** 4) * bust_light(look, edge * k / 18., y, 1.))
                for k in range(-18, 19)
            ])

    vest.patch(vest_rows, "shirt", vest_levels)
    blouse.patch(chest_rows)

    # Mandarin collar with plum top piping and subtle front center placket.
    blouse.loft([
        (2.596, .088, .105, 0., .006,  .86),
        (2.634, .073, .093, 0., .005, 1.02),
        (2.668, .068, .087, 0., .005, 1.04),
        (2.692, .069, .088, 0., .006, 1.08),
    ], slate, 40)
    blouse.stroke(
        [(.070 * sin(a), 2.691, .006 + .089 * cos(a)) for a in [tau * j / 48 for j in range(49)]],
        .0032, trim, sides=6, steps=1,
    )
    blouse.stroke([_front(0., y, .003) for y in (2.355, 2.445, 2.535, 2.610)], .0022, slate * .72, sides=5)

    # Fold the silk tie under a brass collar stud.
    for s in (-1, 1):
        blouse.stroke([
            (0., 2.612, .112), (s * .038, 2.636, .100), (s * .056, 2.618, .087),
            (s * .041, 2.601, .105), (0., 2.612, .117),
        ], [.008, .015, .012, .012, .006], plum * 1.12, depth=.55, steps=3)
        blouse.stroke([_front(s * x, y, .010) for x, y in (
            (.004, 2.612), (.020, 2.567), (.026, 2.513), (.019, 2.475 + .012 * s))],
            [.007, .012, .012, .014], plum, depth=.42, steps=3)
    buttons.oval((0., 2.612, .122), (.014, .016, .008), gold, 12, 6)
    buttons.oval((0., 2.612, .128), (.008, .010, .005), rgb("914437"), 10, 5)

    # The shirt bridges two trouser legs. Round the corners of the hem out
    # over the thighs instead of pulling the whole back away from the seat.
    hem = []
    for y, w, d, z, value, ease in (
        (1.792, .279, .174, -.010, .84, 1.),
        (1.824, .276, .182, -.006, .98, .62),
        (1.856, .270, .187, -.003, 1.03, .22),
        (1.908, .260, .182,  .000, .96, 0.),
        (1.980, .234, .168,  .000, .78, 0.),
    ):
        row = []
        for j in range(64):
            a = tau * j / 64
            side = ease * sin(a) ** 2
            point = (w * sin(a), y + .031 * side, z + d * cos(a) * (1 + .38 * side))
            row.append((point, slate * value * (.9 + .1 * cos(a + .45))))
        hem.append(row)
    blouse.rings(hem, "neutral", [0.] * len(hem))
    blouse.stroke([point for point, _ in hem[0]] + [hem[0][0][0]], .0038, trim, sides=6, steps=1)

    # Waistcoat piping along the V-neck, center placket, bottom hem, princess seams and welt pockets.
    vest.stroke([_front(0., y, .004) for y in (1.946, 2.04, 2.14, 2.24, 2.345)], .0026, plum * .56, sides=6)
    vest.stroke([pt for pt, _ in vest_rows[0]], .0042, trim, sides=6, steps=1)

    for s in (-1, 1):
        v_edge = [_front(s * edge, y, .004) for y, _, _, _, _, _, edge in _VEST_PROFILE if edge > 0.]
        vest.stroke(v_edge, .0065, plum * 1.12, depth=.55, sides=8)
        vest.stroke(
            [_front(s * (edge + .009), y, .005) for y, _, _, _, _, _, edge in _VEST_PROFILE if edge > 0.],
            .0020, plum * .58, sides=5,
        )
        # Princess dart seam down each front panel.
        vest.stroke(
            [_front(s * x, y, .003) for x, y in ((.092, 1.885), (.082, 2.04), (.076, 2.18), (.088, 2.34), (.106, 2.48))],
            .0020, plum * .62, sides=5,
        )
        # Embroidered golden botanical leaf sprigs curving up both chest fronts along the V-neck.
        stem_pts = [
            (.042, 2.352), (.062, 2.386), (.084, 2.420),
            (.104, 2.456), (.120, 2.494), (.130, 2.532), (.136, 2.564),
        ]
        sprigs.stroke(
            [_front(s * x, y, .0055) for x, y in stem_pts],
            [.0016, .0022, .0022, .0021, .0018, .0015, .0010], gold * .94, sides=5,
        )
        for idx, (x, y) in enumerate(stem_pts[:-1]):
            for side in (-1, 1):
                dx = (.016 + .004 * (idx % 2)) * side
                dy = .020 + .007 * (1 if side > 0 else .45)
                leaf = [(x, y), (x + dx * .55, y + dy * .55), (x + dx, y + dy)]
                sprigs.stroke(
                    [_front(s * u, v, .0065) for u, v in leaf],
                    [.0012, .0050, .0010], gold * (1.10 if side > 0 else .96), sides=5,
                )
            # Small golden botanical bud dot beside alternating nodes.
            if idx in (0, 2, 4):
                sprigs.oval(_front(s * (x + .022), y + .009, .007), (.0046, .0046, .0032), gold * 1.18, 7, 4)

        # Tailored waistcoat hip welt pockets with fine gold accent piping.
        welt = [_front(s * (.095 + .035 * k), 2.025 - .014 * k, .007) for k in (0., .5, 1., 1.5)]
        vest.stroke(welt, [.005, .008, .008, .005], plum * 1.14, depth=.45, sides=6)
        sprigs.stroke([(px, py + .005, pz + .002) for px, py, pz in welt],
                      .0020, gold * .95, depth=.5, sides=5)

    # A watch chain hangs from the last button into the right welt.
    for sag in (.044, .070):
        links = []
        for j in range(25):
            t = j / 24
            links.append(_front(.134 * t, 2.036 - .019 * t - sag * 4 * t * (1 - t), .012))
        sprigs.stroke(links, .0026, gold, sides=5, steps=1)
    buttons.oval(_front(.134, 2.017, .012), (.009, .009, .004), gold, 8, 4)

    # Four brass front buttons evenly spaced down the waistcoat closure.
    for y in (2.318, 2.224, 2.130, 2.036):
        buttons.oval(_front(0., y, .005), (.014, .014, .005), plum * .50, 10, 5)
        buttons.oval(_front(0., y, .009), (.0115, .0115, .005), gold, 10, 5)
        buttons.oval(_front(-.002, y + .002, .013), (.004, .004, .002), gold * 1.32, 8, 4)

    return vest, blouse, buttons, sprigs


def _blouson_sleeves_and_ribbon(look):
    """Build periwinkle blouson sleeves with plum cuff trim, brass cuff buttons and coral upper-arm ribbon."""
    linen_look = replace(look, coat=look.skirt)
    cuffs, studs = sleeves(linen_look, look.skirt, lace=False)
    plum_trim = look.coat * .90

    # Add plum piping along the lower and upper edges of each turned cuff.
    for s in (-1, 1):
        for y_cuff, rx, rz, cx, cz in (
            (1.946, .066, .069, .382 * s, -.006),
            (2.018, .071, .079, .355 * s, -.011),
        ):
            cuffs.stroke(
                [(cx + rx * sin(a), y_cuff + .022 * s * sin(a), cz + rz * cos(a))
                 for a in [tau * j / 36 for j in range(37)]],
                .0036, plum_trim, sides=6, steps=1,
            )

    # Tied coral ribbon + hanging tails wrapped snugly around the viewer-right (+X) upper sleeve.
    arm_ribbon = Part("Coral arm ribbon", binding="ribbon")
    coral = rgb("d86b54")
    arm_ribbon.loft([
        (2.318, .079, .087, .264, -.006,  .80),
        (2.328, .081, .089, .261, -.005, 1.06),
        (2.354, .082, .090, .255, -.003, 1.08),
        (2.364, .080, .088, .252, -.002,  .82),
    ], coral, 32, panel="strap")

    # Bow knot, twin loops and softly draped tails on the outer flank of the +X sleeve.
    knot = (.339, 2.341, .008)
    arm_ribbon.oval(knot, (.014, .017, .016), coral * 1.12, 10, 5)
    for side in (-1, 1):
        loop = [
            knot,
            (.364, 2.356, .008 + side * .026),
            (.378, 2.338, .008 + side * .054),
            (.362, 2.314, .008 + side * .042),
            (.348, 2.326, .008 + side * .018),
            knot,
        ]
        arm_ribbon.stroke(loop, [.009, .016, .018, .016, .012, .009], coral * (1.06 if side > 0 else .94), depth=.36, sides=8, steps=3)
        tail = [
            knot,
            (.352 + .004 * side, 2.294, .008 + side * .016),
            (.368 + .006 * side, 2.236, .006 + side * .028),
            (.384 + .008 * side, 2.180, .002 + side * .036),
            (.396 + .008 * side, 2.132 + .018 * side, -.002 + side * .042),
        ]
        arm_ribbon.stroke(tail, [.010, .014, .016, .017, .014], coral * (1.02 if side > 0 else .90), depth=.26, sides=8, steps=3)

    return cuffs, studs, arm_ribbon


def archivist_vest(look):
    """Assemble Mei's signature Seed Archivist outfit and removable gold barrettes."""
    cap, lengths, _ribbon_back, pins = locks(look)
    return [cap, lengths, *archivist_set(look)], [(pins,)]


def archivist_set(look):
    vest, blouse, buttons, sprigs = _bodice_and_blouse(look)
    cuffs, studs, arm_ribbon = _blouson_sleeves_and_ribbon(look)
    return [
        vest, blouse, buttons, sprigs,
        cuffs, studs, arm_ribbon, arms(look, rolled=True),
        tapered_trousers(look), *heels(look, BUTTON),
    ]
