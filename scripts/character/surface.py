"""Painted surfaces in the game's rest space (Y up, +Z toward the viewer)."""

from math import cos, pi, sin, tau

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from detail import uv


def rgb(hex_code):
    return Vector(bytes.fromhex(hex_code)) / 255


def mix(a, b, amount):
    return a.lerp(b, max(0, min(1, amount)))


def section_at(sections, y):
    if y <= sections[0][0]:
        return sections[0][1:]
    for a, b in zip(sections, sections[1:]):
        if y <= b[0]:
            t = (y - a[0]) / (b[0] - a[0])
            return tuple(u + (v - u) * t for u, v in zip(a[1:], b[1:]))
    return sections[-1][1:]


class Part:
    """One editable Blender object. Keep pigment on the surface that owns it."""

    def __init__(self, name, dye=None, binding="body", panel="neutral", *, hair_trim=False):
        self.hair_trim = hair_trim
        self.panel = panel
        self.uvs = []
        self.binding = binding
        self.name = name
        self.dye = dye
        # Scales the baked occlusion wash. Layered hair ribbons darken each other; lower it there.
        self.occlusion = 1.
        self.points = []
        self.colors = []
        self.faces = []

    def vertex(self, point, color):
        self.points.append((point[0], -point[2], point[1]))
        self.colors.append(tuple(max(0., min(1., c)) for c in color) + (1.,))

    def rings(self, rows, panel, levels, mirror=False, *, capped=True, open_hem=False):
        start = len(self.points)
        panel = panel or self.panel
        for i, row in enumerate(rows):
            width = len(row)
            for point, color in row:
                self.vertex(point, color)
            if i:
                a = start + (i - 1) * width
                for j in range(width):
                    b, c = a + j, a + (j + 1) % width
                    self.faces.append((b, c, c + width, b + width))
                    # Split loop UVs down the back. Do not interpolate from U=1 to U=0.
                    left = ((j + width//2) % width) / width
                    right = left + 1/width
                    if mirror:
                        left, right = 1-left, 1-right
                    bottom, top = levels[i-1:i+1]
                    self.uvs.extend([uv(panel, left, bottom), uv(panel, right, bottom),
                                     uv(panel, right, top), uv(panel, left, top)])
        if not capped:
            return
        # A turned hem has an inner lip, not a disk through the legs. Keep the neck closed.
        if not open_hem:
            self.faces.append(tuple(reversed(range(start, start + width))))
            self.uvs.extend([uv("neutral", .5, .5)] * width)
        self.faces.append(tuple(range(len(self.points) - width, len(self.points))))
        self.uvs.extend([uv("neutral", .5, .5)] * width)

    def loft(self, sections, color, sides=20, sculpt=None, panel=None, mirror=False, *, open_hem=False):
        """Sections run from feet to crown: height, half-width, depth, center X and Z, pigment value."""
        rows = []
        for i, (y, w, d, x, z, value) in enumerate(sections):
            row = []
            for j in range(sides):
                a = tau * j / sides
                point = Vector((x + w * sin(a), y, z + d * cos(a)))
                pigment = color * (value * (.9 + .1 * cos(a + .45)))
                row.append(sculpt(point, pigment, a, i) if sculpt else (point, pigment))
            rows.append(row)
        lo = min(s[0] for s in sections) if open_hem else sections[0][0]
        hi = sections[-1][0]
        self.rings(rows, panel, [(hi-s[0])/(hi-lo) for s in sections], mirror, open_hem=open_hem)

    def oval(self, center, radii, color, sides=12, steps=7, sculpt=None):
        x, y, z = center
        w, h, d = radii
        # Small end rings instead of collapsed poles: the exporter keeps face normals finite.
        angles = [(i / steps - .5) * (pi - .16) for i in range(steps + 1)]
        self.loft([(y + h * sin(a), w * cos(a), d * cos(a), x, z, .98 + .15 * sin(a))
                   for a in angles], color, sides, sculpt)

    def stroke(self, guide, width, color, *, depth=1., sides=7, steps=2, brush=None, panel=None, normal=None):
        """Sweep a tapered elliptical nib along a Catmull-Rom guide without twisting at bends.

        normal(point) turns the nib's flat side to a surface at every sample, so a hair sheet lies on
        the head. depth scales the nib along that normal.
        """
        widths = width if isinstance(width, (list, tuple)) else [width] * len(guide)
        controls = [Vector((*p, r)) for p, r in zip(guide, widths, strict=True)]
        samples = []
        for i in range(len(guide) - 1):
            a, b = controls[max(0, i - 1)], controls[i]
            c, d = controls[i + 1], controls[min(len(guide) - 1, i + 2)]
            for j in range(steps):
                u = j / steps
                samples.append(b + .5 * u * (c - a + u * (2*a - 5*b + 4*c - d + u * (3*(b-c) + d-a))))
        samples.append(controls[-1])
        rows = []
        front = Vector((0, 0, 1))
        for i, sample in enumerate(samples):
            tangent = (samples[min(len(samples)-1, i+1)] - samples[max(0, i-1)]).xyz.normalized()
            if normal:
                lay = Vector(normal(sample.xyz))
                lay -= tangent * lay.dot(tangent)
                if lay.length > 1e-6:
                    front = lay.normalized()
            if abs(front.dot(tangent)) > .999:
                front = tangent.orthogonal().normalized()
            across = tangent.cross(front).normalized()
            front = across.cross(tangent)
            row = []
            for j in range(sides):
                a = tau * j / sides
                vector = sin(a) * across + cos(a) * depth * front
                point = sample.xyz + max(.0007, sample.w) * vector
                tint = color * (.84 + .18 * cos(a + .35))
                if brush:
                    tint = brush(i / (len(samples) - 1), a, tint)
                row.append((point, tint))
            rows.append(row)
        self.rings(rows, panel, [i / (len(rows)-1) for i in range(len(rows))])

    def patch(self, rows, panel="neutral", levels=None):
        """Lay an open grid of painted quads on a surface, without tube caps or a back seam."""
        width = len(rows[0])
        for i, row in enumerate(rows):
            if len(row) != width:
                raise ValueError(f"Unequal patch rows: {self.name}")
            for j, (point, color) in enumerate(row):
                index = len(self.points)
                self.vertex(point, color)
                if i and j:
                    self.faces.append((index-width-1, index-width, index, index-1))
                    if levels is None:
                        self.uvs.extend([uv("neutral", .5, .5)]*4)
                    else:
                        u, v = (j-1)/(width-1), j/(width-1)
                        self.uvs.extend(uv(panel, x, y) for x, y in (
                            (u, levels[i-1]), (v, levels[i-1]), (v, levels[i]), (u, levels[i])))

    def fit_head(self, scale):
        """Fit the hair and skull together. Lower the crown without shifting the eyes."""
        def height(z):
            return 3.15 + (z-3.15 - .14*max(0., z-2.82))*scale
        self.points = [(x*scale, y*scale, height(z)) for x, y, z in self.points]

    def build(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.points, [], self.faces, shade_flat=False)
        if mesh.validate():
            raise ValueError(f"Invalid surface: {self.name}")
        layer = mesh.uv_layers.new(name="Tailoring", do_init=False)
        for corner, coord in zip(layer.data, self.uvs, strict=True):
            corner.uv = coord
        attr = mesh.color_attributes.new(name="Pigment", type="FLOAT_COLOR", domain="POINT")
        for dst, rgba in zip(attr.data, self.colors, strict=True):
            dst.color_srgb = rgba
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        rule = {"match": obj.name, "role": self.dye or "fixed", "piece": self.binding}
        if self.hair_trim and self.binding == "body":
            rule["hair_trim"] = True
        return rule


def shade_seams(parts, surroundings=()):
    """Bake a short, soft occlusion wash. Use fixed directions so repeat exports agree."""
    vertices, faces = [], []
    for part in (*parts, *surroundings):
        offset = len(vertices)
        vertices.extend(part.points)
        faces.extend(tuple(offset + i for i in face) for face in part.faces)
    surface = BVHTree.FromPolygons(vertices, faces)
    rays = []
    for i in range(48):
        h = (i + .5)/24 - 1
        radius = (1 - h*h)**.5
        a = i * 2.39996323
        rays.append(Vector((radius * cos(a), radius * sin(a), h)))
    for part in parts:
        mesh = bpy.data.objects[part.name].data
        paint = mesh.color_attributes["Pigment"].data
        strengths = np.empty(len(paint))
        for index, vertex in enumerate(mesh.vertices):
            normal = vertex.normal
            origin = vertex.co + .003 * normal
            shadow = 0.
            for ray in rays:
                cosine = normal.dot(ray)
                if cosine <= 0:
                    continue
                distance = surface.ray_cast(origin, ray, .125)[3]
                if distance is not None:
                    shadow += cosine * (1 - distance/.125)
            # Keep some warm reflected light in creases, particularly under the fringe.
            strengths[index] = min(1., shadow / (len(rays)/4)) * part.occlusion
        # Write all colors at once: a per-vertex `color_srgb` write costs more than the ray casts.
        # The bulk setter converts exactly like the per-vertex one.
        rgba = np.empty(4 * len(paint), dtype=np.float32)
        paint.foreach_get("color_srgb", rgba)
        rgba = rgba.reshape(-1, 4).astype(np.float64)
        rgba[:, :3] *= 1 - np.outer(strengths, (.36, .47, .39))
        rgba[:, 3] = 1.
        paint.foreach_set("color_srgb", rgba.astype(np.float32).ravel())
