# iobuilder-cabinet

Cabinet design tool grown from the LH PoC wiring app. The first commit, tagged
`poc-handover-2026-11-19`, is the PoC app as handed over (drawings release 1.0). The plan is in
`~/Documents/Claude Plans/iobuilder-cabinet/v1/`.

## Layout

| Folder | Holds |
|---|---|
| `engine/` | the program: lists, BOM, 3D, routing, lengths, schematic, map, thermal, CFD, UI. No device names (`node tools/check-engine-names.js`). Project values come through `Wiring.settings` (engine/settings.js) with engine defaults. |
| `parts/` | part knowledge by part: terminal types (`terminals.js`), device sizes, conductor entries and models (`devices.js`), marker products (`markers.js`). |
| `projects/<id>/` | one cabinet: `data.js`, `cabinet.js`, `sheets.js`, `schematic-pages.js`, `bom-defaults.js`, `meter-devices.js`, `project.js` (settings the engine reads), `parts.js` (ref to library part), `thermal.js`, `DECISIONS.md`. Only `projects/lh-poc/` exists. |
| `tools/` | checks and the STEP converter; `tools/lib/modules.js` loads the modules in Node (project from `CABINET_PROJECT`, default `projects/lh-poc`). |

`wiring.html` loads the parts library and the project first, then the engine; its script tags name
`projects/lh-poc/`. `css/`, `vendor/`, `cad/` stay at the root.

## Hard rules

1. **Saved state.** `data/state.json` holds the user's order and wiring status; losing it cannot
   be undone. Never write, copy over, move or delete any `data/state.json` or `data/backups/`,
   never send `PUT /api/state`, never commit them (they are gitignored). Reading is allowed.
2. **The archive is read only.** `/home/bear/Documents/Projects/digitizer/sites/wiring/` is the
   handed-over PoC: never change, add or delete anything inside it. Changes here change the
   repository model only, not the built cabinet.
3. **Checks before any order list.** Conductor lengths come only from the 3D route
   (`engine/cabinet-lengths.js`), never from the estimated `length` values in the project's
   `data.js`. Run `node tools/run-checks.js` first, then give order quantities only after a
   per-spool audit (needed length x 1.2 against ordered and on hand), shown spool by spool. That
   audit is not a command yet: do it explicitly and show it.
4. **Checks run headless in Node.** `node tools/run-checks.js` runs every check without server or
   browser and compares outputs, stderr and exit codes with `tools/golden/`. A refactor must leave
   every check `same`. Use `--update-golden` only after a change whose delta was checked line by
   line against the expected one, and commit the new golden files with that change. Recorded
   does not mean accepted.
5. **No server or browser without the user's go-ahead.** That covers `./wiring.sh`, `serve.py` and
   `tools/audit/browser/` (those scripts need a running server and abort every non-GET request).
6. **CAD sources stay out of git.** STEP/IGES files are gitignored; the `.glb` files and
   `cad/models.json` are committed. `tools/step-to-glb.js` (also run by `./wiring.sh`) converts
   the sources present in `cad/` and keeps the entries of models whose source is absent.
7. **ASCII-only code.** No em dash and no unicode arrows in code, files or commit messages; new
   code is plain ASCII, with `\u` escapes where a string needs a glyph. No AI attribution (no
   `Co-Authored-By`) in commits or files.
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

Outside the golden runner: `node tools/check-engine-names.js` (no project designation in
`engine/`).
