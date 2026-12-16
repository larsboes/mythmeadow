"""Nordic patterns for Linnea and saved Kit wardrobes: powder cashmere, camel walking coat and a rose tweed suit."""

from math import cos, sin, tau

from autumn_coat import _COAT_SECTIONS, trench_sleeves
from figure import arms
from garment_templates import contour_rows, open_hem_skirt, section_surface
from heels import BUTTON, WALK, heels
from kit_blowout import hair_choices
from kit_clips import pearl_clip, tortoiseshell_barrette, velvet_bow
from kit_insignia import compass
from mapmaker import _glasses
from surface import Part, rgb
from tapered import tapered_trousers


def _finish(look, front, parts, clip, *, short=False, lapel=0.):
    metal = _glasses(look)
    metal.fit_head(look.head_scale)
    for s in (-1, 1):
        metal.oval((s*.115, 2.845, .042), (.006, .006, .005), look.gold, 10, 5)
    pin = compass(lambda x, y, lift: front(x, y, lift + lapel), look.gold)
    fixed = [metal, pin, *parts, arms(look, rolled=False), trench_sleeves(look)]
    return fixed, hair_choices(look, front, short=short, clip=clip)


def _tailored(look):
    return [tapered_trousers(look), *heels(look, BUTTON)]


def _neck(part, color):
    def knit(p, c, a, i):
        return p, c * (1 + .105*cos(29*a))

    part.loft([(2.577, .125, .114, 0, .006, .82), (2.623, .101, .097, 0, .003, 1.),
               (2.646, .091, .093, 0, .003, .88), (2.650, .097, .097, 0, .003, 1.07),
               (2.704, .088, .091, 0, .002, 1.04), (2.712, .084, .088, 0, .001, .86)],
              color, 72, knit, panel="gaiter")


def _buttons(part, front, gold, x, heights):
    for y in heights:
        part.oval(front(x, y, .012), (.015, .015, .006), gold * .52, 12, 5)
        part.oval(front(x, y, .016), (.012, .012, .006), gold * 1.16, 12, 5)
        part.oval(front(x - .003, y + .003, .022), (.003, .003, .002), gold * 1.45, 8, 4)


def _handbag(front, gold):
    bag = Part("Structured saddle bag", binding="case")
    leather, piping = rgb("613928"), rgb("ac724b")
    guide = [(-.174, 2.620, .046), *[front(x, y, .029) for x, y in (
        (-.146, 2.54), (-.110, 2.44), (-.058, 2.31), (.018, 2.17), (.103, 2.04), (.182, 1.93))],
        (.245, 1.83, .195)]
    bag.stroke(guide, .012, leather, depth=.35, sides=8, panel="strap")
    cx = .186
    bag.loft([(y, w, d, cx, .232, v) for y, w, d, v in (
        (1.579, .104, .046, .64), (1.595, .125, .062, 1.), (1.722, .119, .061, .97),
        (1.734, .122, .067, .66), (1.746, .122, .068, 1.16), (1.828, .096, .048, 1.))],
        leather, 28, panel="leather")
    bag.stroke([(cx - .069, 1.808, .265), (cx - .067, 1.881, .252), (cx, 1.916, .259),
                (cx + .065, 1.881, .253), (cx + .069, 1.805, .266)], .009, leather, sides=8, steps=4)
    bag.stroke([(cx + .119*sin(a), 1.746, .232 + .068*cos(a)) for a in
                (tau*j/32 for j in range(-8, 9))], .0028, piping, sides=5, steps=1)
    bag.oval((cx, 1.739, .301), (.019, .025, .006), gold, 14, 6)
    bag.oval((cx, 1.739, .307), (.011, .005, .003), leather, 10, 4)
    return bag


