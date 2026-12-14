"""Shared lace-up boot pattern, with field gaiters or a padded ankle cuff."""

from math import cos, exp, pi, sin

from surface import Part, mix, rgb, section_at


_BOOT_UPPER = (
    (.056, .099, .172, .059,  .83),
    (.082, .100, .171, .059, 1.12),
    (.104, .097, .164, .055, 1.16),
    (.128, .091, .146, .041, 1.12),
    (.154, .084, .126, .028, 1.01),
    (.182, .078, .109, .018,  .94),
    (.208, .074, .096, .011,  .88),
    (.232, .072, .088, .007,  .85),
    (.263, .073, .087, .004, 1.00),
)


def _foot_radii(w, d, a, s, blend=1.):
    """Shape an elliptical foot section into a hiking-boot planform."""
    front = cos(a)
    outer = s * sin(a)
    waist = 1. - front * front
    arch = (.068 + .026 * max(0., -outer)) * waist
    heel = .072 * max(0., -front) ** 2
    toe = .042 * max(0., front) ** 2 + .018 * outer * max(0., front)
    scale_w = 1. + blend * (toe - arch - heel)
    scale_d = 1. + blend * (.022 * max(0., front) ** 2 - .018 * max(0., -front) ** 2)
    return w * scale_w, d * scale_d


def _boot_point(x_center, s, y, a, lift=0., blend=None):
    w, d, z, _ = section_at(_BOOT_UPPER, y)
    if blend is None:
        blend = max(0., min(1., (0.19 - y) / 0.11))
    sw, sd = _foot_radii(w, d, a, s, blend)
    return (x_center + (sw + lift) * sin(a), y, z + (sd + lift) * cos(a))


def _add_gaiter_strap(pair, trim, x, s, h, r, dark, gold):
    """Wrap a cinched leather gaiter strap with rectangular buckle, keeper and tail."""
    pair.loft([
        (h - .021, r,        r + .014, x, 0,  .76),
        (h - .015, r + .005, r + .018, x, 0, 1.15),
        (h + .014, r + .005, r + .017, x, 0, 1.12),
        (h + .020, r,        r + .013, x, 0,  .82),
    ], dark, 24, panel="strap", mirror=s < 0)

    bx_back = x + s * (r + .006)
    bx_front = x + s * (r + .001)
    # Rectangular brass buckle frame + center prong hugging the curved outer flank.
    trim.stroke([
        (bx_back, h + .020, .006), (bx_front, h + .020, .042),
        (bx_front, h - .020, .042), (bx_back, h - .020, .006),
        (bx_back, h + .020, .006),
    ], .0042, gold * .88, depth=.8, steps=1)
    trim.stroke([(bx_back + s * .002, h, .010), (bx_front + s * .002, h, .034)],
                .0034, gold * .96, depth=.8)

    # Leather keeper loop and overlapping strap tail trailing behind the buckle.
    kx = x + s * (r + .006)
    pair.stroke([(kx, h - .023, -.009), (kx, h + .023, -.009)], .0085, dark * 1.18, depth=.55)
    pair.stroke([
        (x + s * (r + .004), h,  .014),
        (x + s * (r + .005), h, -.010),
        (x + s * (r - .002), h, -.036),
        (x + s * (r - .018), h, -.058),
    ], [.016, .016, .015, .011], dark * 1.12, depth=.30, panel="strap")


