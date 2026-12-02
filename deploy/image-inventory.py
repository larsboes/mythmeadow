"""Inventory the merged filesystem of a locally built release candidate."""

import hashlib
import json
import re
import subprocess
import sys
import tarfile
import tempfile
from pathlib import PurePosixPath


PACKAGE = re.compile(r"app/node_modules/(?:.+/node_modules/)?(?:@[^/]+/)?[^/]+/package\.json")
NOTICE = re.compile(r"(?:licen[cs]e|notice|copyright|copying|third[-_ ]?party(?:[-_ ]?notices?)?)(?:[._ -].*)?", re.I)
NOTICE_DIRS = {"licenses", "licences", "notices"}
MEDIA = {".avif", ".gif", ".glb", ".gltf", ".jpg", ".jpeg", ".mp3", ".ogg", ".otf",
         ".png", ".svg", ".ttf", ".wav", ".webm", ".webp", ".woff", ".woff2", ".zip"}
BUN = "usr/local/bin/bun"
DPKG = "var/lib/dpkg/status"


def inventory(stream):
    entries = {}
    packages = {}
    application_files = {}
    art = {}
    notices = {}
    dependency_media = {}
    debian_packages = []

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
            is_app = path.startswith("app/")
            is_notice = NOTICE.fullmatch(name.name) or NOTICE_DIRS.intersection(part.lower() for part in name.parts[:-1])
            if (is_app or path.startswith("usr/share/doc/")) and is_notice:
                notices[path] = row
            if path.startswith("app/art/"):
                art[path] = row
            elif path.startswith("app/node_modules/"):
                if name.suffix.lower() in MEDIA:
                    dependency_media[path] = row
            elif is_app:
                application_files[path] = row

    if not packages or not debian_packages or not art or "sha256" not in entries.get(BUN, {}):
        raise ValueError("The container filesystem is missing expected Fablefurrow or Bun build contents.")
    manifest = json.dumps(entries, sort_keys=True, separators=(",", ":")).encode()
    cache = [row for path, row in entries.items() if path.startswith("root/.bun/") and "bytes" in row]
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
    }


def installed_debian_packages(status):
    packages = []
    for stanza in status.strip().split("\n\n"):
        fields = dict(line.split(": ", 1) for line in stanza.splitlines() if not line.startswith(" ") and ": " in line)
        if fields.get("Status") == "install ok installed":
            packages.append([fields["Package"], fields["Version"], fields["Architecture"], fields.get("Source")])
    return packages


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
            report = inventory(filesystem)
    finally:
        subprocess.run(["docker", "rm", "-v", container], check=True, stdout=subprocess.DEVNULL)
    return {"image": image, **report}


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python3 deploy/image-inventory.py IMAGE")
    print(json.dumps(inspect_image(sys.argv[1]), indent=2, sort_keys=True))
