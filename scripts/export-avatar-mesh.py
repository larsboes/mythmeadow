"""Export one packed Blender look as a Mythmeadow signature module, offline.

A single mesh is written as base64 inside `<name>.ts`. A bound look writes `<name>.ts` with its piece
names and `<name>.packed` with the packed pieces, which build-avatar.ts encodes into `<name>.mesh`.
"""

import argparse
import base64
import json
import re
import struct
import sys
from fnmatch import fnmatchcase
from pathlib import Path

import bmesh
import bpy
import numpy as np

# A review export writes artifacts only to its explicit output directory.
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from avatar_export_paint import Paint, masks

POSITION_SCALE = 8192
PART_KEYS = {"paint", "masks", "projection", "decimate", "outer_cuts", "hair_trim"}


def keys(data, allowed):
    if not isinstance(data, dict) or data.keys() - allowed:
        raise ValueError(f"expected only {sorted(allowed)} in {data!r}")


def selected_parts(config):
    """Use ordered selectors; a specific rule can claim a part before a broader one."""
    roles = config["roles"]
    for options in roles.values():
        keys(options, PART_KEYS)

    def visible_meshes(collection):
        if collection.hide_render:
            return
        yield from (ob.name for ob in collection.objects if ob.type == "MESH" and not ob.hide_render)
        for child in collection.children:
            yield from visible_meshes(child)

    remaining = set(visible_meshes(bpy.context.scene.collection))
    for rule in config["parts"]:
        keys(rule, PART_KEYS | {"match", "role", "piece"})
        override = {key: rule[key] for key in PART_KEYS & rule.keys()}
        matches = sorted(name for name in remaining if fnmatchcase(name, rule["match"]))
        if not matches:
            raise ValueError(f"no unclaimed visible mesh matches {rule['match']!r}")
        options = roles[rule["role"]] | override
        piece = rule.get("piece")
        if piece is not None and not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", piece):
            raise ValueError(f"piece {piece!r} must be a lowercase, hyphen-separated slug")
        for name in matches:
            remaining.remove(name)
            yield bpy.data.objects[name], options, piece


def engine_space(xyz):
    # Blender Z up, -Y front; the game uses Y up, +Z front.
    return xyz[:, [0, 2, 1]] * [1, 1, -1]


def subdivide_outer_shell(obj, cuts):
    """Add print samples to the outside of a shell centered around local Z."""
    obj.data = obj.data.copy()
    bm = bmesh.new()
    try:
        bm.from_mesh(obj.data)
        bm.normal_update()
        bm.edges.index_update()
        edges = set()
        for face in bm.faces:
            x, y, _ = face.calc_center_median()
            if face.normal.x * x + face.normal.y * y > 0:
                edges.update(face.edges)
        # BMesh subdivision takes an ordered edge list; don't pass hash traversal order.
        bmesh.ops.subdivide_edges(bm, edges=sorted(edges, key=lambda e: e.index), cuts=cuts, use_grid_fill=True)
        bm.to_mesh(obj.data)
    finally:
        bm.free()
    obj.data.update()