def boulevard(look, finish=_finish):
    coat = Part("Camel walking coat", "coat", "trench")
    buttons = Part("Brass fasteners", binding="clasp")
    scarf = Part("Ivory roll neck", binding="scarf")
    sections = []
    for y, w, d, x, z, v in _COAT_SECTIONS:
        ease = .047 * max(0., 1 - abs(y-2.1)/.47)
        sections.append((y, w + ease, d + ease*.5, x, z, v))

    def front(x, y, lift=0.):
        return section_surface(sections, x, y, lift=lift)

    coat.loft([(1.56, .351, .241, 0., -.004, .43), (1.405, .371, .261, 0., -.006, .61),
               *sections], look.coat, 56, panel="canvas", open_hem=True)
    _neck(scarf, look.skirt)
    opening = [(1.397, .133), (1.50, .104), (1.72, .065), (1.945, .036), (2.025, .034),
               (2.115, .034), (2.215, .042), (2.345, .056), (2.455, .073), (2.54, .090),
               (2.602, .105), (2.63, .08)]
    # The roll neck shows down to the hip. Below it the coat front is closed, so the
    # trouser colour stays on the legs instead of reading as a dark skirt panel.
    inset = Part("Walking coat lining", binding="trench")
    inset.patch([[(front(w*i/10, y, .012), look.skirt * (.97 + .052*cos(2*i)))
                  for i in range(-10, 11)] for y, w in opening if y >= 1.72], "gaiter")
    for s in (-1, 1):
        coat.stroke([front(s*w, y, .013) for y, w in opening], .007, look.coat * 1.13, depth=.55)
        lapel = [(2.141, .033, .035), (2.345, .056, .114), (2.455, .073, .171),
                 (2.515, .084, .195), (2.53, .088, .143), (2.555, .097, .187), (2.62, .083, .123)]
        rows = [[(front(s*(inner + (outer-inner)*j/10), y, .016 + .008*sin(.314*j)),
                  look.coat * (1.21 - .015*j)) for j in range(11)][::s] for y, inner, outer in lapel]
        coat.patch(rows, "canvas")
        coat.stroke([row[-1 if s > 0 else 0][0] for row in rows], .003, look.coat*.75, steps=1)
        coat.stroke([front(s*x, y, .008) for x, y in ((.17, 1.935), (.202, 1.812), (.237, 1.70))],
                    .013, look.coat * 1.14, depth=.44)
    _buttons(buttons, front, look.gold, -.086, [2.208, 2.051, 1.894, 1.737])
    return finish(look, front, [coat, buttons, scarf, inset, _handbag(front, look.gold), *_tailored(look)], tortoiseshell_barrette, lapel=.021)


def _cropped_jacket(look):
    """Use one curved surface for the neckline, bound edges and covered buttons."""
    top = Part("Collarless tweed jacket", "coat", "jacket")
    brass = Part("Shell fastenings", binding="clasp")
    sections = list(contour_rows([(1.932, .271, .201, 0., 0., .83),
                                  (1.944, .272, .202, 0., 0., 1.03),
                                  (2.072, .219, .168, 0., .003, .98),
                                  (2.15, .205, .160, 0., .004, .99), *_COAT_SECTIONS[-6:]]))

    def scoop(x, y, z, facing):
        turn = max(0., (y-2.455)/.177)*max(0., facing)**2
        return x, y-.060*turn, z+.030*turn

    def front(x, y, lift=0.):
        return scoop(*section_surface(sections, x, y, lift=lift), 1.)

    angles = [tau*i/72 for i in range(72)]
    rows = [[(scoop(w*sin(a), y, z+d*cos(a), cos(a)), look.coat*light*(.9+.1*cos(a+.45)))
             for a in angles] for y, w, d, _, z, light in sections]
    # A cap across the scooped collar would cut through the neckline.
    lo, hi = sections[0][0], sections[-1][0]
    top.rings(rows, "shirt", [(hi-y)/(hi-lo) for y, *_ in sections], capped=False)
    # Turn the edge in to meet the neck. Otherwise the background shows through
    # beneath the back binding on a wearer with a side braid.
    facing = [((x*.55, y-.024, z*.74), color*.69) for (x, y, z), color in rows[-1]]
    top.rings([rows[-1], facing], "neutral", [0., 1.], capped=False)
    rim = [point for point, _ in rows[-1]]
    top.stroke([*rim, rim[0]], .005, look.coat*1.28, steps=1)
    for s in (-1, 1):
        top.stroke([front(s*.011, y, .004) for y, *_ in sections], .003, look.coat*1.16, steps=1)
    for y in (2.039, 2.203, 2.367, 2.553):
        brass.oval(front(0., y, .008), (.010, .010, .005), look.gold, 12, 6)
        brass.oval(front(0., y, .011), (.008, .008, .005), look.skirt*1.18, 12, 6)
    return top, brass, front


