"""Jun's trail scout look: tousled hair, bandana, wrap tunic, gear and trail boots."""

from math import cos, exp, pi, sin, sqrt, tau

import numpy as np

from detail import ramp, stroke
from figure import arms
from footwear import boots
from portrait import LIDS, SHEET_MIDLINE
from surface import Part, mix, rgb, section_at
from trail import trousers


# Tunic sections run from the angled lower hem to the base of the stand collar.
TUNIC = [
    (1.785, .288, .204, 0, .000,  .80),
    (1.840, .284, .201, 0, .000, 1.02),
    (1.920, .264, .189, 0, .000, 1.00),
    (1.995, .232, .166, 0, .000,  .94),
    (2.075, .198, .148, 0, .001,  .91),
    (2.155, .184, .144, 0, .003, 1.00),
    (2.245, .192, .152, 0, .006, 1.04),
    (2.355, .218, .174, 0, .016, 1.05),
    (2.455, .230, .176, 0, .020, 1.08),
    (2.542, .248, .148, 0, .009, 1.10),
    (2.604, .200, .114, 0, .002, 1.00),
    (2.652, .076, .084, 0, .002,  .94),
]


def front(x, y, lift=0.):
    """Project (x, y) onto the front surface of Jun's tunic with optional outward lift."""
    w, d, _, z, _ = section_at(TUNIC, y)
    return x, y, z + d * sqrt(max(0., 1. - (x / w) ** 2)) + lift


def back(x, y, lift=0.):
    """Project (x, y) onto the back surface of Jun's tunic with optional outward lift."""
    w, d, _, z, _ = section_at(TUNIC, y)
    return x, y, z - d * sqrt(max(0., 1. - (x / w) ** 2)) - lift


def expression(x, y):
    """Paint Jun's bold charcoal brows, warm tan cheeks and confident smile."""
    dx = x - SHEET_MIDLINE
    span = np.abs(dx)
    outer = (span - 18.0) / 10.
    brow = 71.2 - 1.15 * outer + 1.10 * outer**2 + .22 * np.sign(dx)
    weight = ramp(5.8, 11.4, span) * ramp(32.5, 24.5, span)
    brows = stroke(y - brow, 1.38) * weight * .92
    ink = .38 * stroke(y - 77.6 + .45 * outer - 1.35 * outer**2, .62) * weight
    ink += .48 * stroke(span - 2.1, .84) * stroke(y - 103.2 + .22 * span, .90)
    warmth = stroke(span - 19.5, 7.2) * stroke(y - 96.8, 4.4)
    smile = 114.0 - .022 * dx**2
    mouth = stroke(y - smile, .78) * ramp(12.8, 9.6, span) * (1. - .38 * stroke(dx, 5.6))
    lip_shade = stroke(y - smile - 1.35, 1.45) * stroke(dx, 7.4)
    wash = (1. - brows[..., None] * [.78, .82, .84]
            - ink[..., None] * [.88, .86, .82]
            - warmth[..., None] * [.03, .18, .22]
            - lip_shade[..., None] * [.14, .28, .28]
            - mouth[..., None] * [.58, .72, .70])
    wash += stroke(dx, 3.4)[..., None] * stroke(y - 115.6, .66)[..., None] * [.18, .18, .16]
    return np.maximum(0., wash) * [188, 123, 86]


def irises(x, y):
    """Paint Jun's warm hazel-normalized irises with dark limbal ring and crisp glints."""
    dx = x - SHEET_MIDLINE
    cx = np.where(dx < 0, LIDS[-1][2][0], LIDS[1][2][0])
    radius = np.hypot(x - cx, y - 83.8)
    ring = ramp(5.10, 4.30, radius)
    gleam = ramp(83.0, 87.2, y) * ramp(4.50, 3.55, radius)
    limbal = ramp(3.70, 4.50, radius)
    iris = [44, 32, 24] + gleam[..., None] * [140, 96, 46]
    iris = iris * (1. - limbal[..., None]) + limbal[..., None] * [36, 28, 24]
    iris *= 1. - .76 * ramp(2.60, 1.95, radius)[..., None]
    paint = (1. - ring[..., None]) * [255, 250, 244] + ring[..., None] * iris
    glint = np.minimum(1., ramp(1.38, .82, np.hypot(x - cx + 1.70, y - 82.8))
                       + ramp(.88, .40, np.hypot(x - cx - 1.80, y - 85.8)))
    return paint + (255. - paint) * glint[..., None]


