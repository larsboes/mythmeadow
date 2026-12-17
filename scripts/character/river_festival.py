"""Mira's Légère (River Festival): high windswept ponytail, cropped bolero with split-V sleeves, fan-draped crimson sash, golden-wave indigo wrap skirt and heeled 3-button oxblood boots."""

from itertools import pairwise
from math import atan2, cos, exp, pi, sin, tau

from festival_bolero import bolero
from festival_hair import festival_hair
from figure import ARM, arms
from garment_templates import open_hem_skirt
from heels import BUTTON, heels
from surface import Part, rgb, section_at


def _forearm(y):
    """Interpolate the bare arm's center, half-width, depth and forward offset at height y."""
    for a, b in pairwise(ARM):
        if a[0] <= y <= b[0]:
            t = (y - a[0]) / (b[0] - a[0])
            return tuple(p + t * (q - p) for p, q in zip(a[1:5], b[1:5]))
    raise ValueError(f"Height outside the arm: {y}")


def _bolero_sleeves(look):
    """Build 3/4 slate-teal bolero sleeves with front-facing split-V cuffs, gold piping and visible turned-back cream blouse cuffs."""
    sleeves = Part("Bolero 3/4 sleeves", "coat", binding="sleeves")
    studs = Part("Cuff buttons and piping", binding="studs")
    teal = look.coat
    cream = rgb("f2e8d4")
    gold = look.gold

    for s in (-1, 1):
        # Fold the linen back under the split cuff.
        sleeves.loft([(y, w + ease, d + ease, s * x, z, v) for y, ease, v in
                      ((1.928, .005, .80), (1.934, .009, 1.13), (1.952, .008, 1.10), (1.961, .004, .87),
                       (1.995, .004, 1.14), (2.055, .002, 1.06), (2.145, .001, .92))
                      for x, w, d, z in (_forearm(y),)],
                     cream, 26, panel="canvas", mirror=s < 0)

        # The shoulder continues the jacket's slope. Fold the upper arm toward the elbow.
        def fold(p, tint, a, i, side=s):
            h = p.y + .045 * side * sin(a) + .008 * cos(3*a)
            crease = exp(-((h - 2.337) / .017)**2) + .68 * exp(-((h - 2.273) / .013)**2)
            roll = exp(-((h - 2.306) / .021)**2)
            p.z += cos(a) * (.005*roll - .004*crease)
            p.x += sin(a) * (.004*roll - .003*crease)
            shoulder = exp(-((p.y - 2.510 + .037*side*sin(a)) / .085)**2)
            return p, tint * (1 + .15*roll - .28*crease + shoulder * (.085 + .07*cos(3*a)))

        upper = [(y, w, d, s*x, z, v) for y, w, d, x, z, v in (
            (2.215, .063, .073, .288, -.014, .94), (2.254, .068, .079, .279, -.011, .96),
            (2.285, .071, .082, .273, -.008, 1.), (2.31, .073, .084, .269, -.006, 1.07),
            (2.337, .074, .085, .266, -.005, .98), (2.362, .074, .087, .262, -.002, 1.04),
            (2.420, .075, .091, .255, 0., 1.), (2.491, .080, .094, .242, 0., 1.06),
            (2.535, .075, .085, .236, 0., 1.10), (2.565, .058, .068, .222, 0., 1.11),
            (2.588, .034, .047, .205, 0., 1.08), (2.596, .016, .024, .189, 0., .94))]
        sleeves.loft(upper, teal, 32, fold, panel="sleeve", mirror=s < 0)

        # Continue the front yoke across the shoulder on the moving sleeve.
        seam = [(s*.214, 2.494, .089), (s*.236, 2.535, .085), (s*.251, 2.562, .059),
                (s*.271, 2.569, .027), (s*.273, 2.568, -.009), (s*.254, 2.553, -.062)]
        sleeves.stroke(seam, .004, teal * .56, sides=6)
        studs.stroke([(x, y + .002, z + .003) for x, y, z in seam], .0019, gold * .78, sides=6)

        # Face the slit diagonally forward so the linen shows at three quarters.
        cuff_rows, inner_rows = [], []
        slit_angle = s * .45
        # Follow the forearm line from figure.ARM so the cuff wraps the arm instead of hanging off its outer side.
        for idx, (y, ease, light) in enumerate(((1.976, .007, 1.06), (2.036, .0065, 1.08),
                                                 (2.112, .0075, 1.04), (2.225, .0075, .88))):
            cx, w, d, z = _forearm(y)
            w, d = w + ease, d + ease
            slit_half = .54 * ((3 - idx) / 3.) ** 1.25
            row, inner = [], []
            for j in range(29):
                a = slit_angle + slit_half + (tau - 2. * slit_half) * j / 28.
                lip = max(0., cos(a - slit_angle))
                flare = .009 * ((3 - idx) / 3.) * (lip ** 1.8)
                px = s * cx + (w + flare) * sin(a)
                pz = z + (d + flare * .9) * cos(a)
                shade = .91 + .105*cos(a + .45) + .08*cos(4*a - idx*.65)
                row.append(((px, y, pz), teal * (light * shade)))
                ix = s * cx + (w + flare - .0035) * sin(a)
                iz = z + (d + flare * .9 - .0035) * cos(a)
                inner.append(((ix, y, iz), teal * (light * .76)))
            cuff_rows.append(row)
            inner_rows.append(inner[::-1])
        sleeves.patch(cuff_rows, "canvas")
        sleeves.patch(inner_rows, "canvas")

        # Keep the piping on the actual cuff edges.
        edge_a = [row[0][0] for row in cuff_rows]
        edge_b = [row[-1][0] for row in cuff_rows]
        studs.stroke(edge_a, .0028, gold, depth=.6, sides=5, steps=1)
        studs.stroke(edge_b, .0028, gold, depth=.6, sides=5, steps=1)
        studs.stroke([pt for pt, _ in cuff_rows[0]], .0028, gold, depth=.6, sides=5, steps=1)
        apex = cuff_rows[-1][0][0]
        studs.oval((apex[0] + s * .003, apex[1] - .036, apex[2] + .005), (.008, .008, .005), gold, 9, 4)

    return sleeves, studs


