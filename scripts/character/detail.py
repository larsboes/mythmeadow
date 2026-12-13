"""Bake garment-local ink washes. Mid-grey leaves the dyed vertex pigment unchanged."""

from math import tau

import bpy
import numpy as np

# Width and height match the runtime's existing texture staging canvas. Insets keep
# bilinear samples on their island, even along the back seam of a tapered sleeve.
WIDTH, HEIGHT = 1536, 1024
PANELS = {
    "leg": (0, 0, 512, 512), "shirt": (512, 0, 512, 256), "sleeve": (512, 256, 512, 256),
    "gaiter": (1024, 0, 512, 256), "lock": (1024, 256, 512, 256),
    "skin": (0, 512, 512, 256), "leather": (512, 512, 512, 256), "canvas": (1024, 512, 512, 256),
    "neutral": (0, 768, 512, 256), "pocket": (512, 768, 512, 256), "strap": (1024, 768, 512, 256),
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
    """Bilinear sample of the original front/back sheet, in illustration pixels."""
    i, j = x.astype(int), y.astype(int)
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
        return np.where(front[..., None] > 0, fy, by)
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
        flow = a + .055*np.sin(7*v+2*a) + .048*np.sin(11*v+a)
        # Broken highlights cross each lock. Long ink lines trace its edges.
        glint = v-.335-.055*np.sin(3*flow)-.034*np.sin(12*flow)
        fleck = ramp(.16, .63, np.sin(12*flow)+.53*np.cos(31*flow+11*v))
        highlight = stroke(glint, .023+.052*fleck)*fleck
        edge = stroke(abs(np.cos(flow))-.32, .06)
        part = stroke(np.sin(3*flow+v), .07)*ramp(.12,.62,v)
        shadow = ramp(-.12, .02, -np.cos(flow+.4))
        value = .99 + .03*np.cos(11*flow) - .39*edge - .22*part - .16*shadow
        return value[...,None] + highlight[...,None]*[.70, .62, .48]
    if panel == "skin":
        # A narrow plane at the temple turns inward at the jaw.
        cheek = abs(x+.04) - .89 + .09*ramp(.68,.84,v)
        shade = ramp(-.026,.028,cheek)*ramp(.48,.62,v)
        # Sparse pigment on the bridge and cheeks. Never wrap it round to the back.
        freckles = np.zeros_like(u)
        for cx, cy, width in [(-.65,.628,.016),(-.54,.645,.021),(-.44,.628,.014),
                              (-.25,.632,.016),(-.15,.608,.013),(.08,.635,.014),
                              (.28,.613,.015),(.47,.637,.018),(.54,.62,.013),(.61,.63,.022)]:
            freckles += stroke(x-cx, width)*stroke(v-cy, .006)
        value = 1 - .15*shade - .13*freckles*ramp(.4,.6,front)
        return value[...,None]*[1., 1., 1.]
    if panel in ("leather", "strap", "pocket"):
        scuff = .048*np.sin(67*u+14*np.sin(6*v))*np.cos(21*v+9*x)
        edge = abs(x) - (.82 if panel == "strap" else .72)
        stitch = stroke(edge,.029) * ramp(-.5,.4,np.cos(v*tau*27))
        value = 1 + scuff + .042*grain - .27*stroke(edge-.065,.037) + .47*stitch
        if panel == "pocket":
            value -= .29*stroke(v-.3+.045*x*x,.013) + .18*stroke(x,.035)
        return value[..., None] * [1.02, 1., .98]
    weave = .022*grain + .023*np.cos(1100*u+208*v)
    if panel == "canvas":
        return (1 + weave + .08*np.sin(5*a+2*v))[..., None] * [1., 1., 1.]
    paint = fabric(panel, source, x, front, v)
    seam = stroke(abs(x)-.819,.018)
    stitch = stroke(abs(x)-.77,.013)*ramp(-.4,.4,np.cos(v*tau*38))
    detail = 1 + weave - .34*seam + .32*stitch
    if panel == "shirt":
        yoke = .203 + .12*abs(x) - .083*x*x
        detail *= .64+.36*ramp(yoke-.005,yoke+.005,v)
        detail += .29*stroke(v-yoke+.014,.004) - .34*stroke(v-yoke,.008)
    return (1 + (paint-1)*ramp(.01,.38,abs(front))[...,None])*detail[...,None]


def turnaround(sheet):
    """Read the front and back artwork once, in top-left pixel coordinates."""
    image = bpy.data.images.load(str(sheet))
    if tuple(image.size) != (WIDTH, HEIGHT):
        raise ValueError("unexpected turnaround layout")
    pixels = np.empty(WIDTH*HEIGHT*4, np.float32)
    image.pixels.foreach_get(pixels)
    source = pixels.reshape(HEIGHT, WIDTH, 4)[::-1, :, :3] * 255
    bpy.data.images.remove(image)
    return source


def bake(source):
    """Pin the UV texture inside the editable blend for the normal offline exporter."""
    atlas = np.ones((HEIGHT, WIDTH, 4), dtype=np.float32)
    for key, (left, top, width, height) in PANELS.items():
        v, u = np.indices((height, width))
        u = np.clip((u+.5-PAD)/(width-2*PAD), 0, 1)
        v = np.clip((v+.5-PAD)/(height-2*PAD), 0, 1)
        wash = pattern(key, source, u, v)
        atlas[top:top+height, left:left+width, :3] = np.clip(np.round(wash*32)*4/255, 0, 1)
    texture = bpy.data.images.new("Tailored ink", width=WIDTH, height=HEIGHT, alpha=False)
    texture.pixels.foreach_set(atlas[::-1].ravel())
    texture.use_fake_user = True
    texture.pack()
    return texture.name
