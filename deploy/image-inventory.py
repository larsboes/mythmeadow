"""Inventory the filesystem and retained layers of a locally built release candidate."""

import gzip
import hashlib
import json
import re
import subprocess
import sys
import tarfile
import tempfile
from pathlib import PurePosixPath


PACKAGE = re.compile(r"app/node_modules/(?:.+/node_modules/)?(?:@[^/]+/)?[^/]+/package\.json")
NOTICE = re.compile(
    r"(?:^|[._ -])(?:licen[cs]es?|notices?|copyright|copying|ofl|unlicense|attribution|"
    r"third[-_ ]?party(?:[-_ ]?notices?)?)(?:$|[._ -])", re.I,
)
NOTICE_DIRS = {"licenses", "licences", "notices"}
NOTICE_SUFFIXES = {"", ".htm", ".html", ".lic", ".license", ".md", ".notice", ".pdf", ".rst",
                   ".spdx", ".text", ".txt"}
MEDIA = {".avif", ".bin", ".garment", ".gif", ".glb", ".gltf", ".ico", ".jpg", ".jpeg", ".ktx", ".ktx2",
         ".mp3", ".ogg", ".otf", ".paint", ".part", ".png", ".rgba", ".svg", ".ttf", ".wav", ".webm", ".webp",
         ".woff", ".woff2", ".zip"}
BUN = "usr/local/bin/bun"
DPKG = "var/lib/dpkg/status"
BUN_CACHE = "root/.bun/"
APP = "app/"


def inventory(stream):
    entries = {}
    packages = {}
    application_files = {}
    art = {}
    notices = {}
    dependency_media = {}
    dependency_wasm = {}
    debian_packages = []
    visible_payloads = set()

    with tarfile.open(fileobj=stream, mode="r:") as archive:
        for item in archive:
            path = str(PurePosixPath(item.name))
            row = {"type": item.type.decode(), "mode": item.mode}
            if item.isfile() or item.islnk():
                with archive.extractfile(item) as content:
                    if path == DPKG or PACKAGE.fullmatch(path):
                        payload = content.read()
                        digest = hashlib.sha256(payload)
                        if path == DPKG:
                            debian_packages = installed_debian_packages(payload.decode())
                        else:
                            manifest = json.loads(payload)
                            packages[path] = {key: manifest.get(key) for key in ("name", "version", "license")}
                    else:
                        digest = hashlib.file_digest(content, "sha256")
                    row.update(bytes=content.tell(), sha256=digest.hexdigest())
            if item.issym() or item.islnk():
                row["target"] = item.linkname
            entries[path] = row

            name = PurePosixPath(path)
            if item.isdir():
                continue
            visible_payloads.add(path)
            is_app = path.startswith(APP)
            extension = name.suffix.lower()
            is_notice = (extension in NOTICE_SUFFIXES and NOTICE.search(name.name)
                         or NOTICE_DIRS.intersection(part.lower() for part in name.parts[:-1]))
            if (is_app or path.startswith("usr/share/doc/")) and is_notice:
                notices[path] = row
            if path.startswith("app/art/"):
                art[path] = row
            elif path.startswith("app/node_modules/"):
                if extension == ".wasm":
                    dependency_wasm[path] = row
                elif extension in MEDIA or (extension == ".json" and "fonts" in name.parts[:-1]):
                    dependency_media[path] = row
            elif is_app:
                application_files[path] = row

    if not packages or not debian_packages or not art or "sha256" not in entries.get(BUN, {}):
        raise ValueError("The container filesystem is missing expected Mythmeadow or Bun build contents.")
    manifest = json.dumps(entries, sort_keys=True, separators=(",", ":")).encode()
    cache = [row for path, row in entries.items() if path.startswith(BUN_CACHE) and "bytes" in row]
    return {
        "filesystemEntries": len(entries),
        "filesystemManifestSha256": hashlib.sha256(manifest).hexdigest(),
        "bun": entries[BUN],
        "bunCache": {"files": len(cache), "logicalBytes": sum(row["bytes"] for row in cache)},
        "debianPackages": sorted(debian_packages),
        "appPackages": packages,
        "applicationFiles": application_files,
        "art": art,
        "notices": notices,
        "dependencyMedia": dependency_media,
        "dependencyWasm": dependency_wasm,
    }, visible_payloads


def installed_debian_packages(status):
    packages = []
    for stanza in status.strip().split("\n\n"):
        fields = dict(line.split(": ", 1) for line in stanza.splitlines() if not line.startswith(" ") and ": " in line)
        if fields.get("Status") == "install ok installed":
            packages.append([fields["Package"], fields["Version"], fields["Architecture"], fields.get("Source")])
    return packages


