"""Kit's painted features, layered auburn spiral curls, plum field cap and bronze spectacles."""

from math import cos, pi, sin, tau

import numpy as np
from detail import ramp, stroke
from kit_curls import crown as curl_crown
from kit_curls import curls
from portrait import EYE_HEIGHT, LIDS, SHEET_MIDLINE, plane
from surface import Part, rgb

# Asymmetric freckle coordinates (dx from midline, sheet y, radius, weight) across nose and cheeks.
FRECKLES = (
    (-14.2, 94.8, 1.02, .62), (-11.0, 96.4, .94, .56), (-16.8, 97.2, .98, .54),
    (-8.4, 94.2, .88, .50), (-13.1, 98.9, .90, .48), (-5.2, 95.6, .86, .46),
    (-2.1, 95.0, .82, .44), (1.8, 95.7, .86, .46), (5.5, 94.6, .88, .50),
    (9.1, 96.1, .96, .56), (12.4, 94.5, 1.02, .60), (15.4, 96.8, .98, .58),
    (11.3, 98.6, .90, .48), (17.2, 95.3, .88, .46),
)

CAP_PIVOT_Y, CAP_PIVOT_Z, CAP_TILT = 2.832, -.018, .18
CAP_COS, CAP_SIN = cos(CAP_TILT), sin(CAP_TILT)


def expression(x, y):
    """Paint Kit's arched auburn brows, freckles, warm blush and fuller upturned lips."""
    dx = x - SHEET_MIDLINE
    span = np.abs(dx)
    outer = (span - 18.0) / 10
    # Gracefully arched auburn brows with defined inner head and tapered outer tail.
    # The inner head rises gently instead of hooking down toward the nose, which read as a frown.
    brow = 69.1 - .92 * outer + np.where(outer > 0, 2.45, .68) * outer**2 + .24 * np.sign(dx)
    weight = ramp(9.6, 14.4, span) * ramp(31.8, 23.8, span)
    brow_w = .83 + .36 * ramp(9.0, 15.5, span) * ramp(27.0, 19.5, span)
    brows = stroke(y - brow, brow_w) * weight * .88
    # Delicate upper eyelid crease and soft nose tip shadow (no harsh nostril dots).
    ink = .21 * stroke(y - 77.0 + .55 * outer - 1.55 * outer**2, .55) * weight
    ink += .15 * stroke(span - 1.35, 1.05) * stroke(y - 102.4, .74)
    freckles = np.zeros_like(dx, dtype=float)
    for fx, fy, radius, strength in FRECKLES:
        freckles += strength * stroke(np.hypot(dx - fx, y - fy), radius)
    freckles = np.minimum(1., freckles)
    blush = stroke(span - 18.8, 7.8) * stroke(y - 96.8, 4.7)
    nose = stroke(dx, 3.8) * stroke(y - 100.9, 2.3)
    smile = 114.1 - .016 * dx**2 - .24 * np.tanh(dx / 5.)
    mouth = stroke(y - smile, .55) * ramp(12.2, 9.9, span) * (1 - .30 * stroke(dx, 5.4))
    # Fuller sculpted upper Cupid's bow and lower lip wash.
    upper_bow = smile - 1.16 + .48 * stroke(dx, 2.2)
    upper_lip = .58 * stroke(y - upper_bow, 1.05) * ramp(10.6, 6.2, span)
    lower_lip = .78 * stroke(y - smile - 1.55, 1.85) * stroke(dx, 7.4)
    rose = .34 * blush + .42 * nose + .74 * upper_lip + .76 * lower_lip
    # Neutral plate values correspond to a unit wash in portrait.face_ink.
    wash = (1 - brows[..., None] * [.56, .80, .88] - ink[..., None] * [.78, .82, .80]
            - freckles[..., None] * [.20, .42, .56] - rose[..., None] * [.01, .34, .31]
            - mouth[..., None] * [.48, .68, .66])
    # Warm lower-lip highlight catch.
    wash += stroke(dx, 3.8)[..., None] * stroke(y - 115.65, .72)[..., None] * [.17, .17, .15]
    return np.maximum(0, wash) * [188, 123, 86]


def irises(x, y):
    """Paint Kit's bright, expressive steel-blue eyes with radial fibers, limbal depth and dual glints."""
    dx = x - SHEET_MIDLINE
    cx = np.where(dx < 0, LIDS[-1][2][0], LIDS[1][2][0])
    rx, ry = x - cx, (y - 83.72) * 1.09
    radius = np.hypot(rx, ry)
    ring = ramp(4.79, 4.16, radius)
    lower = ramp(82.15, 86.65, y)
    crescent = lower * ramp(4.45, 3.30, radius) * ramp(1.65, 2.50, radius)
    fibers = .94 + .06 * np.cos(16 * np.arctan2(ry, rx) + 1.2 * radius)
    # Keep the amber ring normalized to portrait.py's hazel base so look.iris dyes cleanly to luminous blue.
    iris = ([44, 35, 26] + lower[..., None] * [142, 96, 47] + crescent[..., None] * [34, 24, 10]) * fibers[..., None]
    limbal = ramp(3.65, 4.50, radius) * ring
    pupil = ramp(2.32, 1.62, radius)
    iris = iris * (1 - .62 * limbal[..., None]) * (1 - .78 * pupil[..., None])
    sclera = (1 - .09 * ramp(83.2, 80.5, y)[..., None]) * [255, 249, 242]
    paint = (1 - ring[..., None]) * sclera + ring[..., None] * iris
    glint = np.minimum(1., ramp(1.22, .78, np.hypot(rx + 1.64, y - 82.48))
                       + ramp(.88, .44, np.hypot(rx - 1.85, y - 85.8)))
    return paint + (255 - paint) * glint[..., None]


