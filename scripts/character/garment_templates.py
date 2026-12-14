"""Reusable Blender garment and hair authoring templates shared across character outfits."""

from math import cos, sin, sqrt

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


def section_surface(sections, x, y, *, side=1, lift=0.):
    """Project `(x, y)` onto the front (`side=1`) or back (`side=-1`) of an elliptical loft section."""
    w, d, _, z, _ = section_at(sections, y)
    ratio = min(.99, abs(x) / max(w, 1e-4))
    return (x, y, z + side * d * sqrt(max(0., 1. - ratio * ratio)) + side * lift)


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