def _crimson_sash(look):
    """Build the pleated crimson waist sash with hip knot and broad fan-draped gold-trimmed tails."""
    sash = Part("Crimson festival sash", binding="sash")
    crimson = look.trousers
    gold = look.gold

    def pleat(p, color, a, i):
        fold = sin(18. * (p.y - 1.90) * pi + .5 * sin(2. * a))
        p.x += .0032 * fold * sin(a)
        p.z += .0032 * fold * cos(a)
        return p, color * (.96 + .11 * fold)

    sash.loft([
        (1.898, .258, .186, 0., .000, .74),
        (1.922, .264, .192, 0., .001, 1.06),
        (1.972, .244, .178, 0., .001, 1.10),
        (2.022, .226, .168, 0., .002, 1.08),
        (2.044, .218, .162, 0., .002, .78),
    ], crimson, 40, pleat, panel="canvas")

    # A tied knot on her left hip, and two broad drapes that fall over the skirt with a gold-edged hem.
    kx, ky, kz = .182, 1.944, .164  # About .028 proud of the band, so the knot reads as tied on top.
    sash.oval((kx, ky, kz), (.044, .036, .030), crimson * 1.10, 14, 7)
    # Two loops either side of the knot, along the hip's tangent so they lie on the sash.
    tx, tz = cos(atan2(kx, kz)), -sin(atan2(kx, kz))
    for along, rise, light in ((-.036, .012, 1.04), (.032, -.008, .94)):
        sash.oval((kx + tx * along, ky + rise, kz + tz * along), (.026, .017, .015), crimson * light, 12, 6)
    for center_top, center_end, half_top, half_end, y_end, rise, light in (
        (.98, 1.08, .060, .200, 1.42, .08, .86),
        (.80, .74, .070, .300, 1.22, .14, 1.06),
    ):
        rows = []
        levels = 12
        for i in range(levels + 1):
            t = 1 - i / levels                      # 1 at the knot, 0 at the hem; rows run down from the knot
            y_mid = y_end + (1.925 - y_end) * t
            center = center_end + (center_top - center_end) * t
            half = half_end + (half_top - half_end) * t ** .7
            row = []
            for k in range(17):                      # Enough columns to round each fold.
                u = k / 8 - 1                        # -1 inner edge, 1 outer edge
                a = center + half * u
                # The hem cuts diagonally: the outer edge hangs shorter.
                y = y_mid + rise * (1 - t) * (u + 1) / 2
                w, d, _, z, _ = section_at(_SKIRT_OUTER, max(.68, min(1.94, y)))
                # Waterfall folds deepen toward the hem and only bulge outward, so they never enter the skirt.
                # The same wave ruffles the hem and lights the ridges.
                wave = sin(4.6 * pi * (u + 1) / 2 + .6)
                fold = .030 * (1 - t) ** .8 * (.5 + .5 * wave)
                y += .018 * (1 - t) * wave
                off = .022 + fold + .010 * t
                shade = light * (.90 + .16 * wave * (1 - t) + .06 * t)
                row.append((((w + off) * sin(a), y, z + (d + off) * cos(a)), crimson * shade))
            rows.append(row)
        sash.patch(rows, "canvas")
        sash.patch([row[::-1] for row in rows], "canvas")
        # rows[0] sits under the knot and rows[-1] is the hem. Gold runs down both edges and along the hem.
        hem = [p for p, _ in rows[-1]]
        sash.stroke([(x * 1.012, y - .002, z * 1.012 + .002) for x, y, z in hem], .0040, gold * 1.10,
                    depth=.6, sides=6, steps=1)
        for edge in (0, -1):
            sash.stroke([row[edge][0] for row in rows], .0030, gold, depth=.6, sides=6, steps=1)
        # Short fringe below the hem, stepping out with the widening skirt.
        for a, b in pairwise(hem):
            for f in (.25, .75):
                x, y, z = (p + (q - p) * f for p, q in zip(a, b))
                sash.stroke([(x, y - .003, z), (x * 1.016, y - .030, z * 1.016)], [.0024, .0014],
                            crimson * .86, depth=.7, sides=5, steps=1)
    return sash


