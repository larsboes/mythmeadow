"""Exercise paint controls that the byte comparison of the default recipe cannot see."""

from dataclasses import replace

import numpy as np
from detail import PANELS
from illustration import field_tweed, hair_ink, sleeve_ink, work_shirt, work_trousers
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from portrait import SMILE_HEIGHT, eye, face_light, portrait
from surface import Part


def check_short_hair(parts):
    """Every separately swept lock must meet the scalp, directly or through other hair."""
    hair, = (part for part in parts if part.dye == "hair")
    assert hair.binding == "body", "Short hair must follow the head"
    links = [set() for _ in hair.points]
    for face in hair.faces:
        for index in face[1:]:
            links[face[0]].add(index)
            links[index].add(face[0])
    # Each sweep has its own vertices. Link the intersecting surfaces as well.
    tree = BVHTree.FromPolygons(hair.points, hair.faces)
    for a, b in tree.overlap(tree):
        i, j = hair.faces[a][0], hair.faces[b][0]
        links[i].add(j)
        links[j].add(i)
    reached = {0}
    pending = [0]
    while pending:
        for index in links[pending.pop()] - reached:
            reached.add(index)
            pending.append(index)
    loose = set(range(len(links))) - reached
    assert not loose, f"{hair.name}: {len(loose)} detached vertices starting at {hair.points[min(loose)]}"
    print(f"{hair.name}: all {len(reached)} hair vertices connect to the scalp")


def check_portrait(look, paint):
    """Check both eyes and the back seam with alternate pigments and proportions."""
    def colors(recipe, side):
        ink = Part("Eye")
        eye(ink, recipe, side, paint)
        return np.asarray(ink.colors)[:, :3]

    # Test the two sides of each wrapped UV island before quantization hides small seams.
    u, v = np.meshgrid(np.linspace(0, 1, 129), np.linspace(0, 1, 65))
    for wash in (hair_ink(u, v), sleeve_ink(u, v, elbow=.55), sleeve_ink(u, v, elbow=.67, gathered=True),
                 work_shirt(u, v), work_shirt(u, v, opened=True), work_trousers(u, v),
                 field_tweed(u, v, base=work_shirt, repeats=16)):
        np.testing.assert_allclose(wash[:, 0], wash[:, -1], atol=1e-8)
        assert np.isfinite(wash).all() and 0 < wash.min() < 1 < wash.max(), "Missing shadow or highlight"
    if look.stubble:
        x = np.array([.03, .03, .17, .03])
        y = np.array([2.53, SMILE_HEIGHT + .023, 2.67, 2.78])
        depth = face_light(x, y, replace(look, stubble=0.)) - face_light(x, y, look)
        assert (depth[:3] > 0).all(), "Missing stubble at chin, upper lip or sideburn"
        np.testing.assert_array_equal(depth[3], 0., "Stubble reaches the eye line")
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