def _jacket(look, knit):
    top = Part("Cashmere pullover" if knit else "Rose tweed jacket", "coat", "tunic" if knit else "jacket")
    brass = Part("Collar fasteners", binding="clasp")
    rows = [(1.908, .283, .212, 0., 0., .80), (1.923, .286, .215, 0., 0., 1.04),
            (2.013, .256, .194, 0., 0., 1.05), (2.06, .251, .186, 0., .002, .94),
            (2.155, .235, .179, 0., .004, .96), *_COAT_SECTIONS[-6:]]

    def front(x, y, lift=0.):
        return section_surface(rows, x, y, lift=lift)

    top.loft(rows, look.coat, 72, panel="gaiter" if knit else "shirt")
    if knit:
        _neck(top, look.coat)

        def rib(p, c, a, i):
            return p, c * (.99 + .075*cos(48*a))

        top.loft([(1.806, .292, .191, 0, -.004, .75), (1.819, .297, .197, 0, -.004, .98),
                  (1.908, .291, .216, 0, 0, 1.01), (1.927, .29, .219, 0, 0, .93),
                  (1.946, .279, .211, 0, 0, 1.07)], look.coat, 128, rib, panel="gaiter")
        for i in range(-5, 6):
            top.stroke([front(.032*i, y, .003) for y, *_ in rows[:-2]], .0022, look.coat*.90, steps=1, sides=5)
        for s in (-1, 1):
            for strand in (-1, 1):
                path = [front(s*.121 + strand*.010*sin(j*tau/10), 2.02+j*.010, .005 + .002*strand*cos(j*tau/10))
                        for j in range(49)]
                top.stroke(path, .005, look.coat*1.10, depth=.66, steps=1, sides=6)
        _buttons(brass, front, look.gold, -.130, [2.586, 2.554, 2.522])
    else:
        _neck(top, rgb("fce6d0"))
        for s in (-1, 1):
            top.stroke([front(s*.014, y, .006) for y, *_ in rows], .007, look.coat * 1.38, depth=.62)
            for y in (1.991, 2.346):
                top.stroke([front(s*x, y, .009) for x in (.064, .116, .164)], .011, look.coat*1.31, depth=.56)
                _buttons(brass, front, look.gold, s*.113, [y])
        _buttons(brass, front, look.gold, 0., [2.564, 2.454, 2.344, 2.234, 2.124, 2.014])
    return top, brass, front


def fjord(look, finish=_finish):
    top, brass, front = _jacket(look, True)
    return finish(look, front, [top, brass, *_tailored(look)], pearl_clip)


def _riding(pair, trim, x, s, look, dark):
    pair.loft([(y, w, w+.012, x*k, z, light) for y, w, k, z, light in (
        (.214, .070, 1., 0., .84), (.30, .078, 1., 0., 1.02), (.42, .075, .99, -.016, .97),
        (.62, .092, .98, -.025, 1.02), (.77, .100, .96, -.020, 1.08), (.892, .097, .91, -.004, .90),
        (.899, .103, .91, -.004, 1.20), (.964, .101, .89, .004, 1.08), (.975, .098, .89, .004, .7))],
        dark, 28, panel="leather")
    trim.oval((x*.90 + s*.101, .932, .006), (.006, .013, .012), look.gold, 10, 5)


def rose(look, finish=_finish, *, tailored=False):
    top, brass, front = _cropped_jacket(look) if tailored else _jacket(look, False)
    skirt = Part("Rose tweed skirt", "coat", "skirt")
    seam = Part("Hem braid", binding="stitches")
    sections = [(1.18, .403, .365), (1.20, .403, .365), (1.34, .374, .349),
                (1.5, .338, .315), (1.69, .311, .255), (1.81, .292, .217), (1.96, .253, .185)]
    if tailored:
        # Keep the waistband inside the cropped jacket even at full stride.
        sections[-1:] = [(1.937, .245, .178), (2.023, .204, .147)]
    angles = [tau*i/64 for i in range(64)]

    def ring(section, t):
        y, w, d = section
        return [(((w + .008*t*cos(10*a))*sin(a), y, (d + .008*t*cos(10*a))*cos(a)),
                 look.coat * (.98 + .068*cos(10*a))) for a in angles]

    rings, _ = open_hem_skirt(skirt, sections, ring, panel="shirt")
    seam.stroke([point for point, _ in [*rings[1], rings[1][0]]], .003 if tailored else .005,
                look.coat*1.18 if tailored else look.skirt*1.3, steps=1, sides=6)
    tights = Part("Charcoal tights", binding="leg")
    for s in (-1, 1):
        tights.loft([(y, w, w*1.12, s*look.stance*k, z, v) for y, w, k, z, v in (
            (.81, .083, .94, -.019, .94), (.96, .078, .88, .004, .90), (1.06, .082, .85, .018, .91),
            (1.24, .098, .80, .006, .9), (1.52, .108, .75, -.008, .8), (1.76, .094, .64, -.014, .71),
        )], look.trousers, 24, mirror=s < 0)
    return finish(look, front, [top, brass, tights, skirt, seam,
                                 *heels(look, WALK, _riding)], velvet_bow, short=True)