# Sleeker pencil-wrap skirt with a turned-under hem return, clear of the legs and heeled boots in every pose.
_SKIRT_SECTIONS = (
    (.712, 0.366, 0.358, 0., -.008, .48),
    (.672, 0.380, 0.375, 0., -.008, .66),
    (.678, 0.384, 0.382, 0., -.008, 1.00),
    (.725, 0.376, 0.374, 0., -.008, 1.04),
    (.860, 0.360, 0.340, 0., -.007, 1.04),
    (1.040, 0.344, 0.318, 0., -.006, 1.04),
    (1.240, 0.328, 0.304, 0., -.004, 1.02),
    (1.460, 0.314, 0.278, 0., -.003, 1.00),
    (1.660, 0.300, 0.248, 0., -.001, .98),
    (1.820, 0.284, 0.208, 0., .000, .96),
    (1.945, 0.254, 0.182, 0., .001, .92),
)
_SKIRT_OUTER = _SKIRT_SECTIONS[2:]


# The wrap's hem rises toward the knee at the front-left slit, as on the sheet. The slit also frees the stride.
SLIT_LIFT, SLIT_CENTER, SLIT_WIDTH = .34, -.52, .34


def _slit(a):
    """Weight of the wrap slit at ring angle `a`: 1 at its center, fading to 0 around the skirt."""
    # Ring angles run from 0 to tau, but the slit center is negative: compare the wrapped difference.
    offset = (a - SLIT_CENTER + pi) % tau - pi
    return exp(-(offset / SLIT_WIDTH) ** 2)


