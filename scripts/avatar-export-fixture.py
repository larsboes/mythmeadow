"""Generate and verify a packed synthetic avatar; uses no production or private assets."""

import base64
import json
from pathlib import Path
import struct
import sys
from typing import Any


FRONT = (192, 64, 32)
BODY = [(0, 0, .5), (.5, 0, .5), (0, 0, 1)]
PAINT_POINTS = [*BODY, (.5, 0, 1)]
PAINT_FACES = [(0, 1, 2), (1, 3, 2)]
POINT_ATTRIBUTE = "Signature paint"
CORNER_ATTRIBUTE = "Paint • original GLB COLOR_0"
# Linear RGBA (including the low-end sRGB segment) and expected packed sRGB bytes.
POINT_PAINT = [
    ((0, .001, 1, 1), (0, 3, 255)), ((.18, .5, 0, .2), (118, 188, 0)),
    ((1, 0, .25, 0), (255, 0, 137)), ((.5, .25, .125, 1), (188, 137, 99)),
]
CORNER_PAINT = [((.02, .25, .5, 1), (39, 137, 188)), ((.7, .003, 0, .5), (218, 10, 0))]


def create(root):
    import bpy
    import numpy as np

    def mesh(name, points, faces):
        data = bpy.data.meshes.new(name)
        data.from_pydata(points, [], faces)
        data.update()
        ob = bpy.data.objects.new(name, data)
        bpy.context.scene.collection.objects.link(ob)
        return ob

    def packed_image(name, rgb):
        h, w, _ = rgb.shape
        im = bpy.data.images.new(name, width=w, height=h, alpha=False)
        rgba = np.ones((h, w, 4), dtype=np.float32)
        rgba[:, :, :3] = rgb / 255
        im.pixels.foreach_set(rgba.ravel())
        im.pack()
        im.use_fake_user = True
        return im

    def paint_attribute(obj, name, domain, samples):
        layer = obj.data.color_attributes.new(name=name, type="FLOAT_COLOR", domain=domain)
        for item, rgba in zip(layer.data, samples, strict=True):
            item.color = rgba

    root.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    panels = np.zeros((1024, 1536, 3), dtype=np.uint8)
    panels[:, :580] = FRONT
    panels[:, 580:920] = (32, 192, 64)
    panels[:, 920:] = (64, 32, 192)
    atlas = packed_image("Fixture Atlas", panels)
    (root / "expected-atlas.png").write_bytes(atlas.packed_file.data)
    mesh("Body", BODY, [(0, 1, 2)])

    detail = mesh("Detail", [(0, 0, 0), (.25, 0, 0), (.25, .125, .25), (0, .125, .25)], [(0, 1, 2), (0, 2, 3)])
    detail.location = (1, -.25, .5)
    detail.scale = (-2, 2, 1)
    material = bpy.data.materials.new("Painted seam")
    if material.node_tree is None:
        material.use_nodes = True
    material.node_tree.nodes.new("ShaderNodeTexImage").image = packed_image("Seam", np.array([[(255, 0, 0), (0, 0, 255)]]))
    detail.data.materials.append(material)
    uv = detail.data.uv_layers.new()
    for i, loop in enumerate(uv.data):
        loop.uv = (.25, .75) if i < 3 else (.75, .25)

    point = mesh("PointPaint", PAINT_POINTS, PAINT_FACES)
    paint_attribute(point, POINT_ATTRIBUTE, "POINT", (rgba for rgba, _ in POINT_PAINT))
    point.data.color_attributes.new(name="Active decoy", type="FLOAT_COLOR", domain="POINT")
    point.data.color_attributes.active_color_index = 1
    corner = mesh("CornerPaint", PAINT_POINTS, PAINT_FACES)
    corner_samples = (rgba for face, (rgba, _) in zip(corner.data.polygons, CORNER_PAINT, strict=True) for _ in face.loop_indices)
    paint_attribute(corner, CORNER_ATTRIBUTE, "CORNER", corner_samples)

    bpy.ops.mesh.primitive_cube_add(size=.5, location=(-1, 0, 1))
    bpy.context.object.name = "Shell"
    mesh("Overflow", [(x + 4, y, z) for x, y, z in BODY], [(0, 1, 2)])
    mesh("Hidden", BODY, [(0, 1, 2)]).hide_render = True
    bpy.ops.wm.save_as_mainfile(filepath=str((root / "fixture.blend").resolve()))
    shell: dict[str, Any] = {"match": "Shell", "role": "shell", "decimate": .5}
    manifest: dict[str, Any] = {
        "name": "fixture", "atlas": atlas.name,
        "roles": {
            "body": {"paint": "atlas", "projection": .5, "masks": {"coat": {
                "rgb": [c / 255 for c in FRONT], "similarity": [.05, .24], "ramps": [["y", 600, 700]],
            }}},
            "detail": {"masks": {"hair": 1}},
            "point": {"paint": {"attribute": POINT_ATTRIBUTE}},
            "corner": {"paint": {"attribute": CORNER_ATTRIBUTE}},
            "shell": {"paint": {"color": [1, 1, 1]}, "masks": {"skin": .5}, "outer_cuts": 1},
        },
        "parts": [{"match": "Body", "role": "body"}, {"match": "Detail", "role": "detail"},
                  {"match": "PointPaint", "role": "point"}, {"match": "CornerPaint", "role": "corner"},
                  shell],
    }
    def write(name):
        (root / f"{name}.json").write_text(json.dumps(manifest, indent=2) + "\n")

    # Same pigment on both triangles: only the UV discontinuity can split their shared corners.
    detail_manifest = {
        "name": "tailored", "detail": atlas.name, "roles": {"flat": {"paint": {"color": [1, 1, 1]}}},
        "parts": [{"match": "Detail", "role": "flat"}],
    }
    (root / "tailored.json").write_text(json.dumps(detail_manifest) + "\n")
    write("fixture")
    shell["decimate"] = 1
    write("undecimated")
    shell["decimate"] = .5
    manifest["roles"]["body"].update(paint={"atlas": manifest.pop("atlas")}, projection=0)
    write("baked")
    manifest["parts"] = [{"match": "Overflow", "role": "shell", "outer_cuts": 0}]
    write("overflow")
    manifest["parts"] = [{"match": "PointPaint", "role": "point", "paint": {"attribute": "Missing paint"}}]
    write("missing-color")