def _tilt(x, y, z):
    dy, dz = y - CAP_PIVOT_Y, z - CAP_PIVOT_Z
    return (x, CAP_PIVOT_Y + dy * CAP_COS + dz * CAP_SIN,
            CAP_PIVOT_Z - dy * CAP_SIN + dz * CAP_COS)


def _cap(look):
    cap = Part("Plum field cap", "coat")
    trim = Part("Cap trim")
    plum, piping = look.coat, look.coat * .62

    # 8-panel puffed crown sections seated snugly over Kit's temples and nape (zero bare skin gap).
    crown = [
        (2.826, .242, .252, 0, -.006, .74), (2.860, .252, .262, 0, -.007, .92),
        (2.899, .278, .293, 0, .002, .94), (2.94, .303, .311, 0, .005, 1.06),
        (2.974, .303, .310, 0, .003, 1.09), (3.027, .277, .289, 0, -.006, 1.12),
        (3.084, .231, .244, 0, -.012, 1.14), (3.121, .173, .186, 0, -.018, 1.12),
        (3.148, .106, .112, 0, -.020, 1.08), (3.161, .025, .025, 0, -.022, 1.00),
    ]

    def panel_puff(p, color, a, i):
        fullness = sin(i / (len(crown) - 1) * pi)
        lobe = abs(cos(4 * a)) ** .75
        puff = .006 * fullness * (lobe - .28)
        return _tilt(p.x + puff * sin(a), p.y + .006 * fullness * lobe, p.z + puff * cos(a)), color * (.97 + .05 * lobe + .024*cos(26*a + 3*i))

    cap.loft(crown, plum, 48, panel_puff, panel="canvas")
    cap.loft([
        (2.812, .238, .248, 0, -.006, .68), (2.820, .246, .256, 0, -.006, .94),
        (2.852, .248, .258, 0, -.006, 1.02), (2.864, .244, .254, 0, -.006, .86),
    ], plum * .94, 48, lambda p, c, a, i: (_tilt(p.x, p.y, p.z), c), panel="canvas")

    # Short curved front visor built as a closed thin shell in the cap's tilted frame.
    visor_rows, visor_levels = [], []
    for i in range(25):
        u = i / 24
        a = -1.06 + 2.12 * u
        reach = .136 * max(0., cos(a * 1.44)) ** 1.18
        drop = -.044 * (reach / .136) - .014 * (1 - cos(a))
        rx, rz = .244 * sin(a), -.006 + .252 * cos(a)
        profile = (
            (.0, .012, .94), (.48, .005 + drop * .38, 1.06), (.92, .001 + drop * .92, 1.08),
            (1., -.004 + drop, .96), (.92, -.011 + drop * .94, .74),
            (.48, -.010 + drop * .40, .68), (.0, -.006, .62), (.0, .003, .78),
        )
        visor_rows.append([(_tilt(rx + f * reach * sin(a) * .92, 2.834 + dy, rz + f * reach * cos(a)),
                            plum * (.92 * light)) for f, dy, light in profile])
        visor_levels.append(u)
    cap.rings(visor_rows, "canvas", visor_levels)
    y_top, _, _, _, z_top, _ = crown[-1]
    cap.oval(_tilt(0, y_top + .004, z_top), (.024, .013, .024), plum * .88, sides=14, steps=6)

    # Fixed trim: 8 radial panel seams, band piping and visor binding.
    for k in range(8):
        a = (k + .5) * tau / 8
        seam = [_tilt(w * sin(a), y, zc + d * cos(a)) for y, w, d, _, zc, _ in crown[1:]]
        trim.stroke(seam, .0023, piping, depth=1., sides=5, steps=2)
    trim.stroke([_tilt(.248 * sin(tau * i / 32), 2.858, -.006 + .258 * cos(tau * i / 32))
                 for i in range(33)], .0034, piping, depth=1., sides=5, steps=1)
    # Reuse the visor profile so the welt and topstitching follow the rolled edge.
    trim.stroke([row[3][0] for row in visor_rows], .0038, piping, sides=5, steps=1)
    trim.stroke([row[2][0] for row in visor_rows], .0019, plum * 1.46, sides=5, steps=1)
    return cap, trim