def _headgear(look):
    """Build Jun's tousled dark curls and sage-teal bandana with back knot and tails."""
    hair = Part("Scout hair", "hair", panel="lock")
    bandana = Part("Scout bandana", panel="canvas")
    dark, sage = look.hair, look.skirt

    def sheen(t, a, pigment):
        glow = exp(-((t - .40 - .05 * sin(3. * a)) / .16) ** 2)
        return pigment * (1. + .06 * cos(4. * a + t * 8.) + glow * (.18 + .07 * cos(5. * a)))

    def tuft(points, widths, value=1., *, depth=.64, sides=8, steps=3):
        hair.stroke(points, widths, dark * value, depth=depth, sides=sides, steps=steps, brush=sheen)

    def scalp(p, color, a, i):
        front_f = max(0., cos(a))
        if i < 5:
            p.y += front_f**2 * (.26, .19, .12, .05, .01)[i]
            p.z -= front_f * (.046, .036, .026, .016, .008)[i]
        return p, color * (1. + .05 * sin(8. * a + 4.5 * (3.08 - p.y)) - .14 * front_f)

    hair.loft([
        (2.58, .124, .106, 0, -.096, .76), (2.65, .184, .156, 0, -.074, .86),
        (2.74, .226, .192, 0, -.044, .94), (2.83, .248, .218, 0, -.018, 1.00),
        (2.92, .258, .234, 0, -.012, 1.04), (3.01, .236, .222, 0, -.016, 1.06),
        (3.08, .178, .174, 0, -.020, 1.02), (3.13, .086, .092, 0, -.022, .94),
    ], dark, 36, scalp)

    # Sage-teal headband angling gently down from the forehead to the knot at the nape.
    def band_sculpt(p, color, a, i):
        front_f = cos(a)
        p.y += .066 * front_f - .014 * (1. - front_f * front_f)
        fold = sin(3. * i + 2. * a)
        return p, color * (.96 + .06 * fold)

    bandana.loft([
        (2.752, .249, .232, 0, -.010, .82), (2.768, .259, .241, 0, -.009, 1.04),
        (2.796, .263, .244, 0, -.009, 1.08), (2.824, .261, .242, 0, -.010, 1.00),
        (2.838, .251, .233, 0, -.010, .84),
    ], sage, 40, band_sculpt)
    for dy in (-.018, .016):
        crease = [(.261 * sin(tau * i / 36), 2.796 + dy + .066 * cos(tau * i / 36)
                   - .014 * sin(tau * i / 36) ** 2, -.009 + .243 * cos(tau * i / 36))
                  for i in range(37)]
        bandana.stroke(crease, .0030, sage * .64, depth=.6, sides=5, steps=1)

    # Tied knot at the back of the head and two hanging pointed bandana tails.
    bandana.oval((0., 2.734, -.252), (.038, .032, .028), sage * .96, sides=14, steps=6)
    bandana.stroke([(-.024, 2.748, -.268), (.002, 2.734, -.280), (.024, 2.720, -.268)],
                   .0045, sage * .62, sides=5)
    tails = [
        ([(-.010, 2.724, -.258), (-.034, 2.668, -.304), (-.056, 2.596, -.336),
          (-.068, 2.524, -.332), (-.062, 2.476, -.312)],
         [.014, .032, .038, .026, .004], 1.04),
        ([(.012, 2.722, -.256), (.030, 2.662, -.278), (.042, 2.588, -.286),
          (.038, 2.512, -.278), (.024, 2.456, -.264)],
         [.014, .030, .036, .024, .004], .96),
    ]
    for path, widths, light in tails:
        bandana.stroke(path, widths, sage * light, depth=.24, sides=8, steps=3)

    # Messy swept bangs emerging over the bandana while leaving sage glimpses across the brow.
    bangs = [
        ([(.012, 2.97, .195), (-.024, 2.925, .248), (-.052, 2.868, .258),
          (-.076, 2.816, .246)], [.014, .034, .028, .005], 1.12),
        ([(.028, 2.975, .192), (.014, 2.920, .246), (.004, 2.858, .254),
          (-.014, 2.804, .244)], [.012, .026, .020, .004], 1.18),
        ([(-.048, 2.965, .190), (-.102, 2.918, .236), (-.152, 2.864, .228),
          (-.188, 2.814, .202)], [.014, .034, .030, .006], 1.08),
        ([(.044, 2.968, .190), (.098, 2.922, .236), (.148, 2.866, .226),
          (.186, 2.816, .198)], [.014, .034, .030, .006], 1.10),
        ([(.074, 2.950, .178), (.138, 2.902, .212), (.196, 2.846, .190),
          (.228, 2.796, .156)], [.014, .032, .028, .005], 1.04),
        ([(-.078, 2.952, .178), (-.142, 2.900, .212), (-.198, 2.844, .188),
          (-.232, 2.794, .152)], [.014, .032, .028, .005], 1.06),
    ]
    for path, widths, light in bangs:
        tuft(path, widths, light, depth=.54)

    # Energetic tousled crown spikes and wavy cowlicks above the bandana.
    crown_tufts = [
        ([(-.020, 3.04, .06), (-.045, 3.13, .09), (-.088, 3.185, .07), (-.132, 3.172, .03)],
         [.018, .042, .032, .005], 1.16),
        ([(.018, 3.05, .04), (.052, 3.14, .06), (.104, 3.188, .03), (.150, 3.168, -.01)],
         [.018, .042, .032, .005], 1.14),
        ([(.000, 3.07, -.02), (.012, 3.165, -.01), (.038, 3.215, -.05), (.068, 3.195, -.09)],
         [.016, .038, .028, .005], 1.20),
        ([(-.068, 3.01, .02), (-.152, 3.09, .01), (-.226, 3.112, -.02), (-.264, 3.076, -.05)],
         [.018, .040, .032, .005], 1.10),
        ([(.066, 3.01, .01), (.154, 3.09, -.01), (.228, 3.106, -.04), (.268, 3.068, -.07)],
         [.018, .040, .032, .005], 1.12),
        ([(-.040, 3.02, -.11), (-.094, 3.10, -.16), (-.146, 3.118, -.21), (-.176, 3.078, -.23)],
         [.018, .040, .030, .005], 1.06),
        ([(.044, 3.02, -.11), (.098, 3.095, -.16), (.152, 3.112, -.21), (.182, 3.072, -.23)],
         [.018, .040, .030, .005], 1.08),
    ]
    for path, widths, light in crown_tufts:
        tuft(path, widths, light, depth=.68)

    # Playful side flicks framing the temples/ears and layered back locks.
    for s in (-1, 1):
        tuft([(s * .182, 2.94, .112), (s * .264, 2.912, .078), (s * .314, 2.898, .034),
              (s * .328, 2.920, -.012)], [.014, .034, .026, .005], 1.14, depth=.62)
        tuft([(s * .216, 2.86, .074), (s * .284, 2.828, .038), (s * .322, 2.804, -.010),
              (s * .316, 2.832, -.052)], [.014, .032, .024, .005], 1.10, depth=.62)
        tuft([(s * .210, 2.81, .026), (s * .266, 2.752, -.022), (s * .284, 2.708, -.078),
              (s * .266, 2.684, -.118)], [.012, .028, .022, .005], 1.06, depth=.58)
        tuft([(s * .168, 2.95, -.068), (s * .246, 2.910, -.126), (s * .282, 2.852, -.178),
              (s * .276, 2.812, -.216)], [.016, .036, .028, .006], 1.04, depth=.64)

    for j in range(-2, 3):
        x0 = .072 * j
        tuft([(x0, 2.94, -.196), (x0 * 1.18, 2.86, -.244), (x0 * 1.10, 2.79, -.254),
              (x0 * .92, 2.74, -.246)], [.016, .038, .032, .010], 1.06 + .05 * cos(j * 1.6), depth=.60)
        tuft([(x0 * .85, 2.72, -.236), (x0 * .96, 2.65, -.228), (x0 * .82, 2.585, -.198),
              (x0 * .62, 2.548, -.162)], [.014, .030, .024, .006], .98 + .05 * sin(j * 1.5), depth=.56)

    for part in (hair, bandana):
        part.fit_head(look.head_scale)
    return hair, bandana


