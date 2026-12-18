"""Mira's arm line, relaxed hands and fitted torso in the shared rest pose."""

from math import cos, exp, pi, sin, sqrt

from garment_templates import contour_rows
from surface import Part

# Height, horizontal center, half-width, depth, forward center and light of the bare arm at each landmark. A sleeve
# follows the same line as the skin it replaces, including at the rolled cuff.
ARM = [
    (1.63, .505, .019, .042, .019, .87), (1.655, .504, .026, .054, .016, 1.),
    (1.69, .497, .031, .051, .014, 1.07), (1.722, .486, .031, .043, .01, 1.02),
    (1.744, .479, .030, .036, .008, .98), (1.786, .463, .031, .035, .006, 1.04),
    (1.853, .433, .037, .043, .002, 1.05), (1.953, .383, .053, .059, -.004, 1.04),
    (2.03, .349, .061, .065, -.011, .99), (2.084, .330, .058, .06, -.014, .94),
    (2.126, .315, .049, .054, -.016, .86), (2.163, .304, .05, .06, -.019, .98),
    (2.215, .288, .055, .065, -.014, 1.01), (2.317, .268, .066, .077, -.006, 1.06),
    (2.405, .254, .068, .081, 0, .98), (2.473, .245, .075, .086, 0, 1.05),
    (2.524, .235, .072, .077, .001, 1.12), (2.56, .221, .059, .062, .002, 1.08),
    (2.586, .201, .034, .039, .001, 1.), (2.596, .186, .009, .014, 0, .98),
]

ROLL = next(i for i, row in enumerate(ARM) if row[0] >= 2.084)

# Head scale that the chin shadow rows in neckline were drawn for.
NECK_HEAD_SCALE = .596

# Waist to neck. Garment ease is applied before shaping folds and openings.
TORSO = [
    (1.979,.209,.15,0,0,.7), (2.03,.203,.146,0,0,.89), (2.071,.201,.148,0,.002,1.04),
    (2.135,.173,.132,0,0,.97), (2.217,.164,.132,0,.004,1.04), (2.35,.20,.166,0,.019,1.08),
    (2.457,.226,.173,0,.021,1.13), (2.541,.245,.143,0,.008,1.06), (2.602,.199,.111,0,0,.99),
    (2.66,.064,.072,0,0,.81),
]


def fitted_shirt(cloth, look, color, folds, sculpt):
    """Interpolate the shirt's fold strengths alongside the rings that support the bust."""
    sections = [(*row, i, *values) for i, (row, *values) in enumerate(zip(TORSO, *folds, strict=True))]
    samples = list(contour_rows(sections, low=2.22, high=2.53))

    def fabric(p, tint, a, i):
        p, tint = sculpt(p, tint, a, *samples[i][6:])
        return p, tint * bust_light(look, p.x, p.y, cos(a))

    cloth.loft([row[:6] for row in samples], color, 48, fabric, "shirt")


def _open_neckline(skin, look):
    """Continue the exposed collarbones to the jaw in one surface, without a second neck under it."""
    chin = 3.15 + (2.488 - 3.15) * look.head_scale

    def sculpt(p, color, a, i):
        x = abs(p.x)
        front = max(0., cos(a))
        ridge = exp(-((p.y - 2.58 - .25*x) / .010)**2) * (1 - exp(-(x / .018)**2))
        hollow = exp(-(x / .021)**2 - ((p.y - 2.581) / .024)**2)
        tendon = exp(-((x - .019 - .32*(p.y - 2.60)) / .009)**2 - ((p.y - 2.637) / .065)**2)
        p.z += front * (.005*ridge - .004*hollow + .003*tendon)
        shadow = min(1., max(0., (p.y - chin + .067 - .037*sin(a)**2) / .062))
        light = (1 - .42*shadow) * (1 + front * (.14*ridge + .065*tendon - .17*hollow))
        return p, color * light

    neck = .065 * look.neck_width
    skin.loft([(y, w, d, 0., z, v) for y, w, d, z, v in (
        (2.467, .115, .149, .011, .78), (2.526, .137, .140, .008, .93),
        (2.553, .151, .125, .006, 1.), (2.573, .148, .114, .006, 1.02),
        (2.584, .135, .108, .006, 1.04), (2.596, .118, .102, .006, 1.05),
        (2.606, .097, .096, .005, 1.04), (2.619, .080, .090, .004, 1.01),
        (2.642, neck * 1.22, .083, .004, .99), (2.674, neck * 1.04, .077, .004, .99),
        (2.698, neck, .074, .003, .98), (2.720, neck, .075, .003, .98),
        (2.743, neck * 1.02, .076, .003, .96), (2.787, neck * 1.08, .078, .006, .91),
        (2.814, neck * 1.14, .080, .006, .84))], look.skin, 52, sculpt)


