"""Broken brush highlights and tapered shadows for the fitted portrait and garment atlases."""

from math import tau

import numpy as np


def _band(distance, width, softness):
    """Flat center, feathered edge. Give even narrow marks a transition in texture space."""
    edge = np.clip((width - abs(distance)) / softness + .5, 0., 1.)
    return edge * edge * (3 - 2*edge)


def _fold(x, v, start, end, width, bow=0.):
    """A tapered brush pull with a narrow ridge catching the light on the upper edge."""
    x0, y0 = start
    x1, y1 = end
    t = np.clip((x - x0) / (x1 - x0), 0., 1.)
    swell = 4*t*(1-t)
    center = y0 + t*(y1-y0) + bow*swell
    spread = width * swell * (1.3 - .6*t)
    shadow = _band(v - center, spread, .013)
    light = _band(v - center + 1.45*spread, .50*spread, .017)
    return np.minimum(1., 7*swell) * (.49*light - shadow)


def hair_ink(u, v):
    """Paint along a lock, not across the whole skull. The wrapping coordinate is periodic."""
    a = tau*u
    flow = a + .055*np.sin(7*v + 2*a) + .022*np.cos(14*v - a)
    strands = np.sin(11*flow + 2*v) + .65*np.sin(21*flow - 3*v) + .35*np.cos(37*flow + 4*v)
    dark = _band(np.sin(4*flow + .85*v), .12, .17)
    thin = _band(np.sin(8*flow + 1.3*v), .16, .21)
    length = _band(v - .49 + .19*np.sin(5*flow), .24, .20)
    separation = .31*dark*(.4 + .6*length) + .18*thin*length
    base = .99 + .065*strands - separation - .12*_band(v, .105, .17)
    # Broad bands break into short, uneven facets on the lit face of each lock.
    glint = v - .32 - .046*np.cos(2*flow) - .018*np.sin(7*flow)
    crest = _band(glint, .049 + .016*strands, .049)
    fleck = _band(glint + .020, .014, .014) * np.clip(.4 + .72*strands, 0., 1.)
    bounce = _band(v - .69 + .036*np.cos(4*flow), .044, .079)
    shine = (.26*crest + .28*fleck + .12*bounce) * (1 - .67*dark)
    return base[..., None] + shine[..., None] * [1.06, .94, .84]


def satin(u, v):
    """Keep the river jacket's seams visible in white without blowing out its highlights."""
    cloth = fitted_front(u, v, waist=.78, chest=.31)
    return .94 + .84*(cloth - 1.)


def crepe(u, v):
    """Diffuse light on a tucked blouse, without printed darts or ribs."""
    x = abs(np.sin(tau*(u-.5)))
    shade = 1 + .011*np.sin(411*u + 3*np.sin(29*v))*np.cos(365*v)
    shade -= .055*_band(x-.89, .04, .09)
    shade += .085*_fold(x, v, (.86, .70), (.42, .94), .024, .031)
    shade += .055*_fold(x, v, (.69, .89), (.18, .99), .019)
    return shade[..., None] * [1., 1., 1.]


def fine_tweed(u, v):
    """Fine tonal checks shared by the jacket and skirt, without waistcoat seams."""
    warp = np.sin(tau*16*u)
    weft = np.sin(tau*10*v)
    yarn = .017*np.sin(tau*96*u + 1.4*weft)*np.cos(tau*72*v)
    shade = 1 + yarn + .024*warp*weft - .063*(_band(warp, .19, .23) + _band(weft, .23, .29))
    return shade[..., None] * [1., 1., 1.]


def fitted_front(u, v, *, waist, chest):
    """Paint an open jacket. Its UV seam is the front opening, unlike a closed loft."""
    x = np.minimum(u, 1-u) * 4
    grain = .016*np.cos(519*u - 81*v) * np.sin(288*v)
    edge = _band(x, .022, .017)
    side = _band(x - .92 - .08*v, .17, .24)
    roll = _band(x - .27, .23, .14)
    arc = v - chest - .042*np.cos(6*x)
    satin = _band(arc, .075, .10) * roll
    shade = 1 + grain + .105*satin - .23*edge - .15*side
    shade -= .16*_band(arc - .154, .037, .065) * _band(x - .33, .29, .16)
    shade += .19*_fold(x, v, (.06, waist), (.82, waist - .16), .027, .028)
    shade += .15*_fold(x, v, (.77, waist - .06), (.28, waist + .10), .021, -.018)
    shade += .20*_fold(x, v, (.92, .32), (.49, .19), .033)
    shade += .16*_fold(x, v, (.89, .26), (.61, .34), .018)
    shade -= .26*_band(v - .984, .007, .01)
    stitch = _band(v - .961, .004, .008) * _band(np.sin(85*tau*u), .64, .48)
    return shade[..., None] * [1., 1., 1.] + stitch[..., None] * [.26, .21, .14]


