# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "pillow", "scipy", "scikit-image"]
# ///

"""Bake the illustrated avatar meshes and textures.

From the repo root, run uv run scripts/reconstruct-avatars.py [character ...].
Use a character name or a name with the -autumn or -personal suffix.
"""

from pathlib import Path
import base64
import struct
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from skimage.measure import marching_cubes

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / "art/characters"
# Each source sheet needs a center line for the front, profile and rear.
REGISTRATION = {
    "rowan": ((332, 765, 1216), (154, 83, 49), (68, 51, 38), (186, 131, 87)),
    "jun": ((317, 753, 1220), (58, 76, 99), (40, 35, 32), (166, 111, 67)),
    "mira": ((323, 756, 1212), (119, 119, 87), (77, 57, 48), (177, 119, 79)),
    "mira-autumn": ((341, 752, 1197), (152, 104, 73), (47, 35, 32), (178, 117, 84)),
    "kit": ((351, 769, 1222), (109, 59, 60), (119, 62, 32), (231, 170, 130)),
    "ren": ((355, 772, 1193), (65, 106, 101), (42, 38, 40), (202, 150, 109)),
    "mei": ((351, 768, 1185), (100, 68, 87), (43, 34, 42), (218, 163, 125)),
    "rowan-autumn": ((331, 770, 1211), (152, 104, 73), (62, 45, 37), (185, 132, 87)),
    "jun-autumn": ((319, 766, 1228), (152, 104, 73), (40, 35, 32), (166, 111, 67)),
    "kit-autumn": ((354, 773, 1218), (152, 104, 73), (104, 56, 34), (231, 170, 130)),
    "ren-autumn": ((334, 749, 1197), (152, 104, 73), (42, 38, 40), (202, 150, 109)),
    "mei-autumn": ((357, 766, 1184), (152, 104, 73), (43, 34, 42), (218, 163, 125)),
    "rowan-personal": ((327, 758, 1212), (146, 69, 47), (62, 45, 37), (185, 132, 87)),
    "jun-personal": ((314, 761, 1225), (61, 94, 118), (40, 35, 32), (166, 111, 67)),
    "mira-personal": ((312, 755, 1214), (30, 79, 76), (47, 35, 32), (178, 117, 84)),
    "kit-personal": ((347, 758, 1194), (98, 61, 82), (104, 56, 34), (231, 170, 130)),
    "ren-personal": ((355, 757, 1188), (95, 111, 80), (42, 38, 40), (202, 150, 109)),
    "mei-personal": ((350, 764, 1191), (172, 86, 79), (43, 34, 42), (218, 163, 125)),
}
CROPS = ((81, 574), (651, 929), (974, 1485))
TARGET_CENTERS = (323, 756, 1212)
TARGET_HALVES = (256, 132, 256)
HEIGHT = 1004
SOLE = 1010

def mask_for(art):
    backing = np.median(np.concatenate((art[:, :9], art[:, -9:]), axis=1), axis=1)
    foreground = np.linalg.norm(art - backing[:, None, :], axis=2) > 34
    labels, _ = ndi.label(ndi.binary_closing(foreground, iterations=2))
    largest = np.argmax(np.bincount(labels.ravel())[1:]) + 1
    return ndi.binary_fill_holes(labels == largest)

def aligned_panel(source, index, source_center, crop=None):
    left, right = crop or CROPS[index]
    cropped = source[:, left:right]
    shape = mask_for(cropped)
    rows, cols = np.nonzero(shape)
    y0, y1 = rows.min(), rows.max()
    scale = (HEIGHT - 8) / (y1 - y0)
    half = TARGET_HALVES[index]
    sy = (np.arange(1024) - SOLE) / scale + y1
    sx = (np.arange(half * 2) - half) / scale + source_center - left
    yy, xx = np.meshgrid(sy, sx, indexing="ij")
    points = [yy, xx]
    atlas = np.stack([ndi.map_coordinates(cropped[:, :, ch], points, order=1, mode="nearest")
                      for ch in range(3)], axis=2)
    silhouette = ndi.map_coordinates(shape, points, order=0, mode="constant")
    assert cols.min() > 0 and cols.max() < right - left - 1, "Move the panel crop away from the artwork"
    return atlas, silhouette