def neckline(skin, look):
    """Taper into the jaw. Warm the reflected light below the chin."""
    # The upper rows carry the chin's cast shadow. They were drawn under a head of NECK_HEAD_SCALE and move with
    # the chin, as Part.fit_head moves it, so a larger head keeps the shadow under its jaw.
    if look.open_collar:
        _open_neckline(skin, look)
        return
    k = look.head_scale/NECK_HEAD_SCALE

    def shape(p, pigment, angle, i):
        if i >= 2:
            p.x *= look.neck_width
            p.z *= .5 + .5*look.neck_width
        if 3 <= i <= 5:
            p.y += .047*k*(sqrt(.055+sin(angle)**2)-sqrt(.055))
        # The jaw casts a shorter shadow on a higher collar.
        if look.build and i >= 2:
            pigment *= 1. - .07 * sin(angle)**2 + .038*cos(5*angle)
        if look.high_collar and i >= 3:
            p.y -= .012*k
            pigment *= 1. - .06*max(0., -cos(angle))
        return p, pigment

    # An open neckline needs the pointed cast shadow even without the detail atlas.
    shadow, throat, jaw = (.9, .75, .64) if look.high_collar else (.59, .61, .5)
    rows = [(2.48,.083,.081,0,0,.79),(2.602,.078,.092,0,.006,.98),
            (2.652,.066,.085,0,.004,1.02),(2.694,.063,.079,0,.003,1.02),
            (2.712,.063,.079,0,.003,shadow),(2.749,.064,.08,0,.003,throat),
            (2.799,.068,.083,0,.005,jaw),(2.815,.069,.084,0,.006,.64)]
    rows = [(3.15 + (y-3.15)*k, *rest) if i >= 3 else (y, *rest) for i, (y, *rest) in enumerate(rows)]
    skin.loft(rows, look.skin, 40, shape)


def arms(look, *, rolled=False):
    skin = Part("Arms and hands", "skin", "arm")
    for side in (-1, 1):
        def anatomy(p, color, a, i, side=side):
            # Subtle bare-arm landmarks: cupped palm, ulnar styloid, brachioradialis,
            # elbow crease/olecranon and upper-arm taper; shoulder and cuff rows stay exact.
            outer = sin(a) * side
            inner = max(0., -outer)
            lateral = max(0., outer)
            front = max(0., cos(a))
            back = max(0., -cos(a))
            light = 1 + .056*sin(2*a)*side - .065*cos(3*a)*sin(i*.46)
            if i <= 2:
                # Cup the palm gently inward and round the thenar heel.
                hollow = inner * (1. - .6*cos(a)**2)
                p.x += side * .0035 * hollow
                light -= .065 * hollow
                if i >= 1:
                    thenar = inner * front * front
                    p.x -= side * .0028 * thenar
                    p.z += .0018 * thenar
            elif i == 4:
                # Delicate ulnar styloid accent on the outer-back wrist and soft inner flexor hollow.
                styloid = lateral * back
                p.x += side * .0026 * styloid**2
                p.z -= .0022 * styloid**2
                p.x += side * .0018 * inner * front**2
                light += .045 * styloid**2 - .04 * inner * front**2
            elif i in (6, 7, 8):
                # Soft brachioradialis fullness along the outer-front forearm.
                ridge = lateral * front
                gain = .003 if i == 7 else .002
                p.x += side * gain * ridge
                p.z += gain * ridge
                light += .035 * ridge
            elif i == ROLL and not rolled:
                p.z -= .003 * back**3
            elif i == ROLL+1:
                # Olecranon tip, anterior cubital crease and subtle epicondyle width.
                p.z -= .01*back**4 + .0045*front**3
                p.x += side * .0025 * outer * (1. - front**2)
                light -= .065 * front**3
            elif i == ROLL+2:
                p.z -= .003 * back**3
            elif i in (12, 13, 14):
                # Subtle bicep/tricep contour and soft deltoid-insertion shade; stop before shoulder cap.
                belly = .0035 if i == 13 else .002
                p.z += belly * front**2 - belly * .8 * back**2
                if i == 14:
                    p.x -= side * .002 * lateral**3
                    light -= .045 * lateral**3
            if look.build and 4 < i < ROLL:
                # The wrist and rolled cuff stay fixed. Fill the intervening forearm.
                swell = .008 * look.build * sin((i - 4) * pi / (ROLL - 4))
                p.x += swell * sin(a)
                p.z += swell * cos(a)
            if rolled:
                light *= 1 - .34*max(0, i-ROLL+2)
            return p, color*light

        rows = [(y,w,d,side*x,z,value) for y,x,w,d,z,value in ARM]
        skin.loft(rows[:ROLL+1] if rolled else rows, look.skin, 20, anatomy)
        hand(skin, look.skin, side)
    return skin


