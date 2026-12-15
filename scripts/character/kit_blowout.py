"""Two fitted textures for Kit, sharing a hairline and separate crown and length bindings."""

from dataclasses import replace
from itertools import pairwise
from math import cos, exp, pi, sin

from kit_curls import curls, root_layer
from surface import Part, mix, rgb


def _fitted(y, scale):
    """Height after Part.fit_head, so crown and lengths share one light."""
    return 3.15 + (y - 3.15 - .14*max(0., y - 2.82))*scale


def _strand_light(color, y, facing, grain):
    """One shine band across the whole head, slightly deeper roots and sun-lightened ends."""
    roots = .92 + .08*min(1., max(0., (3.13 - y)/.22))
    ends = 1. + .07*min(1., max(0., (2.45 - y)/.45))
    halo = .30*exp(-((y - 3.02)/.07) ** 2) + .08*exp(-((y - 2.66)/.12) ** 2)
    # A flat sheet shows either side, so both sides take the same light.
    lit = color * roots * ends * (1. + .03*grain) * (.94 + .06*abs(facing))
    return mix(lit, rgb("fff3dc"), halo * (.6 + .4*abs(facing)))


_HEAD = (0., 2.86, -.022)  # Shell centre in crown coordinates.
_HONEY = rgb("c0955a")  # Lowlight and under-layer tint.


def _ribbon(part, path, widths, pigment, phase, depth=.58, height=lambda y: y, head=_HEAD):
    """A flat hair sheet that lies on the head: a dome above the centre, a cylinder below it."""
    heights = [height(y) for _, y, _ in path]
    last = len(heights) - 1
    hx, hy, hz = head

    def brush(t, a, color):
        f = t * last
        i = min(int(f), last - 1)
        y = heights[i] + (heights[i + 1] - heights[i]) * (f - i)
        flat = color / (.84 + .18*cos(a + .35))  # Undo the stroke's tube shading: it striped every ribbon.
        return _strand_light(flat, y, cos(a), cos(5.3*phase + 21*t))

    part.stroke(path, widths, pigment, depth=depth, sides=10, steps=4, brush=brush,
                normal=lambda p: (p.x - hx, max(0., p.y - hy), p.z - hz))


# Root-layer rings from the brow up: height, half-width, depth, centre X, centre Z.
_DOME = [(2.69, .222, .205, 0, -.052), (2.80, .235, .218, 0, -.034), (2.91, .230, .222, 0, -.022),
         (3.016, .205, .211, .006, -.022), (3.088, .141, .150, .012, -.022), (3.132, .039, .048, .014, -.022)]


def _shell_sections(rows=12, lift=.014):
    sections = []
    for r in range(rows):
        f = r / (rows - 1) * (len(_DOME) - 1)
        i = min(int(f), len(_DOME) - 2)
        t = f - i
        y, w, d, x, z = (a + (b - a)*t for a, b in zip(_DOME[i], _DOME[i + 1]))
        # Blow-dried volume: fullest over the crown, flush at the brow.
        body = sin(pi * r / (rows - 1)) ** 2
        sections.append((y + .012*r/(rows - 1), w + lift + .010*body, d + lift + .010*body, x, z, 1.))
    return sections


_SHELL = _shell_sections()


def _ring(rings, y):
    for low, high in pairwise(rings):
        if low[0] <= y <= high[0]:
            t = (y - low[0]) / (high[0] - low[0])
            return [a + (b - a)*t for a, b in zip(low, high)]
    return None


def on_shell(path, widths, depth, gap=.003):
    """Lay a crown ribbon on the shell. Ribbons that stand off it read as lumps in profile."""
    hugged = []
    for (x, y, z), width in zip(path, widths):
        ring = _ring(_SHELL, y)
        if ring is None:
            hugged.append((x, y, z))
            continue
        _, w, d, cx, cz, _ = ring
        dx, dz = x - cx, z - cz
        reach = ((dx / w) ** 2 + (dz / d) ** 2) ** .5 or 1.
        ex, ez = dx / reach, dz / reach
        norm = (ex*ex + ez*ez) ** .5 or 1.
        lift = width*depth + gap
        hugged.append((cx + ex + lift*ex/norm, y, cz + ez + lift*ez/norm))
    return hugged


def _behind_shell(x, y, z, scale, clearance, fade=.25):
    """Push a length point behind the fitted shell so the lengths lie over it, not under it.
    Below the shell the push fades out over fade, so the lengths do not step inward at its edge."""
    # Same transform as Part.fit_head, which fits the crown but not the lengths.
    rings = [(_fitted(h, scale), w*scale, d*scale, cx*scale, cz*scale) for h, w, d, cx, cz, _ in _SHELL]
    weight = 1.
    if y < rings[0][0]:
        weight = max(0., 1 - (rings[0][0] - y)/fade)
        y = rings[0][0]
    ring = _ring(rings, y)
    if ring is None or not weight:
        return z
    _, w, d, cx, cz = ring
    across = min(.999, abs(x - cx) / w)
    target = cz - d*(1 - across*across) ** .5 - clearance
    return min(z, z + weight*(target - z))


