"""Saves the unit's placement of a project for serve.py: POST /api/site/place?project=<id> with
the JSON body {"lat", "lon", "home"} rewrites the two numbers of the location line and the HOME
line of the project's scenery.js, nothing else, atomically, after copying the previous file to a
backup outside the repository. Never touches the state files.

    place = SitePlace(root, read_registry)
    place.save(project_id, body) -> (status, payload)

Checks: the project is in the registry and lists scenery.js; the body has exactly lat, lon and
home, finite numbers; home in 0..360 (360 is 0); the new point within MAX_MOVE_M of the saved one
and within MAX_FROM_BUILT_M of the point the derived site files were built around (the terrain
header's site: the extracts, terrain and photo levels cover it); scenery.js has exactly one
location line and one HOME line of the expected form.
"""

import datetime
import json
import math
import os
import re
import tempfile
import threading

PROJECT_ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,39}$")
NUMBER = r"-?\d+(?:\.\d+)?"
LOCATION = re.compile(r"^(\s*location:\s*\{\s*lat:\s*)(" + NUMBER + r")(\s*,\s*lon:\s*)(" + NUMBER + r")(\s*\},?[ \t]*)$", re.M)
HOME = re.compile(r"^(\s*const HOME = )(" + NUMBER + r")(;[ \t]*)$", re.M)
TERRAIN_FILE = re.compile(r"^\s*file:\s*'(projects/[A-Za-z0-9_./-]+/terrain\.json)'", re.M)
MAX_MOVE_M = 150.0
MAX_FROM_BUILT_M = 250.0
MAX_BODY = 512
KEEP_BACKUPS = 30
EARTH = 6378137.0


def distance_m(a, b):
    """Metres between two (lat, lon) points on the local tangent plane (short distances)."""
    k = math.pi / 180 * EARTH
    de = (b[1] - a[1]) * k * math.cos(math.radians(a[0]))
    dn = (b[0] - a[0]) * k
    return math.hypot(de, dn)


def clean(body):
    """lat, lon, home from the request body; raises ValueError."""
    if not isinstance(body, dict) or set(body.keys()) != {"lat", "lon", "home"}:
        raise ValueError("the body must be {lat, lon, home} and nothing else")
    out = {}
    for key, lo, hi in (("lat", -90.0, 90.0), ("lon", -180.0, 180.0), ("home", 0.0, 360.0)):
        v = body[key]
        if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) or not lo <= v <= hi:
            raise ValueError(f"{key} must be a number in {lo:g}..{hi:g}")
        out[key] = float(v)
    out["lat"] = round(out["lat"], 6)
    out["lon"] = round(out["lon"], 6)
    out["home"] = round(out["home"], 1) % 360.0
    return out


def write_atomic(path, text):
    folder = os.path.dirname(path)
    mode = os.stat(path).st_mode & 0o777
    fd, tmp = tempfile.mkstemp(dir=folder, prefix=".scenery-", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="") as f:
            f.write(text)
            f.flush()
            os.fsync(f.fileno())
        os.chmod(tmp, mode)
        os.replace(tmp, path)
    except BaseException:
        if os.path.exists(tmp):
            os.remove(tmp)
        raise


class SitePlace:
    def __init__(self, root, read_registry, backup_dir=None):
        self.root = root
        self.read_registry = read_registry
        self.backup_dir = backup_dir or os.environ.get("WIRING_PLACE_BACKUPS") or os.path.join(tempfile.gettempdir(), "iobuilder-cabinet-place")
        self.lock = threading.Lock()

    def _scenery(self, project_id):
        if not isinstance(project_id, str) or not PROJECT_ID.match(project_id):
            raise LookupError("malformed project id")
        entry = next((p for p in self.read_registry().get("projects", []) if p.get("id") == project_id), None)
        if entry is None:
            raise LookupError("unknown project")
        if "scenery.js" not in (entry.get("files") or []):
            raise LookupError("the project has no scenery.js")
        path = os.path.realpath(os.path.join(self.root, "projects", project_id, "scenery.js"))
        projects = os.path.realpath(os.path.join(self.root, "projects"))
        if not path.startswith(projects + os.sep) or not os.path.isfile(path):
            raise LookupError("scenery.js not found")
        return path

    def _built_site(self, text):
        """The point the terrain was built around (its header's site), or None."""
        m = TERRAIN_FILE.search(text)
        if not m:
            return None
        try:
            with open(os.path.join(self.root, m.group(1)), "r", encoding="utf-8") as f:
                site = json.load(f).get("site") or {}
            return (float(site["lat"]), float(site["lon"]))
        except (OSError, ValueError, KeyError, TypeError):
            return None

    def _backup(self, project_id, text):
        os.makedirs(self.backup_dir, exist_ok=True)
        stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M%S-%f")
        path = os.path.join(self.backup_dir, f"{project_id}-scenery-{stamp}.js.bak")
        with open(path, "w", encoding="utf-8", newline="") as f:
            f.write(text)
        mine = sorted(n for n in os.listdir(self.backup_dir) if n.startswith(f"{project_id}-scenery-") and n.endswith(".js.bak"))
        for old in mine[:-KEEP_BACKUPS]:
            os.remove(os.path.join(self.backup_dir, old))
        return path

    def save(self, project_id, body):
        try:
            path = self._scenery(project_id)
        except LookupError as exc:
            return 400, {"error": f"project refused: {exc}"}
        try:
            new = clean(body)
        except ValueError as exc:
            return 400, {"error": str(exc)}
        with self.lock:
            with open(path, "r", encoding="utf-8", newline="") as f:
                text = f.read()
            loc = list(LOCATION.finditer(text))
            home = list(HOME.finditer(text))
            if len(loc) != 1 or len(home) != 1:
                return 409, {"error": "scenery.js does not have exactly one location line and one HOME line of the expected form"}
            old = {"lat": float(loc[0].group(2)), "lon": float(loc[0].group(4)), "home": float(home[0].group(2))}
            moved = distance_m((old["lat"], old["lon"]), (new["lat"], new["lon"]))
            if moved > MAX_MOVE_M:
                return 400, {"error": f"the new point is {moved:.0f} m from the saved one (at most {MAX_MOVE_M:.0f} m per save)"}
            built = self._built_site(text)
            if built is not None:
                off = distance_m(built, (new["lat"], new["lon"]))
                if off > MAX_FROM_BUILT_M:
                    return 400, {"error": f"the new point is {off:.0f} m from where the site files were built (at most {MAX_FROM_BUILT_M:.0f} m)"}
            if old["lat"] == new["lat"] and old["lon"] == new["lon"] and old["home"] == new["home"]:
                return 200, {"saved": False, "unchanged": True, "location": {"lat": new["lat"], "lon": new["lon"]}, "home": new["home"]}
            home_text = f"{new['home']:g}"
            out = LOCATION.sub(lambda m: f"{m.group(1)}{new['lat']:.6f}{m.group(3)}{new['lon']:.6f}{m.group(5)}", text, count=1)
            out = HOME.sub(lambda m: f"{m.group(1)}{home_text}{m.group(3)}", out, count=1)
            backup = self._backup(project_id, text)
            write_atomic(path, out)
        return 200, {
            "saved": True, "location": {"lat": new["lat"], "lon": new["lon"]}, "home": new["home"],
            "previous": old, "moved": round(moved, 2), "backup": backup
        }
