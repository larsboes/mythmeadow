"""Painted surfaces in the game's rest space (Y up, +Z toward the viewer)."""

from math import cos, pi, sin, tau

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def rgb(hex_code):
    return Vector(bytes.fromhex(hex_code)) / 255


def mix(a, b, amount):
    return a.lerp(b, max(0, min(1, amount)))


class Part:
    """One editable Blender object. Keep pigment on the surface that owns it."""

    def __init__(self, name, dye=None, binding="body"):
        self.binding = binding
        self.name = name
        self.dye = dye
        self.points = []
        self.colors = []
        self.faces = []

    def rings(self, rows):
        start = len(self.points)
        for i, row in enumerate(rows):
            width = len(row)
            for point, color in row:
                self.points.append((point[0], -point[2], point[1]))
                self.colors.append(tuple(max(0., min(1., c)) for c in color) + (1.,))
            if i:
                a = start + (i - 1) * width
                for j in range(width):
                    b, c = a + j, a + (j + 1) % width
                    self.faces.append((b, c, c + width, b + width))
        self.faces.append(tuple(reversed(range(start, start + width))))
        self.faces.append(tuple(range(len(self.points) - width, len(self.points))))

    def loft(self, sections, color, sides=20, sculpt=None):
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
        self.rings(rows)

    def oval(self, center, radii, color, sides=12, steps=7, sculpt=None):
        x, y, z = center
        w, h, d = radii
        # Small end rings instead of collapsed poles: the exporter keeps face normals finite.
        angles = [(i / steps - .5) * (pi - .16) for i in range(steps + 1)]
        self.loft([(y + h * sin(a), w * cos(a), d * cos(a), x, z, .98 + .15 * sin(a))
                   for a in angles], color, sides, sculpt)

    def stroke(self, guide, width, color, *, depth=1., sides=7, steps=2, brush=None):
        """Sweep a tapered elliptical nib along a Catmull-Rom guide without twisting at bends."""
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
        self.rings(rows)

    def build(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.points, [], self.faces, shade_flat=False)
        if mesh.validate():
            raise ValueError(f"Invalid surface: {self.name}")
        attr = mesh.color_attributes.new(name="Pigment", type="FLOAT_COLOR", domain="POINT")
        for dst, rgba in zip(attr.data, self.colors, strict=True):
            dst.color_srgb = rgba
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        return {"match": obj.name, "role": self.dye or "fixed", "piece": self.binding}


def shade_seams(parts):
    """Bake a short, soft occlusion wash. Use fixed directions so repeat exports agree."""
    vertices, faces = [], []
    for part in parts:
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
        for vertex, brush in zip(mesh.vertices, paint, strict=True):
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
            strength = min(1., shadow / (len(rays)/4))
            r, g, b, _ = brush.color_srgb
            brush.color_srgb = (r*(1-.36*strength), g*(1-.47*strength), b*(1-.39*strength), 1.)