def evaluated_layer(obj, options, paint, atlas, detail=None):
    cuts = options.get("outer_cuts", 0)
    ratio = options.get("decimate", 1)
    weight = options.get("projection", 0)
    if type(cuts) is not int or not 0 <= cuts <= 1:
        raise ValueError("outer_cuts must be 0 or 1")
    if not 0 < ratio <= 1 or not 0 <= weight <= 1 or (weight and not atlas):
        raise ValueError("expected decimate in (0, 1] and projection in [0, 1]; nonzero projection requires an atlas")
    if cuts:
        subdivide_outer_shell(obj, cuts)
    if ratio < 1:
        reduction = obj.modifiers.new("Runtime triangle budget", "DECIMATE")
        reduction.ratio = ratio
    graph = bpy.context.evaluated_depsgraph_get()
    evaluated = obj.evaluated_get(graph)
    mesh = evaluated.to_mesh(preserve_all_data_layers=True, depsgraph=graph)
    try:
        mesh.calc_loop_triangles()
        if not mesh.loop_triangles:
            raise ValueError("no evaluated triangles")
        world = evaluated.matrix_world
        basis = np.asarray(world.to_3x3(), dtype=float)
        points = engine_space(np.array([world @ v.co for v in mesh.vertices]))
        normals = engine_space(np.array([v.normal[:] for v in mesh.vertices]) @ np.linalg.inv(basis))
        lengths = np.linalg.norm(normals, axis=1)
        if not np.isfinite(points).all() or not np.isfinite(lengths).all() or np.any(lengths == 0):
            raise ValueError("nonfinite positions or invalid normals")
        normals /= lengths[:, None]
        loops = np.array([loop.vertex_index for loop in mesh.loops])
        faces = np.array([tri.loops[:] for tri in mesh.loop_triangles])
        require_indices(loops, len(points))
        require_indices(faces, len(loops))
        colors = paint.colors(options.get("paint", "material"), atlas, mesh, points, normals, loops)
        if not np.isfinite(colors).all() or np.any((colors < 0) | (colors > 1)):
            raise ValueError("invalid vertex paint in [0, 1]")
        # Preserve UV/material seams instead of letting the last loop overwrite shared vertex paint.
        columns = [loops, colors]
        if detail:
            layer = mesh.uv_layers.active
            if layer is None:
                raise ValueError("the detail atlas requires active UVs")
            uv = np.array([corner.uv[:] for corner in layer.data])
            if not np.isfinite(uv).all() or np.any((uv < 0) | (uv > 1)):
                raise ValueError("detail coordinates outside [0, 1]")
            # The browser samples rows from the top, Blender from the bottom.
            uv[:, 1] = 1 - uv[:, 1]
            columns.append(uv)
        corners, indices = np.unique(np.column_stack(columns), axis=0, return_inverse=True)
        face_indices = indices[faces]
        if np.linalg.det(basis) < 0:
            face_indices = face_indices[:, [0, 2, 1]]
        vertices = corners[:, 0].astype(int)
        positions, rgb = points[vertices], corners[:, 1:4]
        dyes = masks(options.get("masks", {}), positions, rgb)
        return positions, normals[vertices], rgb, dyes, face_indices, np.full(len(positions), weight), corners[:, 4:]
    finally:
        evaluated.to_mesh_clear()


def require_indices(indices, count):
    if not np.issubdtype(indices.dtype, np.integer) or np.any((indices < 0) | (indices >= count)):
        raise ValueError(f"triangle or loop index outside [0, {count})")


def quantize_layer(layer):
    positions, normals, rgb, dyes, faces, projection, uv = layer
    q = np.rint(positions * POSITION_SCALE)
    if not np.isfinite(q).all() or np.any((q < -32768) | (q > 32767)):
        raise ValueError("position exceeds signed 16-bit range after quantization")
    q = q.astype("<i2")
    require_indices(faces, len(q))
    a, b, c = (q[faces[:, i]].astype(np.int64) for i in range(3))
    faces = faces[np.any(np.cross(b - a, c - a), axis=1)]
    if not len(faces):
        raise ValueError("no triangles survive position quantization")
    # Trim vertices no surviving face can address before counting the index budget.
    used, remapped = np.unique(faces, return_inverse=True)
    n = np.rint(normals[used] * 127).astype(np.int8)
    if not np.all(np.any(n, axis=1)):
        raise ValueError("zero normal after quantization")
    coords = np.rint(uv[used] * 65535).astype("<u2")
    return q[used], n, to_bytes(rgb[used]), to_bytes(dyes[used]), remapped.reshape(faces.shape), to_bytes(projection[used]), coords


def to_bytes(unit):
    if not np.isfinite(unit).all() or np.any((unit < 0) | (unit > 1)):
        raise ValueError("packed color, mask or projection value outside [0, 1]")
    return np.rint(unit * 255).astype(np.uint8)


def pack(layers):
    vertices = sum(len(layer[0]) for layer in layers)
    triangles = sum(len(layer[4]) for layer in layers)
    if not 0 < vertices <= 65536 or not 0 < triangles <= 0xFFFFFFFF:
        raise ValueError(f"invalid signature count: {vertices} vertices, {triangles} triangles")
    faces = []
    cursor = 0
    for xyz, _, _, _, local, _, _ in layers:
        require_indices(local, len(xyz))
        faces.append((local + cursor).astype("<u2"))
        cursor += len(xyz)
    def block(i):
        return b"".join(layer[i].tobytes() for layer in layers)
    # Preserve the legacy prefix and one-byte projection weights for non-UV looks.
    data = struct.pack("<II", vertices, triangles) + b"".join(block(i) for i in range(4))
    data += b"".join(face.tobytes() for face in faces) + block(5)
    if layers[0][6].size:
        data += b"UV01" + block(6)
    return data, vertices, triangles