def _shell(crown, tone, scale):
    """One smooth sleek surface over the root layer. Separate crown ribbons read as ridges in profile."""
    sections = _SHELL
    raise_front = [.19, .075, .018]

    def strands(p, color, a, i):
        front = max(0., cos(a)) ** 2
        h = sections[i][0]
        k = min(len(raise_front) - 1., max(0., (h - 2.69) / .11))
        lo = int(k)
        rise = raise_front[lo] + (raise_front[min(lo + 1, 2)] - raise_front[lo]) * (k - lo) if h < 2.91 else 0.
        p.y += front * rise
        p.z -= .028 * front
        # Fine combed streaks, plus a soft crease along the centre part on top of the head.
        streak = .97 + .03*cos(41*a + 9*p.y) + .02*cos(97*a + 3*p.y)
        crease = exp(-(sin(a) / .07) ** 2) * max(0., cos(a)) * max(0., (h - 2.95) / .18)
        lit = _strand_light(color * streak, _fitted(p.y, scale), 1., 0.)
        # Behind the crown the shell shows between the lengths. Match the under-layer there.
        back = max(0., -cos(a))
        return p, mix(lit, mix(lit, _HONEY, .16) * .96, back) * (1 - .2*crease)

    crown.loft(sections, tone, 72, strands)


def _part(look, *, swept=False):
    crown = Part("Center part", "hair", "smooth", panel="lock")
    tone = look.hair
    def fit(y):
        return _fitted(y, look.head_scale)

    root_layer(crown, tone * .95)
    _shell(crown, tone, look.head_scale)
    for s in (-1, 1):
        sweep = [(s*.012, 3.042, .175), (s*.063, 3.080, .190), (s*.136, 3.050, .195),
                 (s*.190, 2.990, .185), (s*.237, 2.917, .140),
                 (s*.257, 2.855, .064), (s*.227, 2.765, -.035), (s*.182, 2.697, -.065)]
        widths = [.011, .032, .046, .044, .033, .027, .013, .001]
        _ribbon(crown, on_shell(sweep, widths, .58), widths, tone * 1.08, .6*s, height=fit)
        # A low curtain turns past the frame, covering the join with the free strands.
        for k in range(0 if swept else 3):
            offset = k*.013
            curtain = [(s*.009, 3.038, .184), (s*.074, 3.040 + offset, .215),
                       (s*.165, 2.98 + offset, .225), (s*(.214 + offset), 2.878, .175 - offset),
                       (s*(.23 + offset), 2.70, .113 - offset), (s*(.241 + offset), 2.603, .085 - offset),
                       (s*(.233 + offset), 2.477 + offset, .131 - offset)]
            widths = [.003, .021, .034, .031, .031, .023, .001]
            _ribbon(crown, on_shell(curtain, widths, .6), widths, tone * (1.06 - .04*k), k*.6 + s, .6, fit)
        # Side falls lie on the shell as overlapping sheets. Free-standing falls made lobes at the back corners.
        for k in range(6):
            t = k/5
            fall = [(s*.10, 3.09, .12 - .28*t), (s*.206, 3.035, .12 - .28*t),
                    (s*.250, 2.920, .098 - .276*t), (s*.262, 2.761, .086 - .264*t),
                    (s*.268, 2.543, .049 - .285*t), (s*.248, 2.416, -.021 - .200*t),
                    (s*.209, 2.357, -.088 - .121*t)]
            widths = [.016, .050, .068, .070, .062, .044, .003]
            _ribbon(crown, on_shell(fall, widths, .3, .003 + .003*k), widths, tone, s + 1.24*k, .3, fit)
        # An under-layer behind the jaw. Without it the dark root bed shows between the face pieces and falls.
        under = [(s*.205, 2.86, .01), (s*.222, 2.70, -.01), (s*.215, 2.55, -.04), (s*.19, 2.42, -.07)]
        _ribbon(crown, under, [.03, .055, .05, .004], tone * .9, s, .4, fit)
    crown.occlusion = .4
    crown.fit_head(look.head_scale)
    return crown


_GLEAM = rgb("fff2d6")
_TAPER = [.006, .021, .026, .031, .037, .041, .043, .042, .041, .039, .035, .027, .016, .003]


