"""Mira's Légère (River Festival): high windswept ponytail, cropped bolero with split-V sleeves, fan-draped crimson sash, golden-wave indigo wrap skirt and heeled 3-button oxblood boots."""

from math import asin, atan2, cos, exp, pi, sin, tau

from figure import ARM, arms, bust_light
from footwear import dress_boots
from garment_templates import hair_sheen, open_hem_skirt, section_surface, tapered_lock
import hair
from surface import Part, rgb, section_at


_BOLERO_SECTIONS = (
    (2.035, .212, .158, 0., .002, .88),
    (2.075, .206, .156, 0., .003, 1.02),
    (2.145, .198, .154, 0., .005, 1.04),
    (2.240, .204, .158, 0., .006, 1.06),
    (2.345, .222, .160, 0., .010, 1.08),
    (2.445, .230, .164, 0., .012, 1.10),
    (2.535, .222, .146, 0., .006, 1.08),
    (2.596, .178, .112, 0., .002, 1.00),
    (2.632, .106, .100, 0., .001, .88),
)

# Standing collar: height, half-width, depth, front gap angle and light. Rows run up the outer wall and down the
# inner wall. The inner wall clears the neck by at least .007.
_COLLAR = (
    (2.590, .100, .102, .50, .74),
    (2.645, .078, .090, .47, .96),
    (2.748, .066, .084, .44, 1.14),
    (2.756, .061, .080, .44, .86),
    (2.648, .071, .085, .47, .66),
    (2.590, .092, .098, .50, .58),
)
# Shirt stand inside the collar opening: height, half-width, depth, forward center and V half-width.
# It runs from the collar base, clear of the chest skin bridge, and wraps figure.neckline about .005 out.
# Its V continues the collar's front gap down into the open-collar skin V on the chest.
_STAND = (
    (2.590, .092, .107, .004, .014), (2.615, .080, .094, .005, .016),
    (2.640, .066, .087, .0045, .018), (2.668, .060, .082, .004, .020),
    (2.690, .058, .079, .0035, .022), (2.712, .057, .077, .003, .024),
)
# Ring angle where the stand ends, just past the collar's widest front gap, so its side edge stays hidden.
_STAND_TUCK = .55


def _bolero_front(x, y, lift=0.):
    return section_surface(_BOLERO_SECTIONS, x, y, lift=lift)


