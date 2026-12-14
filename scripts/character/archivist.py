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
    outer = (span - 18.2) / 10
    brow = 71.5 - .65*outer + 1.45*outer**2 + .28*np.sign(dx)
    weight = ramp(7, 12.5, span)*ramp(30.5, 23.5, span)
    # Fine, tapered brows and a delicate lid crease in warm brown instead of heavy ink.
    brow_w = .50 + .2*ramp(10, 15.5, span)*ramp(26, 20.5, span)
    ink = stroke(y-brow, brow_w)*weight*.72
    ink += .21*stroke(y-77.3+.45*outer-1.45*outer**2, .48)*weight
    # Whisper-soft nose tip shadow rather than stark nostril marks.
    ink += .16*stroke(span-.9, 1.35)*stroke(y-102.6, .85)
    blush = stroke(span-18.5, 6.4)*stroke(y-95.5, 3.8)
    smile = 114.1 - .021*dx**2
    mouth = stroke(y-smile, .56)*ramp(10.6, 8.2, span)*(1-.44*stroke(dx, 5.2))
    lip = stroke(y-smile-1.15, 1.65)*stroke(dx, 7.2) + .35*stroke(y-smile+.75, 1.1)*stroke(dx, 5.4)
    rose = .24*blush + .36*lip
    # Neutral plate values correspond to a unit wash in portrait.face_ink.
    wash = 1 - ink[..., None]*[.74,.81,.85] - rose[..., None]*[0,.28,.24] - mouth[..., None]*[.41,.59,.57]
    wash += stroke(dx, 3.4)[..., None]*stroke(y-115.4,.68)[..., None]*[.18,.19,.17]
    return np.maximum(0, wash)*[188,123,86]


def irises(x, y):
    """Paint the visible eye opening, with amber gradient, limbal rim and reflections."""
    dx = x - SHEET_MIDLINE
    # Eye patches have a row for each vertical sample along both lid margins.
    cx = np.where(dx < 0, LIDS[-1][2][0], LIDS[1][2][0])
    rx, ry = x - cx, y - 83.8
    radius = np.hypot(rx, ry*.97)
    ring = ramp(5.0, 4.32, radius)
    # Warm amber-hazel gradient: shaded under the upper lid, luminous golden crescent below.
    lower = ramp(82.4, 86.7, y)
    crescent = lower*ramp(4.35, 3.05, radius)*ramp(1.55, 2.45, radius)
    fibers = .95 + .05*np.cos(14*np.arctan2(ry, rx) + 1.1*radius)
    iris = ([78, 48, 28] + lower[..., None]*[88, 62, 26] + crescent[..., None]*[50, 40, 18])*fibers[..., None]
    # Defined soft limbal rim and smoothly blended dark pupil.
    rim = ramp(3.45, 4.3, radius)*ring
    pupil = ramp(2.42, 1.65, radius)
    iris *= (1 - .62*rim[..., None])*(1 - .78*pupil[..., None])
    sclera = (1 - .11*ramp(83.2, 80.5, y)[..., None])*[253, 248, 241]
    paint = (1-ring[..., None])*sclera + ring[..., None]*iris
    glint = (ramp(1.36, .66, np.hypot(rx+1.74, ry+1.26))
             + .74*ramp(.86, .36, np.hypot(rx-1.66, ry-2.02))
             + .14*ramp(1.85, .65, np.hypot((rx+.45)*.72, ry+1.75))*ring)
    return paint + (255-paint)*np.clip(glint, 0, 1)[..., None]


