#!/usr/bin/env python3
"""Local server for the IO Builder Cabinet page.

Serves this folder on http://127.0.0.1:8765/wiring.html and stores the page state
(layout, edits, checklist ticks, BOM) of every project of projects/registry.js in its own
state file: a project with "stateDir" in the registry keeps it there (lh-poc: data/state.json
and data/backups/), every other one in data/projects/<id>/. Start it with ./wiring.sh, or run
it directly without arguments.
"""

import datetime
import http.server
import json
import os
import re
import secrets
import signal
import sys
import tempfile
import threading
import urllib.parse

ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(ROOT, "tools"))
from sim_jobs import SimJobs  # noqa: E402
from site_place import SitePlace, MAX_BODY as MAX_PLACE_BODY  # noqa: E402
DATA_DIR = os.path.join(ROOT, "data")
REGISTRY = os.path.join(ROOT, "projects", "registry.js")
PROJECT_ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,39}$")
# 127.0.0.1 = this computer only; wiring.sh sets 0.0.0.0 when LAN access is switched on.
HOST = os.environ.get("WIRING_HOST", "127.0.0.1")
PORT = int(os.environ.get("WIRING_PORT", "8765"))
MAX_BODY = 5 * 1024 * 1024
MAX_CLIENTS = 200

lock = threading.Lock()
MAX_SIM_BODY = 4096


class StateFileError(Exception):
    """A project's state file exists but is not a readable state document."""


class ProjectError(Exception):
    """The project of a state call is not one of the registry."""


def read_registry():
    """The registry object of projects/registry.js: the strict JSON between its outer braces."""
    with open(REGISTRY, "r", encoding="utf-8") as f:
        text = f.read()
    start = text.index("{", text.index("Wiring.projectRegistry"))
    return json.loads(text[start:text.rindex("}") + 1])


def project_paths(project):
    """State file and backup folder of a project of the registry; None for the default project
    when project is None. Raises ProjectError for an id that is malformed or not registered."""
    registry = read_registry()
    pid = registry.get("default") if project is None else project
    if not isinstance(pid, str) or not PROJECT_ID.match(pid):
        raise ProjectError("malformed project id")
    entry = next((p for p in registry.get("projects", []) if p.get("id") == pid), None)
    if entry is None:
        raise ProjectError("unknown project")
    rel = entry.get("stateDir") or os.path.join("data", "projects", pid)
    folder = os.path.realpath(os.path.join(ROOT, rel))
    data = os.path.realpath(DATA_DIR)
    if folder != data and not folder.startswith(data + os.sep):
        raise ProjectError("state folder outside data/")
    return {"id": pid, "state": os.path.join(folder, "state.json"), "backups": os.path.join(folder, "backups")}


def read_doc(paths):
    """Returns the state document; rev 0 only when the file does not exist yet."""
    try:
        with open(paths["state"], "r", encoding="utf-8") as f:
            doc = json.load(f)
    except FileNotFoundError:
        return {"rev": 0, "savedAt": None, "state": {}, "fileId": None}
    except (OSError, ValueError, UnicodeDecodeError) as exc:
        raise StateFileError(str(exc)) from exc
    if not isinstance(doc, dict) or not isinstance(doc.get("state"), dict) or not isinstance(doc.get("rev"), int):
        raise StateFileError("expected an object with integer 'rev' and object 'state'")
    return doc


def write_atomic(path, payload):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(path), prefix=".state-", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, path)
    except BaseException:
        if os.path.exists(tmp):
            os.remove(tmp)
        raise


def keep_backups(paths, current, reason):
    """Keeps the first saved version of each day and a copy before every JSON import;
    existing backups are never touched."""
    if not current.get("rev"):
        return
    backup_dir = paths["backups"]
    day = datetime.date.today().isoformat()
    daily = os.path.join(backup_dir, f"state-{day}.json")
    if not os.path.exists(daily):
        write_atomic(daily, current)
    if reason in ("import", "restore", "recover"):
        stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
        target = os.path.join(backup_dir, f"state-{stamp}-rev{current['rev']}-before-{reason}.json")
        if not os.path.exists(target):
            write_atomic(target, current)