def hand(skin, tone, side):
    """Turn the palm toward the thigh. Stagger the knuckles and curl each fingertip."""
    def path(points):
        return [(side*x,y,z) for x,y,z in points]

    def digit_brush(t, a, pigment):
        # Soft knuckle warmth and gentle fingertip shading along each phalanx.
        return pigment * (1.02 - .05*t + .032*sin(t*6.2))

    skin.stroke(path([(.485,1.718,.031),(.477,1.686,.053),(.465,1.656,.069),
                      (.457,1.635,.076),(.454,1.613,.078),(.457,1.605,.076)]),
                [.022,.019,.016,.013,.010,.0035], tone, depth=.92, sides=9, brush=digit_brush)
    fingers = [(.110,.022,.0135), (.127,.030,.0138), (.120,.035,.0132), (.099,.040,.0116)]
    for i, (length, curl, radius) in enumerate(fingers):
        z = .054 - .025*i
        x = .503 + .006*sin(i*1.3)
        knuckle = 1.656 - .003*abs(i - 1.2)
        y = 1.653 - length
        skin.stroke(path([(x,knuckle,z),(x+.009,knuckle-.036,z+.003),(x+.004,y+.048,z+.004),
                          (x-curl*.51,y+.015,z+.009),(x-curl,y,z+.014),(x-curl-.004,y,z+.014)]),
                    [radius*k for k in (1.,.96,.93,.83,.64,.24)], tone*(1.025-.044*i),
                    depth=.92, sides=8, brush=digit_brush)
        skin.stroke(path([(x-.009,1.721,.012+.55*(z-.012)),(x+.016,1.675,z*.86),(x+.014,knuckle-.005,z)]),
                    [.001,.0028,.0015], tone*1.08, sides=5)


# Bindings that hang off the torso column and keep their own line when the figure is shaped.
# Bags and cases worn against the hip move with it, so they stay off this list.
UNSHAPED = frozenset({"arm", "sleeves", "studs", "hair", "tresses", "waves", "shaft", "boot",
                      "hat", "pins", "holster", "pouch"})
# Leg layers take only the seat, so trousers, tights and bare legs keep their stride line.
SEAT_ONLY = frozenset({"leg", "stocking"})


def _side(z, sign):
    """Fade a front (sign 1) or back (sign -1) displacement in smoothly, so no layer tears at a cut-off."""
    return min(1., max(0., (sign * z + .01) / .07))


def _bust(look, x, y):
    """Two soft mounds with the cloth bridging between them: fuller below the center, a long slope above."""
    if look.soft_contours:
        # Broad support under the fabric, with a shallower slope toward the collar.
        dy = y - 2.393
        height = exp(-(dy / (.126 if dy > 0 else .094)) ** 2)
        fullness = .46 + .54 * exp(-((abs(x) - .080) / .078) ** 2)
        return height * fullness * max(0., 1 - (x / .205) ** 2) ** 1.5
    dy = y - 2.405
    height = exp(-(dy / (.095 if dy > 0 else .058)) ** 2)
    lobes = .15 + .85 * exp(-((abs(x) - .082) / .056) ** 2)
    return height * lobes * max(0., 1 - (x / .19) ** 2)


def _chest(x, y):
    """A broad, flat pectoral plate: full across the upper chest, a crisp lower edge, no separate lobes."""
    dy = y - 2.43
    height = exp(-(dy / (.125 if dy > 0 else .095)) ** 2)
    return height * max(0., 1 - (x / .2) ** 4)


