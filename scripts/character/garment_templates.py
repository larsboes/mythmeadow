"""Reusable Blender garment and hair authoring templates shared across character outfits."""

from itertools import pairwise
from math import ceil, cos, pi, sin, sqrt, tau

from surface import section_at


def open_hem_skirt(part, sections, sample_row, *, panel="leg", mirror=False, clamp_level=False):
    """Build an open-hem (`capped=False`) skirt shell from hem-to-waist sections.

    Each entry in `sections` starts with its world height `y`, ending at the waist (`sections[-1][0]`).
    `sample_row(section, t)` receives the section tuple and its normalized waist-to-hem UV level `t`
    and returns a ring of `(point, color)` pairs. Returns `(rows, levels)` so callers can anchor
    pleat ridges, bows, or hem embroidery directly to the emitted rings.
    """
    waist = sections[-1][0]
    length = waist - min(section[0] for section in sections)
    if length <= 0:
        raise ValueError("The skirt waist must be above the hem")
    rows, levels = [], []
    for section in sections:
        t = (waist - section[0]) / length
        if clamp_level:
            t = max(0., min(1., t))
        rows.append(sample_row(section, t))
        levels.append(t)
    if len(rows[0]) < 3 or any(len(row) != len(rows[0]) for row in rows):
        raise ValueError("Skirt rings need matching vertex counts")
    part.rings(rows, panel, levels, mirror, capped=False)
    return rows, levels


def contour_rows(sections, low=1.6, high=2.55):
    """Sample an ascending garment profile before shaping it. Keep every authored seam."""
    yield sections[0]
    for a, b in pairwise(sections):
        if a[0] < high and b[0] > low:
            count = ceil((b[0] - a[0]) / .025)
            for i in range(1, count):
                yield tuple(u + (v - u) * i / count for u, v in zip(a, b, strict=True))
        yield b


def section_surface(sections, x, y, *, side=1, lift=0.):
    """Project `(x, y)` onto the front (`side=1`) or back (`side=-1`) of an elliptical loft section."""
    w, d, _, z, _ = section_at(sections, y)
    ratio = min(.99, abs(x) / max(w, 1e-4))
    return (x, y, z + side * d * sqrt(max(0., 1. - ratio * ratio)) + side * lift)


def ease_cuff(point, angle, allowance):
    """Expand a rolled cuff around the forearm without moving its center or changing sleeve length."""
    point.x += allowance*sin(angle)
    point.z += allowance*cos(angle)


def brass_snap(part, center, gold, radius=.014):
    """Set a recessed center inside a rolled brass rim, on the garment's hardware binding."""
    x, y, z = center
    part.oval(center, (radius, radius, .005), gold * .52, 12, 5)
    rim = [(x + .79*radius*sin(i*tau/16), y + .79*radius*cos(i*tau/16), z + .004) for i in range(17)]
    part.stroke(rim, .19*radius, gold * 1.17, steps=1, sides=5)
    part.oval((x, y, z + .005), (.51*radius, .51*radius, .002), gold * .91, 10, 4)
    part.oval((x - .27*radius, y + .29*radius, z + .007), (.18*radius, .14*radius, .001), gold * 1.55, 7, 4)


def folded_collar(cloth, front, pigment, thread, *, spread):
    """Turn a shirt collar down over its stand and press a point on each side."""
    rows = []
    for y, w, d, light in ((2.593, .120, .112, .63), (2.675, .103, .100, .94),
                           (2.681, .112, .105, 1.21), (2.651, .128, .123, 1.14),
                           (2.605, .147, .129, .97), (2.585, .160, .128, .82)):
        row = []
        for i in range(41):
            a = .56 + (tau - 1.12)*i/40
            row.append(((w*sin(a), y - .032*max(0., cos(a))**3, d*cos(a)), pigment*light))
        rows.append(row)
    cloth.patch(rows, "canvas")
    cloth.stroke([pt for pt, _ in rows[-1]], .003, pigment*.51, steps=1)
    for side in (-1, 1):
        leaf = []
        for y, inner, outer, lift in ((2.505, .98, 1., .013), (2.539, .76, .97, .024),
                                      (2.572, .52, .93, .029), (2.603, .40, .87, .026),
                                      (2.630, .37, .77, .022), (2.661, .39, .56, .039)):
            row = []
            for j in range(9):
                t = j/8
                x = side*spread*(inner + t*(outer-inner))
                roll = sin(t*pi)
                row.append((front(x, y, lift + .009*roll), pigment*(1.16 + .12*roll - .24*t)))
            leaf.append(row[::side])
        cloth.patch(leaf, "canvas")
        inner = [row[0 if side > 0 else -1][0] for row in leaf]
        cloth.stroke(inner, .004, pigment*.58, sides=6)
        cloth.stroke([(x, y+.003, z+.004) for x, y, z in inner], .0018, thread, sides=5)


def hair_sheen(*, phase=0., wave_amp=.14, wave_freq=14., wave_offset=2.2,
               ripple=.45, sheen_amp=.07, sheen_freq=6., sheen_phase=.5):
    """Return a hair-lock brush applying a longitudinal wave highlight and subtle radial sheen."""
    def brush(t, a, pigment):
        wash = (1.02 + wave_amp * cos(t * wave_freq - wave_offset + phase + ripple * sin(a))
                + sheen_amp * cos(3. * a + sheen_freq * t + phase * sheen_phase))
        return pigment * wash
    return brush


def tapered_lock(part, path, widths, color, *, depth=.56, sides=None, steps=None, brush=None,
                 wide_threshold=.032, mid_threshold=.016, fine_steps_threshold=.015):
    """Stroke a tapered Catmull-Rom hair lock with adaptive cross-section sides and curve steps."""
    peak = max(widths)
    n_sides = sides or (10 if peak > wide_threshold else (8 if peak > mid_threshold else 6))
    n_steps = steps or (3 if peak <= fine_steps_threshold else 4)
    part.stroke(path, widths, color, depth=depth, sides=n_sides, steps=n_steps, brush=brush)