def payload(directory, name="fixture"):
    return base64.b64decode((directory / f"{name}.ts").read_bytes().split(b'"')[1], validate=True)


def verify(root, a, b):
    assert (a / "fixture-projection.png").read_bytes() == (b / "fixture-projection.png").read_bytes() == (root / "expected-atlas.png").read_bytes()
    assert (a / "fixture.ts").read_bytes() == (b / "fixture.ts").read_bytes()
    assert (a / "tailored-detail.png").read_bytes() == (b / "tailored-detail.png").read_bytes() == (root / "expected-atlas.png").read_bytes()
    tailored = payload(a, "tailored")
    assert tailored == payload(b, "tailored")
    count, triangles = struct.unpack_from("<II", tailored)
    assert (count, triangles) == (6, 2)
    start = 8 + count * 15
    end = start + triangles * 6
    assert tailored[end:end+count] == bytes(count)
    assert tailored[end+count:end+count+4] == b"UV01"
    uv = list(struct.iter_unpack("<HH", tailored[end+count+4:]))
    islands = [{uv[i] for i in face} for face in struct.iter_unpack("<HHH", tailored[start:end])]
    assert islands == [{(16384, 16384)}, {(49151, 49151)}]
    print("Verified UV-only seam split and top-left detail coordinates")
    raw = payload(a)
    n, t = struct.unpack_from("<II", raw)
    assert len(raw) == 8 + n * 16 + t * 6 and 9 < n <= 65536 and 3 < t
    positions = list(struct.iter_unpack("<hhh", raw[8:8 + n * 6]))
    normals = list(struct.iter_unpack("<bbb", raw[8 + n * 6:8 + n * 9]))
    colors = list(struct.iter_unpack("<BBB", raw[8 + n * 9:8 + n * 12]))
    dyes = list(struct.iter_unpack("<BBB", raw[8 + n * 12:8 + n * 15]))
    faces = list(struct.iter_unpack("<HHH", raw[8 + n * 15:-n]))
    assert raw[-n:] == bytes([128] * 3 + [0] * (n - 3))
    assert positions[:3] == [(int(x * 8192), int(z * 8192), int(-y * 8192)) for x, y, z in BODY]
    # The upper vertex falls just inside the coat ramp (atlas row 692.28).
    assert colors[:3] == [FRONT] * 3 and dyes[:3] == [(255, 0, 0), (255, 0, 0), (251, 0, 0)]
    assert set(colors[3:9]) == {(255, 0, 0), (0, 0, 255)} and len(set(positions[3:9])) == 4
    assert normals[3:9] == [(0, 90, 90)] * 6
    point_start = 9  # Atlas body and UV-seamed detail precede the color attributes.
    corner_start = point_start + len(POINT_PAINT)
    shell_start = corner_start + 3 * len(CORNER_PAINT)
    assert positions[point_start:corner_start] == [(int(x * 8192), int(z * 8192), int(-y * 8192)) for x, y, z in PAINT_POINTS]
    assert colors[point_start:corner_start] == [rgb for _, rgb in POINT_PAINT]
    point_faces = [face for face in faces if point_start <= min(face) and max(face) < corner_start]
    assert point_faces == [tuple(point_start + vertex for vertex in face) for face in PAINT_FACES]
    corner_faces = [face for face in faces if corner_start <= min(face) and max(face) < shell_start]
    first, second = corner_faces
    assert set(first).isdisjoint(second)  # Shared positions, split paint vertices.
    assert len({positions[i] for i in (*first, *second)}) == 4
    for face, (_, rgb) in zip(corner_faces, CORNER_PAINT, strict=True):
        assert all(colors[i] == rgb for i in face)
    assert dyes[3:9] == [(0, 255, 0)] * 6
    assert dyes[point_start:shell_start] == [(0, 0, 0)] * (shell_start - point_start)
    assert dyes[shell_start:] == [(0, 0, 128)] * (n - shell_start)
    assert all(125**2 <= sum(c * c for c in v) <= 129**2 for v in normals)
    for face in faces:
        assert len(set(face)) == 3 and max(face) < n
        p, q, r = (positions[i] for i in face)
        u, v = tuple(b - a for a, b in zip(p, q)), tuple(b - a for a, b in zip(p, r))
        cross = [u[i - 2] * v[i - 1] - u[i - 1] * v[i - 2] for i in range(3)]
        assert any(cross)
        if max(face) < 9:  # Both source planes, including the mirrored UV-seamed part.
            assert all(sum(a * b for a, b in zip(cross, normals[i])) > 0 for i in face)
            if min(face) >= 3:
                assert len({colors[i] for i in face}) == 1
    print(f"Verified exact mesh/atlas repeat, {n} vertices, {t} faces, projected body, UV seam, mirrored winding and dye masks")
    print(f"Verified scene-linear to sRGB on {corner_start - point_start} POINT and {shell_start - corner_start} CORNER vertices, with split color seams")