def _add_boot_details(pair, trim, x, s, dark, gold):
    """Add gusseted tongue, stitched panels, brass eyelets and criss-cross laces."""
    lace = rgb("c3965e")
    stitch = mix(dark, lace, .55)

    # Gusseted leather tongue sitting cleanly inside the lacing throat.
    tongue_rows = []
    for r in range(6):
        u = r / 5.
        y = .118 + .098 * u
        span = .30 + .06 * u
        row = []
        for c in range(5):
            v = 2. * c / 4. - 1.
            a = v * span
            pt = _boot_point(x, s, y, a, lift=.001 + .003 * (1. - v * v))
            shade = 1.12 + .10 * (1. - v * v) - .08 * u
            row.append((pt, dark * shade))
        tongue_rows.append(row)
    pair.patch(tongue_rows)

    # Reinforced toe-cap seam + contrast tan stitch line.
    toe_angles = [-.92, -.52, 0., .52, .92]
    pair.stroke([_boot_point(x, s, .102 + .022 * cos(a), a, .003) for a in toe_angles],
                [.002, .0038, .0045, .0038, .002], dark * .58, depth=.65)
    pair.stroke([_boot_point(x, s, .107 + .022 * cos(a), a, .003) for a in toe_angles],
                [.0012, .002, .0022, .002, .0012], stitch, depth=.55)

    # Side quarter seams and reinforced heel counter + vertical backstay.
    for side in (-1, 1):
        quarter = [
            _boot_point(x, s, .064, side * 1.05, .003),
            _boot_point(x, s, .106, side * 1.18, .003),
            _boot_point(x, s, .150, side * 1.48, .003),
            _boot_point(x, s, .186, side * 1.98, .003),
        ]
        pair.stroke(quarter, [.002, .0035, .0035, .002], dark * .60, depth=.6)
        pair.stroke([(px, py + .005, pz) for px, py, pz in quarter],
                    [.0012, .0018, .0018, .0012], stitch, depth=.5)

    heel_angles = [pi - .88, pi - .45, pi, pi + .45, pi + .88]
    pair.stroke([_boot_point(x, s, .118 + .020 * cos(a - pi), a, .003) for a in heel_angles],
                [.002, .0035, .004, .0035, .002], dark * .60, depth=.65)
    pair.stroke([_boot_point(x, s, y, pi, .004) for y in (.068, .122, .178, .212)],
                .013, dark * 1.08, depth=.32, panel="strap")

    # Brass eyelets / speed hooks flanking the lacing throat + woven criss-cross laces.
    eye_heights = (.118, .136, .155, .174, .192)
    left_eyes, right_eyes = [], []
    for h in eye_heights:
        lp = _boot_point(x, s, h, -.48, .005)
        rp = _boot_point(x, s, h,  .48, .005)
        left_eyes.append(lp)
        right_eyes.append(rp)
        trim.oval(lp, (.0065, .0065, .005), gold * .94, 8, 4)
        trim.oval(rp, (.0065, .0065, .005), gold * .94, 8, 4)

    # Bottom horizontal bridge lace.
    mid0 = _boot_point(x, s, eye_heights[0], 0., .007)
    trim.stroke([left_eyes[0], mid0, right_eyes[0]], .0042, lace, sides=6)

    # Alternating over/under criss-cross lace passes.
    for i in range(len(eye_heights) - 1):
        hm = .5 * (eye_heights[i] + eye_heights[i + 1])
        lift_a = .0085 if i % 2 == 0 else .0058
        lift_b = .0058 if i % 2 == 0 else .0085
        trim.stroke([left_eyes[i], _boot_point(x, s, hm, 0., lift_a), right_eyes[i + 1]],
                    .004, lace, sides=6)
        trim.stroke([right_eyes[i], _boot_point(x, s, hm, 0., lift_b), left_eyes[i + 1]],
                    .004, lace * .96, sides=6)


