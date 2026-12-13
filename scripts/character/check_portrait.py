"""Exercise paint controls that the byte comparison of the default recipe cannot see."""

from dataclasses import replace

import numpy as np
from mathutils import Vector

from detail import PANELS
from portrait import eye, portrait
from surface import Part


def check_portrait(look, paint):
    """Check both eyes and the back seam with alternate pigments and proportions."""
    def colors(recipe, side):
        ink = Part("Eye")
        eye(ink, recipe, side, paint)
        return np.asarray(ink.colors)[:, :3]

    alternate = replace(look, iris=Vector((.12, .52, .39)))
    for side in (-1, 1):
        original = colors(look, side)
        tinted = colors(alternate, side)
        bright = original.min(axis=1) > .8
        assert bright.any() and not np.array_equal(original, tinted), "Missing eye light or iris tint"
        np.testing.assert_array_equal(original[bright], tinted[bright], "Iris pigment tinted the eye whites or glints")

    _, _, width, height = PANELS["skin"]
    u, v = np.meshgrid(np.linspace(0, 1, width), np.linspace(0, 1, height))
    for delta in (-.004, .004):
        variant = replace(look, smile=look.smile+delta, eye_spacing=look.eye_spacing+delta,
                          eye_width=look.eye_width-delta)
        _, detail = portrait(variant, paint)
        wash = detail(u, v)
        np.testing.assert_array_equal(wash[:, 0], wash[:, -1], "Visible ink seam behind the head")
    print("Verified iris tint isolation and facial ink on alternate recipes.")
