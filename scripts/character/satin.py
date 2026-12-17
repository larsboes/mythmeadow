"""Wayfarer: River Festival tailoring in white satin, cut for walking."""

from math import cos, exp, sin, tau

from festival_bolero import day_bodice
from figure import arms
from garment_templates import open_hem_skirt
from summer import crossbody
from surface import Part, section_at
from travel_basics import bare_legs, dress_sleeves, trainers


# Turn the hem back under the skirt. The outer rows continue behind the bolero.
_WRAP = (
    (1.406, .362, .294, .59), (1.374, .368, .298, .74), (1.377, .375, .305, .93),
    (1.399, .374, .303, .99), (1.452, .368, .297, 1.), (1.54, .358, .284, .97),
    (1.66, .342, .257, 1.), (1.76, .321, .232, .99), (1.86, .291, .209, .95),
    (1.94, .254, .184, .90), (2.01, .223, .168, .98), (2.052, .207, .155, .77),
)


def _wrap(look):
    skirt = Part("Petal wrap", "coat", "skirt")
    braid = Part("Twin river braid", binding="stitches")

    def point(y, w, d, a, lift=0.):
        t = (2.052-y)/.678
        fold = (.009*sin(8*a+.52*t) + .005*cos(5*a-.8*t))*t
        rise = .096*exp(-((sin(a-.61)/.48)**2))*max(0., cos(a-.61))
        h = y + t**3*(rise + .013*sin(2*a))
        return ((w+fold+lift)*sin(a), h, (d+fold+lift)*cos(a))

    def ring(section, t):
        y, w, d, value = section
        row = []
        for j in range(72):
            a = tau*j/72
            sheen = sin(8*a+.52*t)
            light = value*(.92 + .064*cos(a+.5) + t*(.075*sheen + .073*max(0., sheen)**6))
            row.append((point(y, w, d, a), look.skirt*light))
        return row

    # Carry the lining above the petal opening. Leave the underside open for the stride.
    lining = ((1.66, .334, .249, .52), (1.54, .350, .276, .55), (1.452, .360, .289, .57))
    open_hem_skirt(skirt, (*lining, *_WRAP), ring, panel="canvas")

    def surface(y, a, lift):
        w, d, _ = section_at(_WRAP[2:], y)
        return point(y, w, d, a, lift)

    # The overlap curves from a small rosette at the hip to the high point of the hem.
    edge = [surface(1.38+.595*t, .61-1.42*t**1.45, .005) for t in (j/40 for j in range(41))]
    skirt.stroke(edge, .007, look.skirt*.68, sides=6, steps=1)
    thread = look.gold*.76
    braid.stroke([(x, y, z+.005) for x, y, z in edge], .003, thread, sides=5, steps=1)
    for base, amp, phase, width in ((1.404, .009, .2, .0045), (1.451, .023, .8, .0028)):
        line = [surface(base+amp*sin(3*a+phase), a, .004) for a in (tau*j/72 for j in range(73))]
        braid.stroke(line, width, thread, sides=6, steps=1)
    x, y, z = edge[-1]
    for j in range(6):
        a = tau*j/6
        braid.oval((x+.021*cos(a), y+.022*sin(a), z+.009+.013*cos(a)), (.014, .014, .011), thread, 8, 4)
    braid.oval((x, y, z+.021), (.017, .017, .013), look.skirt, 10, 5)
    return skirt, braid


def blouse_dress(look):
    blouse, trim = day_bodice(look)
    # The folded sash belongs to the blouse dye, not the skirt or the hardware.
    def drape(p, tint, a, i):
        p.y += .017*sin(a+.45) + .006*sin(2*a-.9)
        return p, tint*(.93+.073*cos(a+.6))

    blouse.loft([(y, w, d, 0., 0., light) for y, w, d, light in (
        (1.966, .254, .185, .67), (1.971, .255, .186, .96), (1.99, .248, .182, 1.06),
        (2.007, .235, .174, .74), (2.014, .236, .175, .98), (2.045, .225, .17, 1.03),
        (2.06, .22, .165, .70), (2.072, .219, .163, 1.03), (2.082, .214, .159, .86),
    )], look.coat, 64, drape, "canvas")
    return [blouse, dress_sleeves(look, cuff=look.coat*.88, turned=True), arms(look),
            *_wrap(look), trim, bare_legs(look), trainers(look, low=True),
            crossbody(look, "804536", shoulder=.041, loose=True)]
