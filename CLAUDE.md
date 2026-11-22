# iobuilder-cabinet

Cabinet design tool grown from the LH PoC wiring app. The first commit, tagged
`poc-handover-2026-11-19`, is the PoC app as handed over (drawings release 1.0). The plan is in
`~/Documents/Claude Plans/iobuilder-cabinet/v1/`; the engine / project / parts split is phase 2.

## Hard rules

1. **Saved state.** `data/state.json` holds the user's order and wiring status; losing it cannot
   be undone. Never write, copy over, move or delete any `data/state.json` or `data/backups/`,
   never send `PUT /api/state`, never commit them (they are gitignored). Reading is allowed.
2. **The archive is read only.** `/home/bear/Documents/Projects/digitizer/sites/wiring/` is the
   handed-over PoC: never change, add or delete anything inside it.
3. **Checks before any order list.** Conductor lengths come only from the 3D route
   (`engine/cabinet-lengths.js`), never from the estimated `length` values in the project's
   `data.js`. Run
   `node tools/run-checks.js` first, then give order quantities only after a per-spool audit
   (needed length x 1.2 against ordered and on hand), shown spool by spool. That audit is not a
   command yet: do it explicitly and show it.
4. **Checks run headless in Node.** `node tools/run-checks.js` runs every check without server or
   browser and compares outputs, stderr and exit codes with `tools/golden/`. A refactor must leave
   every check `same`. Use `--update-golden` only after a cabinet change the user confirmed, and
   commit the new golden files with that change. The golden files record the findings of the
   handover state; recorded does not mean accepted.
5. **No server or browser without the user's go-ahead.** That covers `./wiring.sh`, `serve.py` and
   `tools/audit/browser/` (those scripts need a running server and abort every non-GET request).
6. **CAD sources stay out of git.** STEP/IGES files are gitignored; the `.glb` files and
   `cad/models.json` are committed. `./wiring.sh` and `tools/step-to-glb.js` rebuild
   `cad/models.json` from the sources present in `cad/`, so without them the index is written
   empty: copy the sources from the archive into `cad/` first, or restore it with
   `git checkout cad/models.json`.
7. **ASCII-only code.** No em dash and no unicode arrows in code, files or commit messages; new
   code is plain ASCII, with `\u` escapes where a drawing string needs a glyph. No AI attribution
   (no `Co-Authored-By`) in commits or files.
8. **Local git only.** No remote, no push, no GitHub repo until the user approves it. Commit after
   each finished step with a short English message.
9. **Decision log is DRAFT.** `DECISIONS.md` (engine: rules, expectations, work rules, conventions,
   lessons, hardcoded places) and `projects/lh-poc/DECISIONS.md` (LH PoC facts) are unreviewed; no
   entry is approved. A new decision goes into the log of its kind; ask when unsure.

## Checks

| Name | Script | Looks at |
|---|---|---|
| clamps | `tools/validate-clamps.js` | clamp mapping, potentials and jumpers of the terminal blocks |
| schematic | `tools/schematic-check.js` | schematic set coverage, self-check, text geometry |
| map | `tools/check-map.js` | overview connection map geometry |
| routes | `tools/audit/routes3d-all.js` | 3D routes orthogonal, tip to tip, in front of the plate, not through parts |
| turnbacks | `tools/audit/uturn.js` | conductor ends that turn back past their terminal |
| stub-turns | `tools/audit/turns.js` | stub direction against the first route move |
| lengths | `tools/audit/lengths-test.js` | route and cut length of every routed conductor and cable |
| route-vs-data | `tools/audit/audit.js` | 3D route against the `data.js` length |
| clamp-optimiser | `tools/audit/clampopt.js` | shorter clamp orders (proposals only: the panel is built) |