def locks(look):
    cap = Part("Centre part", "hair", panel="lock")
    fall = Part("Silk lengths", "hair", "tresses", panel="lock")
    ribbon = Part("Coral knot")
    pins = Part("Gold barrettes", binding="pins")
    hair = look.hair

    def satin(t, a, pigment):
        gleam = exp(-((t-.34-.035*sin(3*a))/.115)**2)
        streak = .045*cos(5*a+t*4.5) + .028*sin(9*a-t*3)
        return pigment*(1+streak+gleam*(.14+.08*cos(6*a)))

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
        return p, color*(1+.048*sin(flow)+.038*sin(2*flow)-.18*front)

    cap.loft([(2.48,.094,.1,0,-.077,.68),(2.604,.192,.196,0,-.083,.79),
              (2.736,.246,.248,0,-.062,.95),(2.841,.262,.268,0,-.043,1.04),
              (2.913,.260,.270,0,-.039,1.1),(2.974,.250,.262,0,-.037,1.16),
              (3.029,.230,.239,0,-.036,1.22),(3.076,.196,.208,0,-.034,1.24),
              (3.113,.154,.169,0,-.031,1.21),(3.139,.107,.121,0,-.027,1.14),
              (3.154,.058,.065,0,-.024,1.03),(3.16,.012,.014,0,-.023,.94)], hair, 64, roots)
    for s in (-1, 1):
        # Fan out over the temple, then gather behind the ear at the ribbon.
        # Slight side offset keeps the viewer-right temple sleeker under the barrettes.
        lift = .008 if s > 0 else -.004
        for k, t in enumerate((0.,.26,.62,1.)):
            end = 2.606+.035*t
            cap.stroke([(.018,3.126-.052*t,.073+.047*t),
                        (s*(.12-.065*t),3.099-.061*t+lift,.162+.05*t),
                        (s*(.226-.083*t),3.024-.091*t+lift,.144+.084*t),
                        (s*(.266-.051*t),2.921-.091*t+lift,.096+.082*t),
                        (s*(.269-.018*t),2.84-.089*t+.014*s,.011+.069*t),
                        (s*.253,2.774-.066*t,-.126+.019*t),
                        (s*.18,2.713-.043*t,-.239),(s*.082,end+.03,-.292),
                        (.009,end,-.306)],
                       [.009,.037,.046,.048,.045,.045,.04,.031,.009], hair*(1.05+.12*cos(k*2+.4*s)),
                       depth=.52, sides=10, steps=4, brush=satin)
        cap.stroke([(s*.126,3.012,.192),(s*.197,2.928,.164),(s*.237,2.82,.112),
                    (s*.243,2.758,.036),(s*.211,2.713,-.048)],
                   [.013,.046,.048,.036,.008],hair*.84,depth=.68,steps=4)
        # A stray strand sits just off the sweep at each ear.
        cap.stroke([(s*.228,2.966,.171),(s*.277,2.871,.113),
                    (s*.291,2.803,.027),(s*.28,2.754,-.09),
                    (s*.231,2.716,-.183),(s*.176,2.676,-.229)],
                   [.004,.004,.003,.004,.002,.0008],hair*1.18,depth=.61,sides=6,steps=4)
        # Fine locks follow the arc of the skull instead of outlining each tube.
        for k in range(3):
            cap.stroke([(s*.038,3.149,.004),(s*(.142-.032*k),3.1,-.137-.027*k),
                        (s*(.21-.071*k),2.985,-.207-.041*k),
                        (s*(.194-.065*k),2.843,-.25-.032*k),
                        (s*(.144-.045*k),2.724,-.267-.018*k),
                        (s*.022,2.626,-.309)],
                       [.004,.028,.041,.045,.032,.002],hair*(1.12-.075*k),
                       depth=.34, sides=8,steps=4,brush=satin)
        # Softly curved ear- and cheek-framing dark wisps; keep the ear free.
        drop = .022 if s < 0 else 0.
        cap.stroke([(s*.186,2.932,.184),(s*.214,2.828,.138),(s*.198,2.716,.116),
                    (s*.178,2.636-drop*.6,.106),(s*.158,2.574-drop,.100)],
                   [.010,.014,.012,.007,.0009], hair*(.86 if s < 0 else .92), depth=.52, sides=7, steps=4, brush=satin)
        cap.stroke([(s*.152,2.948,.208),(s*.190,2.846,.168),(s*.192,2.742,.132),
                    (s*.174,2.660-drop*.4,.118),(s*.156,2.606-drop*.7,.110)],
                   [.005,.008,.007,.004,.0008], hair*.82, depth=.54, sides=6, steps=4)
    # Close the nape under the swept locks. Keep the tie seated on this
    # fixed section while the lengths trail from the base of the knot.
    cap.loft([(2.493,.082,.062,0,-.19,.72),(2.563,.158,.103,0,-.189,.76),
              (2.66,.214,.137,0,-.178,.94),(2.8,.224,.128,0,-.171,1.08),
              (2.94,.195,.093,0,-.149,.77)],hair,36)
    # Asymmetric parted bangs: uneven tapered strands curve over the brow and
    # frame the eyes without hiding either pupil.
    bangs = [
        # Main soft curtain sweeps framing left (-x) and right (+x) temples.
        ([(.018,3.092,.156),(-.052,3.048,.208),(-.124,2.962,.229),(-.188,2.868,.186),
          (-.214,2.774,.126),(-.202,2.686,.108)], [.011,.034,.034,.022,.012,.0009], 1.12, .45),
        ([(.020,3.088,.158),(.054,3.052,.206),(.118,2.976,.226),(.184,2.898,.188),
          (.216,2.804,.126),(.212,2.724,.110)], [.011,.032,.032,.020,.011,.0009], 1.14, .44),
        # Tapered uneven wisps dipping gently from the part near the inner brows.
        ([(.018,3.106,.114),(.002,3.046,.190),(-.030,2.990,.222),(-.048,2.912,.237),
          (-.040,2.838,.234),(-.026,2.788,.229),(-.012,2.762,.222)],
         [.006,.018,.014,.009,.0045,.002,.0008], .96, .46),
        ([(.016,3.096,.132),(-.018,3.032,.206),(-.058,2.956,.234),(-.084,2.882,.235),
          (-.076,2.826,.229),(-.062,2.794,.223)],
         [.005,.013,.011,.007,.0035,.0008], 1.14, .46),
        ([(.022,3.098,.126),(.044,3.036,.202),(.068,2.962,.233),(.072,2.888,.235),
          (.060,2.828,.230),(.046,2.796,.224)],
         [.005,.013,.010,.0065,.003,.0008], .92, .46),
        # Feathery outer-eye wisps curving softly along each temple.
        ([(.016,3.070,.172),(-.056,3.012,.222),(-.104,2.944,.235),(-.138,2.868,.216),
          (-.162,2.802,.192),(-.174,2.752,.174)],
         [.006,.014,.012,.008,.004,.0008], .88, .48),
        ([(.024,3.072,.172),(.060,3.016,.222),(.108,2.956,.234),(.142,2.888,.216),
          (.168,2.824,.190),(.182,2.774,.172)],
         [.005,.013,.011,.007,.0035,.0008], 1.12, .48),
    ]
    for path, widths, shade, depth in bangs:
        cap.stroke(path, widths, hair*shade, depth=depth, sides=7, steps=4, brush=satin)
    # Layered cheek strands and subtle streaks curving around the sides of the face.
    for s in (-1,1):
        for k in range(3):
            t = k/2
            asym = .016 if s < 0 else -.008
            cap.stroke([(.022,3.095,.152),(s*(.088+.016*t),3.016,.224),
                        (s*(.144+.028*t),2.904+asym-.016*k,.220),
                        (s*(.202+.024*t),2.806+asym-.018*k,.164),
                        (s*(.236+.024*t),2.728-.014*k,.104),
                        (s*(.216+.022*t),2.632+asym*.8+.028*t,.098),
                        (s*(.174+.024*t),2.572+asym+.042*t,.108)],
                       [.005,.022,.018,.015,.010,.006,.0008],hair*(1.14-.14*k),
                       depth=.48, sides=7, steps=4, brush=satin)
        # The outer arc separates from the temple, then curls back toward the ear.
        for k in range(2):
            cap.stroke([(s*.12,3.051,.19),(s*.205,2.948,.192),
                        (s*.273,2.827+.023*s,.126),(s*(.302+.008*k),2.739+.024*s,.091),
                        (s*.296,2.657+.014*k,.083),(s*.266,2.602+.026*k,.095)],
                       [.003,.009,.006,.004,.002,.0008],hair*(1.10-.26*k),depth=.58,sides=6,steps=4)
    cap.fit_head(look.head_scale)

    # Two small parallel gold barrettes pinned on viewer-right (+x) temple hair.
    def pin_gleam(t, a, pigment):
        return pigment*(1.03 + .14*cos(a-.4) + .06*sin(t*3.14159))

    for dy, dx, dz in ((0., 0., 0.), (.026, -.009, .007)):
        pins.stroke([(.268+dx, 2.918+dy, .178+dz), (.288+dx, 2.929+dy, .160+dz),
                     (.298+dx, 2.939+dy, .138+dz), (.297+dx, 2.949+dy, .114+dz),
                     (.287+dx, 2.957+dy, .092+dz)],
                    [.0032,.0076,.0080,.0076,.0032], look.gold,
                    depth=.48, sides=6, steps=2, brush=pin_gleam)
    pins.fit_head(look.head_scale)
    # The long strands lie in front of the shoulders. Use the same articulated
    # roots as the hair at the back, with separate cheek and collar clearances.
    for s in (-1,1):
        for k in range(5):
            t = k/4
            fall.stroke([(s*.141,2.916,.065),(s*(.124+.014*t),2.829,.078),
                         (s*(.117+.020*t),2.718,.094),(s*(.119+.021*t),2.619,.116),
                         (s*(.116+.019*t),2.51,.156),(s*(.128+.026*t),2.413+.018*s,.172),
                         (s*(.144+.024*t),2.342+.012*s,.166),(s*(.136+.030*t),2.294+.023*t+.01*s,.160),
                         (s*(.124+.034*t),2.278+.037*t+.013*s,.158)],
                        [.009,.012,.010,.009,.008,.007,.005,.0026,.0008],
                        hair*(1.13+.28*sin(k*2)),depth=.63,sides=8,steps=4,brush=satin)
        fall.stroke([(s*.134,2.77,.093),(s*.138,2.605,.134),(s*.150,2.502,.160),
                     (s*.176,2.394,.166),(s*.174,2.332,.167),(s*.160,2.305,.166)],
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
    return cap, fall, ribbon, pins