def update_clients(clients, session, seq, saved_at):
    """Last saved change counter per page session, so a page can tell after a reload
    whether a save sent while closing (keepalive, response never read) reached the file."""
    clients = dict(clients) if isinstance(clients, dict) else {}
    if isinstance(session, str) and session and isinstance(seq, int):
        clients[session] = {"seq": seq, "at": saved_at}
    if len(clients) > MAX_CLIENTS:
        newest = sorted(clients.items(), key=lambda kv: str((kv[1] or {}).get("at") or ""), reverse=True)
        clients = dict(newest[:MAX_CLIENTS])
    return clients


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def _route(self):
        return self.path.split("?", 1)[0]

    def _project(self):
        """Paths of the project named by ?project=<id> (the registry default without it); sends
        400 and returns None for a project the registry does not list."""
        query = urllib.parse.parse_qs(self.path.split("?", 1)[1] if "?" in self.path else "", keep_blank_values=True)
        values = query.get("project")
        try:
            return project_paths(values[0] if values else None)
        except ProjectError as exc:
            self._send_json(400, {"error": f"project refused: {exc}"})
        except (OSError, ValueError) as exc:
            self._send_json(500, {"error": f"project registry unreadable: {exc}"})
        return None

    def _send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        # Lets wiring.sh tell this folder's server from a copy running on the same port.
        self.send_header("X-Wiring-Root", urllib.parse.quote(ROOT))
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _query_value(self, name):
        query = urllib.parse.parse_qs(self.path.split("?", 1)[1] if "?" in self.path else "")
        values = query.get(name)
        return values[0] if values else None

    def do_GET(self):
        if self._route().startswith("/api/sim/jobs/"):
            self._send_json(*sim_jobs.status(self._route().rsplit("/", 1)[1]))
            return
        if self._route() == "/api/state":
            paths = self._project()
            if paths is None:
                return
            with lock:
                try:
                    doc = read_doc(paths)
                except StateFileError as exc:
                    self._send_json(500, {"error": f"state file unreadable: {exc}"})
                    return
            self._send_json(200, dict(doc, project=paths["id"]))
            return
        super().do_GET()

    def do_PUT(self):
        if self._route() != "/api/state":
            self._send_json(404, {"error": "not found"})
            return
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > MAX_BODY:
            self._send_json(413, {"error": "body missing or too large"})
            return
        try:
            body = json.loads(self.rfile.read(length).decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            self._send_json(400, {"error": "invalid JSON"})
            return
        if not isinstance(body, dict) or not isinstance(body.get("state"), dict):
            self._send_json(400, {"error": "expected {baseRev, state}"})
            return
        paths = self._project()
        if paths is None:
            return
        # A page names its project in the URL and in the body; both must agree, so a page of one
        # project can never write into the state of another.
        if "project" in body and body.get("project") != paths["id"]:
            self._send_json(409, {"error": "different project", "reason": "project", "project": paths["id"]})
            return
        with lock:
            try:
                current = read_doc(paths)
            except StateFileError as exc:
                self._send_json(500, {"error": f"state file unreadable: {exc}"})
                return
            # A state file gets a random id when it is created; a page that loaded another
            # incarnation of the file (deleted, replaced, restored from backup) must not
            # write into this one even if the revision numbers happen to match.
            file_id = current.get("fileId")
            if file_id and body.get("fileId") != file_id:
                self._send_json(409, {"error": "different state file", "reason": "file", "rev": current["rev"], "fileId": file_id})
                return
            if not file_id and current["rev"] == 0 and body.get("fileId"):
                self._send_json(409, {"error": "state file missing", "reason": "file", "rev": 0, "fileId": None})
                return
            if body.get("baseRev") != current["rev"]:
                self._send_json(409, {"error": "revision conflict", "rev": current["rev"], "fileId": file_id})
                return
            keep_backups(paths, current, body.get("reason"))
            clients = update_clients(current.get("clients"), body.get("session"), body.get("seq"), body.get("savedAt"))
            doc = {
                "rev": current["rev"] + 1,
                "fileId": file_id or secrets.token_hex(8),
                "savedAt": body.get("savedAt"),
                "state": body["state"],
                "clients": clients,
            }
            write_atomic(paths["state"], doc)
        self._send_json(200, {"rev": doc["rev"], "fileId": doc["fileId"], "project": paths["id"]})

    def do_POST(self):
        # The unit's placement into the project's scenery.js (tools/site_place.py): the location
        # and HOME lines only, never the state.
        if self._route() == "/api/site/place":
            length = int(self.headers.get("Content-Length") or 0)
            if length <= 0 or length > MAX_PLACE_BODY:
                self._send_json(400, {"error": "the placement must come as a small JSON body"})
                return
            try:
                body = json.loads(self.rfile.read(length).decode("utf-8"))
            except (ValueError, UnicodeDecodeError):
                self._send_json(400, {"error": "the body is not JSON"})
                return
            self._send_json(*site_place.save(self._query_value("project"), body))
            return
        # On-demand air study runs (tools/sim_jobs.py); nothing else takes a POST.
        if self._route() != "/api/sim/run":
            self._send_json(404, {"error": "not found"})
            return
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > MAX_SIM_BODY:
            self._send_json(400, {"error": "the environment must come as a small JSON body"})
            return
        try:
            env = json.loads(self.rfile.read(length).decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            self._send_json(400, {"error": "the body is not JSON"})
            return
        self._send_json(*sim_jobs.start(self._query_value("project"), env))

    def do_DELETE(self):
        if not self._route().startswith("/api/sim/jobs/"):
            self._send_json(404, {"error": "not found"})
            return
        self._send_json(*sim_jobs.cancel(self._route().rsplit("/", 1)[1]))

    def end_headers(self):
        if self._route().endswith((".html", ".js", ".css")):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, fmt, *args):
        if self.command in ("PUT", "POST") or (len(args) > 1 and str(args[1]).startswith(("4", "5"))):
            sys.stderr.write("%s %s\n" % (self.log_date_time_string(), fmt % args))


sim_jobs = SimJobs(ROOT, read_registry)
site_place = SitePlace(ROOT, read_registry)


def stop(signum, frame):
    raise KeyboardInterrupt


def main():
    server = http.server.ThreadingHTTPServer((HOST, PORT), Handler)
    signal.signal(signal.SIGTERM, stop)
    if HOST == "0.0.0.0":
        print(f"Wiring drawing: http://127.0.0.1:{PORT}/wiring.html, from the LAN http://<this computer>:{PORT}/wiring.html")
    else:
        print(f"Wiring drawing: http://{HOST}:{PORT}/wiring.html")
    for entry in read_registry().get("projects", []):
        try:
            where = project_paths(entry.get("id"))["state"]
        except ProjectError as exc:
            where = f"refused: {exc}"
        print(f"State file:     {where} ({entry.get('id')})")
    print("Stop with Ctrl+C.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print()
    finally:
        # Taken and never released: a save in progress finishes, later ones never start.
        lock.acquire()
        server.server_close()


if __name__ == "__main__":
    main()