def layer_payloads(blob, diff_id):
    compressed = blob.read(2) == b"\x1f\x8b"
    blob.seek(0)
    payloads = []
    whiteouts = 0
    with gzip.GzipFile(fileobj=blob) if compressed else blob as layer:
        digest = "sha256:" + hashlib.file_digest(layer, "sha256").hexdigest()
        if digest != diff_id:
            raise ValueError(f"Saved layer does not match inspected diff ID {diff_id}.")
        layer.seek(0)
        with tarfile.open(fileobj=layer, mode="r:") as contents:
            for item in contents:
                path = PurePosixPath(item.name)
                if path.is_absolute() or ".." in path.parts:
                    raise ValueError(f"Invalid filesystem path in saved layer {diff_id}.")
                if path.name.startswith(".wh."):
                    whiteouts += 1
                elif not item.isdir():
                    payloads.append(str(path))
    return payloads, whiteouts


def inventory_layers(stream, image, visible_payloads):
    """Compare every raw layer with the actual container export, including overwritten entries."""
    layer_reports = []
    occurrences = {}
    with tarfile.open(fileobj=stream, mode="r:") as saved:
        with saved.extractfile("manifest.json") as manifest:
            [record] = json.load(manifest)
        with saved.extractfile(record["Config"]) as config:
            raw_config = config.read()
        # Docker can identify an image by its config or by its manifest, depending on the image store.
        config_digest = hashlib.sha256(raw_config).hexdigest()
        if PurePosixPath(record["Config"]).name.removesuffix(".json") != config_digest:
            raise ValueError("Saved image configuration does not match its archive digest.")
        config = json.loads(raw_config)
        if (config["rootfs"]["diff_ids"] != image["layerDiffIds"]
                or config["architecture"] != image["architecture"] or config["os"] != image["os"]):
            raise ValueError("Saved image platform or layer list does not match the inspected image.")
        for position, (archive_path, diff_id) in enumerate(zip(record["Layers"], image["layerDiffIds"], strict=True)):
            with saved.extractfile(archive_path) as blob:
                payloads, whiteouts = layer_payloads(blob, diff_id)
            for path in payloads:
                occurrences.setdefault(path, []).append(position)
            layer_reports.append({"diffId": diff_id, "payloadEntries": len(payloads), "whiteouts": whiteouts,
                                  "appEntries": sum(path.startswith(APP) for path in payloads),
                                  "bunCacheEntries": sum(path.startswith(BUN_CACHE) for path in payloads)})

    hidden = {}
    for path, positions in occurrences.items():
        # A visible payload has one surviving instance. Earlier instances still ship in the saved image.
        obscured = positions[:-1] if path in visible_payloads else positions
        if obscured:
            hidden[path] = obscured
    app_hidden = {path: positions for path, positions in hidden.items() if path.startswith((APP, BUN_CACHE))}
    return {"configDigest": "sha256:" + config_digest, "byLayer": layer_reports,
            "hiddenEntries": sum(map(len, hidden.values())),
            "hiddenAppOrBunCacheEntries": app_hidden,
            "appOrBunCacheEntriesOnlyInExport": sorted(path for path in visible_payloads - occurrences.keys()
                                                      if path.startswith((APP, BUN_CACHE)))}


def inspect_image(ref):
    # Select fields explicitly so image environment variables never enter the report.
    template = ('{"id":{{json .Id}},"os":{{json .Os}},"architecture":{{json .Architecture}},'
                '"layerDiffIds":{{json .RootFS.Layers}}}')
    image = json.loads(subprocess.check_output(["docker", "image", "inspect", "--format", template, ref]))
    container = subprocess.check_output(["docker", "create", "--pull=never", image["id"]], text=True).strip()
    try:
        with tempfile.TemporaryFile() as filesystem:
            subprocess.run(["docker", "export", container], stdout=filesystem, check=True)
            filesystem.seek(0)
            report, visible_payloads = inventory(filesystem)
    finally:
        subprocess.run(["docker", "rm", "-v", container], check=True, stdout=subprocess.DEVNULL)
    with tempfile.TemporaryFile() as saved:
        subprocess.run(["docker", "image", "save", image["id"]], stdout=saved, check=True)
        saved.seek(0)
        layers = inventory_layers(saved, image, visible_payloads)
    return {"image": image, "layers": layers, **report}


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python3 deploy/image-inventory.py IMAGE")
    print(json.dumps(inspect_image(sys.argv[1]), indent=2, sort_keys=True))
