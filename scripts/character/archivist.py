"""Mei's painted features and half-up hairstyle, in the portrait rig's coordinates."""

from math import cos, sin

import numpy as np

from detail import ramp, stroke
from portrait import LIDS, SHEET_MIDLINE
from surface import Part


def expression(x, y):
    """Paint the lid, brow and lip landmarks directly in the shared face-plate space."""
    dx = x - SHEET_MIDLINE
    span = abs(dx)
    outer = (span - 18) / 10
    brow = 73 - 2.4*outer + 3.2*outer**2
    weight = ramp(6, 12, span)*ramp(32, 24, span)
    ink = stroke(y-brow, 1.35)*weight*.94
    ink += .24*stroke(y-78+.9*outer, .55)*weight
    ink += .65*stroke(abs(dx)-2.5, 1.1)*stroke(y-103+.25*span, .8)
    blush = stroke(span-20, 7)*stroke(y-96, 4)
    smile = 114 - .014*dx**2
    mouth = stroke(y-smile, .84)*ramp(12, 8, span)
    rose = .56*blush + .87*stroke(y-smile-1, 2.4)*stroke(dx, 8)
    # Neutral plate values correspond to a unit wash in portrait.face_ink.
    wash = 1 - ink[..., None]*[.91,.89,.82] - rose[..., None]*[0,.34,.24] - mouth[..., None]*[.55,.72,.69]
    face = np.maximum(0, wash)*[188,123,86]
    return face


def irises(x, y):
    """Paint the visible eye opening, with separate ink and reflected light."""
    dx = x - SHEET_MIDLINE
    # Eye patches have a row for each vertical sample along both lid margins.
    cx = np.where(dx < 0, LIDS[-1][2][0], LIDS[1][2][0])
    radius = np.hypot(x-cx, y-83.7)
    ring = ramp(4.5, 3.8, radius)
    gleam = ramp(84, 87.6, y)*ramp(4.1, 3.5, radius)
    iris = [43,27,34] + gleam[..., None]*[164,105,62]
    iris *= 1 - .72*ramp(2.6,1.8,radius)[...,None]
    paint = (1-ring[...,None])*[255,249,240] + ring[...,None]*iris
    glint = ramp(1.34,.83,np.hypot(x-cx+1.6,y-82.6)) + ramp(.68,.27,np.hypot(x-cx-1.6,y-85.7))
    return paint + (255-paint)*glint[...,None]


