"""Two fitted textures for Kit, sharing a hairline and separate crown and length bindings."""

from dataclasses import replace
from math import cos, exp, pi, sin

from garment_templates import hair_sheen, tapered_lock
from kit_curls import curls, root_layer
from surface import Part, mix, rgb


def _ribbon(part, path, widths, pigment, phase, depth=.58):
    sheen = hair_sheen(phase=phase, wave_amp=.09, wave_freq=8., ripple=.38, sheen_amp=.07)

    def brush(t, a, color):
        pearl = max(0., cos(9*t + phase + .6*sin(a))) ** 5
        lit = sheen(t, a, color) * (.97 + .08*cos(4*a + phase + 1.8*t))
        return mix(lit, rgb("fff1d2"), .28 * pearl * max(0., cos(a)))

    tapered_lock(part, path, widths, pigment, steps=4, depth=depth, brush=brush)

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


def _behind_shell(x, y, z, scale, clearance):
    """Push a length point behind the fitted shell so the lengths lie over it, not under it."""
    # Same transform as Part.fit_head, which fits the crown but not the lengths.
    rings = [(3.15 + (h - 3.15 - .14*max(0., h - 2.82))*scale, w*scale, d*scale, cx*scale, cz*scale)
             for h, w, d, cx, cz, _ in _SHELL]
    for low, high in zip(rings, rings[1:]):
        if low[0] <= y <= high[0]:
            t = (y - low[0]) / (high[0] - low[0])
            _, w, d, cx, cz = (a + (b - a)*t for a, b in zip(low, high))
            across = min(.999, abs(x - cx) / w)
            return min(z, cz - d*(1 - across*across) ** .5 - clearance)
    return z


def _shell(crown, tone):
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
        streak = .95 + .045*cos(41*a + 9*p.y) + .03*cos(97*a + 3*p.y)
        crease = exp(-(sin(a) / .07) ** 2) * max(0., cos(a)) * max(0., (h - 2.95) / .18)
        return p, color * streak * (1 - .2*crease)

    crown.loft(sections, tone, 72, strands)


def _part(look):
    crown = Part("Center part", "hair", "smooth", panel="lock")
    tone = look.hair
    root_layer(crown, tone * .87)
    _shell(crown, tone)
    for s in (-1, 1):
        sweep = [(s*.012, 3.042, .175), (s*.063, 3.089, .201), (s*.136, 3.064, .213),
                 (s*.190, 2.998, .205), (s*.237, 2.917, .150),
                 (s*.257, 2.855, .064), (s*.227, 2.765, -.035), (s*.182, 2.697, -.065)]
        _ribbon(crown, sweep, [.011, .032, .046, .044, .033, .027, .013, .001], tone * 1.16, .6*s)
        edge = [(x - s*.018, y - .046, z + .017) for x, y, z in sweep]
        _ribbon(crown, edge, [.002, .008, .015, .011, .006, .004, .002, .001], tone * 1.22, s)
        # A low curtain turns past the frame, covering the join with the free strands.
        for k in range(3):
            offset = k*.021
            curtain = [(s*.009, 3.038, .184), (s*.074, 3.044 + offset, .225),
                       (s*.165, 2.98 + offset, .239), (s*(.214 + offset), 2.878, .175 - offset),
                       (s*(.23 + offset), 2.70, .113 - offset), (s*(.241 + offset), 2.603, .085 - offset),
                       (s*(.233 + offset), 2.477 + offset, .131 - offset)]
            _ribbon(crown, curtain, [.003, .021, .034, .031, .031, .023, .001],
                    tone * (1.13 - .09*k), k*.6 + s, .73)
        for k in range(5):
            t = k/3.5
            fall = [(s*.10, 3.09, .12 - .24*t), (s*.206, 3.035, .12 - .24*t),
                    (s*.266, 2.920, .098 - .236*t), (s*.280, 2.761, .086 - .224*t),
                    (s*.295, 2.543, .049 - .265*t), (s*.263, 2.416, -.021 - .190*t),
                    (s*.209, 2.357, -.088 - .121*t)]
            _ribbon(crown, fall, [.014, .044, .060, .061, .053, .037, .002],
                    tone * (1.01 + .06*cos(4*k)), s + 1.24*k, .6)
    crown.fit_head(look.head_scale)
    return crown