def boots(look, cuff, leather):
    gold, dark = look.gold, rgb(leather)
    pair = Part("Walking boots", binding="boot")
    trim = Part("Bootlaces and hardware", binding="boot")
    sole_color = rgb("413632")

    for s in (-1, 1):
        x = s * look.stance

        # Chunky lugged rubber outsole (planted cleanly at y = 0).
        sole_rows = [
            (.000, .094, .163, x, .056,  .60),
            (.010, .104, .179, x, .058,  .88),
            (.026, .105, .181, x, .058,  .96),
            (.046, .105, .180, x, .058, 1.00),
            (.058, .099, .174, x, .059,  .79),
        ]

        def sole_sculpt(p, color, a, i):
            _, w, d, _, z, _ = sole_rows[i]
            sw, sd = _foot_radii(w, d, a, s, 1.)
            lug = max(0., sin(12. * a)) if i <= 3 else 0.
            notch = .0045 * lug * (1. if i in (1, 2) else .55)
            p.x = x + (sw + notch) * sin(a)
            p.z = z + (sd + notch) * cos(a)
            # Slight midfoot arch bridge between forefoot and heel lugs.
            waist = exp(-(cos(a) / .22) ** 2)
            if i == 0:
                p.y += .007 * waist
            elif i == 1:
                p.y += .004 * waist
            shade = 1. + .10 * lug - .08 * (1. - lug) * (1. if i in (1, 2) else 0.)
            return p, color * shade

        pair.loft(sole_rows, sole_color, 48, sole_sculpt, panel="leather", mirror=s < 0)

        # Stitched storm welt / midsole following the same foot planform.
        welt_rows = [
            (.047, .101, .176, x, .059,  .79),
            (.055, .106, .182, x, .059, 1.18),
            (.063, .103, .178, x, .059,  .86),
        ]

        def welt_sculpt(p, color, a, i):
            _, w, d, _, z, _ = welt_rows[i]
            sw, sd = _foot_radii(w, d, a, s, 1.)
            p.x = x + sw * sin(a)
            p.z = z + sd * cos(a)
            stitch_tick = .08 * sin(36. * a) if i == 1 else 0.
            return p, color * (1. + stitch_tick)

        pair.loft(welt_rows, dark * 1.43, 32, welt_sculpt, panel="leather", mirror=s < 0)

        # Sculpted hiking-boot upper (toe dome, instep lacing throat, heel counter).
        def upper_sculpt(p, color, a, i):
            y, w, d, z, _ = _BOOT_UPPER[i]
            blend = max(0., min(1., (.19 - y) / .11))
            sw, sd = _foot_radii(w, d, a, s, blend)
            front = cos(a)
            p.x = x + sw * sin(a)
            p.z = z + sd * cos(a)
            shade = 1.
            # Rounded protective toe dome.
            if 1 <= i <= 3 and front > .35:
                dome = (front - .35) / .65
                p.z += .004 * dome
                shade += .08 * dome
            # Lacing throat recess flanked by raised eyestay ridges.
            if 3 <= i <= 6 and front > .35:
                throat = exp(-((sin(a)) / .28) ** 2) * front
                eyestay = exp(-((abs(sin(a)) - .48) / .14) ** 2) * front
                p.z += -.006 * throat + .0045 * eyestay
                shade += -.10 * throat + .07 * eyestay
            return p, color * shade

        pair.loft(
            [(h, w, d, x, z, v) for h, w, d, z, v in _BOOT_UPPER],
            dark, 28, upper_sculpt, panel="leather", mirror=s < 0,
        )
        _add_boot_details(pair, trim, x, s, dark, gold)

        cuff(pair, trim, x, s, look, dark)
    return pair, trim


def ankle(pair, trim, x, s, look, dark):
    pair.loft([(y,w,w+.014,x,0,v) for y,w,v in [
        (.214,.073,.82),(.232,.081,1.),(.246,.08,.91),(.259,.083,1.21),
        (.288,.081,1.),(.301,.076,.77),(.303,.068,.88)]], dark, 22, panel="leather")
    pair.stroke([(x,.21,-.087),(x,.309,-.096),(x,.329,-.08),(x,.295,-.067)],
                [.013,.014,.013,.01], look.skirt, depth=.39, panel="strap")
    trim.oval((x+s*.083,.267,.008),(.004,.012,.014), look.gold, 8, 4)
    for side in (-1, 1):
        trim.stroke([(x,.207,.109),(x+.032*side,.226,.122),(x+.049*side,.208,.122),
                     (x,.207,.109),(x+.03*side,.172,.158)], [.005,.004,.004,.004,.002], dark*1.7)