def _tunic(look):
    """Build Jun's slate-blue asymmetric wrap tunic, undershirt, sage piping and brass buttons."""
    tunic = Part("Scout tunic", "coat", binding="tunic")
    undershirt = Part("Undershirt collar", panel="canvas")
    trim = Part("Tunic piping and emblem", binding="sprigs")
    clasp = Part("Tunic buttons and compass", binding="clasp")
    slate, sage, gold = look.coat, look.skirt, look.gold
    charcoal = rgb("40454d")
    emblem_ink = mix(sage, rgb("f0ece0"), .48)

    def tunic_sculpt(p, color, a, i):
        front_f = cos(a)
        side_x = sin(a)
        # Asymmetric angled hem: front slopes down to a crisp point on the left (+X),
        # back dips to a subtle center V-point.
        if i <= 2:
            weight = 1. - i * .42
            if front_f > 0.:
                p.y -= (.052 * max(0., side_x) - .022 * max(0., -side_x)) * front_f * weight
            else:
                p.y -= .046 * (-front_f) ** 1.4 * weight
        # Darker shoulder yoke tint across the upper shoulders and upper back.
        if i >= 9:
            yoke = min(1., (p.y - 2.52) / .08)
            color = color * (1. - .12 * yoke)
        return p, color

    tunic.loft(TUNIC, slate, 64, tunic_sculpt, "shirt")

    # Stand-up trail collar open at the front throat so the dark charcoal undershirt shows.
    collar_rows = []
    for y, w, d, zc, light in [
        (2.596, .118, .114, .003, .82), (2.634, .106, .106, .004, 1.00),
        (2.676, .104, .104, .004, 1.08), (2.712, .106, .105, .004, 1.04),
        (2.718, .099, .098, .004, .84), (2.642, .096, .096, .004, .74),
    ]:
        row = []
        gap = .44
        for j in range(37):
            a = gap + (tau - 2. * gap) * j / 36
            row.append(((w * sin(a), y, zc + d * cos(a)), slate * light))
        collar_rows.append(row)
    tunic.patch(collar_rows)

    # Dark charcoal undershirt band visible inside the open stand collar.
    undershirt.loft([
        (2.548, .092, .096, 0, .006, .78), (2.596, .086, .094, 0, .006, .96),
        (2.644, .080, .090, 0, .005, 1.02), (2.678, .076, .087, 0, .005, .94),
    ], charcoal, 32)

    # Asymmetric double-breasted wrap overlap panel hugging the front of the tunic.
    overlap_spec = [
        (2.615, -.044, .048), (2.545, -.078, .122), (2.465, -.108, .162),
        (2.385, -.104, .168), (2.285, -.072, .156), (2.175, -.036, .148),
        (2.065, -.004, .154), (1.960,  .014, .182), (1.855,  .028, .212),
        (1.762,  .042, .220),
    ]
    flap_rows = []
    for y, x0, x1 in overlap_spec:
        row = []
        for k in range(11):
            u = k / 10.
            x = x0 + (x1 - x0) * u
            lift = .010 + .003 * sin(u * pi)
            row.append((front(x, y, lift), slate * (1.06 + .06 * (1. - u))))
        flap_rows.append(row)
    tunic.patch(flap_rows)

    # Sage-teal piping along collar rim, front opening, diagonal wrap seam, under-flap and hem.
    trim.stroke([pt for pt, _ in collar_rows[3]], .0048, sage * 1.06, depth=.8, sides=6, steps=1)
    for end in (0, -1):
        trim.stroke([collar_rows[r][end][0] for r in range(4)], .0044, sage * 1.02, depth=.8, sides=6, steps=1)
    wrap_edge = [front(x0, y, .013) for y, x0, _ in overlap_spec]
    trim.stroke(wrap_edge, .0054, sage * 1.06, depth=.75, sides=6, steps=2)
    # Subtle lower under-flap piping peeking on the right front below the belt.
    under_edge = [front(x, y, .008) for x, y in [(-.024, 1.98), (-.052, 1.90), (-.082, 1.815)]]
    trim.stroke(under_edge, .0044, sage * .96, depth=.7, sides=6, steps=2)

    # Full perimeter bottom hem piping following the asymmetric hem curve.
    hem_pts = []
    w0, d0, _, z0, _ = TUNIC[0][1:]
    for j in range(49):
        a = tau * j / 48
        front_f, side_x = cos(a), sin(a)
        y = TUNIC[0][0]
        if front_f > 0.:
            y -= (.052 * max(0., side_x) - .022 * max(0., -side_x)) * front_f
        else:
            y -= .046 * (-front_f) ** 1.4
        hem_pts.append(((w0 + .004) * side_x, y, z0 + (d0 + .004) * front_f))
    trim.stroke(hem_pts, .0056, sage * 1.02, depth=.75, sides=6, steps=1)

    # Back yoke and princess seam accents on the tunic.
    tunic.stroke([back(x, 2.47 - .04 * (x / .20) ** 2, .004) for x in (-.19, -.10, 0., .10, .19)],
                 .0032, slate * .64, depth=.6, sides=5)
    for s in (-1, 1):
        tunic.stroke([back(s * x, y, .004) for x, y in
                      ((.135, 2.46), (.104, 2.30), (.092, 2.12), (.114, 1.94), (.132, 1.79))],
                     .0030, slate * .66, depth=.6, sides=5)

    # Embroidered mountain peak emblem on the left chest (+X).
    peaks = [
        (.074, 2.438), (.094, 2.466), (.108, 2.448),
        (.126, 2.478), (.144, 2.446), (.154, 2.458), (.166, 2.438),
    ]
    trim.stroke([front(px, py, .015) for px, py in peaks], .0034, emblem_ink, depth=.65, sides=6, steps=1)

    # Brass buttons along the asymmetric front wrap edge.
    for bx, by in ((-.088, 2.425), (-.062, 2.308)):
        clasp.oval(front(bx, by, .016), (.014, .014, .006), gold, 12, 6)
        clasp.oval(front(bx - .002, by + .002, .021), (.005, .005, .002), gold * 1.32, 8, 4)

    return tunic, undershirt, trim, clasp