def _river_wrap_skirt(look):
    """Build the long deep-indigo wrap skirt with an open turned-under hem, graceful slit, and 3D golden river embroidery."""
    skirt = Part("River Festival wrap skirt", "coat", "skirt")
    indigo = look.skirt
    gold = look.gold

    skirt_sections, outer_sections = _SKIRT_SECTIONS, _SKIRT_OUTER
    y_lo, y_hi = .672, 1.945

    def skirt_point(y, w, d, z, a, light, t_override=None):
        t = (y_hi - y) / (y_hi - y_lo) if t_override is None else t_override
        fold = (.008 * sin(10. * a + .4) + .0045 * cos(6. * a - .6)) * (t ** 1.15)
        slit = _slit(a) * (t ** 2.2)
        px = (w + fold) * sin(a)
        py = y + SLIT_LIFT * slit
        pz = z + (d + fold) * cos(a)
        shade = light * (1. + .06 * sin(10. * a + .4) * t - .08 * slit)
        return (px, py, pz), indigo * shade

    sides = 64
    # Continue the inner return past the slit so its opposite wall hides the reverse embroidery.
    lining = [(y, w - .003, d - .003, x, z, .54)
              for y, w, d, x, z, _ in reversed(outer_sections) if .725 <= y <= 1.24]
    open_hem_skirt(
        skirt, (*lining, *skirt_sections),
        lambda section, t: [skirt_point(section[0], section[1], section[2], section[4],
                                        tau * j / sides, section[5], t) for j in range(sides)],
        clamp_level=True,
    )

    # Sculpted diagonal wrap-fold seam sweeping from the left hip knot down to the curved slit.
    wrap_seam = []
    for k in range(10):
        u = k / 9.
        y = 1.92 - 1.14 * u
        a = .78 - 1.32 * u
        w, d, _, z, _ = section_at(outer_sections, max(.68, y))
        t_h = max(0., min(1., (y_hi - y) / (y_hi - y_lo)))
        slit_lift = SLIT_LIFT * _slit(a) * (t_h ** 2.2)
        wrap_seam.append(((w + .008) * sin(a), y + slit_lift, z + (d + .008) * cos(a)))
    # A soft fold where the wrap overlaps, not a drawn line.
    skirt.stroke(wrap_seam, [.002, .004, .005, .005, .005, .004, .004, .004, .003, .001], indigo * .84, depth=.35, sides=6)

    # Pure luminous 3D golden Art-Nouveau river currents & delicate golden droplets across the lower indigo hem.
    for base_y, amp_y, phase, width_scale, light in (
        (.760, .100, .45, 1.15, 1.16),
        (.820, .112, .12, .90, 1.06),
        (.885, .120, -.22, .76, 1.00),
        (.945, .106, .90, .58, .92),
    ):
        pts = []
        for k in range(57):
            a = -pi + tau * k / 56.
            # The lowest current must turn with the cloth instead of dipping below the hem.
            y = max(outer_sections[0][0] + .014, base_y + amp_y * sin(a + phase) + .026 * cos(3. * a - phase))
            t_h = max(0., min(1., (y_hi - y) / (y_hi - y_lo)))
            slit_lift = SLIT_LIFT * _slit(a) * (t_h ** 2.2)
            fold = (.008 * sin(10. * a + .4) + .0045 * cos(6. * a - .6)) * (t_h ** 1.15)
            w, d, _, z, _ = section_at(outer_sections, max(.68, min(1.94, y)))
            pts.append(((w + fold + .005) * sin(a), y + slit_lift, z + (d + fold + .005) * cos(a)))
        skirt.stroke(pts, .0052 * width_scale, gold * light, depth=.45, sides=5, steps=1, panel="neutral")
    # Subtle golden sparkle dots nestled along the front river currents.
    for k in range(12):
        a = -.95 + 1.90 * k / 11.
        y = .85 + .090 * sin(a + .3) + .032 * sin(k * 2.1)
        t_h = max(0., min(1., (y_hi - y) / (y_hi - y_lo)))
        slit_lift = SLIT_LIFT * _slit(a) * (t_h ** 2.2)
        w, d, _, z, _ = section_at(outer_sections, max(.68, min(1.94, y)))
        skirt.oval(((w + .006) * sin(a), y + slit_lift, z + (d + .006) * cos(a)),
                   (.0042, .0042, .0042), gold * 1.24, 6, 3)

    return skirt, festival_calves(look)


def festival_calves(look, *, exposed=False):
    """Extend the original shin down to the ankle when the button boots are off."""
    calves = Part("Bare calves", "skin", "leg")
    ankle = ((.134, .048, 1., .006, .79), (.192, .050, 1., .002, .95),
             (.235, .051, 1., 0., 1.)) if exposed else ()
    for s in (-1, 1):
        calves.loft([(y, w, w * 1.12, s * look.stance * shift, z, v) for y, w, shift, z, v in (
            *ankle, (.290, .055, 1.00, -.006,  .99 if exposed else .88),
            (.340, .059, 1.00, -.010,  .96),
            (.500, .066,  .99, -.018, 1.04),
            (.680, .080,  .97, -.026,  .98),
            (.820, .085,  .94, -.020,  .88),
            (.960, .076,  .88,  .004,  .74),
            (1.060, .082, .85,  .018,  .68),
            (1.240, .098, .80,  .006,  .60),
            (1.520, .112, .75, -.008,  .54),
            (1.760, .098, .64, -.014,  .48),
        )], look.skin, 24, panel="neutral", mirror=s < 0)

    return calves


def river_festival(look):
    """Build Mira's complete Légère (River Festival) figure."""
    return [*festival_hair(look), *festival_set(look)], []


def festival_set(look):
    sleeves, studs = _bolero_sleeves(look)
    sash = _crimson_sash(look)
    skirt, calves = _river_wrap_skirt(look)
    return [
        *bolero(look), sleeves, studs,
        arms(look, rolled=True), sash, skirt, calves,
        *heels(look, BUTTON),
    ]