def gaiter(pair, trim, x, s, look, dark):
    gold, leather = look.gold, look.boots
    # 4. Sculpted slouched field gaiters (exact vertical span for detail.py UV panel).
    gaiter_rows = [
        (.196, .081, .102, .010,  .72),
        (.224, .084, .102, .009, 1.04),
        (.262, .077, .095, .006,  .94),
        (.288, .072, .090, .004,  .88),
        (.322, .093, .103, .002, 1.08),
        (.358, .094, .104, .001, 1.07),
        (.396, .079, .096, .000,  .93),
        (.438, .088, .100, .000, 1.05),
        (.488, .087, .096, .000, 1.04),
        (.532, .090, .096, .000, 1.07),
        (.554, .086, .093, .000,  .94),
        (.596, .096, .100, .000, 1.01),
        (.642, .102, .107, .000, 1.06),
        (.676, .094, .106, .000,  .88),
    ]

    def gaiter_sculpt(p, color, a, i):
        front = cos(a)
        back = max(0., -front)
        # Slight cinch under the two straps, organic crumpled folds in between.
        cinch = exp(-((p.y - .288) / .028) ** 2) + exp(-((p.y - .554) / .028) ** 2)
        phase = s * 2. * a + 18. * p.y
        fold = sin(phase) + .45 * cos(2. * phase - 5. * p.y)
        zone = 1. if 3 < i < 11 else .35
        amp = .0055 * zone * (1. - .65 * min(1., cinch))
        p.x += sin(a) * (amp * fold - .003 * cinch)
        p.z += cos(a) * (amp * fold - .003 * cinch) - .004 * back * (1. if 6 <= i <= 11 else 0.)
        p.y -= .0045 * max(0., fold) * zone
        # Slight front arch over the instep at the bottom hem.
        if i == 0:
            p.z += .008 * max(0., front)
            p.y -= .007 * max(0., front)
        shade = 1. + .09 * fold * zone - .09 * cinch
        return p, color * shade

    pair.loft(
        [(h, w, d, x, z, v) for h, w, d, z, v in gaiter_rows],
        leather, 24, gaiter_sculpt, panel="gaiter", mirror=s < 0,
    )

    # Flared top cuff with subtle contour and stitched top/bottom hems.
    def cuff_sculpt(p, color, a, i):
        front = cos(a)
        outer = s * sin(a)
        p.y += .005 * outer - .004 * max(0., front)
        return p, color

    pair.loft([
        (.636, .103, .108, x, 0,  .74),
        (.654, .109, .112, x, 0, 1.03),
        (.676, .107, .115, x, 0, 1.16),
        (.686, .097, .110, x, 0,  .87),
    ], leather, 24, cuff_sculpt, panel="leather", mirror=s < 0)

    # Illustrated gaiter crease accents between the straps.
    for gy, gz in ((.336, .106), (.416, .101)):
        pair.stroke(
            [(x - .078, gy + .012, gz - .036), (x, gy, gz + .004), (x + .078, gy + .008, gz - .038)],
            [.0015, .0055, .0015], leather * .72, depth=.6,
        )

    # Upper and lower dark leather cinch straps + rectangular buckles + tails.
    for h, r in ((.288, .081), (.554, .095)):
        _add_gaiter_strap(pair, trim, x, s, h, r, dark, gold)

    # Front vertical storm placket, stitched edge lines and 4 brass snaps.
    placket = [
        (x, .206, .118), (x, .288, .108), (x, .346, .106),
        (x, .418, .099), (x, .481, .096), (x, .554, .111), (x, .611, .107), (x, .678, .115),
    ]
    pair.stroke(placket, .021, leather * 1.11, depth=.30, panel="strap")
    for side in (-1, 1):
        pair.stroke([(px + side * .020, py, pz - .002) for px, py, pz in placket],
                    .0024, leather * .60, depth=.5)
    for h, z in ((.293, .114), (.436, .105), (.548, .117), (.648, .119)):
        trim.oval((x, h, z - .002), (.0115, .0135, .005), dark * .80, 8, 4)
        trim.oval((x, h, z), (.0085, .0110, .006), gold, 8, 4)