def _back_strand(u, phase, bottom, clearance, scale, lift=0.):
    """A back length from the crown. Ends gather into small clumps and every strand sways the same way."""
    path = [(.052*u, 3.096, -.052), (.104*u, 3.047 + .011*sin(phase), -.137 + .037*u*u),
            (.126*u, 2.987, -.162 + .054*u*u)]
    clump = round(u * 3) / 3
    for j in range(11):
        t = j/10
        x = u * (.114 + .073*sin(pi*t) - .013*t) + .004*sin(6*t + phase)
        x += (clump - u) * (.114 + .06*sin(pi*t)) * max(0., (t - .7)/.3) ** 2 * .6
        x += .012*sin(1.3*pi*t)
        y = 2.919 + t*(bottom + .091*u*u - 2.919)
        z = -.157 - .086*sin(t*pi*.72) + .042*u*u + .003*sin(9*t + phase) - .037*t**7 - lift
        path.append((x, y, z))
    # The lift applies on the shell too, or strands fanning out of the crown meet at one clearance.
    return [(x, y, _behind_shell(x, y, z, scale, clearance + lift)) for x, y, z in path]


def _lengths(look, front, short, *, gathered=False):
    locks = Part("Brushed lengths", "hair", "tresses", panel="lock")
    bottom = 2.41 if gathered else 2.20 if short else 1.964
    head = (0., _fitted(_HEAD[1], look.head_scale), _HEAD[2] * look.head_scale)
    # Under-layer: shorter, slightly deeper honey. It fills the gaps in the top layer.
    for i in range(-4, 5):
        u = i/4
        path = _back_strand(u, i*2.3, bottom + .11 + .03*sin(3.1*i), .011, look.head_scale, .002*(i % 2))
        _ribbon(locks, path, [w*1.15 for w in _TAPER], mix(look.hair, _HONEY, .16), i*2.3, .35, head=head)
    # Top layer: staggered ends, a few honey lowlights.
    for i in range(-6, 7):
        u = i/6
        phase = i * 1.71
        # The top layer stays a centimetre outside the under-layer. Where they met they cut through each other.
        path = _back_strand(u, phase, bottom + .055*sin(2.7*i + 1.) - .02*(i % 3 == 0), .021, look.head_scale, .012 + .003*(i % 3))
        tone = mix(look.hair, _HONEY, .22) if i in (-4, 1, 5) else look.hair
        _ribbon(locks, path, _TAPER, tone, phase, .35, head=head)
        if i in (-5, -2, 3, 6):
            # Fine flyaways lift off the top layer at mid length.
            side = 1 if i > 0 else -1
            stray = [(x + side*.022*sin(pi*min(1., max(0., (2.9 - y)/.75))), y, z - .006) for x, y, z in path[2:]]
            _ribbon(locks, stray, [.002, .003, .0035, .0035, .0035, .003, .003, .0025, .002, .0015, .001, .0005],
                    mix(look.hair, _GLEAM, .2), phase, .8, head=head)
    if gathered:
        locks.occlusion = .4
        return locks
    for s in (-1, 1):
        # Face-framing sheets start under the curtain and fall straight. The last centimetres turn toward the lapel.
        for k in range(2):
            end = (2.31 if short else 2.18) + .024*s + .09*k
            path = [(s*.150, 2.975, .020), (s*(.156 + .012*k), 2.850, .068),
                    (s*(.160 + .014*k), 2.720, .112)]
            for j in range(8):
                t = j/7
                y = 2.618 + (end - 2.618)*t
                x = s*(.162 + .012*k - .029*t + .014*sin(5*t + s*.42 + k*.72) - .05*t**5)
                z = front(x, y, .056 + .015*t + .010*cos(6*t + k))[2]
                path.append((x, y + .021*t**9, max(.157, z)))
            widths = [.020, .036, .046, .048, .045, .042, .039, .035, .028, .016, .002]
            _ribbon(locks, path, [w*(1 - .12*k) for w in widths], mix(look.hair, _GLEAM, .16 - .08*k),
                    s + k, .35, head=head)
    locks.occlusion = .4
    return locks


def hair_choices(look, front, *, short=False, clip=None):
    """Bake the two cuts separately so neither casts a shadow on the other. clip(look) adds an accessory
    to the sleek cut, in crown coordinates."""
    straight = _part(look), _lengths(look, front, short)
    curly = curls(replace(look, hair=rgb("9a4a28")), front, short=short)
    curly[0].binding, curly[1].binding = "ringlets", "waves"
    for part in curly:
        # Keep the original curls' highlights, not the copper tint baked into their brush.
        for i, (r, g, b, alpha) in enumerate(part.colors):
            value = (r + 2*g + b) / 1.31
            part.colors[i] = (*[min(1., c * value) for c in look.hair], alpha)
    # Darker roots along the part. The sleek cut has its own root shading, so it takes less here.
    for part, depth in ((straight[0], .5), (straight[1], .5), (curly[0], 1.), (curly[1], 1.)):
        for i, (x, _, height) in enumerate(part.points):
            roots = depth * min(1., max(0., (height - 3.008)/.088)) * max(0., 1 - abs(x)/.112)
            r, g, b, _ = part.colors[i]
            part.colors[i] = (r*(1 - .32*roots), g*(1 - .35*roots), b*(1 - .36*roots), 1.)
    if clip:
        accessory = clip(look)
        accessory.fit_head(look.head_scale)
        straight = (*straight, accessory)
    return [straight, curly]