def _sleeves(look):
    """Build Jun's pushed-up slate-blue sleeves with sage-teal ribbed knit cuffs."""
    cloth = Part("Scout sleeves", "coat", binding="sleeves")
    cuffs = Part("Ribbed cuffs", binding="sleeves", panel="gaiter")
    slate, sage = look.coat, look.skirt

    for s in (-1, 1):
        def sleeve_folds(p, color, a, i):
            outer = s * sin(a)
            roll = sin(5. * a + i * .78) + .55 * cos(3. * a - i * .9)
            gather = .006 * roll if i < 6 else .0018 * roll
            cap = min(1., max(0., (i - 7.) / 4.))
            p.y += gather + .018 * outer * max(0., 1. - i / 7.) - .009 * cap * outer
            p.x += gather * sin(a)
            shade = 1. + .08 * roll * (1. - .55 * cap)
            if i >= 9:
                shade *= .90
            return p, color * shade

        shell = [
            (2.020, .062, .068, .354 * s, -.011,  .74),
            (2.052, .082, .084, .344 * s, -.013,  .96),
            (2.094, .092, .092, .331 * s, -.016, 1.10),
            (2.142, .084, .088, .317 * s, -.016, 1.02),
            (2.186, .074, .082, .300 * s, -.015,  .94),
            (2.238, .071, .080, .284 * s, -.011, 1.00),
            (2.332, .078, .086, .262 * s, -.005, 1.06),
            (2.424, .082, .094, .244 * s,  .002, 1.02),
            (2.492, .083, .095, .230 * s,  .003, 1.04),
            (2.536, .076, .088, .218 * s,  .003, 1.06),
            (2.570, .064, .080, .202 * s,  .003, 1.06),
            (2.592, .050, .068, .182 * s,  .002, 1.04),
            (2.606, .022, .032, .148 * s,  .002,  .98),
        ]
        cloth.loft(shell, slate, 36, sleeve_folds, "sleeve", mirror=s < 0)

        def ribbed(p, color, a, i):
            rib = cos(18. * a)
            p.y += .020 * s * sin(a)
            p.x += .0020 * rib * sin(a)
            p.z += .0020 * rib * cos(a)
            return p, color * (1. + .08 * rib)

        cuffs.loft([
            (1.946, .060, .064, .382 * s, -.006,  .74),
            (1.958, .065, .069, .378 * s, -.007, 1.08),
            (2.018, .068, .074, .356 * s, -.010, 1.02),
            (2.036, .067, .073, .350 * s, -.011,  .80),
        ], sage, 36, ribbed, "gaiter")

    return cloth, cuffs