def _festival_hair_and_ribbon(look):
    """Build Mira's swept crown, high crown-back ponytail with a long curly tail, and teal silk ribbon, as on the sheet."""
    crown, _, _ = hair.hair(look)
    ponytail = Part("Festival windswept ponytail", "hair", "waves", "lock")
    ribbon = Part("Festival silk ribbon", binding="sprigs")
    brown = look.hair
    teal = rgb("689a94")
    gold = look.gold

    def lock(path, widths, light=1.08, depth=.56, phase=0.):
        tapered_lock(
            ponytail, path, widths, brown * light, depth=depth, sides=8, steps=4,
            brush=hair_sheen(phase=phase, wave_freq=11., wave_offset=2.0, ripple=.4,
                             sheen_amp=.06, sheen_freq=5., sheen_phase=0.),
        )

    # The ponytail is gathered high on the back of the crown, slightly to her left. Below the crown the tail
    # keeps a fixed depth behind her back (z about -.21 to -.25), so it clears the collar and the arm swing.
    kx, ky, kz = .035, 3.015, -.158
    # Hair swept up from the temples, the nape and the top of the head into the tie.
    for ox, oy, oz, mx, my, mz, w_mid, light in (
        (.17, 2.90, -.02, .12, 2.99, -.10, .038, 1.12),
        (-.17, 2.90, -.02, -.10, 3.00, -.11, .038, 1.08),
        (-.06, 2.80, -.14, -.02, 2.92, -.16, .036, .98),
        (.08, 2.80, -.14, .07, 2.92, -.16, .036, 1.02),
        (.00, 3.08, -.02, .02, 3.07, -.10, .040, 1.18),
        (-.09, 3.05, -.04, -.04, 3.05, -.12, .040, 1.12),
    ):
        lock([(ox, oy, oz), (mx, my, mz), (kx, ky, kz)], [.014, w_mid, .022], light, .56)

    # Hair-wrapped tie band seated cleanly around the ponytail gather beneath the silk ribbon.
    wrap_ring = [(kx + .034 * cos(tau * i / 16), ky + .028 * sin(tau * i / 16), kz - .010 + .018 * sin(tau * i / 16))
                 for i in range(17)]
    lock(wrap_ring, [.011] * len(wrap_ring), .92, .65)

    # Ten wavy locks arc well back from the tie, as on the sheet's side view, then fall in loose curls down her
    # upper back to y = 2.24..2.42. They fan out sideways towards the ends and the tips flick out, so the tail
    # reads as full curls and not as a flat strip.
    for dx, dz, bottom, sway, z_wave, w_peak, light, ph in (
        (.000,  .000, 2.30,  .045, .033, .060, 1.14, .2),
        (.035, -.029, 2.26, -.047, .039, .056, 1.06, 1.0),
        (-.045, -.034, 2.34,  .047, .036, .054, 1.00, 1.8),
        (.042, -.019, 2.40,  .043, .030, .048, 1.18, 2.6),
        (.006, -.065, 2.24, -.043, .042, .052, .96, 3.4),
        (-.029, -.058, 2.36,  .047, .036, .046, 1.10, 4.2),
        (.019, -.046, 2.32, -.040, .033, .040, 1.24, 5.0),
        (-.058, -.012, 2.42, -.044, .030, .044, 1.04, 5.8),
        (.060, -.040, 2.38,  .046, .034, .044, .98, .6),
        (-.012, -.022, 2.28,  .038, .040, .050, 1.20, 2.2),
    ):
        # Spread the locks in depth as much as sideways, so the tail is round in profile and not a flat blade.
        dz = dz * 1.4 + .040
        pts = [
            (kx + dx * .3, ky, kz + dz * .3),
            (kx + .008 + dx * .5, ky + .030, -.232 + dz * .6),
            (kx + .014 + dx * .8 + sway * .5, 2.930, -.318 + dz - z_wave * .3),
            (kx + .004 + dx - sway * .9, 2.770, -.322 + dz + z_wave * .6),
            (kx + .018 + dx * 1.2 + sway * 1.2, 2.620, -.300 + dz - z_wave * .9),
            (kx + .010 + dx * 1.4 - sway * 1.1, bottom + .110, -.280 + dz + z_wave * .8),
            (kx + .022 + dx * 1.6 + sway * 1.3, bottom + .035, -.268 + dz - z_wave * .6),
            # The tips flick out and up, away from her back, as the curls do on the sheet.
            (kx + .030 + dx * 2.0 + sway * 1.6, bottom + .010, -.300 + dz - z_wave * .4),
        ]
        w = w_peak * 1.12
        lock(pts, [.016, w * .80, w, w * .96, w * .86, w * .64, w * .34, .002], light, .56, ph)

    # Fine sunlit curl wisps peeling softly off the ponytail waves & rooted cleanly inside her temples (zero floating tips!).
    for dx, dz, bottom, sway, light, ph in (
        (.016, -.022, 2.34, .036, 1.32, 1.3),
        (-.020, -.042, 2.28, -.032, 1.28, 2.7),
        (.028, -.036, 2.42, .030, 1.34, 4.1),
    ):
        lock([
            (kx + dx * .5, ky - .03, kz - .02 + dz * .5),
            (kx + .026 + dx + sway * .5, 2.900, -.322 + dz),
            (kx + .034 + dx + sway, 2.700, -.322 + dz),
            (kx + .018 + dx + sway * .4, bottom + .07, -.290 + dz),
            (kx + .032 + dx + sway * .7, bottom, -.296 + dz),
        ], [.004, .012, .014, .010, .002], light, .48, ph)

    # Rooted temple/cheek wisps anchored deep inside the crown (z = 0.04..0.09) curving close to the jaw—never floating!
    lock([(-.135, 2.94, .085), (-.195, 2.86, .088), (-.214, 2.77, .076), (-.198, 2.69, .064), (-.172, 2.65, .072)],
         [.008, .016, .014, .009, .002], 1.22, .48, 2.3)
    # Her left lock falls past the jaw in a loose wave to the collar, as on the sheet's front view.
    lock([(.135, 2.94, .080), (.188, 2.86, .078), (.206, 2.77, .062), (.188, 2.69, .056), (.178, 2.63, .064),
          (.166, 2.585, .074)],
         [.009, .018, .017, .014, .009, .002], 1.22, .48, 3.5)

    # Sage-teal silk ribbon bow & twin longer fluttering tails tied right at the high ponytail gather.
    rx, ry, rz = kx + .032, ky + .018, kz + .010
    ribbon.oval((rx, ry, rz), (.026, .022, .022), teal * 1.06, 12, 6)
    for dy, dz, spread in ((.028, .014, .088), (-.014, -.016, .078)):
        loop = [
            (rx, ry, rz),
            (rx + .044, ry + dy + .034, rz + dz - .010),
            (rx + spread, ry + dy + .022, rz + dz - .034),
            (rx + .048, ry + dy - .018, rz + dz - .024),
            (rx, ry, rz),
        ]
        ribbon.stroke(loop, [.008, .020, .024, .016, .008], teal * 1.12, depth=.36, sides=8, steps=3)
    tail1 = [
        (rx + .008, ry - .010, rz - .006),
        (rx + .056, ry - .088, rz - .030),
        (rx + .096, ry - .195, rz - .046),
        (rx + .118, ry - .305, rz - .036),
        (rx + .132, ry - .395, rz - .052),
    ]
    tail2 = [
        (rx + .002, ry - .014, rz - .014),
        (rx + .032, ry - .095, rz - .060),
        (rx + .054, ry - .205, rz - .092),
        (rx + .074, ry - .325, rz - .108),
        (rx + .062, ry - .425, rz - .126),
    ]
    ribbon.stroke(tail1, [.010, .018, .022, .018, .005], teal * 1.06, depth=.28, sides=8, steps=3)
    ribbon.stroke(tail2, [.010, .016, .020, .016, .005], teal * .92, depth=.28, sides=8, steps=3)
    ribbon.stroke([(px + .003, py, pz + .004) for px, py, pz in tail1[1:]], .0022, gold, depth=.5, sides=5)
    return crown, ponytail, ribbon