def bust_light(look, x, y, facing):
    """Shade a garment point by the slope the bust gives it: lit above, shadowed underneath.

    The renderer lights the figure softly from the front, so the bust reads by its outline in profile only.
    Painting the light into the vertex color shows the two forms from the front as well.
    """
    if not look.bust or facing <= 0:
        return 1.
    step = .004
    amount = .026 * look.bust * min(1., facing / .5)
    dzdx = amount * (_bust(look, x + step, y) - _bust(look, x - step, y)) / (2 * step)
    dzdy = amount * (_bust(look, x, y + step) - _bust(look, x, y - step)) / (2 * step)
    # Light from above, a little from her right. A surface that turns down toward the floor goes dark.
    turn = .25 * dzdx * (1 if x > 0 else -1) * -.4 + .6 * -dzdy
    return 1 + max(-.42, min(.18, .70 * turn))


def shape_figure(parts, look):
    """Shape the torso and every garment layer on it from the recipe's figure settings.

    `look.hourglass` narrows the waist and widens the hips, `look.bust` fills the chest at the front
    and `look.seat` rounds the seat at the back. `look.build` gives an athletic taper: a broader chest and
    upper back, a narrower waist and hips. `look.chest` fills the chest as one flat plate instead of the
    bust's two forms. `trunk_width` sets fractional girth at the lower ribs independently of the arms.
    Zero leaves every vertex untouched. All layers move
    by the same field, so the stacking between skin, shirt, coat and skirt is preserved. Vertices
    outside the torso column fade out so hanging arms and sleeves keep their line.
    """
    waist_amount, bust_amount, seat_amount = look.hourglass, look.bust, look.seat
    build, chest = look.build, look.chest
    if not (waist_amount or bust_amount or seat_amount or build or chest or look.trunk_width):
        return
    def bell(y, center, width):
        return exp(-((y - center) / width) ** 2)
    # Spread the waist suppression across the ribcage and lower the fullest part
    # of the hip. The back curve must continue into the thigh below the shirt.
    if look.soft_contours:
        waist_span, hip_center, hip_span = .128, 1.82, .155
    else:
        waist_span, hip_center, hip_span = .085, 1.92, .09
    for part in parts:
        if build and part.binding == "sleeves":
            # Round the outer deltoid without translating the sleeve or its shoulder pivot.
            for i, (x, y, z) in enumerate(part.points):
                lateral = min(1., max(0., (abs(x) - .227) / .086))
                cap = build * lateral * bell(z, 2.487, .153)
                arm = build * lateral * bell(z, 2.361, .134)
                part.points[i] = x * (1 + .096*cap + .034*arm), y * (1 + .091*cap + .045*arm), z + .005*cap
        if part.binding in UNSHAPED:
            continue
        legs = part.binding in SEAT_ONLY
        shaped = []
        for bx, by, bz in part.points:
            x, y, z = bx, bz, -by
            reach = min(1., max(0., (.31 - abs(x)) / .05))
            if not reach:
                shaped.append((bx, by, bz))
                continue
            if not legs:
                waist, hips = bell(y, 2.15, waist_span), bell(y, hip_center, hip_span)
                sx = 1 - waist_amount * (.11 * waist - .05 * hips) * reach
                sz = 1 - waist_amount * (.06 * waist - .03 * hips) * reach
                # The taper widens the ribcage under the arms and narrows from the waist down to the hips.
                sx *= 1 + build * (.105 * bell(y, 2.422, .19) - .007 * bell(y, 2.08, .14) - .072 * bell(y, 1.9, .1)) * reach
                x, z = x * sx, (z - .005) * sz + .005
                z += bust_amount * .026 * _bust(look, x, y) * _side(z, 1) * reach
                z += chest * .018 * _chest(x, y) * _side(z, 1) * reach
                z -= build * .012 * bell(y, 2.42, .1) * _side(z, -1) * reach
            else:
                # Trouser tops follow the narrower hips and fade out before the thigh.
                x *= 1 - build * .072 * bell(y, 1.9, .1) * min(1., max(0., (y - 1.72) / .1)) * reach
            if look.trunk_width:
                # Carry girth through the belt and trouser tops, then stop above the thigh.
                girth = look.trunk_width * bell(y, 2.104, .29) * reach * min(1., max(0., (y-1.72)/.12))
                x *= 1 + girth
                z *= 1 + .72*girth
            if look.soft_contours:
                # The two sides share a shallow saddle under the back seam.
                seat = bell(y, 1.725, .148) * (.66 + .34 * bell(abs(x), .103, .080))
                seat *= max(0., 1 - (x / .295) ** 4)
            else:
                seat = bell(y, 1.80, .085) * max(0., 1 - (x / .21) ** 2)
            z -= seat_amount * .024 * seat * _side(z, -1) * reach
            shaped.append((x, -z, y))
        part.points = shaped