def _gear(look, clasp):
    """Build Jun's waist belt, diagonal shoulder strap, right-hip pouch and left-hip compass."""
    pouch = Part("Trail belt and pouch", binding="pouch", panel="leather")
    hide, dark_hide, gold = rgb("7d5237"), rgb("523422"), look.gold
    dial_teal = rgb("2c5464")

    # Waist leather belt hugging the tunic above the hips.
    belt_rows = []
    for y, lift, light in ((1.976, .009, .72), (1.984, .012, 1.06),
                           (2.044, .012, 1.08), (2.052, .009, .76)):
        w, d, _, zc, _ = section_at(TUNIC, y)
        belt_rows.append((y, w + lift, d + lift, 0., zc, light))
    pouch.loft(belt_rows, hide, 40, panel="strap")

    # Rectangular brass belt buckle, prong and leather keeper loop at front center.
    bx, by, bz = front(0., 2.014, .018)
    clasp.stroke([
        (bx - .038, by + .032, bz), (bx + .038, by + .032, bz),
        (bx + .038, by - .032, bz + .004), (bx - .038, by - .032, bz + .004),
        (bx - .038, by + .032, bz),
    ], .0062, gold, depth=.85, sides=6, steps=1)
    clasp.stroke([(bx - .036, by, bz + .005), (bx + .012, by, bz + .006)], .0048, gold * 1.08, sides=6)
    pouch.stroke([front(.060, 1.974, .015), front(.060, 2.054, .015)], .012, dark_hide * 1.18, depth=.55)

    # Diagonal leather shoulder strap over right shoulder (-X), hugging both chest and back cleanly.
    front_strap = [
        (-.146, 2.600, -.084), (-.146, 2.636, .004), (-.146, 2.604, .084),
        *[front(x, y, .015) for x, y in (
            (-.132, 2.548), (-.106, 2.468), (-.076, 2.382),
            (-.044, 2.288), (-.014, 2.192), (.014, 2.096), (.034, 2.022),
        )],
    ]
    pouch.stroke(front_strap, .025, dark_hide, depth=.34, sides=8, steps=3)
    pouch.stroke([(x, y, z + .004) for x, y, z in front_strap], .019, hide, depth=.30, sides=8, steps=3, panel="strap")

    back_strap = [
        (-.146, 2.600, -.084),
        *[back(x, y, .015) for x, y in (
            (-.136, 2.540), (-.106, 2.456), (-.068, 2.362),
            (-.028, 2.264), (.010, 2.164), (.042, 2.072), (.058, 2.018),
        )],
    ]
    pouch.stroke(back_strap, .025, dark_hide, depth=.34, sides=8, steps=3)
    pouch.stroke([(x, y, z - .004) for x, y, z in back_strap], .019, hide, depth=.30, sides=8, steps=3, panel="strap")

    # Brass adjuster buckles on the upper front strap and lower back strap.
    fx, fy, fz = front(-.124, 2.524, .024)
    clasp.stroke([
        (fx - .024, fy + .008, fz), (fx + .022, fy + .024, fz + .003),
        (fx + .034, fy - .014, fz + .006), (fx - .012, fy - .030, fz + .004),
        (fx - .024, fy + .008, fz),
    ], .0046, gold, sides=6, steps=1)
    rx, ry, rz = back(.012, 2.162, .024)
    clasp.stroke([
        (rx - .022, ry + .020, rz), (rx + .024, ry + .006, rz),
        (rx + .012, ry - .030, rz - .002), (rx - .034, ry - .016, rz - .002),
        (rx - .022, ry + .020, rz),
    ], .0046, gold, sides=6, steps=1)

    # Right-hip (-X) brown leather flap pouch hanging cleanly from the belt.
    px, pz = -.266, .034
    pouch_body = [
        (1.792, .048, .072, px, pz,  .68), (1.810, .062, .088, px, pz, 1.02),
        (1.918, .062, .090, px, pz, 1.00), (1.968, .056, .084, px, pz,  .84),
    ]

    def boxy(p, color, a, i):
        dx, dz = p.x - px, p.z - pz
        sq = 1. - .09 * cos(4. * a)
        p.x = px + dx * sq
        p.z = pz + dz * sq
        return p, color

    pouch.loft(pouch_body, hide, 24, boxy, panel="leather")
    pouch.loft([
        (1.882, .060, .092, px - .003, pz + .004,  .66),
        (1.898, .068, .096, px - .004, pz + .004, 1.12),
        (1.958, .066, .093, px - .002, pz + .002, 1.06),
        (1.982, .054, .084, px,        pz,         .84),
    ], hide * 1.06, 24, boxy, panel="leather")
    # Suspension loops connecting the pouch top to the waist belt.
    for dz in (-.044, .044):
        pouch.stroke([(px + .018, 1.970, pz + dz), (px + .034, 2.022, pz + dz)],
                     .012, dark_hide, depth=.45, sides=6)
    # Flap strap and brass clasp stud on the outer face of the pouch.
    pouch.stroke([(px - .066, 1.966, pz), (px - .072, 1.896, pz + .004), (px - .064, 1.838, pz + .004)],
                 .010, dark_hide, depth=.42, sides=6, panel="strap")
    clasp.oval((px - .071, 1.886, pz + .004), (.005, .011, .011), gold, 8, 4)

    # Round brass compass hanging from the belt on the left hip (+X).
    cx, cy, cz = front(.168, 1.878, .024)
    pouch.stroke([front(.168, 2.020, .014), front(.168, 1.946, .022)], .010, dark_hide, depth=.45, sides=6)
    ring = [(cx + .012 * sin(tau * i / 16), cy + .046 + .012 * cos(tau * i / 16), cz) for i in range(17)]
    clasp.stroke(ring, .0032, gold, sides=6, steps=1)
    clasp.oval((cx, cy, cz), (.040, .040, .013), gold, 18, 8)
    bezel = [(cx + .038 * sin(tau * i / 24), cy + .038 * cos(tau * i / 24), cz + .008) for i in range(25)]
    clasp.stroke(bezel, .0044, gold * 1.12, sides=6, steps=1)
    clasp.oval((cx, cy, cz + .006), (.031, .031, .007), dial_teal, 16, 6)
    # 4-point compass rose star on the dial face.
    clasp.stroke([(cx, cy - .022, cz + .014), (cx, cy, cz + .015), (cx, cy + .022, cz + .014)],
                 [.0015, .0042, .0015], gold * 1.24, sides=5)
    clasp.stroke([(cx - .022, cy, cz + .014), (cx, cy, cz + .015), (cx + .022, cy, cz + .014)],
                 [.0015, .0036, .0015], gold * 1.18, sides=5)
    clasp.oval((cx, cy, cz + .015), (.005, .005, .003), gold * 1.32, 8, 4)

    return pouch