def extend_ink(art, silhouette, index):
    # Extend solid texels past the outlines to avoid sampling cream backdrop
    # as the model turns. Preserve eye whites in the frontal panel.
    yy, xx = np.indices(silhouette.shape)
    half = silhouette.shape[1] // 2
    eye_area = (index == 0) & (yy > 60) & (yy < 117) & (abs(xx - half) < 41)
    distance = np.linalg.norm(art - np.array([240, 228, 207]), axis=2)
    neutral = ((art[:, :, 0] > 218) & (art[:, :, 1] > 209) & (art[:, :, 2] > 185) &
               (art[:, :, 0] - art[:, :, 1] < 21))
    head_backing = (yy < 175) & (art[:, :, 2] > 109) & (art[:, :, 0] - art[:, :, 1] < 20)
    backing = (neutral | head_backing) & ~eye_area
    inner = ndi.binary_erosion(silhouette, iterations=3) & ~backing
    ink = inner & ((distance > 53) | eye_area)
    nearest = ndi.distance_transform_edt(~ink, return_distances=False, return_indices=True)
    projected = art[nearest[0], nearest[1]]
    projected[inner] = art[inner]
    return projected

def spans(row):
    edges = np.flatnonzero(np.diff(np.pad(row, 1).astype(int)))
    return [(a, b - 1) for a, b in zip(edges[::2], edges[1::2]) if b - a > 4]

def reconstruct(front_mask, side_mask, name):
    # Reconstruct each cross-section from the front outline and the depth
    # envelope in profile. Separate arm and leg spans use swept volumes.
    step = 5.8
    xs = np.arange(-246, 248, step)
    ys = np.arange(3, 1017, step)
    # Leave an empty cell beyond each panel edge so long hair has a rear cap.
    depth_range = (-143, 143) if name.endswith("-personal") else (-123, 125)
    zs = np.arange(*depth_range, step)
    xx, zz = np.meshgrid(xs, zs, indexing='ij')
    volume = np.empty((len(ys), len(xs), len(zs)), dtype=np.float32)
    for index, y in enumerate(ys):
        front_edges = spans(front_mask[int(y)])
        side_edges = spans(side_mask[int(y)])
        volume[index] = -100
        if not front_edges or not side_edges:
            continue
        if y < 150:
            # Hair wisps belong to the head volume. Extruding each wisp separately
            # would reveal repeated copies of the face from oblique angles.
            front_edges = [(front_edges[0][0], front_edges[-1][1])]
        z_min = min(a for a, _ in side_edges) - TARGET_HALVES[1]
        z_max = max(b for _, b in side_edges) - TARGET_HALVES[1]
        if name == "rowan" and y < 150:
            # The profile shows a tilted brim, while the front brim sits level.
            # Sweep the crown continuously into the brim to resolve the mismatch.
            rows = [12, 24, 37, 50, 62, 78, 97, 112, 125, 139, 150]
            z_min = np.interp(y, rows, [-9, -27, -38, -49, -66, -83, -93, -68, -47, -32, -22])
            z_max = np.interp(y, rows, [15, 25, 35, 47, 66, 89, 99, 92, 77, 54, 39])
        for lo, hi in front_edges:
            mid = (lo + hi) / 2 - TARGET_HALVES[0]
            width = (hi - lo) / 2
            depth = (z_max - z_min) / 2
            center = (z_min + z_max) / 2
            if 310 < y < 557 and abs(mid) > 94 and width < 73:
                # The arms overlap the torso in the profile illustration.
                # Give each its own forearm depth across the A-pose.
                center = np.interp(y, [330, 450, 535], [-11, 4, 20])
                depth = width * .83
            elif 467 < y < 850 and len(front_edges) == 2:
                depth *= .87
            # Flatten the front of the head and chest gently for the facial planes.
            exponent = 2.7 if 58 < y < 151 else 2.2
            ax = abs((xx - mid) / max(width, 2))
            az = abs((zz - center) / max(depth, 3))
            distance = (1 - (ax ** exponent + az ** exponent) ** (1 / exponent)) * min(width, depth)
            volume[index] = np.maximum(volume[index], distance)
    volume = ndi.gaussian_filter(np.maximum(volume, -15), (1.06 if name == "rowan" else .76, .8, .85))
    points, triangles, normals, _ = marching_cubes(volume, 0, allow_degenerate=False, gradient_direction='ascent')
    assert len(points) < 65_536, len(points)
    points = np.c_[points[:, 1] * step + xs[0], points[:, 0] * step + ys[0], points[:, 2] * step + zs[0]]
    normals = normals[:, [1, 0, 2]]
    xyz = np.c_[points[:, 0], SOLE - points[:, 1], points[:, 2]] * (3.16 / HEIGHT)
    normals[:, 1] *= -1
    normals /= np.linalg.norm(normals, axis=1)[:, None]
    orientation = np.cross(xyz[triangles[:, 1]] - xyz[triangles[:, 0]], xyz[triangles[:, 2]] - xyz[triangles[:, 0]])
    if np.sum(orientation * normals[triangles[:, 0]]) < 0:
        triangles = triangles[:, [0, 2, 1]]
    return xyz, points, triangles, normals


