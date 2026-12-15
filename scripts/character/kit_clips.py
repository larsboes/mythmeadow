"""Hair clips for the Nordic sleek cut, one per Nordic outfit. Each sits on the crown shell above the left temple.
They are their own piece, so the crown stays fully hair-dyed."""

from math import cos, pi, sin

from kit_blowout import on_shell
from surface import Part, mix, rgb

# A short line on the shell, front to back, in crown coordinates.
_FRONT, _BACK = (.170, 3.020, .125), (.222, 2.950, .035)
_OVER = .036  # Clear the side falls and curtain, which lie up to 4 cm off the shell.


def _along(t, lift):
    point = [a + (b - a)*t for a, b in zip(_FRONT, _BACK)]
    return on_shell([point], [_OVER + lift], 1., 0.)[0]


def pearl_clip(look):
    """Four graduated pearls on a fine gold bar (Fjord)."""
    clip = Part("Pearl clip", binding="clip")
    clip.stroke([_along(t, .006) for t in (0, .33, .66, 1)], .004, look.gold, depth=.6, sides=6, steps=2)
    for i, t in enumerate((.05, .35, .65, .95)):
        r = .016 - .002*abs(i - 1.5)

        def lustre(p, color, a, ring):
            return p, mix(color, rgb("fffaf2"), .5*max(0., cos(a - .6)) ** 4)

        clip.oval(_along(t, .006 + r), (r, r, r*.9), rgb("efe8dc"), 14, 7, lustre)
    return clip


def tortoiseshell_barrette(look):
    """A long amber-and-umber bar (Boulevard)."""
    clip = Part("Tortoiseshell barrette", binding="clip")

    def mottle(t, a, color):
        spot = (.5 + .5*sin(37*t + 3*a) * cos(11*t + 1.3)) ** 2
        return mix(rgb("3e2214"), rgb("b8783a"), spot) * (.9 + .14*max(0., cos(a)))

    path = [_along(t, .010) for t in (-.08, .25, .5, .75, 1.08)]
    clip.stroke(path, [.006, .017, .019, .017, .006], look.gold, depth=.45, sides=10, steps=4, brush=mottle)
    return clip


def velvet_bow(look):
    """A small rose velvet bow with two short tails (Rose)."""
    clip = Part("Velvet bow", binding="clip")
    velvet = rgb("8a3a4c")

    def nap(t, a, color):
        return velvet * (.74 + .34*max(0., cos(a)) ** 2)

    knot = _along(.5, .014)
    ahead = [b - a for a, b in zip(_FRONT, _BACK)]
    size = sum(c*c for c in ahead) ** .5
    u = [c/size for c in ahead]  # Along the line.
    w = (0., 1., 0.)  # Up the head.

    def at(a, b, lift):
        point = [k + a*ui + b*wi for k, ui, wi in zip(knot, u, w)]
        return on_shell([point], [_OVER + lift], 1., 0.)[0]

    for s in (-1, 1):
        loop = [at(s*(.007 + .043*sin(pi*v/8)), .028*sin(2*pi*v/8), .012 + .009*sin(pi*v/8)) for v in range(9)]
        clip.stroke(loop, [.004, .009, .012, .013, .013, .013, .012, .009, .004], velvet, depth=.4,
                    sides=8, steps=3, brush=nap)
        tail = [at(s*.007 + s*.015*v/4, -.014 - .019*v, .010) for v in range(5)]
        clip.stroke(tail, [.007, .008, .008, .007, .002], velvet, depth=.35, sides=8, steps=2, brush=nap)
    clip.oval(at(0, 0, .016), (.010, .011, .008), velvet * .82, 10, 5)
    return clip
