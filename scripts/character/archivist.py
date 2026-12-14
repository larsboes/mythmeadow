"""Mei's painted features and half-up hairstyle, in the portrait rig's coordinates."""

from math import cos, exp, sin

import numpy as np

from detail import ramp, stroke
from portrait import LIDS, SHEET_MIDLINE
from surface import Part


def expression(x, y):
    """Paint the lid, brow and lip landmarks directly in the shared face-plate space."""
    dx = x - SHEET_MIDLINE
    span = abs(dx)
    outer = (span - 18) / 10
    brow = 71.2 - .7*outer + 1.6*outer**2 + .31*np.sign(dx)
    weight = ramp(6, 12, span)*ramp(32, 24, span)
    ink = stroke(y-brow, 1.03)*weight*.86
    ink += .32*stroke(y-77.4+.5*outer-1.6*outer**2, .62)*weight
    ink += .46*stroke(abs(dx)-2.1, .84)*stroke(y-103+.25*span, .95)
    blush = stroke(span-20, 7)*stroke(y-96, 4)
    smile = 114 - .017*dx**2
    mouth = stroke(y-smile, .73)*ramp(12, 9.5, span)*(1-.48*stroke(dx,6))
    rose = .39*blush + .54*stroke(y-smile-1, 1.82)*stroke(dx, 8)
    # Neutral plate values correspond to a unit wash in portrait.face_ink.
    wash = 1 - ink[..., None]*[.91,.89,.82] - rose[..., None]*[0,.34,.24] - mouth[..., None]*[.55,.72,.69]
    wash += stroke(dx, 3.8)[..., None]*stroke(y-115.3,.7)[..., None]*[.26,.28,.25]
    return np.maximum(0, wash)*[188,123,86]


def irises(x, y):
    """Paint the visible eye opening, with separate ink and reflected light."""
    dx = x - SHEET_MIDLINE
    # Eye patches have a row for each vertical sample along both lid margins.
    cx = np.where(dx < 0, LIDS[-1][2][0], LIDS[1][2][0])
    radius = np.hypot(x-cx, y-83.7)
    ring = ramp(5.1, 4.35, radius)
    gleam = ramp(83.4, 87, y)*ramp(4.65, 3.8, radius)
    iris = [50,32,28] + gleam[..., None]*[161,112,54]
    iris *= 1 - .72*ramp(2.76,2.1,radius)[...,None]
    paint = (1-ring[...,None])*[255,249,240] + ring[...,None]*iris
    glint = ramp(1.39,.86,np.hypot(x-cx+1.77,y-82.86)) + ramp(.91,.42,np.hypot(x-cx-1.87,y-85.84))
    return paint + (255-paint)*glint[...,None]


