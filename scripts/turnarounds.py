"""Register archived front, profile and rear artwork for both reconstruction and visual evaluation."""

from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / "art/characters"
# Each source sheet needs a center line for the front, profile and rear.
REGISTRATION = {
    "linnea": ((323, 756, 1212), (194, 212, 228), (218, 186, 141), (241, 195, 161)),
    "linnea-autumn": ((323, 756, 1212), (191, 144, 104), (218, 186, 141), (241, 195, 161)),
    "linnea-personal": ((323, 756, 1212), (107, 170, 164), (218, 186, 141), (241, 195, 161)),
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

def aligned_panel(source, index, source_center, crop=None, opaque=None):
    left, right = crop or CROPS[index]
    cropped = source[:, left:right]
    if opaque is None:
        shape = mask_for(cropped)
    else:
        # Transparent renders expose the wall between locks. Continue the nearest pigment
        # through those gaps before the reconstruction closes the silhouette.
        ink = opaque[:, left:right]
        nearest = ndi.distance_transform_edt(~ink, return_distances=False, return_indices=True)
        cropped = cropped[nearest[0], nearest[1]]
        shape = ndi.binary_fill_holes(ndi.binary_closing(ink, iterations=2))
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


def panels_for(name):
    centers = REGISTRATION[name][0]
    source = ART / 'archive' / 'illustrated' / f'{name}-turnaround.png'
    sheet = np.asarray(Image.open(source).convert("RGBA"))
    rgb = sheet[:, :, :3].astype(float)
    opaque = sheet[:, :, 3] >= 128 if np.any(sheet[:, :, 3] < 128) else None
    assert rgb.shape == (1024, 1536, 3), f"Unexpected sheet dimensions for {name}"
    for i, center in enumerate(centers):
        crop = None
        if i == 1:
            if name.endswith("-personal"):
                crop = (603, 940)
            elif name.endswith("-autumn") or name in ("ren", "mei"):
                crop = (625, 940)
        yield aligned_panel(rgb, i, center, crop, opaque)