def sample(art, mask, px, py):
    # Edge samples land on the illustration just inside the ink outline.
    sample_x = np.clip(px, 0, art.shape[1] - 1)
    sample_y = np.clip(py, 0, art.shape[0] - 1)
    iy, ix = np.rint(sample_y).astype(int), np.rint(sample_x).astype(int)
    valid = mask[iy, ix]
    innermask = ndi.binary_erosion(mask, iterations=2)
    nearest = ndi.distance_transform_edt(~innermask, return_distances=False, return_indices=True)
    sample_y = np.where(valid, sample_y, nearest[0, iy, ix])
    sample_x = np.where(valid, sample_x, nearest[1, iy, ix])
    return np.stack([ndi.map_coordinates(art[:, :, i], [sample_y, sample_x], order=1) for i in range(3)], axis=1)

def smoothstep(lower, upper, value):
    t = np.clip((value - lower) / (upper - lower), 0, 1)
    return t * t * (3 - 2 * t)

def project_color(panels, masks, points, normals, name):
    x, y, z = points.T
    front = sample(panels[0], masks[0], TARGET_HALVES[0] + x, y)
    rear = sample(panels[2], masks[2], TARGET_HALVES[2] - x, y)
    profile = sample(panels[1], masks[1], TARGET_HALVES[1] + z, y)
    nx, _, nz = normals.T
    head = 1 - smoothstep(143, 176, y)
    fw = smoothstep(-.46, .46, nz) * (1 - head) + smoothstep(-13, 18, z) * head
    side = smoothstep(.46, .96, abs(nx))
    # The arm occludes the waist and thigh on the profile sheet.
    side *= 1 - smoothstep(255, 325, y) * (1 - smoothstep(560, 600, y))
    side *= 1 - .54 * smoothstep(440, 486, y) * (1 - smoothstep(764, 808, y))
    side *= 1 - .42 * smoothstep(144, 180, y) * (1 - smoothstep(435, 476, y))
    head_profile = (1 - smoothstep(15, 37, z)) * smoothstep(-46, -24, z)
    side = side * (1 - head) + head_profile * head
    if name in ("mei", "mira-autumn", "kit-autumn", "mei-autumn", "mira-personal", "kit-personal", "mei-personal"):
        locks = smoothstep(29, 56, abs(x)) * (1 - smoothstep(195, 262, y)) * smoothstep(51, 82, y)
        side *= 1 - .96 * locks
        fw = fw * (1 - locks) + smoothstep(-35, 4, z) * locks
        face = (1 - smoothstep(36, 54, abs(x))) * smoothstep(48, 67, y) * (1 - smoothstep(141, 163, y)) * smoothstep(0, 22, z)
        side *= 1 - face
        fw = fw * (1 - face) + face
    return (front * fw[:, None] + rear * (1 - fw[:, None])) * (1 - side[:, None]) + profile * side[:, None]

