"""Bake garment-local ink washes. Mid-grey leaves the dyed vertex pigment unchanged."""

from math import tau
import os
import tempfile

import bpy
import numpy as np

# Width and height match the runtime's existing texture staging canvas. Insets keep
# bilinear samples on their island, even along the back seam of a tapered sleeve.
WIDTH, HEIGHT = 1536, 1024
PANELS = {
    "leg": (0, 0, 512, 512), "shirt": (512, 0, 512, 256), "sleeve": (512, 256, 512, 256),
    "gaiter": (1024, 0, 512, 256), "lock": (1024, 256, 512, 256),
    "skin": (0, 512, 512, 480), "leather": (512, 512, 512, 256), "canvas": (1024, 512, 512, 256),
    "neutral": (0, 992, 512, 32), "pocket": (512, 768, 512, 256), "strap": (1024, 768, 512, 256),
}
PAD = 7


def uv(panel, u, v):
    left, top, width, height = PANELS[panel]
    return ((left + PAD + u*(width-2*PAD))/WIDTH, 1 - (top + PAD + v*(height-2*PAD))/HEIGHT)


def ramp(a, b, x):
    t = np.clip((x-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


def stroke(x, width):
    return np.exp(-(x/width)**2)


def sample(source, x, y):
    """Bilinear sample in top-left pixel coordinates, including the final row and column."""
    height, width = source.shape[:2]
    i, j = np.minimum(x.astype(int), width-2), np.minimum(y.astype(int), height-2)
    a, b = (x-i)[..., None], (y-j)[..., None]
    return (source[j,i]*(1-a) + source[j,i+1]*a)*(1-b) + (source[j+1,i]*(1-a) + source[j+1,i+1]*a)*b


def cut(source, x, y, base):
    # Reject the parchment margin. Only the local contrast is carried to the dyeable mesh.
    texel = sample(source, x, y)
    wash = texel / np.array(base)
    return np.where(texel[..., 2:] > 154, 1., np.clip(wash, .34, 1.53))


def fabric(panel, source, x, front, v):
    """Tailor the folds from one strip per component. No side-view pixels are used."""
    if panel == "leg":
        y = 421 + v*369
        h = [386, 455, 482, 568, 612, 655, 690, 754, 792, 817]
        # Keep the source strip inside the pocket seam. The kneepad belongs to the trouser panel.
        left = np.interp(y, h, [346, 335, 338, 348, 351, 349, 351, 354, 362, 365])
        right = np.interp(y, h, [372, 385, 386, 391, 404, 405, 403, 413, 411, 409])
        fy = cut(source, left+(right-left)*(.5+.5*x), y, (89, 64, 69))
        # The bag covers the outer right hip on the back panel. Take the other leg
        # and follow its centre through the knee rather than copying the bag twice.
        center = np.interp(y, [421, 469, 565, 645, 719, 790], [1171, 1174, 1167, 1161, 1146, 1140])
        by = cut(source, center - x*25, y, (89, 64, 69))
        paint = np.where(front[..., None] > 0, fy, by)
        # Keep the stitched geometry legible over the painted crease. Cut the
        # contrast at the hips where the two strips otherwise form a dark X.
        strength = .2+.51*ramp(.39,.73,v)
        return 1+(paint-1)*strength[...,None]
    if panel == "shirt":
        y = 173 + v*175
        # Sample the clear half of the back either side of the diagonal strap.
        seam = 1166 + (y-173)*.53
        xx = 1215 + (14+np.abs(x)*27) * np.where(seam < 1215, 1, -1)
        mid = cut(source, xx, y, (122, 114, 85))
        return np.where((y < 227)[..., None], 1., mid)
    if panel == "sleeve":
        y = 188 + v*129
        h = [188, 219, 252, 280, 293, 302, 318, 338]
        center = np.interp(y, h, [245, 246, 242, 235, 231, 228, 223, 219])
        half = np.interp(y, h, [7, 17, 18, 19, 21, 21, 18, 10])
        return cut(source, center + x*half, y, (115, 106, 82))
    if panel == "gaiter":
        y = 804+v*129
        h = [794, 816, 856, 882, 900, 921, 947]
        half = np.interp(y, h, [20, 23, 21, 23, 23, 17, 15])
        # The studs and straps are separate geometry. Keep their painted shadows off the back.
        back = np.interp(y, [804, 835, 880, 899, 933], [1139, 1138, 1135, 1136, 1137])
        leather = cut(source, back + x*half*.86, y, (163, 120, 78))
        return leather.mean(axis=2, keepdims=True)
    raise ValueError(f"unknown pattern {panel}")


def pattern(panel, source, u, v):
    a = tau*(u-.5)
    x, front = np.sin(a), np.cos(a)
    # Fixed, layered frequencies read as brush marks rather than per-frame noise.
    grain = np.sin(367*u+7*np.sin(29*v)) * np.sin(311*v+13*np.sin(22*u))
    if panel == "neutral":
        return np.ones((*u.shape, 3))
    if panel == "lock":
        flow = a + .09*np.sin(6*v+2*a) + .038*np.sin(13*v+a)
        # A broken band of light catches the bend, with short strokes staggered
        # along the grain. The long ink marks thin out before the tips.
        glint = v-.305-.032*np.sin(4*flow)-.012*np.sin(11*flow)
        fleck = np.sin(7*flow+.4)+.48*np.sin(22*flow+9*v)+.26*np.cos(39*flow)
        highlight = ramp(.024, .012, abs(glint)-.027*fleck) * ramp(-.56,.36,fleck)
        filament = stroke(np.sin(9*flow+v),.25)*stroke(glint,.096)
        # Split the ends of the broad glint into fine, tapered points.
        sparkle = stroke(np.sin(15*flow+.55),.28)*stroke(glint+.045*np.cos(6*flow),.044)
        edge = stroke(abs(np.cos(flow))-.28, .088)
        part = stroke(np.sin(2*flow+v), .052)*ramp(.3,.72,v)
        strands = stroke(np.sin(5*flow+2*v), .105)*ramp(-.5,.4,np.cos(12*v+3*flow))
        shadow = ramp(-.18, -.07, -np.cos(flow+.4))
        value = 1.045 + .026*grain - .49*edge - .39*part - .3*strands - .195*shadow
        return value[...,None] + (.74*highlight+.33*filament+.38*sparkle)[...,None]*[.54, .52, .43]
    if panel in ("leather", "strap", "pocket"):
        scuff = .048*np.sin(67*u+14*np.sin(6*v))*np.cos(21*v+9*x)
        edge = abs(x) - (.82 if panel == "strap" else .72)
        stitch = stroke(edge,.029) * ramp(-.5,.4,np.cos(v*tau*27))
        value = 1 + scuff + .042*grain - .27*stroke(edge-.065,.037) + .47*stitch
        if panel == "pocket":
            value -= .29*stroke(v-.3+.045*x*x,.013) + .18*stroke(x,.035)
        return value[..., None] * [1.02, 1., .98]
    weave = .024*grain + .026*np.cos(1100*u+208*v) + .018*np.cos(620*u-620*v)
    if panel == "canvas":
        edge = stroke(abs(v-.06),.016) + stroke(abs(v-.94),.016)
        stitch = (stroke(abs(v-.095),.009) + stroke(abs(v-.905),.009)) * ramp(-.4,.4,np.cos(u*tau*44))
        return (1 + weave + .06*np.sin(5*a+2*v) - .18*edge + .18*stitch)[..., None] * [1., 1., 1.]
    paint = fabric(panel, source, x, front, v)
    seam = stroke(abs(x)-.819,.018)
    stitch = stroke(abs(x)-.77,.013)*ramp(-.4,.4,np.cos(v*tau*38))
    detail = 1 + weave - .34*seam + .32*stitch
    if panel == "shirt":
        yoke = .203 + .12*abs(x) - .083*x*x
        detail *= .64+.36*ramp(yoke-.005,yoke+.005,v)
        detail += .29*stroke(v-yoke+.014,.004) - .34*stroke(v-yoke,.008)
    return (1 + (paint-1)*ramp(.01,.38,abs(front))[...,None])*detail[...,None]


def artwork(path, width=WIDTH, height=HEIGHT):
    """Read an opaque sRGB illustration once, in top-left pixel coordinates."""
    image = bpy.data.images.load(str(path))
    try:
        if tuple(image.size) != (width, height):
            raise ValueError(f"{path}: expected {width} by {height} pixels")
        pixels = np.empty((height, width, 4), np.float32)
        image.pixels.foreach_get(pixels.ravel())
        if not (pixels[..., 3] == 1).all():
            raise ValueError(f"{path}: transparent artwork has no base pigment")
        return pixels[::-1, :, :3] * 255
    finally:
        bpy.data.images.remove(image)


def summer_wash(panel, u, v):
    """Reuse the field pattern pieces for fine knits, straw and the woven hem."""
    grain = .036*np.sin(307*v+2*np.sin(tau*u*6))*np.cos(tau*u*71+4*v)
    if panel == "leg":
        edge = v-.894
        vine = .008*np.sin(32*tau*u)
        motif = stroke(edge-vine,.006) + .76*stroke(abs(edge)-.023,.004)
        value = 1+grain+.05*np.cos(16*tau*u+v)-.36*stroke(edge,.031)
        return value[...,None] + motif[...,None]*[.28,.97,1.26]
    if panel == "shirt":
        bust = .395+.057*np.cos(tau*u*2)
        tuck = .78+.064*np.sin(2*tau*u+.5)+.018*np.sin(5*tau*u-.7)
        value = 1+grain-.23*stroke(v-bust,.074)+.12*stroke(v-bust+.127,.086)
        value -= .16*stroke(v-tuck,.017) + .13*stroke(v-tuck-.07,.023)
        value += .13*stroke(v-tuck+.034,.026)
    elif panel == "gaiter":
        value = 1+.115*np.cos(tau*v*27+.24*np.sin(84*tau*u))+.04*np.sin(113*tau*u)
    else:
        value = 1+grain+.057*np.cos(54*tau*u)-.24*stroke(abs(u-.5)-.48,.004)
    return value[...,None]*[1.,1.,1.]


def faire_wash(panel, u, v, folds):
    """Align the needlework with the skirt panels and paint creases along the sleeves."""
    a = tau*u
    grain = .024*np.sin(377*u+4*np.sin(41*v))*np.sin(316*v)
    if panel == "gaiter":
        shade = 1+grain+.12*np.cos(92*a)-.28*stroke(v-.08,.021)-.3*stroke(v-.91,.024)
    elif panel == "leg":
        crease = np.cos(a*folds)
        shade = 1+grain-.34*stroke(crease+.91,.13)+.085*stroke(crease-.77,.2)
        shade -= .32*stroke(v-.93,.024)+.33*stroke(v-.983,.004)
        edge = v-.931 + .008*np.cos(folds*a)
        braid = stroke(edge,.0025) + .58*stroke(abs(edge)-.018,.0027)
        return shade[...,None] + braid[...,None]*[.56,.68,.28]
    elif panel == "shirt":
        side = np.sin(a)
        fold = v-.68-.14*abs(side)-.035*np.cos(a*4)
        shade = 1+grain-.16*stroke(fold,.024)+.12*stroke(fold-.044,.035)
        shade -= .19*stroke(v-.862+.021*np.sin(5*a),.019)
        shade += .08*np.cos(40*a+np.sin(11*v))*ramp(.68,.84,v)
        shade -= .17*stroke(abs(u-.5)-.49,.008)
    else:
        side = -np.sin(a)
        fold = v-.73+.13*side-.06*np.cos(a)
        turn = v-.84-.075*side
        shade = 1+grain+.045*np.cos(5*a+.6*np.sin(9*v))
        shade -= .29*stroke(fold,.024)*ramp(-.55,.37,side)+.18*stroke(turn,.019)
        shade += .18*stroke(fold-.049,.043)+.11*stroke(turn-.035,.027)
        shade -= .28*stroke(v-.936+.026*np.cos(5*a),.014)
        shade += .14*np.sin(9*a+3*v)*ramp(.78,.94,v)
    return shade[...,None]*[1.,1.,1.]


def silk(u, v):
    """Comb tapered strokes through the lock. A soft sheen survives pale dyes."""
    a = tau*u
    flow = a + .055*np.sin(7*v+2*a) + .026*np.sin(15*v+a)
    ribbon = v-.325-.049*np.sin(3*flow+.2)-.024*np.cos(8*flow)
    wisps = np.sin(17*flow+3*v) + .69*np.sin(27*flow-5*v)
    threads = stroke(np.sin(8*flow+1.6*v),.16)*ramp(-.3,.8,np.cos(5*flow+9*v))
    value = 1+.038*wisps-.14*threads-.074*stroke(np.cos(flow)-.16,.31)
    shine = stroke(ribbon,.102)*(.108+.041*wisps) + .055*stroke(ribbon,.037)
    return value[...,None] + shine[...,None]*[.79,.78,.85]


def tailored_wash(panel, u, v):
    """Paint crisp tailored seams, contrast topstitching, and garment folds for non-sheet outfits."""
    a = tau * (u - .5)
    x, front = np.sin(a), np.cos(a)
    grain = np.sin(367*u + 7*np.sin(29*v)) * np.sin(311*v + 13*np.sin(22*u))
    twill = .022*grain + .024*np.cos(960*u + 240*v) + .016*np.cos(540*u - 540*v)
    if panel == "leg":
        # Worsted wool pinstripe weave, crisp vertical press crease, side seams with topstitching,
        # plus hip drape, knee bend V-creases, and ankle stacking folds.
        pinstripe = .028 * np.cos(u * tau * 36)
        side_seam = stroke(abs(x) - .88, .016)
        side_stitch = (stroke(abs(x) - .845, .009) + stroke(abs(x) - .915, .009)) * ramp(-.4, .4, np.cos(v * tau * 46))
        press = stroke(x, .048) * ramp(.08, .22, v) * ramp(.96, .84, v)
        hip_fold = stroke(v - .14 - .045*abs(x), .022) * ramp(.2, .8, abs(front))
        knee1 = v - .49 + .042*abs(x) - .016*front
        knee2 = v - .555 - .032*abs(x) + .012*front
        knee_shadow = .26*stroke(knee1, .022) + .20*stroke(knee2, .018)
        knee_puff = .15*stroke(knee1 + .034, .030) + .11*stroke(knee2 - .028, .024)
        ankle_fold = .22*stroke(v - .875 + .018*np.cos(3*a), .016) + .16*stroke(v - .925 - .014*np.sin(2*a), .014)
        cuff_hem = .26*stroke(v - .955, .009) - .20*stroke(v - .935, .006)*ramp(-.4, .4, np.cos(u * tau * 38))
        shade = (1 + twill + pinstripe - .30*side_seam + .24*side_stitch + .09*press
                 - .15*hip_fold - knee_shadow + knee_puff - ankle_fold - cuff_hem)
        return shade[..., None] * [1., 1., 1.]
    if panel == "shirt":
        # Tailored coat/waistcoat/tunic: vertical princess seams, contrast topstitching,
        # soft bust contour, waist-cinch tension folds, front placket shadow, and hem stitch.
        rib = .022 * np.cos(u * tau * 42)
        side_seam = stroke(abs(x) - .86, .016)
        princess = stroke(abs(x) - .46, .014) * ramp(.12, .25, v) * ramp(.96, .86, v)
        p_stitch = stroke(abs(x) - .425, .008) * ramp(-.4, .4, np.cos(v * tau * 44)) * ramp(.14, .26, v)
        placket = stroke(x, .024) * ramp(.15, .55, front) * ramp(.18, .32, v)
        bust = v - .28 - .038*np.cos(2*a)
        waist = v - .50 + .026*np.sin(3*a)
        waist_fold = (.20*stroke(waist, .024) + .14*stroke(waist - .055, .018)
                      + .13*stroke(waist + .052, .018))
        waist_light = .11*stroke(waist - .028, .022) + .10*stroke(waist + .026, .022)
        hem_line = stroke(v - .95, .011)
        hem_stitch = stroke(v - .915, .007) * ramp(-.4, .4, np.cos(u * tau * 52))
        shade = (1 + twill + rib - .26*side_seam - .24*princess + .20*p_stitch - .18*placket
                 - .14*stroke(bust, .042) + .10*stroke(bust + .062, .048)
                 - waist_fold + waist_light - .24*hem_line + .22*hem_stitch)
        return shade[..., None] * [1., 1., 1.]
    if panel == "sleeve":
        # Tailored sleeve: clean outer seam, natural diagonal elbow creases, forearm drape, wrist cuff seam.
        outer_seam = stroke(abs(x) - .88, .016)
        outer_stitch = stroke(abs(x) - .84, .009) * ramp(-.4, .4, np.cos(v * tau * 40))
        elbow1 = v - .50 + .065*x - .024*np.cos(2*a)
        elbow2 = v - .58 - .052*x + .018*np.cos(a)
        forearm = v - .74 + .035*np.sin(3*a)
        cuff_seam = stroke(v - .89, .012)
        cuff_stitch = stroke(v - .925, .008) * ramp(-.4, .4, np.cos(u * tau * 36))
        shade = (1 + twill - .24*outer_seam + .18*outer_stitch
                 - .24*stroke(elbow1, .024) + .14*stroke(elbow1 + .038, .032)
                 - .19*stroke(elbow2, .020) + .10*stroke(elbow2 - .030, .028)
                 - .14*stroke(forearm, .022) + .08*stroke(forearm + .028, .028)
                 - .24*cuff_seam + .20*cuff_stitch)
        return shade[..., None] * [1., 1., 1.]
    # Gaiter / leather boot shaft: fine leather grain, ankle flex creases, top cuff & sole-welt stitching.
    scuff = .038*np.sin(64*u + 12*np.sin(5*v)) * np.cos(19*v + 7*x)
    back_seam = stroke(x, .018) * ramp(.2, .6, -front)
    top_welt = stroke(v - .065, .014)
    top_stitch = stroke(v - .105, .009) * ramp(-.4, .4, np.cos(u * tau * 34))
    flex1 = stroke(v - .50 + .025*np.cos(2*a), .022)
    flex2 = stroke(v - .60 - .020*np.cos(2*a), .018)
    sole_welt = stroke(v - .90, .014)
    sole_stitch = stroke(v - .86, .009) * ramp(-.4, .4, np.cos(u * tau * 38))
    shade = (1 + .030*grain + scuff - .22*back_seam - .24*top_welt + .26*top_stitch
             - .22*flex1 + .12*stroke(v - .46 + .025*np.cos(2*a), .026)
             - .17*flex2 - .26*sole_welt + .26*sole_stitch)
    return shade[..., None] * [1.02, 1., .98]


def bodice_wash(panel, u, v):
    """Paint a fitted cropped jacket: princess seams curving over the bust and soft shading under it.

    The coat wash places waist and bust folds for a long garment. On a cropped bodice those land across
    the chest as horizontal bands, so this wash has no horizontal folds.
    """
    a = tau * (u - .5)
    x, front = np.sin(a), np.cos(a)
    grain = np.sin(367*u + 7*np.sin(29*v)) * np.sin(311*v + 13*np.sin(22*u))
    twill = .020*grain + .016*np.cos(960*u + 240*v)
    if panel == "sleeve":
        outer_seam = stroke(abs(x) - .88, .016)
        stitch = stroke(abs(x) - .84, .009) * ramp(-.4, .4, np.cos(v * tau * 40))
        shade = 1 + twill - .20*outer_seam + .16*stitch + .05*front
        return shade[..., None] * [1., 1., 1.]
    # The bolero's levels run from the collar (v = 0) to the hem (v = 1); work in height from the hem instead.
    v = 1 - v
    # The seam swings out over the bust and back in at the waist.
    seam_x = .40 + .12*np.exp(-((v - .55) / .20)**2) - .04*ramp(.6, 1., v)
    princess = stroke(abs(x) - seam_x, .012) * ramp(.05, .15, v) * ramp(.95, .85, v)
    p_stitch = stroke(abs(x) - seam_x + .03, .007) * ramp(-.4, .4, np.cos(v * tau * 44)) * ramp(.05, .15, v)
    side_seam = stroke(abs(x) - .86, .016)
    lobe = np.exp(-((abs(x) - .50) / .20)**2) * ramp(.2, .6, front)
    highlight = .07 * lobe * np.exp(-((v - .60) / .12)**2)
    under = .08 * lobe * np.exp(-((v - .44 + .04*np.cos(2*a)) / .05)**2)
    hem_stitch = stroke(v - .06, .007) * ramp(-.4, .4, np.cos(u * tau * 52))
    shade = 1 + twill - .22*princess + .16*p_stitch - .22*side_seam + highlight - under + .18*hem_stitch
    return shade[..., None] * [1., 1., 1.]


def festival_wash(panel, u, v):
    """Paint rich deep-indigo tailored drape folds for Mira's River Festival skirt (3D gold waves sit on top)."""
    if panel in ("shirt", "sleeve"):
        return bodice_wash(panel, u, v)
    if panel != "leg":
        return tailored_wash(panel, u, v)
    a = tau * (u - .5)
    grain = np.sin(367 * u + 7 * np.sin(29 * v)) * np.sin(311 * v + 13 * np.sin(22 * u))
    twill = .020 * grain + .018 * np.cos(880 * u + 220 * v)
    # Soft flowing indigo skirt drape folds & subtle dark hem shadow so the 3D golden river embroidery pops.
    drape = .10 * np.sin(10 * a + .4) * ramp(.15, .85, v) + .05 * np.cos(6 * a - .5) * ramp(.25, .90, v)
    hem_shadow = .16 * stroke(v - .965, .012)
    shade = 1 + twill + drape - hem_shadow
    return shade[..., None] * [1., 1., 1.]


def silk_rich(u, v):
    """Layered lustrous hair strands with fine flyaway grain, deep parting crevices and dual sheen ribbons."""
    a = tau * u
    flow = a + .062 * np.sin(7 * v + 2 * a) + .030 * np.sin(15 * v + a)
    ribbon1 = v - .30 - .046 * np.sin(3 * flow + .25) - .022 * np.cos(8 * flow)
    ribbon2 = v - .66 - .038 * np.sin(4 * flow - .5) - .018 * np.cos(10 * flow)
    wisps = np.sin(19 * flow + 3 * v) + .72 * np.sin(31 * flow - 5 * v) + .38 * np.cos(47 * flow + 7 * v)
    threads = stroke(np.sin(9 * flow + 1.8 * v), .14) * ramp(-.35, .80, np.cos(5 * flow + 9 * v))
    fine_part = stroke(np.sin(4 * flow + 1.1 * v), .07) * ramp(.08, .52, v) * ramp(.96, .74, v)
    value = 1.02 + .046 * wisps - .20 * threads - .15 * fine_part - .11 * stroke(np.cos(flow) - .14, .28)
    shine1 = stroke(ribbon1, .088) * (.17 + .068 * wisps) + .095 * stroke(ribbon1, .030)
    shine2 = stroke(ribbon2, .072) * (.09 + .035 * wisps)
    return value[..., None] + (shine1 + shine2)[..., None] * [.82, .80, .86]


def polished_tailored_wash(panel, u, v):
    """Refined tailored wool, fine topstitching and sculpted drape without coarse hem dots."""
    a = tau * (u - .5)
    x, front = np.sin(a), np.cos(a)
    grain = np.sin(367*u + 7*np.sin(29*v)) * np.sin(311*v + 13*np.sin(22*u))
    twill = .018*grain + .020*np.cos(1040*u + 260*v) + .014*np.cos(580*u - 580*v)
    if panel == "leg":
        pinstripe = .020 * np.cos(u * tau * 44)
        side_seam = stroke(abs(x) - .89, .013)
        side_stitch = (stroke(abs(x) - .865, .006) + stroke(abs(x) - .915, .006)) * ramp(-.35, .45, np.cos(v * tau * 58))
        press = stroke(x, .042) * ramp(.06, .20, v) * ramp(.96, .84, v)
        hip_fold = stroke(v - .12 - .040*abs(x), .020) * ramp(.2, .8, abs(front))
        knee_shadow = .14*stroke(v - .49 + .035*abs(x) - .012*front, .024) + .11*stroke(v - .56 - .026*abs(x), .020)
        knee_puff = .08*stroke(v - .455 + .035*abs(x), .030)
        hem_line = .18*stroke(v - .968, .008)
        shade = (1 + twill + pinstripe - .24*side_seam + .14*side_stitch + .11*press
                 - .12*hip_fold - knee_shadow + knee_puff - hem_line)
        return shade[..., None] * [1., 1., 1.]
    if panel == "shirt":
        herringbone = .016 * np.cos(u * tau * 56) * np.sin(v * tau * 42)
        side_seam = stroke(abs(x) - .87, .013)
        princess = stroke(abs(x) - .46, .011) * ramp(.10, .24, v) * ramp(.97, .88, v)
        p_stitch = stroke(abs(x) - .438, .0055) * ramp(-.35, .45, np.cos(v * tau * 58)) * ramp(.12, .24, v)
        placket = stroke(x, .020) * ramp(.18, .55, front) * ramp(.16, .30, v)
        bust = v - .27 - .036*np.cos(2*a)
        waist = v - .49 + .022*np.sin(3*a)
        waist_fold = .16*stroke(waist, .022) + .11*stroke(waist - .052, .018) + .10*stroke(waist + .048, .018)
        waist_light = .09*stroke(waist - .026, .022) + .08*stroke(waist + .024, .022)
        hem_line = stroke(v - .965, .008)
        hem_stitch = stroke(v - .946, .004) * ramp(-.35, .45, np.cos(u * tau * 72))
        shade = (1 + twill + herringbone - .22*side_seam - .20*princess + .12*p_stitch - .15*placket
                 - .12*stroke(bust, .042) + .09*stroke(bust + .058, .046)
                 - waist_fold + waist_light - .18*hem_line + .09*hem_stitch)
        return shade[..., None] * [1., 1., 1.]
    if panel == "sleeve":
        outer_seam = stroke(abs(x) - .89, .013)
        outer_stitch = stroke(abs(x) - .86, .006) * ramp(-.35, .45, np.cos(v * tau * 54))
        elbow1 = v - .50 + .062*x - .022*np.cos(2*a)
        elbow2 = v - .58 - .048*x + .016*np.cos(a)
        forearm = v - .75 + .030*np.sin(3*a)
        cuff_seam = stroke(v - .90, .010)
        cuff_stitch = stroke(v - .928, .005) * ramp(-.35, .45, np.cos(u * tau * 50))
        shade = (1 + twill - .20*outer_seam + .11*outer_stitch
                 - .20*stroke(elbow1, .024) + .12*stroke(elbow1 + .038, .032)
                 - .16*stroke(elbow2, .020) + .09*stroke(elbow2 - .030, .028)
                 - .12*stroke(forearm, .022) + .07*stroke(forearm + .028, .028)
                 - .20*cuff_seam + .11*cuff_stitch)
        return shade[..., None] * [1., 1., 1.]
    return tailored_wash(panel, u, v)


def bake(source, complexion, *, summer=False, faire_folds=0, plaid=None, festival=False, polished=False):
    """Pin the UV texture inside the editable blend for the normal offline exporter."""
    atlas = np.ones((HEIGHT, WIDTH, 4), dtype=np.float32)
    for key, (left, top, width, height) in PANELS.items():
        v, u = np.indices((height, width))
        u = np.clip((u+.5-PAD)/(width-2*PAD), 0, 1)
        v = np.clip((v+.5-PAD)/(height-2*PAD), 0, 1)
        # Broad fabric washes compress well on a coarser scale. Keep the full
        # channel precision for soft transitions on the cheek and under the brow.
        if key == "skin":
            pigment = np.round(complexion(u, v)*128)
        elif plaid and key == "shirt":
            pigment = np.round(plaid(u,v)*32)*4
        elif plaid and key == "leg":
            wash = polished_tailored_wash("leg", u, v) if polished else tailored_wash("leg", u, v)
            pigment = np.round(wash*32)*4
        elif (faire_folds or plaid or (source is None and not summer)) and key == "lock":
            pigment = np.round((silk_rich(u, v) if polished else silk(u, v))*64)*2
        elif source is None and key in ("leg", "shirt", "sleeve", "gaiter"):
            if summer:
                wash = summer_wash(key,u,v)
            elif festival:
                wash = festival_wash(key,u,v)
            elif faire_folds:
                wash = faire_wash(key,u,v,faire_folds)
            elif plaid:
                wash = polished_tailored_wash(key,u,v) if polished else tailored_wash(key,u,v)
            else:
                wash = polished_tailored_wash(key,u,v) if polished else tailored_wash(key,u,v)
            pigment = np.round(wash*32)*4
        else:
            pigment = np.round(pattern(key, source, u, v)*32)*4
        atlas[top:top+height, left:left+width, :3] = np.clip(pigment/255, 0, 1)
    texture = bpy.data.images.new("Tailored ink", width=WIDTH, height=HEIGHT, alpha=False)
    texture.pixels.foreach_set(atlas[::-1].ravel())
    texture.use_fake_user = True
    # Pack lossless WebP: Blender writes WebP at quality 100 without loss, at about 40% of the PNG size.
    # `pack()` keeps a generated image as PNG, so save the file first and pack that.
    path = os.path.join(tempfile.mkdtemp(), "detail.webp")
    texture.file_format = "WEBP"
    texture.filepath_raw = path
    texture.save(quality=100)
    texture.source = "FILE"
    texture.filepath = path
    texture.reload()
    texture.pack()
    return texture.name