def packed_atlas(paint, name):
    data = bytes(paint.atlas(name).packed_file.data)
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png", data
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp", data
    raise ValueError("the runtime atlas must be packed as PNG or WebP")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, help="packed .blend")
    parser.add_argument("manifest", type=Path, help="JSON export manifest")
    parser.add_argument("output", type=Path, help="output directory")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    config = json.loads(args.manifest.read_text())
    keys(config, {"name", "atlas", "detail", "shared_detail", "roles", "parts"})
    name = config["name"]
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", name):
        raise ValueError("output name must be a lowercase, hyphen-separated slug")
    if args.input.suffix != ".blend" or not args.input.is_file():
        raise ValueError("input must be a .blend file")
    if bpy.app.online_access:
        raise ValueError("start Blender with --offline-mode")
    bpy.ops.wm.open_mainfile(filepath=str(args.input.resolve()), load_ui=False, use_scripts=False)
    if any(lib.packed_file is None for lib in bpy.data.libraries):
        raise ValueError("input has unpacked Blender libraries")
    atlas = config.get("atlas")
    detail = config.get("detail")
    # Interchangeable parts sample the worn outfit's atlas. Export UVs without a second image URL.
    shared = config.get("shared_detail", False)
    if not isinstance(shared, bool) or (shared and (atlas or detail)):
        raise ValueError("shared_detail requires a boolean and no separate atlas")
    if atlas and detail:
        raise ValueError("choose a projection atlas or a UV detail atlas")
    paint = Paint()
    image = packed_atlas(paint, atlas or detail) if atlas or detail else None
    pieces = {}
    hair_trim = []
    for obj, options, piece in selected_parts(config):
        try:
            layers = pieces.setdefault(piece, [])
            layer = quantize_layer(evaluated_layer(obj, options, paint, atlas, detail or shared))
            if options.get("hair_trim"):
                # Ties share the body binding, not the hair dye. Record their packed triangle ranges.
                if piece != "body":
                    raise ValueError("hair trim must be part of the body")
                start = sum(len(prev[4]) for prev in layers)
                hair_trim.append([start, start + len(layer[4])])
            layers.append(layer)
        except (ValueError, KeyError, TypeError, np.linalg.LinAlgError) as error:
            raise ValueError(f"{obj.name}: {error}") from error
    if None in pieces and len(pieces) > 1:
        raise ValueError("either every part rule names a piece or none does")
    args.output.mkdir(parents=True, exist_ok=True)
    header = "// Generated with scripts/export-avatar-mesh.py.\n"
    if None in pieces:
        layers = pieces[None]
        data, vertices, triangles = pack(layers)
        body = f'export default "{base64.b64encode(data).decode("ascii")}";\n'
        summary = f"{len(layers)} parts, {vertices} vertices, {triangles} triangles"
    else:
        # A kit module names its pieces in manifest order. build-avatar.ts encodes the packed pieces into `<name>.mesh`.
        packed = {piece: pack(layers) for piece, layers in pieces.items()}
        body = f"export const pieces = {json.dumps(list(packed))} as const;\n"
        body += f'export const meshUrl = new URL("./{name}.mesh", import.meta.url).href;\n'
        (args.output / f"{name}.packed").write_bytes(b"".join(struct.pack("<I", len(data)) + data for data, _, _ in packed.values()))
        summary = ", ".join(f"{piece} {v}/{t}" for piece, (_, v, t) in packed.items()) + " (vertices/triangles)"
        layers = [layer for group in pieces.values() for layer in group]
    if hair_trim:
        body += f"export const hairTrim = {json.dumps(hair_trim)} as const;\n"
    if detail and image:
        # Keep the asset reference in the lazy mesh module so disabled looks ship neither file.
        body += f'export const detailUrl = new URL("./{name}-detail.{image[0]}", import.meta.url).href;\n'
    (args.output / f"{name}.ts").write_text(header + body, encoding="ascii")
    if image:
        suffix, data = image
        kind = "detail" if detail else "projection"
        (args.output / f"{name}-{kind}.{suffix}").write_bytes(data)
    projected = sum(np.count_nonzero(layer[5]) for layer in layers)
    print(f"{name}: {summary}; {projected} projected vertices")


if __name__ == "__main__":
    main()
