"""Bake the browser mesh and projection texture for the illustrated Mira preset.

Requires NumPy, Pillow, SciPy and scikit-image. Run from the repo root with
art/characters/concepts/mira-turnaround.png and mira-mesh-data.ts as arguments.
"""

from pathlib import Path
import base64
import struct
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from skimage.measure import marching_cubes

source = Path(sys.argv[1])
out = Path(sys.argv[2])
rgb = np.asarray(Image.open(source).convert('RGB'), dtype=float)

def panel(start, end):
    art = rgb[:, start:end]
    backing = np.median(np.concatenate((art[:, :12], art[:, -12:]), axis=1), axis=1)
    foreground = np.linalg.norm(art - backing[:, None, :], axis=2) > 30
    labels, _ = ndi.label(ndi.binary_closing(foreground, iterations=2))
    labels = np.argmax(np.bincount(labels.ravel())[1:]) + 1 == labels
    # Fill open backing gaps for texture sampling without treating cream cloth
    # highlights as backing. The filled silhouette drives geometry separately.
    silhouette = ndi.binary_fill_holes(labels)
    # Warm background can show through narrow gaps in the hair and A-pose.
    # Preserve the inks and eye highlights while removing the neutral backing.
    yy, xx = np.indices(silhouette.shape)
    highlights = (start == 105) & (yy > 68) & (yy < 93) & (xx > 191) & (xx < 255)
    neutral = (art[:, :, 0] > 176) & (art[:, :, 1] > 166) & (art[:, :, 2] > 145)
    head_backing = (yy < 164) & (art[:, :, 2] > 87) & (art[:, :, 0] - art[:, :, 1] < 30)
    backing_pixels = (~foreground & ~silhouette) | ((neutral | head_backing) & ~highlights)
    interior = ndi.binary_erosion(silhouette, iterations=4) & ~backing_pixels
    solid = np.linalg.norm(art - backing[:, None, :], axis=2) > 66
    ink = interior & (solid | highlights)
    nearest = ndi.distance_transform_edt(~ink, return_distances=False, return_indices=True)
    projected = art[nearest[0], nearest[1]]
    projected[interior] = art[interior]
    return projected, silhouette

front, front_mask = panel(105, 535)
side, side_mask = panel(648, 866)
back, back_mask = panel(1008, 1438)
centers = [218, 108, 204]
atlas = np.zeros_like(rgb, dtype='uint8')
atlas[:, 105:535] = front
atlas[:, 648:866] = side
atlas[:, 1008:1438] = back
Image.fromarray(atlas).save(source.with_name('mira-projection.webp'), lossless=True, method=6)
height = 1004
sole = 1010

def spans(row):
    edges = np.flatnonzero(np.diff(np.pad(row, 1).astype(int)))
    return [(a, b - 1) for a, b in zip(edges[::2], edges[1::2]) if b - a > 4]

# Reconstruct each cross-section from the front outline and the depth
# envelope in profile. A/B and legs use separate swept elliptical volumes.
step = 5.2
xs = np.arange(-186, 188, step)
ys = np.arange(3, 1017, step)
zs = np.arange(-83, 91, step)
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
    z_min = min(a for a, _ in side_edges) - centers[1]
    z_max = max(b for _, b in side_edges) - centers[1]
    for lo, hi in front_edges:
        mid = (lo + hi) / 2 - centers[0]
        width = (hi - lo) / 2
        depth = (z_max - z_min) / 2
        center = (z_min + z_max) / 2
        if 330 < y < 535 and abs(mid) > 91 and width < 49:
            # The arms overlap the torso in the profile illustration.
            # Give each its own forearm depth across the A-pose.
            center = np.interp(y, [330, 450, 535], [-11, 4, 20])
            depth = width * .83
        elif 460 < y < 807 and len(front_edges) == 2:
            depth *= .87
        # Flatten the front of the head and chest gently for the facial planes.
        exponent = 2.7 if 47 < y < 150 else 2.2
        ax = abs((xx - mid) / max(width, 2))
        az = abs((zz - center) / max(depth, 3))
        distance = (1 - (ax ** exponent + az ** exponent) ** (1 / exponent)) * min(width, depth)
        volume[index] = np.maximum(volume[index], distance)
volume = ndi.gaussian_filter(np.maximum(volume, -15), (.72, .8, .85))
points, triangles, normals, _ = marching_cubes(volume, 0, allow_degenerate=False, gradient_direction='ascent')
assert len(points) < 65_536, len(points)
points = np.c_[points[:, 1] * step + xs[0], points[:, 0] * step + ys[0], points[:, 2] * step + zs[0]]
normals = normals[:, [1, 0, 2]]
xyz = np.c_[points[:, 0], sole - points[:, 1], points[:, 2]] * (3.16 / height)
normals[:, 1] *= -1
normals /= np.linalg.norm(normals, axis=1)[:, None]
orientation = np.cross(xyz[triangles[:, 1]] - xyz[triangles[:, 0]], xyz[triangles[:, 2]] - xyz[triangles[:, 0]])
if np.sum(orientation * normals[triangles[:, 0]]) < 0:
    triangles = triangles[:, [0, 2, 1]]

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

x, y, z = points.T
front_color = sample(front, front_mask, centers[0] + x, y)
rear_color = sample(back, back_mask, centers[2] - x, y)
profile_color = sample(side, side_mask, centers[1] + z, y)
nx, _, nz = normals.T
def smoothstep(lower, upper, value):
    t = np.clip((value - lower) / (upper - lower), 0, 1)
    return t * t * (3 - 2 * t)

head = 1 - smoothstep(130, 157, y)
front_weight = np.clip(.5 + nz * 2.2, 0, 1)
front_weight = (front_weight * (1 - head) + smoothstep(-12, 16, z) * head)[:, None]
color = front_color * front_weight + rear_color * (1 - front_weight)
profile_weight = np.clip((abs(nx) - .51) * 2.0, 0, 1)
profile_weight[(y > 305) & (y < 540) & (abs(x) > 89)] *= .05
profile_weight[(y > 460) & (y < 785)] *= .46
profile_weight[(y > 145) & (y < 460)] *= .58
head_profile = (1 - smoothstep(14, 33, z)) * smoothstep(-43, -22, z)
profile_weight = (profile_weight * (1 - head) + head_profile * head)[:, None]
color = np.rint(color * (1 - profile_weight) + profile_color * profile_weight).astype('uint8')

assert xyz[:, 1].min() > -.025
quantized = np.rint(xyz * 8192).astype('<i2')
a, b, c = (quantized[triangles[:, n]].astype('int64') for n in range(3))
triangles = triangles[np.any(np.cross(b - a, c - a), axis=1)]
vertices = quantized.tobytes()
directions = np.rint(normals * 127).astype('int8').tobytes()
encoded = base64.b64encode(struct.pack('<II', len(xyz), len(triangles)) + vertices + directions +
                           color.tobytes() + triangles.astype('<u2').tobytes()).decode('ascii')
out.write_text('// Generated from art/characters/concepts/mira-turnaround.png.\nexport default "' + encoded + '";\n')
print(len(xyz), 'vertices,', len(triangles), 'triangles,', len(encoded), 'base64 bytes')