def paint_masks(color, points, references, name):
    x, y, z = points.T
    r, g, b = color.T
    brightness = np.mean(color, axis=1)
    hue = color / np.maximum(1, brightness)[:, None]
    def likeness(palette, start, end):
        expected = np.array(palette) / np.mean(palette)
        return 1 - smoothstep(start, end, np.linalg.norm(hue - expected, axis=1))

    coat_rgb, hair_rgb, skin_rgb = references
    torso = smoothstep(135, 177, y) * (1 - smoothstep(435, 495, y))
    if name.endswith("-autumn"):
        torso = smoothstep(175, 213, y) * (1 - smoothstep(561, 581, y))
    if name.endswith("-personal"):
        torso = smoothstep(152, 194, y) * (1 - smoothstep(360, 446, y))
    coat = torso * likeness(coat_rgb, .05, .23) * smoothstep(32, 73, brightness)
    if name == "rowan":
        # Keep the cream cuffs and olive overalls distinct from the copper shirt.
        coat *= (1 - smoothstep(178, 198, r)) * (1 - smoothstep(322, 374, y))
    if name == "kit":
        coat *= 1 - smoothstep(69, 111, abs(x))
    if name in ("jun", "ren"):
        coat *= smoothstep(0, 12, (b if name == "jun" else g) - r)
    if name == "mei":
        coat *= 1 - smoothstep(63, 102, abs(x))
    face = smoothstep(50, 72, y) * (1 - smoothstep(141, 172, y)) * (1 - smoothstep(44, 76, abs(x)))
    face *= smoothstep(-22, 19, z)
    arms = smoothstep(290, 371, y) * (1 - smoothstep(537, 567, y)) * smoothstep(89, 148, abs(x))
    if name.endswith("-autumn"):
        arms = smoothstep(478, 499, y) * (1 - smoothstep(550, 570, y)) * smoothstep(135, 163, abs(x))
    skin = np.maximum(face, arms) * likeness(skin_rgb, .065, .34) * smoothstep(56, 111, brightness)
    upper = 1 - smoothstep(132, 169, y)
    if name == "rowan":
        upper *= smoothstep(48, 79, y) * (1 - smoothstep(64, 91, abs(x)))
    if name == "kit":
        upper *= smoothstep(45, 73, y) * smoothstep(15, 39, r - b)
    if name in ("mira-autumn", "kit-autumn", "mei", "mei-autumn", "mira-personal", "kit-personal", "mei-personal"):
        upper = np.maximum(upper, (1 - smoothstep(250, 283, y)) *
                           np.maximum(1 - smoothstep(-28, -5, z), smoothstep(24, 52, abs(x))))
    if name == "mira":
        braid = smoothstep(140, 164, y) * (1 - smoothstep(315, 345, y)) * smoothstep(24, 51, abs(x))
        upper = np.maximum(upper, braid)
    hair = upper * likeness(hair_rgb, .10, .32) * (1 - smoothstep(86, 122, brightness))
    # Mei's long locks reach her waist. Follow the dark strands past the
    # shoulders without dyeing the coral bow or the plum skirt beneath them.
    if name.split("-")[0] == "mei":
        fall = (1 - smoothstep(365, 407, y)) * (1 - smoothstep(56, 76, abs(x)))
        rear = 1 - smoothstep(-34, -9, z)
        strand = likeness((56, 49, 49), .16, .37) * (1 - smoothstep(84, 121, brightness))
        hair = np.maximum(hair, strand * np.maximum(upper, fall * rear))
    # Kit's sunlit curls are brighter than the shared shadow cutoff. Follow
    # their copper hue without turning the field cap or the cheeks blonde.
    if name.split("-")[0] == "kit":
        copper = smoothstep(13, 36, r - b) * (1 - smoothstep(.55, .70, g / np.maximum(1, r)))
        hair = np.maximum(hair, upper * copper)
        if name != "kit":
            crown = 1 - smoothstep(47, 60, y)
            hair = np.maximum(hair, crown)
    hair *= 1 - skin
    coat *= 1 - np.maximum(hair, skin)
    masks = np.c_[coat, hair, skin]
    return np.rint(masks * 255 / np.maximum(1, masks.sum(axis=1))[:, None]).astype("uint8")

def bake(name):
    source = ART / "archive" / "illustrated" / f"{name}-turnaround.png"
    target = ART / "meshes" / f"{name}.ts"
    centers, *references = REGISTRATION[name]
    rgb = np.asarray(Image.open(source).convert("RGB"), dtype=float)
    assert rgb.shape == (1024, 1536, 3), f"Unexpected sheet dimensions for {name}"
    atlas = np.zeros_like(rgb, dtype="uint8")
    panels, masks = [], []
    for i, center in enumerate(centers):
        crop = None
        if i == 1:
            if name.endswith("-personal"):
                crop = (603, 940)
            elif name.endswith("-autumn") or name in ("ren", "mei"):
                crop = (625, 940)
        art, mask = aligned_panel(rgb, i, center, crop)
        paint = extend_ink(art, mask, i)
        x = TARGET_CENTERS[i] - TARGET_HALVES[i]
        atlas[:, x:x + paint.shape[1]] = paint
        panels.append(paint)
        masks.append(mask)
    projection = ART / "concepts" / f"{name}-projection.webp"
    Image.fromarray(atlas).save(projection, lossless=True, method=6)
    xyz, points, triangles, normals = reconstruct(masks[0], masks[1], name)
    colors = project_color(panels, masks, points, normals, name)
    masks = paint_masks(colors, points, references, name)
    assert xyz[:, 1].min() > -.025
    quantized = np.rint(xyz * 8192).astype("<i2")
    a, b, c = (quantized[triangles[:, n]].astype("int64") for n in range(3))
    triangles = triangles[np.any(np.cross(b - a, c - a), axis=1)]
    data = (struct.pack("<II", len(xyz), len(triangles)) + quantized.tobytes() +
            np.rint(normals * 127).astype("int8").tobytes() +
            np.rint(colors).astype("uint8").tobytes() + masks.tobytes() + triangles.astype("<u2").tobytes())
    encoded = base64.b64encode(data).decode("ascii")
    target.write_text(f'// Generated from {source.relative_to(ROOT).as_posix()}.\nexport default "{encoded}";\n')
    print(name, len(xyz), "vertices,", len(triangles), "triangles")

if __name__ == "__main__":
    for character in sys.argv[1:] or REGISTRATION:
        bake(character)