def _trail_cuff(pair, trim, x, s, look, dark):
    """Build Jun's laced hiking-boot shaft, padded collar and tucked olive trouser cuff."""
    leather, lace = look.boots, rgb("d6ba8a")
    pair.loft([(h, w, d, x, 0., v) for h, w, d, v in (
        (.210, .076, .094,  .84), (.265, .080, .096, 1.02),
        (.340, .082, .098, 1.06), (.430, .086, .102, 1.04),
        (.495, .090, .106,  .96), (.528, .094, .110, 1.10),
        (.548, .088, .105,  .82),
    )], leather, 28, panel="leather", mirror=s < 0)

    # Padded ankle collar rim and rear pull-tab.
    pair.loft([(h, w, d, x, 0., v) for h, w, d, v in (
        (.496, .091, .107, .78), (.518, .097, .113, 1.06), (.544, .091, .107, .82),
    )], dark * 1.08, 24, panel="leather")
    pair.stroke([(x, .470, -.108), (x, .552, -.112), (x, .568, -.096), (x, .534, -.086)],
                [.012, .013, .012, .008], dark, depth=.38, panel="strap")

    # Brass speed-hooks and criss-cross tan laces up the boot shaft.
    for i in range(6):
        y = .248 + .042 * i
        for sign in (-1, 1):
            guide = []
            for t in (0., .5, 1.):
                h = y + .042 * t
                dx = sign * .036 * (1. - 2. * t)
                guide.append((x + dx, h, .102 + .040 * (h - .24) - .007 * abs(1. - 2. * t)))
            trim.stroke(guide, .0038, lace, sides=6, steps=2)
            trim.oval(guide[0], (.0062, .0062, .0042), look.gold, 8, 4)

    # Ribbed olive trouser cuff bridging cleanly from the boot collar into the trouser hem.
    def cuff_rib(p, color, a, i):
        rib = cos(16. * a)
        p.x += .0018 * rib * sin(a)
        p.z += .0018 * rib * cos(a)
        return p, color * (1. + .07 * rib)

    pair.loft([(h, w, d, x, 0., v) for h, w, d, v in (
        (.525, .078, .088, .76), (.565, .081, .091, 1.00),
        (.625, .083, .093, 1.02), (.668, .080, .090, .86),
    )], look.trousers * .88, 28, cuff_rib, panel="gaiter", mirror=s < 0)


def scout(look):
    """Build Jun's complete trail scout outfit."""
    tunic, undershirt, trim, clasp = _tunic(look)
    pouch = _gear(look, clasp)
    pants, _, studs = trousers(look, knee_pads=False, cargo_pockets=True)
    return [
        *_headgear(look),
        tunic, undershirt, trim, clasp,
        *_sleeves(look),
        arms(look, rolled=True),
        pouch,
        pants, studs,
        *boots(look, _trail_cuff, "5a524a"),
    ], []