def _bolero_jacket(look):
    """Build the cropped slate-teal bolero with open lower-front V-notch, shirt stand with a short throat V, yoke seams, gold piping and 8 brass buttons."""
    jacket = Part("Festival bolero", "coat", binding="bolero")
    trim = Part("Bolero gold piping", binding="sprigs")
    clasp = Part("Bolero brass buttons", binding="clasp")
    teal = look.coat
    cream = rgb("f2e8d4")
    gold = look.gold

    # Open-front cropped bolero shell (V-opening at upper chest AND inverted-V notch at lower waist).
    # The jacket front stays close to the body, and figure.shape_figure adds the bust as two round forms.
    # Dense rows and columns let those forms read round instead of as one faceted shelf.
    y_lo, y_hi = _BOLERO_SECTIONS[0][0], _BOLERO_SECTIONS[-1][0]
    bolero_rows, bolero_levels = [], []
    dense = []
    for lo, hi in zip(_BOLERO_SECTIONS, _BOLERO_SECTIONS[1:]):
        steps = max(1, round((hi[0] - lo[0]) / .016))
        dense.extend(tuple(p + (q - p) * k / steps for p, q in zip(lo, hi)) for k in range(steps))
    dense.append(_BOLERO_SECTIONS[-1])
    for y, w, d, _, z, light in dense:
        if y > 2.30:
            gap_x = min(w * .75, .008 + .076 * min(1., (y - 2.30) / .28))
        elif y < 2.22:
            gap_x = .044 * max(0., (2.22 - y) / .185)
        else:
            gap_x = .008
        angle = asin(min(.95, gap_x / w))
        row = []
        for j in range(121):
            a = angle + (tau - 2. * angle) * j / 120.
            shade = light * (.96 + .08 * cos(a + .35)) * bust_light(look, w * sin(a), y, cos(a))
            row.append(((w * sin(a), y, z + d * cos(a)), teal * shade))
        bolero_rows.append(row)
        bolero_levels.append((y_hi - y) / (y_hi - y_lo))
    jacket.patch(bolero_rows, "shirt", bolero_levels)

    # Cream linen under-blouse visible inside the lower inverted-V notch and open V-neck (with bare collarbone!).
    # Keep the blouse just wider than the jacket opening at each height, extending all the way to the collar base
    # so no empty gap opens behind the collar leaves from 3/4 angles.
    blouse_lower = []
    for y, hw, lift in (
        (2.025, .082, -.012), (2.095, .076, -.012), (2.175, .064, -.012),
        (2.255, .040, -.012), (2.345, .036, -.012), (2.435, .060, -.012),
        (2.515, .084, -.012), (2.565, .096, -.013), (2.600, .096, -.014),
        (2.632, .088, -.015),
    ):
        blouse_lower.append([
            (_bolero_front(hw * k / 10., y, lift), cream * (.95 + .07 * cos(k * .5)))
            for k in range(-10, 11)
        ])
    jacket.patch(blouse_lower, "canvas")
    # Closed upper-chest/trapezius skin bridge sealing the ring between the bolero collar base and the neck cylinder.
    jacket.loft([
        (2.565, .148, .104, 0., .002, .86),
        (2.612, .104, .094, 0., .002, .94),
        (2.642, .064, .080, 0., .004, .96),
    ], look.skin, 32, panel="neutral")
    # Narrow skin V of the open blouse collar. It meets the V in the shirt stand above it.
    neck_v = []
    for y, hw, lift in ((2.455, .002, -.005), (2.515, .006, -.004), (2.575, .011, -.004), (2.632, .015, -.005)):
        neck_v.append([(_bolero_front(hw * k / 8., y, lift), look.skin * (.95 + .06 * cos(k * .4))) for k in range(-8, 9)])
    jacket.patch(neck_v, "neutral")
    # The shirt collar folds out over the jacket edge as two flat, pointed leaves, as on the sheet.
    for side in (-1, 1):
        leaf = []
        for y, x_in, x_out in ((2.494, .068, .072), (2.515, .060, .084), (2.550, .058, .102),
                               (2.590, .058, .110), (2.628, .050, .098)):
            leaf.append([(_bolero_front(side * (x_in + (x_out - x_in) * k / 4), y, .008 + .003 * k / 4),
                          cream * (1.02 - .05 * k / 4)) for k in range(5)])
        if side < 0:
            leaf = [row[::-1] for row in leaf]
        jacket.patch(leaf, "canvas")
        jacket.patch([row[::-1] for row in leaf], "canvas")

    # Crisp standing bolero collar that hugs the neck, as on the sheet, with gold upper-rim piping.
    collar_rows = []
    for height, width, depth, gap, light in _COLLAR:
        row = []
        for i in range(37):
            a = gap + (tau - 2. * gap) * i / 36.
            front = max(0., cos(a))
            row.append(((width * sin(a), height - .016 * front**3, depth * cos(a) - .002), teal * light))
        collar_rows.append(row)
    jacket.patch(collar_rows, "canvas")
    # Cap both front vertical edges of the standing collar so no slit opens between its outer and inner walls.
    for end, flip in ((0, False), (-1, True)):
        cap = [[collar_rows[o][end], collar_rows[i][end]] for o, i in ((0, 5), (1, 4), (2, 3))]
        jacket.patch([row[::-1] for row in cap] if flip else cap, "canvas")
    trim.stroke([pt for pt, _ in collar_rows[2]], .0028, gold, depth=.6, sides=6, steps=1)
    _shirt_stand(jacket, cream)

    # Gold piping along the open front edges, cropped hem, plus pale tailored shoulder-yoke seams & 8 brass buttons.
    trim.stroke([pt for pt, _ in bolero_rows[0]], .0030, gold, depth=.6, sides=6, steps=1)
    for s in (-1, 1):
        edge = [row[0 if s > 0 else -1][0] for row in bolero_rows]
        trim.stroke(edge, .0028, gold, depth=.6, sides=6, steps=1)
        # Curved twin rows of 4 small brass buttons flanking the bolero opening.
        for bx, by in ((.086, 2.445), (.062, 2.345), (.054, 2.230), (.072, 2.105)):
            clasp.oval(_bolero_front(s * bx, by, .006), (.011, .011, .005), gold, 10, 5)
            clasp.oval(_bolero_front(s * bx - .002, by + .002, .011), (.0038, .0038, .002), gold * 1.32, 8, 4)

    return jacket, trim, clasp


