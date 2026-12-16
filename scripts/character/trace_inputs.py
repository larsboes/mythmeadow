"""Run a Blender script and record the repository code and data that its output can depend on.

Usage inside Blender: --python scripts/character/trace_inputs.py -- <record.json> <script.py> [script args...]

Python dependencies are recorded per top-level unit as `path#name`: each top-level function that
ran, every top-level class, and `path#<module>` for the module-level statements of each module
that ran or whose values were read. A module's import-time code counts for the module that ran
it. Data files that the run opened are recorded whole. A unit that is not listed cannot change
the output of this run.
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


def _module(source):
    return next((m for m in list(sys.modules.values())
                 if (file := getattr(m, "__file__", None)) and Path(file).resolve() == source), None)


def _unit(code):
    """The top-level function or class a code object belongs to; module-level code is `<module>`."""
    name = code.co_qualname.split(".")[0]
    return "<module>" if name.startswith("<") else name


_CLASSES = {}


def _classes(path):
    """Top-level classes. Generated methods such as dataclass `__init__` never report a start."""
    if path not in _CLASSES:
        tree = ast.parse(path.read_text(), str(path))
        _CLASSES[path] = [node.name for node in tree.body if isinstance(node, ast.ClassDef)]
    return _CLASSES[path]


def _value_units(source, names):
    """Units read by importing names from a module. A plain function counts only when it runs."""
    module = _module(source)
    if names is None or "*" in names or module is None:
        return {(source, "<module>")}
    units = set()
    for name in names:
        value = getattr(module, name, None)
        if inspect.isfunction(value):
            continue
        units.add((source, "<module>"))
        if inspect.isclass(value) and name in _classes(source):
            units.add((source, name))
    return units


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
        if not code.co_filename.endswith(".py") or not _local(code.co_filename):
            return monitoring.DISABLE if not importing else None
        unit = (Path(code.co_filename).resolve(), _unit(code))
        if not importing:
            # One report per function is enough after import; stop paying for the rest.
            executed.add(unit)
            return monitoring.DISABLE
        if code.co_name != "<module>":
            owner = _importer(sys._getframe(1))
            if owner:
                at_import.setdefault(owner, set()).add(unit)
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
    # Start from the units that ran and the entry script. Each module that contributes code adds its
    # module-level statements, its classes, the values it imports and the code that computed them.
    units, seen, queue = set(executed), set(), [script, *{path for path, _ in executed}]
    while queue:
        path = queue.pop()
        if path in seen or not _local(path):
            continue
        seen.add(path)
        units.add((path, "<module>"))
        units.update((path, name) for name in _classes(path))
        opened.update(read_at_import.get(path, ()))
        imported = set(at_import.get(path, ()))
        for source, names in _import_names(path):
            imported |= _value_units(source, names)
        units |= imported
        queue.extend(source for source, _ in imported)
    files = sorted({f"{_local(path)}#{name}" for path, name in units if _local(path)} | opened)
    record.write_text(json.dumps({"script": _local(script), "files": files}, indent=1) + "\n")


main()
