"""Mei's signature Seed Archivist outfit: plum embroidered waistcoat, periwinkle blouse, coral arm ribbon and charcoal trousers."""

from dataclasses import replace
from math import asin, cos, sin, sqrt, tau

from archivist import locks
from figure import arms
from footwear import ankle, boots
from seed_faire import sleeves
from surface import Part, rgb, section_at
from trail import trousers


# Tailored waistcoat sections from double-pointed hem to shoulder nape, paired with V-neck half-opening.
_VEST_PROFILE = (
    (1.860, .278, .196, 0.,  .000,  .82, .000),
    (1.910, .272, .192, 0.,  .000, 1.02, .000),
    (1.970, .254, .182, 0.,  .000, 1.00, .000),
    (2.035, .228, .168, 0.,  .000,  .96, .000),
    (2.105, .195, .150, 0.,  .000,  .94, .000),
    (2.180, .178, .142, 0.,  .002, 1.00, .000),
    (2.260, .185, .149, 0.,  .005, 1.05, .000),
    (2.345, .208, .170, 0.,  .014, 1.04, .001),
    (2.395, .218, .176, 0.,  .019, 1.05, .036),
    (2.455, .224, .176, 0.,  .021, 1.08, .068),
    (2.515, .238, .158, 0.,  .014, 1.10, .092),
    (2.565, .228, .132, 0.,  .006, 1.06, .100),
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
    for i, (y, w, d, _, z, light, edge) in enumerate(_VEST_PROFILE):
        angle = asin(edge / w) if edge > 0. else 0.
        row = []
        for j in range(73):
            a = angle + (tau - 2. * angle) * j / 72.
            dy = _hem_offset(a, i)
            fold = .025 * sin(8. * a + 9. * y) * sin(2. * a) ** 2
            shade = light * (.95 + .09 * cos(a + .4) + fold)
            row.append(((w * sin(a), y + dy, z + d * cos(a)), plum * shade))
        vest_rows.append(row)
        vest_levels.append((y_hi - y) / (y_hi - y_lo))

        if edge > 0.:
            chest_rows.append([
                (_front(edge * k / 18., y, -.001), slate * (.96 + .05 * cos(k * .9) - .14 * (k / 18.) ** 4))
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

    # Plum frog-knot clasp seated at the throat below the mandarin collar.
    blouse.oval((0., 2.614, .106), (.011, .010, .008), plum * 1.05, 10, 5)
    for s in (-1, 1):
        blouse.stroke([
            (s * .008, 2.614, .105),
            (s * .025, 2.622, .102),
            (s * .034, 2.614, .097),
            (s * .025, 2.606, .102),
            (s * .008, 2.614, .105),
        ], .0042, plum * .95, depth=.55, sides=6, steps=2)

    # Periwinkle blouse hem peeking cleanly beneath the waistcoat's front points and back vent.
    def _blouse_hem(p, color, a, i):
        if i <= 1:
            side = abs(sin(a))
            # Gently curved shirt-tail hem: slightly higher over the hips, fuller front and back.
            p.y += .026 * (side ** 2) * (1. - .45 * i)
        return p, color

    blouse.loft([
        (1.792, .272, .190, 0., -.002,  .90),
        (1.838, .275, .192, 0., -.001, 1.03),
        (1.908, .260, .182, 0.,  .000,  .96),
        (1.980, .234, .168, 0.,  .000,  .78),
    ], slate, 56, _blouse_hem)
    blouse.stroke(
        [(.273 * sin(a), 1.793 + .026 * sin(a) ** 2, -.002 + .191 * cos(a))
         for a in [tau * j / 64 for j in range(65)]],
        .0038, trim, sides=6, steps=1,
    )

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
        # Angled welt hip pocket with dark slot and raised plum lip.
        vest.stroke(
            [_front(s * (.105 + .068 * t), 2.055 - .022 * t, .006) for t in (0., .5, 1.)],
            [.0032, .0046, .0032], plum * .54, depth=.6,
        )
        vest.stroke(
            [_front(s * (.105 + .068 * t), 2.047 - .022 * t, .008) for t in (0., .5, 1.)],
            [.0042, .0062, .0042], plum * 1.18, depth=.48,
        )

        # Embroidered golden botanical leaf sprigs curving up both chest fronts along the V-neck.
        stem_pts = [
            (.046, 2.365), (.068, 2.398), (.092, 2.432),
            (.112, 2.468), (.126, 2.505), (.132, 2.540),
        ]
        sprigs.stroke(
            [_front(s * x, y, .0055) for x, y in stem_pts],
            [.0018, .0022, .0022, .0020, .0016, .0010], gold * .92, sides=5,
        )
        for idx, (x, y) in enumerate(stem_pts[:-1]):
            for side in (-1, 1):
                dx = (.014 + .003 * (idx % 2)) * side
                dy = .018 + .006 * (1 if side > 0 else .4)
                leaf = [(x, y), (x + dx * .55, y + dy * .55), (x + dx, y + dy)]
                sprigs.stroke(
                    [_front(s * u, v, .0065) for u, v in leaf],
                    [.0012, .0044, .0010], gold * (1.06 if side > 0 else .94), sides=5,
                )
            # Small golden botanical bud dot beside alternating nodes.
            if idx in (1, 3):
                sprigs.oval(_front(s * (x + .020), y + .008, .007), (.0042, .0042, .003), gold * 1.14, 7, 4)

        # Tailored waistcoat hip welt pockets with fine gold accent piping.
        welt = [_front(s * (.095 + .035 * k), 2.025 - .014 * k, .007) for k in (0., .5, 1., 1.5)]
        vest.stroke(welt, [.005, .008, .008, .005], plum * 1.14, depth=.45, sides=6)
        sprigs.stroke([(px, py + .005, pz + .002) for px, py, pz in welt],
                      .0020, gold * .95, depth=.5, sides=5)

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

    # Tied coral ribbon + hanging tails wrapped around the viewer-right (+X) upper sleeve.
    arm_ribbon = Part("Coral arm ribbon", binding="ribbon")
    coral = rgb("d86b54")
    # Sleeve section at y=2.318..2.368 on +X arm: cx≈.258, cz≈-.004, rx≈.077, rz≈.086.
    arm_ribbon.loft([
        (2.316, .084, .092, .264, -.006,  .80),
        (2.326, .086, .094, .261, -.005, 1.06),
        (2.356, .087, .096, .255, -.003, 1.08),
        (2.368, .085, .094, .252, -.002,  .82),
    ], coral, 32, panel="strap")

    # Bow knot, twin loops and hanging tails on the outer flank of the +X sleeve.
    knot = (.345, 2.342, .008)
    arm_ribbon.oval(knot, (.015, .018, .017), coral * 1.12, 10, 5)
    for side in (-1, 1):
        loop = [
            knot,
            (.368, 2.356, .008 + side * .026),
            (.382, 2.338, .008 + side * .054),
            (.366, 2.314, .008 + side * .042),
            (.352, 2.326, .008 + side * .018),
            knot,
        ]
        arm_ribbon.stroke(loop, [.009, .016, .018, .016, .012, .009], coral * (1.04 if side > 0 else .94), depth=.38, sides=8, steps=3)
        # Hanging ribbon tails draping down the outer +X forearm.
        tail = [
            knot,
            (.358 + .004 * side, 2.295, .008 + side * .016),
            (.374 + .006 * side, 2.238, .006 + side * .030),
            (.392 + .008 * side, 2.182, .002 + side * .038),
            (.406 + .008 * side, 2.138 + .018 * side, -.002 + side * .044),
        ]
        arm_ribbon.stroke(tail, [.010, .014, .016, .017, .014], coral * (1.02 if side > 0 else .90), depth=.28, sides=8, steps=3)

    return cuffs, studs, arm_ribbon


def _tailored_trousers(look):
    """Build sleek charcoal tailored trousers extending cleanly down to the ankle boots."""
    pants, _, _ = trousers(look, knee_pads=False, cargo_pockets=False)
    charcoal = look.trousers

    # Extend straight tailored trouser legs from below the knee (y=0.68) down to the ankle boot cuff (y=0.285).
    for s in (-1, 1):
        x = s * look.stance
        pants.loft([
            (.285, .084, .095, x, .000,  .78),
            (.300, .087, .098, x, .000, 1.00),
            (.365, .086, .097, x, .000,  .98),
            (.455, .086, .097, x, .000, 1.00),
            (.545, .087, .098, x, .001, 1.02),
            (.625, .088, .099, x, .002,  .96),
            (.685, .090, .100, x, .002,  .90),
        ], charcoal, 28, panel="leg", mirror=s < 0)
        # Crisp hem ring and pressed vertical front crease down the shin.
        pants.stroke(
            [(x + .088 * sin(a), .296, .099 * cos(a)) for a in [tau * j / 28 for j in range(29)]],
            .0028, charcoal * .68, sides=5, steps=1,
        )
        pants.stroke(
            [(x, y, .100 + .002 * (y > .5)) for y in (.31, .44, .58, .72)],
            .0024, charcoal * 1.18, sides=5,
        )

    return pants


def archivist_vest(look):
    """Assemble Mei's signature Seed Archivist outfit and removable gold barrettes."""
    cap, lengths, _ribbon_back, pins = locks(look)
    vest, blouse, buttons, sprigs = _bodice_and_blouse(look)
    cuffs, studs, arm_ribbon = _blouson_sleeves_and_ribbon(look)
    pants = _tailored_trousers(look)
    fixed = [
        cap, lengths,
        vest, blouse, buttons, sprigs,
        cuffs, studs, arm_ribbon, arms(look, rolled=True),
        pants, *boots(look, ankle, "6e3d2e", style="oxford"),
    ]
    return fixed, [(pins,)]
