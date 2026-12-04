"""Sample authored, unlit paint and dye masks using Blender's bundled NumPy."""

import bpy
import numpy as np

ATLAS_SIZE = (1536, 1024)
# Match avatar-projection.ts: bottom of the model is near the atlas's sole row.
ATLAS_SCALE = 1004 / 3.16
SOLE = 1010
DYES = ("coat", "hair", "skin")


def smooth(lo, hi, values):
    if lo == hi:
        raise ValueError("a paint ramp needs distinct endpoints")
    t = np.clip((values - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def unit_rgb(value):
    rgb = np.asarray(value, dtype=float)
    if rgb.shape != (3,) or not np.isfinite(rgb).all() or np.any((rgb < 0) | (rgb > 1)):
        raise ValueError("RGB must have three channels in [0, 1]")
    return rgb


class Paint:
    def __init__(self):
        self.images = {}

    def image(self, name):
        image = bpy.data.images.get(name)
        if image is None or image.packed_file is None or len(image.packed_files) != 1:
            raise ValueError(f"expected a single packed image: {name!r}")
        return image

    def sample(self, name, uv):
        if name not in self.images:
            image = self.image(name)
            w, h = image.size
            if not (w and h):
                raise ValueError(f"empty image: {name!r}")
            data = np.empty(w * h * 4, dtype=np.float32)
            image.pixels.foreach_get(data)
            self.images[name] = data.reshape((h, w, 4))[:, :, :3]
        data = self.images[name]
        h, w, _ = data.shape
        if not np.isfinite(uv).all():
            raise ValueError(f"nonfinite UVs for {name!r}")
        x, y = np.clip(uv * [w, h] - .5, 0, [w - 1, h - 1]).T
        i, j = x.astype(int), y.astype(int)
        a, b = (x - i)[:, None], (y - j)[:, None]
        di, dj = np.minimum(i + 1, w - 1), np.minimum(j + 1, h - 1)
        return (data[j, i] * (1 - a) + data[j, di] * a) * (1 - b) + (data[dj, i] * (1 - a) + data[dj, di] * a) * b

    def atlas(self, name):
        image = self.image(name)
        if tuple(image.size) != ATLAS_SIZE:
            raise ValueError(f"{name!r} must use the runtime atlas dimensions {ATLAS_SIZE}")
        return image

    def atlas_colors(self, name, points, normals):
        """Vertex fallback for the same body projection used by the runtime."""
        w, h = self.atlas(name).size
        x, y, z = (points * ATLAS_SCALE).T
        y = SOLE - y
        nx, _, nz = normals.T
        head = 1 - smooth(143, 176, y)
        front = smooth(-.46, .46, nz) * (1 - head) + smooth(-13, 18, z) * head
        side = smooth(.46, .96, abs(nx))
        side *= 1 - .94 * smooth(74, 104, abs(x)) * smooth(300, 336, y) * (1 - smooth(516, 556, y))
        side *= 1 - .54 * smooth(440, 486, y) * (1 - smooth(764, 808, y))
        side *= 1 - .42 * smooth(144, 180, y) * (1 - smooth(435, 476, y))
        skin = (1 - smooth(32, 52, abs(x))) * smooth(46, 66, y) * (1 - smooth(156, 182, y)) * smooth(-10, 16, z)
        neck = (1 - smooth(22, 36, abs(x))) * smooth(134, 152, y) * (1 - smooth(178, 198, y)) * smooth(-.15, .35, nz)
        guard = np.maximum(skin, neck) * smooth(-.10, .28, nz)
        front = front * (1 - guard) + guard
        profile = (1 - smooth(12, 34, z)) * smooth(-46, -24, z) * smooth(.38, .84, abs(nx))
        side = (side * (1 - head) + profile * head) * (1 - guard)

        def panel(u):
            return self.sample(name, np.column_stack(((u + .5) / w, 1 - (y + .5) / h)))

        return (panel(323 + x) * front[:, None] + panel(1212 - x) * (1 - front[:, None])) * (1 - side[:, None]) + panel(756 + z) * side[:, None]

    def material_colors(self, mesh):
        """Read explicit image or RGB paint nodes, not a rendered lighting result."""
        colors = np.empty((len(mesh.loops), 3))
        slots = {}
        for face in mesh.polygons:
            slots.setdefault(face.material_index, []).extend(face.loop_indices)
        for slot, loops in slots.items():
            mat = mesh.materials[slot] if slot < len(mesh.materials) else None
            nodes = mat.node_tree.nodes if mat and mat.node_tree else ()
            images = [node.image for node in nodes if node.type == "TEX_IMAGE" and node.image]
            rgb = [node.outputs[0].default_value[:3] for node in nodes if node.type == "RGB"]
            if len(images) == 1:
                colors[loops] = self.uv_colors(mesh, images[0].name, loops)
            elif not images and len(rgb) == 1:
                colors[loops] = unit_rgb(rgb[0])
            else:
                raise ValueError(f"material slot {slot} needs one image or one RGB paint node; set explicit paint to disambiguate")
        return colors

    def uv_colors(self, mesh, name, loops):
        layer = mesh.uv_layers.active
        if layer is None:
            raise ValueError(f"no active UV layer for {name!r}")
        uv = np.array([layer.data[i].uv[:] for i in loops])
        return self.sample(name, uv)

    def attribute_colors(self, mesh, name, loop_vertices):
        """Read scene-linear FLOAT_COLOR RGB and return sRGB paint per mesh loop."""
        if not isinstance(name, str) or not name:
            raise ValueError("paint.attribute must name a Blender color attribute")
        attr = mesh.color_attributes.get(name)
        if attr is None:
            raise ValueError(f"missing color attribute {name!r} on evaluated mesh")
        if attr.data_type != "FLOAT_COLOR" or attr.domain not in {"POINT", "CORNER"}:
            raise ValueError(f"color attribute {name!r} must be FLOAT_COLOR on POINT or CORNER")
        rgba = np.empty((len(attr.data), 4), dtype=np.float32)
        attr.data.foreach_get("color", rgba.ravel())
        linear = rgba[:, :3].astype(float)
        if not np.isfinite(linear).all() or np.any((linear < 0) | (linear > 1)):
            raise ValueError(f"color attribute {name!r} must have finite scene-linear RGB in [0, 1]")
        # Inverse of the sRGB-to-linear COLOR_0 conversion in scripts/glb.ts.
        srgb = np.where(linear <= .0031308, 12.92 * linear, 1.055 * linear ** (1 / 2.4) - .055)
        return srgb[loop_vertices] if attr.domain == "POINT" else srgb

    def colors(self, spec, atlas, mesh, points, normals, loop_vertices):
        if spec == "material":
            return self.material_colors(mesh)
        if spec == "atlas":
            return self.atlas_colors(atlas, points, normals)[loop_vertices]
        if isinstance(spec, dict):
            if spec.keys() == {"color"}:
                return np.broadcast_to(unit_rgb(spec["color"]), (len(loop_vertices), 3))
            if spec.keys() == {"uv"}:
                return self.uv_colors(mesh, spec["uv"], range(len(loop_vertices)))
            if spec.keys() == {"atlas"}:
                return self.atlas_colors(spec["atlas"], points, normals)[loop_vertices]
            if spec.keys() == {"attribute"}:
                return self.attribute_colors(mesh, spec["attribute"], loop_vertices)
        raise ValueError(f"unknown paint specification: {spec!r}")


def masks(spec, points, colors):
    """Evaluate constant dye masks or multiply color and position ramps."""
    if spec.keys() - set(DYES):
        raise ValueError(f"unknown dye channels: {spec.keys() - set(DYES)}")
    x, y, z = (points * ATLAS_SCALE).T
    coords = {"x": x, "abs_x": abs(x), "y": SOLE - y, "z": z}
    brightness = colors.mean(axis=1)
    hue = colors / np.maximum(.004, brightness)[:, None]
    result = np.empty_like(colors)
    for i, channel in enumerate(DYES):
        rule = spec.get(channel, 0)
        if isinstance(rule, (int, float)) and 0 <= rule <= 1:
            result[:, i] = rule
            continue
        if not isinstance(rule, dict) or rule.keys() - {"rgb", "similarity", "brightness", "ramps"}:
            raise ValueError(f"bad {channel} mask: {rule!r}")
        weight = np.ones(len(points))
        if "rgb" in rule or "similarity" in rule:
            reference = unit_rgb(rule["rgb"])
            if not reference.any():
                raise ValueError("a hue reference cannot be black")
            distance = np.linalg.norm(hue - reference / reference.mean(), axis=1)
            weight *= 1 - smooth(*rule["similarity"], distance)
        if "brightness" in rule:
            weight *= smooth(*rule["brightness"], brightness)
        for axis, lo, hi in rule.get("ramps", []):
            weight *= smooth(lo, hi, coords[axis])
        result[:, i] = weight
    # The signature body's coat mask must not dye skin texels as cloth.
    result[:, 0] *= 1 - np.maximum(result[:, 1], result[:, 2])
    result[:, 1] *= 1 - result[:, 2]
    return result
