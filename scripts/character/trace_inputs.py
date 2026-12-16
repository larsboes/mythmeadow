"""Run a Blender script and record the repository files that its output can depend on.

Usage inside Blender: --python scripts/character/trace_inputs.py -- <record.json> <script.py> [script args...]

The record lists the Python modules whose functions ran after import, every module from which
they import a value that is not a plain function (constants, tables and classes, with that
module's own imports, because import-time code computes them), and every data file the run
opened under the repository. A plain function that never ran cannot change the output, and one
that ran is recorded itself.
"""

import ast
import inspect
import json
import runpy
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRIPTS = ROOT / "scripts"


def _local(path):
    # Generated code reports pseudo-files such as "<string>" or "<frozen importlib._bootstrap>".
    if str(path).startswith("<"):
        return None
    try:
        return Path(path).resolve().relative_to(ROOT).as_posix()
    except (ValueError, OSError):
        return None


def _module_file(name, origin):
    """Resolve a local import to its source file, or None for the standard library and packages."""
    for folder in (origin.parent, SCRIPTS / "character", SCRIPTS):
        candidate = folder / f"{name.split('.')[0]}.py"
        if candidate.exists():
            return candidate
    return None


_IMPORTS = {}


def _import_names(path):
    """Local modules one source file imports, each with the imported names (None for `import x`)."""
    if path not in _IMPORTS:
        found = []
        for node in ast.walk(ast.parse(path.read_text(), str(path))):
            if isinstance(node, ast.ImportFrom) and node.module and not node.level:
                found.append((node.module, [alias.name for alias in node.names]))
            elif isinstance(node, ast.Import):
                found.extend((alias.name, None) for alias in node.names)
        _IMPORTS[path] = [(source, names) for module, names in found
                          if (source := _module_file(module, path)) and source != path]
    return _IMPORTS[path]


def _reads_values(source, names):
    """True unless every imported name is a plain function, which the profile records when it runs."""
    if names is None or "*" in names:
        return True
    module = next((m for m in list(sys.modules.values())
                   if getattr(m, "__file__", None) and Path(m.__file__).resolve() == source), None)
    if module is None:
        return True
    return any(not inspect.isfunction(getattr(module, name, None)) for name in names)


def _importer(frame):
    """The local module whose import-time code is on the stack, or None after imports."""
    while frame:
        if frame.f_code.co_name == "<module>" and _local(frame.f_code.co_filename):
            return Path(frame.f_code.co_filename).resolve()
        frame = frame.f_back
    return None


def main():
    args = sys.argv[sys.argv.index("--") + 1:]
    record, script, rest = Path(args[0]), Path(args[1]).resolve(), args[2:]
    executed, opened = set(), set()
    # Calls and file reads during import, keyed by the module whose top-level code made them.
    at_import, read_at_import = {}, {}
    importing = True

    def audit(event, payload):
        if event != "open" or not isinstance(payload[0], (str, Path)):
            return
        local = _local(payload[0])
        if not local or local.endswith((".py", ".pyc")) or local.startswith("avatar-review/"):
            return
        owner = _importer(sys._getframe(1)) if importing else None
        if owner:
            read_at_import.setdefault(owner, set()).add(local)
        else:
            opened.add(local)

    monitoring = sys.monitoring
    tool = monitoring.PROFILER_ID

    def started(code, _offset):
        if not importing:
            # One report per function is enough after import; stop paying for the rest.
            executed.add(code.co_filename)
            return monitoring.DISABLE
        if code.co_name != "<module>" and code.co_filename.endswith(".py") and _local(code.co_filename):
            owner = _importer(sys._getframe(1))
            if owner:
                at_import.setdefault(owner, set()).add(Path(code.co_filename).resolve())
        return None

    sys.argv = [str(script), "--", *rest]
    sys.path.insert(0, str(script.parent))
    sys.addaudithook(audit)
    monitoring.use_tool_id(tool, "trace_inputs")
    monitoring.register_callback(tool, monitoring.events.PY_START, started)
    monitoring.set_events(tool, monitoring.events.PY_START)
    try:
        # Import every module first, so the run below records only the work for this look.
        runpy.run_path(str(script), run_name="__traced_import__")
        importing = False
        monitoring.restart_events()
        runpy.run_path(str(script), run_name="__main__")
    finally:
        monitoring.set_events(tool, 0)
        monitoring.free_tool_id(tool)
    ran = {Path(name).resolve() for name in executed if _local(name) and name.endswith(".py")}
    # Start from the code that ran. Add each module whose values it reads, and the code and
    # files that computed those values at import. The entry script's function imports are skipped.
    modules, queue = set(), [script, *ran]
    while queue:
        path = queue.pop()
        if path in modules or not _local(path):
            continue
        modules.add(path)
        queue.extend(at_import.get(path, ()))
        opened.update(read_at_import.get(path, ()))
        queue.extend(source for source, names in _import_names(path) if _reads_values(source, names))
    files = sorted({_local(path) for path in modules} | opened)
    record.write_text(json.dumps({"script": _local(script), "files": files}, indent=1) + "\n")


main()