def verify_variants(projected, undecimated, baked):
    raw = payload(projected)
    n, t = struct.unpack_from("<II", raw)
    _, full = struct.unpack_from("<II", payload(undecimated))
    # The atlas, UV and color-attribute parts are not decimated; the subdivided shell is halved.
    fixed_faces = 3 + 2 * len(PAINT_FACES)
    assert full > fixed_faces + 12 and t - fixed_faces == (full - fixed_faces) // 2
    assert payload(baked) == raw[:-n] + bytes(n)
    assert not list(baked.glob("*-projection.*"))
    print(f"Verified shell decimation ({full} → {t} total faces) and a baked-only look with the same atlas-sampled vertex paint")


def verify_guards():
    import runpy
    import numpy as np

    funcs = runpy.run_path(str(Path(__file__).with_name("export-avatar-mesh.py")))
    xyz = np.zeros((3, 3))
    too_many = np.zeros((65537, 3))
    tri = np.array([[0, 1, 4]])
    for function, argument, detail in [
        ("quantize_layer", (xyz, xyz, xyz, xyz, tri, np.zeros(3), np.empty((3, 0))), "index outside"),
        ("pack", [(too_many, xyz, xyz, xyz, tri, np.zeros(3), np.empty((3, 0)))], "invalid signature count"),
    ]:
        try:
            funcs[function](argument)
        except ValueError as error:
            assert detail in str(error), error
        else:
            raise AssertionError(f"{function} accepted an invalid layer")
    print("Verified rejection before narrowing: invalid index and over-budget vertex count")


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    command, *paths = args
    commands = {"create": create, "verify": verify, "verify-variants": verify_variants, "verify-guards": verify_guards}
    commands[command](*map(Path, paths))