def locks(look):
    cap = Part("Centre part", "hair", panel="lock")
    fall = Part("Silk lengths", "hair", "tresses", panel="lock")
    ribbon = Part("Coral knot")
    hair = look.hair

    def roots(p, color, a, i):
        front = max(0, cos(a))
        p.y += front**2 * [.49,.35,.19,.075,0,0,0,0][i]
        p.z -= .022*front
        return p, color*(1+.085*sin(17*a+3*p.y)-.23*front)

    cap.loft([(2.54,.12,.136,0,-.091,.69),(2.607,.222,.241,0,-.066,.84),
              (2.76,.279,.268,0,-.048,.91),(2.894,.29,.28,0,-.037,1.04),
              (2.998,.268,.261,0,-.033,1.19),(3.094,.193,.19,0,-.03,1.28),
              (3.15,.095,.102,0,-.024,1.08),(3.158,.02,.025,0,-.024,.93)], hair, 48, roots)
    for s in (-1, 1):
        for k in range(8):
            t = k/7
            # Offset the part and vary where each lock turns behind the ear.
            end = 2.665+.15*t
            cap.stroke([(.025,3.126-.052*t,.073+.047*t),
                        (s*(.12-.065*t),3.099-.061*t,.162+.05*t),
                        (s*(.226-.083*t),3.024-.091*t,.144+.084*t),
                        (s*(.266-.051*t),2.921-.091*t,.096+.082*t),
                        (s*.265,2.822-.085*t,.016+.074*t),
                        (s*.241,end+.026,-.117),(s*.121,end,-.268),(.012,end,-.31)],
                       [.009,.039,.045,.04,.034,.037,.036,.014], hair*(.94+.28*cos(k*2)),
                       depth=.47, sides=9, steps=4)
        cap.stroke([(.023,3.086,.16),(s*.049,3.052,.205),(s*.114,2.97,.233),
                    (s*.185,2.892,.193),(s*.216,2.797,.122),(s*.213,2.716,.108)],
                   [.012,.036,.038,.024,.014,.001], hair*1.12, depth=.44, steps=5)
        # Loose wisps frame the cheek but leave the ear free for jewelry.
        cap.stroke([(s*.196,2.925,.182),(s*.221,2.817,.129),(s*.199,2.709,.112),
                    (s*.19,2.633,.102),(s*.206,2.567,.08)],
                   [.011,.014,.012,.008,.001], hair, depth=.54, steps=4)
    # Close the nape under the swept locks. Keep the tie seated on this
    # fixed section while the lengths trail from the base of the knot.
    cap.loft([(2.49,.117,.088,0,-.139,.72),(2.563,.186,.121,0,-.175,.76),
              (2.66,.214,.137,0,-.178,.94),(2.8,.224,.128,0,-.171,1.08),
              (2.94,.195,.093,0,-.149,.77)],hair,36)
    # A few fine strands break the straight cut at the forehead and sideburn.
    for s in (-1,1):
        for k in range(3):
            cap.stroke([(.028,3.073,.176), (s*.062,2.994,.229+.014*k),
                        (s*(.128+.009*k),2.935-.021*k,.228),
                        (s*.202,2.844-.022*k,.161),
                        (s*(.21+.008*k),2.727-.024*k,.115),
                        (s*(.177+.019*k),2.583-.041*k,.114)],
                       [.006,.009,.012,.008,.006,.0009], hair*(.83+.18*k),depth=.58,steps=4)
    cap.fit_head(look.head_scale)
    fall.loft([(2.094,.109,.024,0,-.222,.81),(2.295,.146,.039,0,-.21,.93),
               (2.534,.149,.061,0,-.187,1.),(2.69,.144,.069,0,-.135,.94),
               (2.797,.132,.078,0,-.13,.97),(2.883,.143,.078,0,-.106,.84),
               (2.976,.095,.052,0,-.085,.76)],hair,36)
    for j in range(-8,9):
        x = j/8
        edge = abs(x)
        tip = 1.831 + .134*edge + .043*cos(5*j)
        fall.stroke([(.087*x,3.008,-.081),(.106*x,2.861,-.169+.034*edge),
                     (.135*x,2.72,-.194),(.141*x,2.531,-.226),
                     (.144*x,2.33,-.218-.016*cos(j)),(.152*x,2.127,-.23),
                     (.154*x,tip+.076,-.261),(.13*x+.009*sin(j),tip,-.252)],
                    [.005,.028,.037,.041,.045,.04,.028,.0015], hair*(1+.21*sin(j*4)),
                    depth=.62, sides=10, steps=4, brush=lambda t,a,c: c*(1+.12*cos(t*18+j*.24)+.07*sin(5*a)))
    for s in (-1,1):
        for k in range(3):
            offset = s*(.136+k*.01)
            fall.stroke([(offset*.76,2.908,-.04),(offset*.89,2.772,-.073),(offset,2.588,-.135),
                         (offset,2.468,-.178),(offset,2.276,-.203),(offset,2.11,-.236),
                         (offset*.86,1.953+.036*k,-.255)],
                        [.002,.019,.024,.021,.022,.019,.001],hair*(1.12-.13*k),depth=1.42,steps=4)
    coral = look.coat*1.16
    for s in (-1,1):
        ribbon.stroke([(0,2.811,-.201),(s*.045,2.826,-.207),(s*.074,2.813,-.2),
                       (s*.041,2.797,-.21),(0,2.811,-.209)],
                      [.011,.025,.025,.021,.011],coral,depth=.44)
        ribbon.stroke([(0,2.815,-.213),(s*.028,2.763,-.215),(s*.048,2.687,-.228),
                       (s*.058,2.613,-.25)], [.017,.019,.016,.02],coral,depth=.29)
    ribbon.oval((0,2.81,-.224),(.022,.02,.013),look.gold)
    return cap, fall, ribbon