def _lengths(look, front, short):
    locks = Part("Brushed lengths", "hair", "tresses", panel="lock")
    bottom = 2.20 if short else 1.964
    for i in range(-7, 8):
        u = i/7
        phase = i * 1.71
        # Bring the rear ribbons up over the occiput. A horizontal join reads as a second haircut.
        path = [(.052*u, 3.096, -.052), (.104*u, 3.047 + .011*sin(phase), -.137 + .037*u*u),
                (.126*u, 2.987, -.162 + .054*u*u)]
        for j in range(11):
            t = j/10
            x = u * (.114 + .073*sin(pi*t) - .013*t) + .005*sin(6*t + phase)
            y = 2.919 + t*(bottom + .091*u*u + .037*sin(phase) - 2.919)
            z = -.157 - .086*sin(t*pi*.72) + .042*u*u + .003*sin(9*t + phase) - .037*t**7
            path.append((x + .019*t**3*cos(phase + 10*t), y, z))
        path = [(x, y, _behind_shell(x, y, z, look.head_scale, .018)) for x, y, z in path]
        _ribbon(locks, path, [.006, .021, .026, .031, .037, .041, .043, .042, .041, .040, .036, .031, .019, .002],
                look.hair * (.99 + .08*cos(phase)), phase, .7)
        if i % 2:
            _ribbon(locks, [(x + .013, y - .013, z - .021) for x, y, z in path],
                    [.001, .004, .006, .006, .008, .010, .009, .011, .012, .012, .011, .008, .004, .001],
                    look.hair * 1.18, phase, .8)
    for s in (-1, 1):
        # Wide, nearly straight guides. Curl only the last few centimetres back toward the lapel.
        for k in range(3):
            end = (2.31 if short else 2.18) + .024*s + .077*k
            path = [(s*.142, 2.954, .055), (s*(.153 + .011*k), 2.820, .073),
                    (s*(.157 + .014*k), 2.705, .105)]
            for j in range(8):
                t = j/7
                y = 2.618 + (end - 2.618)*t
                x = s*(.162 + .009*k - .029*t + .022*sin(7*t + s*.42 + k*.72) - .063*t**5)
                z = front(x, y, .056 + .015*t + .012*cos(7*t+k))[2]
                path.append((x, y + .021*t**9, max(.157, z)))
            widths = [.014, .028, .036, .037, .033, .031, .029, .026, .021, .013, .001]
            _ribbon(locks, path, [w*(1 - .16*k) for w in widths], look.hair * (1.10 - .085*k), s+k, .69)
            gloss = [(x - s*.011, y - .014, z + .021) for x, y, z in path]
            _ribbon(locks, gloss, [w*.23 for w in widths], look.hair * 1.16, s+k, .54)
    return locks


def hair_choices(look, front, *, short=False):
    """Bake the two cuts separately so neither casts a shadow on the other."""
    straight = _part(look), _lengths(look, front, short)
    curly = curls(replace(look, hair=rgb("9a4a28")), front, short=short)
    curly[0].binding, curly[1].binding = "ringlets", "waves"
    for part in curly:
        # Keep the original curls' highlights, not the copper tint baked into their brush.
        for i, (r, g, b, alpha) in enumerate(part.colors):
            value = (r + 2*g + b) / 1.31
            part.colors[i] = (*[min(1., c * value) for c in look.hair], alpha)
    for part in (*straight, *curly):
        for i, (x, _, height) in enumerate(part.points):
            roots = min(1., max(0., (height - 3.008)/.088)) * max(0., 1 - abs(x)/.112)
            r, g, b, _ = part.colors[i]
            part.colors[i] = (r*(1 - .32*roots), g*(1 - .35*roots), b*(1 - .36*roots), 1.)
    return [straight, curly]