def work_shirt(u, v, *, opened=False):
    """Press a yoke and side seams into denim or canvas. The jacket opens at the front."""
    a = tau*u if opened else tau*(u - .5)
    x = abs(np.sin(a))
    back = _band(np.cos(a) + 1, .77, .12)
    twill = np.cos(tau*(93*u + 41*v)) * np.sin(tau*(17*u - 54*v))
    yoke = v - .196 + .048*x
    stitch = _band(np.sin(62*tau*u), .64, .48)
    seam = x - .845 + .029*np.cos(8*v)
    shade = 1.03 + .045*twill - .22*_band(seam, .020, .025)
    shade += .16*_band(seam + .043, .011, .016)*_band(np.sin(42*tau*v), .61, .38)
    shade += back*(.19*stitch*_band(yoke + .021, .006, .008) - .31*_band(yoke, .011, .013))
    shade += .23*_fold(x, v, (.99, .21), (.62, .41), .046, .001)
    shade += .19*_fold(x, v, (.96, .34), (.21, .46), .023, .017)
    shade += .23*_fold(x, v, (.95, .76), (.30, .52), .040, .028)
    shade += .18*_fold(x, v, (.88, .61), (.05, .73), .025, -.009)
    if opened:
        shade -= .21*_band(np.minimum(u, 1-u), .009, .009)
    return shade[..., None] * [1., 1., 1.]


def field_tweed(u, v, *, base, repeats):
    """Lay broken twill and windowpane checks over the garment's own seams and folds."""
    warp, weft = tau*repeats*u, tau*7*v
    # Reverse the diagonal at each stripe. Keep whole repeats around the UV seam.
    chevron = np.arccos(np.clip(np.cos(2*warp), -1., 1.))
    nap = np.cos(weft*6 + 2*chevron)
    overcheck = _band(np.cos(warp) - 1, .10, .11) + _band(np.cos(weft) - 1, .09, .12)
    thread = _band(np.cos(warp - .52) - 1, .035, .05) + _band(np.cos(weft - .52) - 1, .03, .05)
    weave = 1 + .067*nap - .125*overcheck + .035*np.sin(warp)*np.sin(weft)
    return base(u, v)*weave[..., None] + thread[..., None]*[.13, .097, .055]


def work_trousers(u, v):
    """Crisp side seams, pressed thighs and short diagonal breaks across each knee."""
    a = tau*(u - .5)
    x = np.sin(a)
    shade = 1 + .028*np.cos(tau*(65*u - 52*v))
    seam = abs(x) - .925
    shade -= .25*_band(seam, .014, .014)
    shade += .19*_band(seam + .032, .009, .012)*_band(np.cos(67*tau*v), .74, .40)
    shade += .11*_band(x - .03, .065, .064)*_band(v - .32, .19, .16)
    shade += .29*_fold(x, v, (-.91, .18), (.59, .08), .024, .023)
    shade += .18*_fold(x, v, (.85, .17), (.03, .34), .023, -.018)
    shade += .26*_fold(x, v, (-.92, .48), (.56, .64), .035, .012)
    shade += .21*_fold(x, v, (.98, .58), (-.34, .68), .024, -.021)
    shade += .32*_fold(x, v, (-.97, .82), (.53, .93), .036, .015)
    shade += .23*_fold(x, v, (.97, .87), (-.91, .99), .025, -.018)
    return shade[..., None] * [1., 1., 1.]


def sleeve_ink(u, v, *, elbow, gathered=False):
    """Mirror the elbow folds with the sleeve UVs. Leave the wrist and cuff on their own panels."""
    a = tau*(u - .5)
    x = np.sin(a)
    front = .78 + .22*np.cos(a)
    shade = 1.01 + .041*np.cos(5*a + 3*v) - .16*_band(abs(x) - .94, .095, .09)
    shade -= .14*_band(x - .70 + .08*v, .022, .026)
    shade += .18*_fold(x, v, (.99, .32), (.03, .14), .025, .014)
    shade += .22*_fold(x, v, (-.92, .26), (-.14, .44), .028, .016)
    shade += .19*_fold(x, v, (.99, elbow - .21), (-.33, elbow - .052), .034, .024)
    shade += .23*_fold(x, v, (-.96, elbow - .062), (.76, elbow + .049), .036, -.007)
    shade += .18*_fold(x, v, (.96, elbow + .034), (-.46, elbow + .145), .028, .009)
    if gathered:
        shade += .27*_fold(x, v, (-.99, .79), (.71, .90), .037, -.036)
        shade += .26*_fold(x, v, (.89, .82), (-.87, .96), .030, -.024)
        shade -= .17*_band(np.sin(6*a + 5*v), .23, .28)*_band(v - 1., .053, .13)
    else:
        shade += .20*_fold(x, v, (-.91, .94), (.56, .82), .025, -.016)
    value = 1 + (shade - 1)*front
    return value[..., None] * [1., 1., 1.]
