"""On-demand runs of a project's air study for serve.py: one job at a time, started as
`node tools/sim-env-run.js` with an argument list (never a shell string) at a lower priority,
followed by its output and cancellable. The environment is checked here before the job starts.

    jobs = SimJobs(root, read_registry)
    jobs.start(project_id, env)  -> (status, payload)   POST /api/sim/run?project=<id>
    jobs.status(job_id)          -> (status, payload)   GET /api/sim/jobs/<id>
    jobs.cancel(job_id)          -> (status, payload)   DELETE /api/sim/jobs/<id>
"""

import datetime
import json
import os
import re
import secrets
import signal
import subprocess
import threading

KINDS = ("none", "drizzle", "rain", "snow")
RANGES = {"dayOfYear": (1, 365), "hour": (0, 24), "tOut": (-40, 55), "rh": (0, 100), "cloud": (0, 1), "wind": (0, 40), "visibility": (0.03, 50)}
PROJECT_ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,39}$")
JOB_ID = re.compile(r"^[A-Za-z0-9-]{1,40}$")
ITERATION = re.compile(r"^\s*(\d+)\s+mass\s")
MAX_ITER = 1200
KEEP_LINES = 30


def clean_env(raw):
    """The known fields of an environment, numbers in range; raises ValueError."""
    if not isinstance(raw, dict):
        raise ValueError("the body must be a JSON object")
    env = {}
    for key, (lo, hi) in RANGES.items():
        value = raw.get(key)
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not lo <= value <= hi:
            raise ValueError(f"{key} must be a number in {lo}..{hi}")
        env[key] = float(value)
    env["dayOfYear"] = int(round(env["dayOfYear"]))
    precip = raw.get("precip") or {}
    kind = precip.get("kind") if isinstance(precip, dict) else None
    if kind not in KINDS:
        raise ValueError(f"precip.kind must be one of {', '.join(KINDS)}")
    rate = 0.0 if kind == "none" else precip.get("rate")
    if isinstance(rate, bool) or not isinstance(rate, (int, float)) or not 0 <= rate <= 50:
        raise ValueError("precip.rate must be a number in 0..50")
    env["precip"] = {"kind": kind, "rate": float(rate)}
    return env


class SimJobs:
    def __init__(self, root, read_registry):
        self.root = root
        self.read_registry = read_registry
        self.jobs = {}
        self.lock = threading.Lock()

    def _busy(self):
        return any(j["state"] in ("starting", "running") for j in self.jobs.values())

    def start(self, project_id, raw_env):
        if not project_id or not PROJECT_ID.match(project_id):
            return 400, {"error": "a project id is needed"}
        entry = next((p for p in self.read_registry().get("projects", []) if p.get("id") == project_id), None)
        if not entry or not entry.get("sim"):
            return 400, {"error": f"project {project_id} has no air study"}
        try:
            env = clean_env(raw_env)
        except ValueError as exc:
            return 400, {"error": str(exc)}
        with self.lock:
            if self._busy():
                running = next(j for j in self.jobs.values() if j["state"] in ("starting", "running"))
                return 409, {"error": "another run is going", "job": running["id"]}
            job_id = datetime.datetime.now().strftime("%Y%m%d-%H%M%S-") + secrets.token_hex(2)
            job = {"id": job_id, "project": project_id, "env": env, "state": "starting", "iteration": 0, "maxIter": MAX_ITER,
                   "run": None, "error": None, "lines": [], "started": datetime.datetime.now().isoformat(timespec="seconds"), "proc": None}
            self.jobs[job_id] = job
        args = ["node", os.path.join(self.root, "tools", "sim-env-run.js"), "--project", project_id,
                "--env", json.dumps(env), "--job", job_id, "--max-iter", str(MAX_ITER)]
        try:
            proc = subprocess.Popen(args, cwd=self.root, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                                    start_new_session=True, preexec_fn=lambda: os.nice(10))
        except OSError as exc:
            job["state"] = "failed"
            job["error"] = f"could not start: {exc}"
            return 500, self._public(job)
        job["proc"] = proc
        job["state"] = "running"
        threading.Thread(target=self._follow, args=(job,), daemon=True).start()
        return 202, self._public(job)

    def _follow(self, job):
        proc = job["proc"]
        for line in proc.stdout:
            line = line.rstrip("\n")
            m = ITERATION.match(line)
            if m:
                job["iteration"] = int(m.group(1))
            if line.startswith("done "):
                job["run"] = line[5:].strip()
            elif line.startswith("error "):
                job["error"] = line[6:].strip()
            job["lines"] = (job["lines"] + [line])[-KEEP_LINES:]
        code = proc.wait()
        with self.lock:
            if job["state"] == "cancelling":
                job["state"] = "cancelled"
            elif code == 0 and job["run"]:
                job["state"] = "done"
            else:
                job["state"] = "failed"
                job["error"] = job["error"] or f"exit {code}"
            job["finished"] = datetime.datetime.now().isoformat(timespec="seconds")

    def _public(self, job):
        out = {k: v for k, v in job.items() if k not in ("proc", "lines")}
        out["progress"] = min(1.0, job["iteration"] / job["maxIter"]) if job["maxIter"] else 0
        out["tail"] = job["lines"][-5:]
        return out

    def status(self, job_id):
        if not job_id or not JOB_ID.match(job_id) or job_id not in self.jobs:
            return 404, {"error": "no such job"}
        return 200, self._public(self.jobs[job_id])

    def cancel(self, job_id):
        if not job_id or not JOB_ID.match(job_id) or job_id not in self.jobs:
            return 404, {"error": "no such job"}
        job = self.jobs[job_id]
        with self.lock:
            if job["state"] not in ("starting", "running"):
                return 409, self._public(job)
            job["state"] = "cancelling"
        try:
            os.killpg(job["proc"].pid, signal.SIGTERM)
        except (ProcessLookupError, PermissionError):
            pass
        return 202, self._public(job)