def _glasses(look):
    glasses = Part("Bronze spectacles")
    bronze, dark_bronze, pad_tint = rgb("8e5e38"), rgb("5c3a22"), rgb("d8be9e")
    cy, rx, ry, ear_x = EYE_HEIGHT - .009, look.eye_width * 1.34, look.eye_width * 1.25, .227 * look.jaw

    def lens_z(x, y):
        # Curve gently back toward the temples while staying comfortably clear of the eye and cheek.
        return max(.248 - .52 * (abs(x) - .04)**2, plane(x, y, look) + .022)

    for s in (-1, 1):
        cx = s * look.eye_spacing
        rim = [(cx + rx * cos(tau * i / 32), cy + ry * sin(tau * i / 32),
                lens_z(cx + rx * cos(tau * i / 32), cy + ry * sin(tau * i / 32))) for i in range(33)]
        glasses.stroke(rim, .0035, bronze, depth=1., sides=8, steps=1)
        # Catch the light on the bevel, not across the pupil.
        glasses.stroke([(x, y, z + .003) for x, y, z in rim[18:26]],
                       [.0007, .0011, .0013, .0014, .0014, .0012, .001, .0007],
                       look.gold * 1.17, sides=5, steps=1)

        # Tiny nose pad stalk and pad resting gently beside the bridge.
        px, py = s * .022, cy - .010
        pz = plane(px, py, look) + .007
        ix = cx - s * rx * .98
        glasses.stroke([(ix, cy - .006, lens_z(ix, cy - .006)), (s * .026, cy - .009, pz + .010),
                        (px, py, pz)], .0020, dark_bronze, sides=5, steps=1)
        glasses.oval((px, py, pz), (.0045, .0085, .0035), pad_tint, sides=8, steps=4)

        # Hinge lug and slender temple arm running straight back over and behind the ear.
        ox = cx + s * rx
        oz = lens_z(ox, cy + .004)
        glasses.oval((ox + s * .006, cy + .004, oz - .002), (.007, .0055, .0045), dark_bronze, sides=8, steps=4)
        glasses.oval((ox + s * .006, cy + .004, oz + .002), (.003, .003, .0018), look.gold, 8, 4)
        temple = [
            (ox + s * .007, cy + .004, oz - .003), (s * (ear_x + .018), cy + .003, .175),
            (s * (ear_x + .016), cy + .002, .110), (s * (ear_x + .016), 2.742, .058),
            (s * (ear_x + .012), 2.732, .028), (s * (ear_x + .008), 2.708, .012),
            (s * (ear_x + .006), 2.674, .006),
        ]
        glasses.stroke(temple, [.0032, .0030, .0030, .0032, .0034, .0038, .0032],
                       bronze, depth=.85, sides=6, steps=2)

    # Arched bridge connecting the inner edges of both rims clear of the nose.
    inner = look.eye_spacing - rx
    bridge = []
    for i in range(9):
        u = -1 + 2 * i / 8
        x, arch = inner * u, 1 - u * u
        y = cy + .007 + .010 * arch
        bridge.append((x, y, lens_z(x, y) + .004 * arch))
    glasses.stroke(bridge, .0036, bronze, depth=1., sides=6, steps=2)
    return glasses


def millinery(look, lapel):
    """Build Kit's layered auburn spirals, plum field cap, fixed trims and bronze spectacles."""
    tucked, lengths = curls(look, lapel, cap=True)
    full = curl_crown(look)
    full.binding = "ringlets"
    glasses = _glasses(look)
    glasses.fit_head(look.head_scale)
    cap, trim = _cap(look)
    for part in (cap, trim):
        part.fit_head(look.head_scale)
    for part in (cap, trim, tucked):
        part.binding = "hat"
    return (glasses, lengths), [(tucked, cap, trim), (full,)]


def chic_hair(look, lapel, *, skirt_ease=0.):
    """Keep the back clasps on the fixed metalwork so hair dye leaves them gold."""
    metal = _glasses(look)
    metal.fit_head(look.head_scale)
    hair, lengths = curls(look, lapel, skirt_ease=skirt_ease)
    for s in (-1, 1):
        hair.stroke([(s * .143, 2.957, .012), (s * .178, 2.925, -.072),
                     (s * .121, 2.891, -.167), (s * .044, 2.877, -.202)],
                    [.014, .022, .021, .011], look.hair * 1.17, steps=5, sides=9)
        metal.oval((s * .046, 2.877, -.208), (.015, .009, .006), look.gold, 10, 5)
    return hair, lengths, metal


def evening_hair(look):
    """Build Kit's Archive Evening chin-length curly auburn bob, bronze spectacles and twin gold temple pins."""
    hair, = curls(look)
    glasses = _glasses(look)
    glasses.fit_head(look.head_scale)
    pins = Part("Gold barrettes", binding="pins")
    # Arch over the swept lock rather than burying the pin ends under it.
    for offset in (0., .028):
        pin = [(-.157 + offset, 2.922 + offset, .222), (-.185 + offset, 2.936 + offset, .238),
               (-.218 + offset, 2.955 + offset, .223), (-.250 + offset, 2.974 + offset, .183)]
        pins.stroke(pin, [.004, .008, .008, .004], look.gold, depth=.62, sides=8, steps=3)
        pins.oval(pin[1], (.009, .009, .006), look.gold * 1.3, 8, 4)
    pins.fit_head(look.head_scale)
    return (hair, glasses), [(pins,)]