def _shirt_stand(jacket, cream):
    """Fill the bolero collar's front opening with a cream shirt stand, so only a short V of throat shows."""
    for side in (-1, 1):
        rows = []
        for y, w, d, z, half in _STAND:
            v = asin(half / w)
            angles = (side * (v + (_STAND_TUCK - v) * k / 6) for k in range(7))
            rows.append([((w * sin(a), y, z + d * cos(a)), cream * (1.03 - .06 * abs(a))) for a in angles])
        # Both windings: the stand is seen from outside in front and from inside through the V.
        jacket.patch(rows, "canvas")
        jacket.patch([row[::-1] for row in rows], "canvas")


def _forearm(y):
    """Interpolate the bare arm's center, half-width, depth and forward offset at height y."""
    for a, b in zip(ARM, ARM[1:]):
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
        # Inner cream linen 3/4 blouse cuff extending cleanly below the teal hem & peeking through the front-facing V-slit.
        sleeves.loft([(y, w + ease, d + ease, s * x, z, v) for y, ease, v in
                      ((1.928, .000, .84), (1.946, .003, 1.12), (1.995, .004, 1.14), (2.055, .002, 1.06), (2.145, .001, .92))
                      for x, w, d, z in (_forearm(y),)],
                     cream, 26, panel="canvas", mirror=s < 0)

        # Upper slate-teal 3/4 sleeve smoothly meeting the lower split-V cuff at y = 2.185 (no elbow stair-step!).
        # The sleeve follows the arm's own rows over the shoulder point, so the shoulder rounds into the
        # sleeve as on the sheet. The ease narrows from .008 at the deltoid to .004 at the top.
        shell = [(y, w + e, d + e, s * x, z, v) for y, x, w, d, z, v in ARM[8:]
                 for e in (.008 - .004 * min(1., max(0., (y - 2.473) / .123)),)]
        # Even light down the sleeve; meet the split-V cuff flush at y = 2.215 with no elbow overhang step.
        upper_shell = [(y, w, d, x, z, max(v, .98)) for y, w, d, x, z, v in shell if y >= 2.2]
        sleeves.loft(upper_shell, teal, 30, panel="sleeve", mirror=s < 0)

        # Lower split-V cuff: inverted-V opening centered on the front-outer face (a = s * 0.45) so the cream
        # linen cuff triangle + gold piping + apex brass button read clearly from front and 3/4 views!
        cuff_rows, inner_rows = [], []
        slit_angle = s * .45
        # Follow the forearm line from figure.ARM so the cuff wraps the arm instead of hanging off its outer side.
        for idx, (y, ease, light) in enumerate(((1.976, .007, 1.06), (2.036, .0065, 1.08),
                                                 (2.112, .0075, 1.04), (2.225, .0075, 1.00))):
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
                row.append(((px, y, pz), teal * light))
                ix = s * cx + (w + flare - .0035) * sin(a)
                iz = z + (d + flare * .9 - .0035) * cos(a)
                inner.append(((ix, y, iz), teal * (light * .76)))
            cuff_rows.append(row)
            inner_rows.append(inner[::-1])
        sleeves.patch(cuff_rows, "canvas")
        sleeves.patch(inner_rows, "canvas")

        # Gold piping tracing both edges of the front-facing inverted-V slit + lower hem + brass apex button!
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
        for a, b in zip(hem, hem[1:]):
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
    open_hem_skirt(
        skirt, skirt_sections,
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
            y = base_y + amp_y * sin(a + phase) + .026 * cos(3. * a - phase)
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

    # Bare warm calves/shins tapering inward toward the knees/thighs (matching seed_faire.py's leg clearance).
    calves = Part("Bare calves", "skin", "leg")
    for s in (-1, 1):
        calves.loft([(y, w, w * 1.12, s * look.stance * shift, z, v) for y, w, shift, z, v in (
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

    return skirt, calves


def festival_ankle(pair, trim, x, s, look, dark):
    """Sleek fitted oxblood dress boot shaft with 3 vertical gold brass buttons on the outer ankle."""
    pair.loft([(y, w, w + .011, x, 0, v) for y, w, v in [
        (.214, .066, .84), (.248, .069, 1.04), (.292, .071, 1.08),
        (.342, .073, 1.12), (.386, .075, 1.14), (.398, .070, .84),
    ]], dark, 26, panel="neutral")
    # Crisp stitched boot-top collar rim + 3 vertical gold brass buttons on the outer shaft.
    pair.stroke([(x + .075 * sin(tau * i / 24), .392, .086 * cos(tau * i / 24)) for i in range(25)],
                .0024, dark * .65, depth=.6, sides=5, steps=1)
    for by in (.268, .316, .364):
        bx = x + s * .073
        trim.oval((bx, by, .020), (.0052, .0092, .0092), look.gold, 10, 5)
        trim.oval((bx + s * .003, by + .002, .022), (.0022, .0035, .0035), look.gold * 1.35, 7, 4)


def river_festival(look):
    """Build Mira's complete Légère (River Festival) figure."""
    crown, ponytail, ribbon = _festival_hair_and_ribbon(look)
    bolero, piping, buttons = _bolero_jacket(look)
    sleeves, studs = _bolero_sleeves(look)
    sash = _crimson_sash(look)
    skirt, calves = _river_wrap_skirt(look)
    return [
        crown, ponytail, ribbon, bolero, piping, buttons, sleeves, studs,
        arms(look, rolled=True), sash, skirt, calves,
        *dress_boots(look, festival_ankle, "6e2a34"),
    ], []