def locks(look):
    cap = Part("Centre part", "hair", panel="lock")
    fall = Part("Silk lengths", "hair", "tresses", panel="lock")
    ribbon = Part("Coral knot")
    hair = look.hair

    def satin(t, a, pigment):
        gleam = exp(-((t-.36-.04*sin(3*a))/.105)**2)
        return pigment*(1+.035*cos(4*a+t*7)+gleam*(.12+.09*cos(7*a)))

    def roots(p, color, a, i):
        # Tuck the hairline into the forehead. Ease the lift out before the
        # crown so no horizontal rim or raised corners show in profile.
        front = max(0, cos(a))
        if i < 7:
            lift, inset = ((.405,.037),(.296,.03),(.183,.021),(.105,.015),
                           (.054,.011),(.021,.009),(.004,.006))[i]
            p.y += front**2*lift + .032*front**6*max(0.,1-i/5)*cos(8*a+.4)
            p.z -= inset*front
            if 2 <= i <= 5:
                p.z += .02*front*sin(a)**2
        flow = 10*a + 3.8*(3.16-p.y) + .36*sin(3*a)
        ridge = .003*sin(flow)
        p.x += ridge*sin(a)
        p.z += ridge*cos(a)
        return p, color*(1+.046*sin(flow)+.037*sin(2*flow)-.18*front)

    cap.loft([(2.48,.094,.1,0,-.077,.68),(2.604,.197,.199,0,-.083,.79),
              (2.736,.257,.252,0,-.062,.95),(2.841,.277,.276,0,-.043,1.04),
              (2.913,.276,.279,0,-.039,1.1),(2.974,.266,.27,0,-.037,1.16),
              (3.029,.242,.245,0,-.036,1.22),(3.076,.204,.214,0,-.034,1.24),
              (3.113,.159,.173,0,-.031,1.21),(3.139,.11,.123,0,-.027,1.14),
              (3.154,.06,.066,0,-.024,1.03),(3.16,.012,.014,0,-.023,.94)], hair, 64, roots)
    for s in (-1, 1):
        # Fan out over the temple, then gather behind the ear at the ribbon.
        # The knot is in rig coordinates. These guides are still in head space.
        for k, t in enumerate((0.,.26,.62,1.)):
            end = 2.606+.035*t
            cap.stroke([(.025,3.126-.052*t,.073+.047*t),
                        (s*(.12-.065*t),3.099-.061*t,.162+.05*t),
                        (s*(.226-.083*t),3.024-.091*t,.144+.084*t),
                        (s*(.266-.051*t),2.921-.091*t,.096+.082*t),
                        (s*(.269-.018*t),2.84-.089*t+.014*s,.011+.069*t),
                        (s*.253,2.774-.066*t,-.126+.019*t),
                        (s*.18,2.713-.043*t,-.239),(s*.082,end+.03,-.292),
                        (.009,end,-.306)],
                       [.009,.037,.046,.048,.045,.045,.04,.031,.009], hair*(1.08+.11*cos(k*2)),
                       depth=.52, sides=10, steps=4, brush=satin)
        cap.stroke([(s*.126,3.012,.192),(s*.197,2.928,.164),(s*.237,2.82,.112),
                    (s*.243,2.758,.036),(s*.211,2.713,-.048)],
                   [.013,.046,.048,.036,.008],hair*.85,depth=.68,steps=4)
        # A stray strand sits just off the sweep at each ear.
        cap.stroke([(s*.228,2.966,.171),(s*.277,2.871,.113),
                    (s*.291,2.803,.027),(s*.28,2.754,-.09),
                    (s*.231,2.716,-.183),(s*.176,2.676,-.229)],
                   [.004,.004,.003,.004,.002,.0008],hair*1.22,depth=.61,steps=4)
        # Fine locks follow the arc of the skull instead of outlining each tube.
        for k in range(3):
            cap.stroke([(s*.038,3.149,.004),(s*(.142-.032*k),3.1,-.137-.027*k),
                        (s*(.21-.071*k),2.985,-.207-.041*k),
                        (s*(.194-.065*k),2.843,-.25-.032*k),
                        (s*(.144-.045*k),2.724,-.267-.018*k),
                        (s*.022,2.626,-.309)],
                       [.004,.028,.041,.045,.032,.002],hair*(1.12-.075*k),
                       depth=.34, sides=8,steps=4,brush=satin)
        cap.stroke([(.023,3.086,.16),(s*.049,3.052,.205),(s*.114,2.97,.233),
                    (s*.185,2.892+.021*s,.193),(s*.216,2.797,.122),(s*.213,2.716,.108)],
                   [.012,.036,.038,.024,.014,.001], hair*1.12, depth=.44, steps=5, brush=satin)
        # A tapered fringe breaks up the line where the crown meets the forehead.
        cap.stroke([(.024,3.068,.173),(s*.047,3.018,.218),(s*.083,2.964,.237),
                    (s*.109,2.898+.022*s,.225),(s*.127,2.838+.018*s,.205),
                    (s*.154,2.789+.018*s,.186)],
                   [.006,.015,.013,.008,.004,.0009],hair*1.14,depth=.46,steps=4)
        # Loose wisps frame the cheek but leave the ear free for jewelry.
        cap.stroke([(s*.196,2.925,.182),(s*.221,2.817,.129),(s*.199,2.709,.112),
                    (s*.19,2.633,.102),(s*.206,2.567,.08)],
                   [.011,.014,.012,.008,.001], hair, depth=.54, steps=4)
    # Close the nape under the swept locks. Keep the tie seated on this
    # fixed section while the lengths trail from the base of the knot.
    cap.loft([(2.493,.082,.062,0,-.19,.72),(2.563,.158,.103,0,-.189,.76),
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
    # A part slightly to the right of center lets one tapered lock fall
    # toward the bridge of the nose rather than hiding either pupil.
    for k in range(3):
        cap.stroke([(.024,3.106,.108),(.006,3.048,.187),(-.029,2.994,.219),
                    (-.055+.009*k,2.918,.235),(-.047+.008*k,2.832,.232),
                    (-.033+.004*k,2.779+.007*k,.229),(-.014-.004*k,2.743+.017*k,.222)],
                   [.006,.024,.019,.012,.005,.002,.0008],hair*(1.16-.17*k),depth=.47,steps=4)
    for s in (-1,1):
        for k in range(4):
            t = k/3
            cap.stroke([(.035,3.11,.145),(s*.112,3.023,.222),
                        (s*(.15+.032*t),2.886+.017*s,.216),(s*(.202+.03*t),2.8+.015*s,.166),
                        (s*(.262+.027*t),2.735,.095),(s*(.27+.02*t),2.661,.061),
                        (s*(.244+.017*t),2.591+.054*t,.085)],
                       [.005,.028,.021,.021,.012,.007,.0008],hair*(1.18-.13*k),depth=.47,steps=4,brush=satin)
        # The outer arc separates from the temple, then curls back toward the ear.
        for k in range(2):
            cap.stroke([(s*.12,3.051,.19),(s*.205,2.948,.192),
                        (s*.273,2.827+.023*s,.126),(s*(.305+.008*k),2.739+.024*s,.091),
                        (s*.302,2.657+.013*k,.083),(s*.274,2.604+.026*k,.095)],
                       [.003,.009,.006,.004,.002,.0008],hair*(1.12-.38*k),depth=.58,steps=4)
    cap.fit_head(look.head_scale)
    # The long strands lie in front of the shoulders. Use the same articulated
    # roots as the hair at the back, with separate cheek and collar clearances.
    for s in (-1,1):
        for k in range(5):
            t = k/4
            fall.stroke([(s*.141,2.916,.065),(s*(.124+.014*t),2.829,.078),
                         (s*(.117+.021*t),2.718,.096),(s*(.119+.023*t),2.619,.122),
                         (s*(.114+.02*t),2.51,.172),(s*(.125+.029*t),2.413+.02*s,.193),
                         (s*(.146+.026*t),2.342+.012*s,.183),(s*(.14+.034*t),2.294+.023*t+.01*s,.175),
                         (s*(.127+.039*t),2.278+.037*t+.013*s,.174)],
                        [.01,.013,.011,.01,.009,.008,.006,.003,.0008],
                        hair*(1.13+.28*sin(k*2)),depth=.63,sides=8,steps=4,brush=satin)
        fall.stroke([(s*.134,2.77,.093),(s*.138,2.605,.142),(s*.152,2.502,.175),
                     (s*.183,2.394,.182),(s*.181,2.332,.184),(s*.167,2.305,.183)],
                    [.004,.003,.005,.004,.002,.0008],hair*1.1,depth=.68,steps=4)
    fall.loft([(2.094,.109,.024,0,-.222,.81),(2.295,.146,.039,0,-.21,.93),
               (2.534,.149,.061,0,-.187,1.),(2.69,.144,.069,0,-.135,.94),
               (2.797,.132,.078,0,-.13,.97),(2.883,.143,.078,0,-.106,.84),
               (2.976,.095,.052,0,-.085,.76)],hair,36)
    for j in range(-8,9):
        x = j/8
        edge = abs(x)
        tip = 1.831 + .134*edge + .043*cos(5*j)
        fall.stroke([(.087*x,3.008,-.081),(.106*x,2.861,-.169+.034*edge),
                     (.135*x,2.72,-.194),(.141*x+.007*sin(j),2.531,-.226),
                     (.154*x+.011*cos(2*j),2.33,-.232-.014*cos(j)),(.167*x,2.127,-.252),
                     (.16*x+.013*sin(j),tip+.076,-.272),(.121*x+.017*sin(j),tip,-.246)],
                    [.005,.028,.037,.041,.042,.035,.02,.0009], hair*(1.04+.15*sin(j*4)),
                    depth=.62, sides=10, steps=4, brush=lambda t,a,c: c*(1+.12*cos(t*18+j*.24)+.07*sin(5*a)))
    for s in (-1,1):
        for k in range(3):
            offset = s*(.136+k*.01)
            fall.stroke([(offset*.76,2.908,-.04),(offset*.89,2.772,-.073),(offset,2.588,-.135),
                         (offset,2.468,-.178),(offset,2.276,-.203),(offset,2.11,-.236),
                         (offset*.86,1.953+.036*k,-.255)],
                        [.002,.019,.024,.021,.022,.019,.001],hair*(1.12-.13*k),depth=1.42,steps=4)
        fall.stroke([(s*.127,2.725,-.151),(s*.139,2.49,-.213),
                     (s*.169,2.31,-.259),(s*.184,2.141,-.292),
                     (s*.167,2.002,-.285),(s*.124,1.947,-.253)],
                    [.004,.009,.008,.006,.003,.0008],hair*1.22,depth=.68,steps=4)
    coral = look.coat*1.16
    for s in (-1,1):
        ribbon.stroke([(0,2.811,-.201),(s*.044,2.829,-.207),(s*.073,2.824,-.202),
                       (s*.057,2.803,-.211),(s*.033,2.797,-.217),(0,2.811,-.209)],
                      [.011,.023,.024,.021,.014,.011],coral,depth=.44,steps=4)
        ribbon.stroke([(0,2.811,-.218),(s*.038,2.82,-.225),(s*.068,2.824,-.215)],
                      [.003,.004,.001],coral*.65,depth=.5)
        ribbon.stroke([(0,2.815,-.213),(s*.028,2.763,-.215),(s*.048,2.687,-.228),
                       (s*.07,2.615+.024*s,-.253)], [.017,.019,.016,.019],coral,depth=.29)
    ribbon.oval((0,2.81,-.224),(.022,.02,.013),look.gold)
    return cap, fall, ribbon
