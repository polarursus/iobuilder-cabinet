# iobuilder-cabinet

Cabinet design tool grown from the LH PoC wiring app. The first commit, tagged
`poc-handover-2026-11-19`, is the PoC app as handed over (drawings release 1.0). The plan is in
`~/Documents/Claude Plans/iobuilder-cabinet/v1/`.

## Layout

| Folder | Holds |
|---|---|
| `engine/` | the program: lists, BOM, 3D, routing, lengths, schematic, map, thermal, CFD, UI. No device names (`node tools/check-engine-names.js`). Project values come through `Wiring.settings` (engine/settings.js) with engine defaults. |
| `parts/` | part knowledge by part: terminal types (`terminals.js`), device sizes, conductor entries and models (`devices.js`), marker products (`markers.js`). |
| `projects/<id>/` | one cabinet: `data.js`, `cabinet.js`, `sheets.js`, `schematic-pages.js`, `bom-defaults.js`, `meter-devices.js`, `project.js` (settings the engine reads), `parts.js` (ref to library part; `axes` turns the model of a device mounted turned against its part), `thermal.js`, `DECISIONS.md`; a project lists the files it has in the registry. `lh-poc` is the handed-over PoC; `lh-mvp` is the Digitize R MVP draft with a placement layout (`layout: 'placement'`: enclosure and parts placed, no conductor routes) and the camera tower beside the box as a site assembly (`site.js` = the box-tower interface, `tower-*.js` (`tower-mi.js` the new tower on the ground, `tower-fit.js` the parts fitted into it, `tower-shroud.js` the optics shroud clamped on the lens, `tower-sunhood.js` the sun hood in front of the window (a traffic-light visor, or a closed tube with visor: null) with the field, sun entry and danger cones of the Sun and field layer), `tower-loop.js` the cable loop study from the published `cassette.js`: a helical band on a printed spiral ramp round the camera tube (space helix), a belt round the camera tube (drum, wall ring in the main tube, perforated floor; space belt) or a cassette between the motor deck and the base disc (space now) (layer Cable cassette; round the gearbox the clipped band is on the layer cable-band, which follows Cable cassette and hides while the layer Cable chain or Cable chain CPS015 is on: the cable chain alternatives, `cable-chain.js` the printed link (sizes, bend stops, the view's mesh along a band line, the pivots and joint angles) on its own path `cassette-chain.js`, and `cable-chain-cps.js` the bought CPS015.15.R38 (the maker's sizes, the shared helpers of cable-chain.js) on `cassette-chain-cps.js`; MI's cable bracket and channel and its limit sensors go to the layer MI cable buffer and sensors, off), `tower-stops.js` the end stops and limit sensors (a steel dog block screwed into the camera tube above the base disc, two steel blocks screwed into the main tube's wall with polyurethane buffers; a laser-cut limit cam ring under the base disc's rim under two M12 NC sensors head down on bent sheet brackets, the lower limit also the home; layer End stops and sensors), `site-context.js`, `surroundings.js`; `bom-tower.js` lists the tower and site items that are not in the box BOM, per unit, with the metalwork as one Metal Industry line; `bom-defaults.js` makes the cost BOM of two units from the box rows and those items). |
| `projects/registry.js` | the project list (id, title, state folder, files, checks), strict JSON read by the page, `serve.py`, `wiring.sh` and the Node tools. |
| `tools/` | checks and the STEP converter (a `split.json` in a `cad/` folder cuts an assembly STEP into parts, `tools/step-split.js`; a transform's `radial` map fits a part drawn for one tube bore into another, its `turnY` turns parts drawn in another pose about the Y axis); 3D scans (STL): `tools/scan-clean.py` (Blender, headless: weld, drop noise islands, decimate to a near and a light copy, count holes), `tools/scan-fill-face.js` (rebuild a flat face the scan missed from the plane in the fit file: band over the open edge, fan face marked by the STL attribute, small loops closed) and `tools/scan-to-glb.js` (place a decimated scan by a fit matrix, write the GLB and its `cad/models.json` entry, `--split-attr` draws the rebuilt face in its own colour; `tools/glb-move.js` moves a placed scan GLB from one fit entry to another without cleaning it again; the lh-mvp optics scans and their fit are in `cad/TOWER_OPTICS_SCAN/`, the mirror's reflecting face is rebuilt); manufacturer glTF models: `tools/glb-reduce.py` (Blender, headless: decimate a GLB to a triangle budget, drop its textures, keep frame and colours); rigged avatars (FBX with colour textures, e.g. Microsoft Rocketbox): `tools/avatar-to-glb.py` (Blender, headless: arms down, pose baked, textures shrunk to JPEG, `--recolour` turns a hue band of the body map to another colour (a vest), scaled to a body height, placed in the assembly frame; a site part shows its textures with `model.own`) and `tools/model-index.js` (list a GLB that has no STEP under `cad/` in `cad/models.json` with a source note); parametric models of parts without downloadable CAD: `tools/param-models.js` (built from datasheet sizes in the frame of the box they replace, written to `cad/PARAM_<id>/`, mapped in parts/devices.js); `tools/lib/modules.js` loads the modules in Node (project from `CABINET_PROJECT`, default `projects/lh-poc`); evolved air fittings: `tools/fitgen/` (free space of a turning assembly per frame, ducts as swept sections (`duct.js` branch `bend: true` bends the section round the Y axis where the spine runs near vertical: a flat duct in an annular slot), 1D losses, penalties, a seeded GA), `tools/fitgen-space.js` (the space map), `tools/fitgen-run.js` (evolve a project's `fittings/problems.js`, menu or flags; `--remesh 1`), `tools/fitgen-publish.js` (decimated GLBs to `cad/TOWER_FITGEN/`, `projects/<id>/fitgen.js` with the parts and the head's lumped law); the printable pieces as exact solids for CAD: `projects/<id>/fittings/brep.js` writes each piece's recipe (`fittings/out/brep/pieces.json`: duct sweeps as section outlines, the rest from the `.csg` construction records every SDF of `tools/fitgen/features.js` and `assembly.js` post carries) and `tools/fitgen-brep.py` (FreeCAD snap, headless; env `BREP_SRC BREP_OUT [BREP_MATRIX BREP_EXTRA BREP_STL BREP_ONLY]`) builds them as B-rep and writes one STEP per piece, `all-parts.step` and `summary.json` (sharp joints where the meshes blend; a piece OCC cannot merge goes out as its bodies in `unmerged/`, `<id>-add-<k>` and `<id>-cut-<k>`; lh-mvp: into the MI file frame with the window parts, `~/Documents/LH/Engineering/MVP/CAD/air-fittings-step-<date>/`); a piece's sleeve is closed at its inner end (a shoulder on the piece's own duct) and loose slivers under 200 mm3 are dropped from the meshes (`mesh.js dropSmall`); the whole design as STEP: `tools/design-step.js --project <id> --out <folder> [--brep <folder>]` lists every part the 3D view draws on its default layers (the box with its devices, rails, terminal blocks, ducts, lining and enclosure; the site assembly without the overlays: light, air path, footprint, people, markings) with its geometry source and its placement (manufacturer STEP from `cad/` or, read only, the PoC archive's `cad/`, placed by the rules of `engine/cabinet3d-step.js`; split assemblies' solids matched to the meshes the 3D converter made each part of (occt-import-js, split.json's mesh numbers); the fittings' B-rep from fitgen-brep; primitives; a model without STEP as its GLB's triangles; box items without a model as the view's placeholder boxes; the enclosure walls with their cut-outs) and `tools/design-step.py` (FreeCAD) writes one STEP per part by group, `design.step` with all of them and `summary.json`, in the project's export frame (registry `step.frame`; lh-mvp: the Metal Industry file frame); `tools/design-clash.py` intersects every pair of parts (faceted bodies and surface models by their boxes only); the tower stubs the ducts meet are in `projects/<id>/fittings/stubs.js` (lh-mvp: the same stubs as site.js ports); generated runs in `projects/<id>/fittings/out/` (gitignored); lh-mvp optics shroud runs: `tools/shroudgen-run.js` (menu or flags `--study air|optics|both|gills --pop --gens --workers --rays --seed --finish --check`; `gills` tunes the gills for the air and the stray light together, the rest of the shroud as in DEFAULTS; genetic runs on `projects/lh-mvp/shroudgen/`: `air.js` a one-plenum network of the window curtain through the gills and the lens gap, `optics.js` stray light by rays through the drawn shroud, the window block and the mirror onto the lens front (`front`: the rain hood or the sun hood in front of the window, the rays then start in front of it) (worker threads, `engine/ray-bvh.js` a three-free BVH shared with the page (`tools/lib/ray-bvh.js` re-exports it), `tools/lib/ga-batch.js` a generation-batched GA); runs in `shroudgen/out/`, gitignored; the found values go into `tower-shroud.js` DEFAULTS by hand); box layout study: `tools/boxgen/` (`layout.js` layout variants of the lh-mvp box from genes: the two plate columns, stub heights, lumped cold and return ducts, fans, baffle, heater, with overlap and rule checks; `model.js` the box-only solver model with the tower as one link calibrated on the coupled study; `eval.js` grid and runs through `tools/sim`; `score.js`) and `tools/boxgen-run.js` (menu or flags: `--check`, `--run --minutes --jobs --threads` (`--seed-from <run>`: the old run's best layouts that pass today's rules, one per family first, a layout breaking only the heater rule with its heater moved), `--resume`, `--best`, `--verify [run] --pick 1,2,1:heaterX=0.95 --cell 5 --coarse 8 --out coupled`: the best layout of each chosen structural family, optionally with genes overridden, through the coupled study, `<out>-<n>/` and `<out>.json` against the study's drawn runs; runs in `projects/lh-mvp/boxgen/out/`, gitignored). The layout rules include the stub order (the conduit stub at least 96 mm under the hose stub) and the heater never in front of the main switch, SPD, meter, RCCB or MCBs. Box tuning study: `tools/boxtune/` (`design.js`: the drawn lh-mvp box with every component fixed, genes only for the tower return hose's route and head and up to three 3 mm deflector plates standing off a lining face, with overlap checks against every item, the clearances and the funnel's profile; `model.js`: the box-only solver model built by `tower-sim.js boxOnly(items)` from the drawn geometry, the tower one lumped link as in boxgen; `score.js`) and `tools/boxtune-run.js` (menu or flags: `--check`, `--run --pop --gens --jobs --threads --cell --max-iter` (the summer peak and the winter night), `--best`, `--verify [run] --pick 1,2` (finer grid, the heater held on as well), `--coupled [run] --pick 1` (the coupled study with `--option boxItems=<items.json>`); runs in `projects/lh-mvp/boxtune/out/`, gitignored). `tools/boxgen/eval.js` evaluate takes `model` (a module with config and runs). Cable loop study: `tools/loopgen/` (`elastica.js` a planar elastic band of n segments between a clamp on a turning hub and one on a standing wall, with contact on the hub, the wall and its own turns (the band's thickness), solved by L-BFGS on penalties; `cassette.js` the band over the head's travel by continuation from the middle, the swing of curvature per material point (its strain range at a cable's surface is (d / 2) x the swing; the floor for a band of length L is (d / 2) x travel / L) and the turn at which it locks; `worker.js`) and `tools/loopgen-run.js` (menu or flags: `--run --pop --gens --jobs --seed --lengths 800,1000 --space now|free|belt --form 0|1` (a genetic search per band length over the hub and wall radii, the winding at home and the two clamp angles; `now` the lh-mvp deck-disc gap inside the return collector, `free` with the collector moved out of it, `belt` round the camera tube in the main tube, clamps up to 80 deg off the tangent through cut-outs; `--form 1` adds a gene for a band formed to its home spiral; cassette.js also takes a spring-carried band, `spring: { ra, rb, turns, tw }`, a flat spiral spring with terminal curves), `--helix --pop --gens` (a helical band on a stationary spiral ramp round the camera tube: `rod3d.js` a spatial rod of fixed length, segment directions by azimuth and elevation, bending, even twist from the clamp-to-clamp parallel transport, weight, the radial walls and the ramp's channel as penalties, `lbfgs.js` shared with the planar model; `helix.js` the clamps, the start shape and the sweep; the strain from the curvature swing in the cable's own frame and the twist rate swing), `--check <hubR> <wallR> <L> <w> <aIn> <aOut>`, `--alternatives` (loops through a U, compared), `--publish <run> [L]` (the chosen band to `projects/lh-mvp/cassette.js`, drawn by `tower-loop.js`), `--space gearbox-140-chain` / `gearbox-140-cps` (the printed or the CPS015 cable chain in the built tray: only the winding and the clamp angles move, the band is the chain's contact thickness, a design pays for joints past the link's stops; `tools/loopgen/chain.js` loads `cable-chain.js` and `cable-chain-cps.js` in Node), `--publish-chain [run] [L]` (the chain on such a run's design, its centre line made as long as its links, to `projects/lh-mvp/cassette-chain.js` or `cassette-chain-cps.js`); runs in `projects/lh-mvp/loopgen/out/`, gitignored). The chain as exact solids for printing: `node tools/chain-brep.js --out <folder>` writes `chain.json` (the link and its pivots as it lies at home) and `tools/chain-brep.py` (FreeCAD snap, headless; env `CHAIN_JSON CHAIN_OUT`) builds the link, the two end pieces and the whole chain coiled as printed in place, checks two links across the joint at and past its stops and the gaps between printed neighbours, and writes `link.step/.stl`, `chain-print.step/.stl` and `summary.json` (lh-mvp: `~/Documents/LH/Engineering/MVP/CAD/cable-chain-<date>/`). |
| `boards/` | own circuit boards bound to no project: texts, silk and spec name no project, place or device designation; a project lists the ones it uses in its registry `boards`, and its own settings (addresses, switch positions) stay in its `data.js`. `sb1/` is the CAN sensor board SB1 (`sb1-board.json` spec, `kicad/generate.py` with `sb1gen/`): T/RH, three NTC inputs, an I2C port, 24 V and CAN through X1 and X2, address 1 to 15 on the rotary switch SW2 (0 = not set), bit rate and bus termination on the DIP SW1; placed, not routed. It uses the generator package `kf2gen` of `projects/lh-mvp/pcb/kicad/`, told which board it works on by `kf2gen/board.py use(...)` before any other kf2gen import; footprints only one board uses go in through `build_library(extra=...)`. |
| `projects/lh-mvp/pcb/` | the -KF2 control board: `kf2-board.json` (spec), `kf2-placement.svg` (rev 0.1 sketch), and `kicad/` = the KiCad 9 project generated from the spec by `kicad/generate.py` (system python3 with pcbnew; routing by its own grid router, no autorouter needed). Steps: libs, sch, spec (writes the spec's nets and circuit_blocks from the design), pcb, route, repair, finish, check, outputs; `preview` writes the placement review set before routing. Run `pcb route` together: route scripts the power copper onto a freshly placed board. repair, finish and check can run again on a routed board until KiCad reports no open net. Rev 0.3 is 270 x 152 mm on 6 layers, routed on L1, L3 and L6 (L2 and L5 GND, L4 the power split): an STM32G0B1 controls the outputs, 24 V (X01) and 12 V (X02) come in through EMC filters, and the UP Squared TWL (N150, ordered 2026-12-14; the 7100's board, holes and CN8) sits upside down on J1 with its I/O connectors through a stepped notch in the left edge and its M.2 SSD over a window (outline polygon and cut-outs in the spec, `kf2gen/geom.py`); under the UP only flat parts go (`placer.HEIGHT` against the spec keep-outs). Each mounting hole is its own net `CHASSIS_Hn`. Pluggable headers are Cixi Kefa KF2EDGRM from LCSC on the Degson footprints (`kf2:Degson_*`, derived from the KiCad Phoenix ones in `kf2gen/custom_footprints.py`; DECISIONS connectors-kefa); branch protection is a resettable PTC or a 5x20 glass fuse in a holder per branch (`design_common.fuse`, spec `fuse_holders_placed` and `ptcs_placed`), and the MCU reads the branch outputs through two ADC ladders (`design_mcu.BRANCH_LADDERS`). The top silk carries each header's function label (`silk_label` in the spec) and the IO Builder header logo traced to silk polygons from the PNG copy in `kicad/art/` (`kf2gen/bitmap_silk.py`). Rev 0.4 (draft, 2026-12-23) is placed but not routed: the booster -GQ1 (ebm-papst 4114 N/2H8PU, up to 147.5 W) is on +24V on X21, a 4-pole header on the right edge under X10, through F08 T8A in a Schurter 0031.8201 holder (10 A, fitted by hand; net class BR_8A; the 646 blocks of the other fuses carry 5 A with their cover), with no board pull-up on its PWM line; its PWM is 2 kHz on TIM3_CH3, the places for two PC fans X20 and X22 run at 25 kHz on TIM2, and the PWM gates have 10k in series to slow the edges. The board carries no safety function and only outputs that have a load or are marked spare: the emergency stop works on the two STO inputs of the drive alone, fed from -TB1 over fuse terminals in the cabinet (DECISIONS estop-sto-only). For a restart from afar the board can take every device off its supply (DECISIONS remote-restart, table `board_tables` in the spec): switched outputs for the PC, -KF5, router, sensor boards, camera and dehumidifier, two relays with NC contacts on X18 in the coil circuits of -QA1 (drive) and -QA2 (climate unit), and a request input from the router on X19.2; without firmware all of them stay on, except the dehumidifier. No sensor sits on the board: the sensor boards come over CAN with 24 V on X49 (`kf2gen/design_can.py`: FDCAN2 on PB12/PB13, TJA1051T/3, split termination, 16 MHz crystal Y1 for the bit timing). The sensor boards -KF8, -KF6 and -KF7 are the shared board SB1 (`boards/sb1/`). Generated deliverables go to `~/Documents/LH/Engineering/MVP/PCB/rev0.4/` (older revisions beside it) and are not versioned; after a routing change also run the board view exporter (Board view below). |

`wiring.html?project=<id>` picks the project (else the viewer's last choice, else lh-poc);
`engine/project-loader.js` loads the parts library, the project files and the engine in the order of
`engine/page-scripts.js`. `css/`, `vendor/`, `cad/` stay at the root.

## Foundry microsite

The IO Builder Foundry shows lh-mvp as the microsite **MVP Cabinet** of the DigitizeR project:
`~/Documents/Projects/digitizer/sites/mvp-cabinet/` is a local clone of this repository (origin =
this folder) with its own `site.json` (skip-worktree; the tracked one is the PoC's) and
`mvp-cabinet.html` (excluded; opens `wiring.html?project=lh-mvp#3d`). The foundry runs its
`serve.py` in a sandbox that sees only the DigitizeR project folder and the site folder, under the
path prefix `/sites/view/<token>/` and in an opaque origin, so every page request uses a relative
URL and a dynamic `import()` from a classic script takes an absolute URL (resolved against
`document.currentScript.src`; a relative specifier has no base there). The site keeps its
own saved state (`data/projects/lh-mvp/state.json` in the clone: hard rule 1 applies there too) and
its own on-demand runs (`projects/lh-mvp/sim/ondemand/`). After commits it is brought up to date
with `git -C <site> pull --ff-only`; after a study or a solver change, `projects/lh-mvp/sim/`
(without `ondemand/`) and `tools/sim/build/iobsim` are copied over, and after a board view export
`projects/lh-mvp/pcb/view/`. Never change anything in the
sibling `sites/wiring/` (hard rule 2).

## Hard rules

1. **Saved state.** The state files hold the user's order and wiring status; losing them cannot be
   undone. lh-poc keeps `data/state.json` and `data/backups/`, every other project
   `data/projects/<id>/state.json` and its `backups/`. Never write, copy over, move or delete any of
   them, never send `PUT /api/state`, never commit them (they are gitignored). Reading is allowed.
   Test the server against a copy of `serve.py` in a scratch folder outside the repo.
2. **The archive is read only.** `/home/bear/Documents/Projects/digitizer/sites/wiring/` is the
   handed-over PoC: never change, add or delete anything inside it. Changes here change the
   repository model only, not the built cabinet.
3. **Checks before any order list.** Conductor lengths come only from the 3D route
   (`engine/cabinet-lengths.js`), never from the estimated `length` values in the project's
   `data.js`. Run `node tools/run-checks.js` first, then give order quantities only after a
   per-spool audit (needed length x 1.2 against ordered and on hand), shown spool by spool. That
   audit is not a command yet: do it explicitly and show it.
4. **Checks run headless in Node.** `node tools/run-checks.js` runs every project's checks without
   server or browser (`--project <id>` for one) and compares outputs, stderr and exit codes with
   `tools/golden/<id>/`. A refactor must leave every check `same`. Use `--update-golden` only after a change whose delta was checked line by
   line against the expected one, and commit the new golden files with that change. Recorded
   does not mean accepted.
5. **No server or browser without the user's go-ahead.** That covers `./wiring.sh`, `serve.py` and
   `tools/audit/browser/` (those scripts need a running server and abort every non-GET request).
6. **CAD sources stay out of git.** STEP/IGES files and STL scans are gitignored; the `.glb` files and
   `cad/models.json` are committed. `tools/step-to-glb.js` (also run by `./wiring.sh`) converts
   the sources present in `cad/` and keeps the entries of models whose source is absent.
7. **ASCII-only code.** No em dash and no unicode arrows in code, files or commit messages; new
   code is plain ASCII, with `\u` escapes where a string needs a glyph. No AI attribution (no
   `Co-Authored-By`) in commits or files.
8. **Local git only.** No remote, no push, no GitHub repo until the user approves it. Commit after
   each finished step with a short English message.
9. **Decision log is DRAFT.** `DECISIONS.md` (engine: rules, expectations, work rules, conventions,
   lessons, hardcoded places) and `projects/<id>/DECISIONS.md` (project facts) are drafts; only
   entries whose Source says accepted by the user are accepted. A new decision goes into the log of
   its kind; ask when unsure.
10. **No invented geometry.** A project without an enclosure layout keeps `layout: false`: no
   dimensions, routes, lengths or order quantities until the enclosure is sized. A placement
   layout (`layout: 'placement'`) places the enclosure and the parts but routes no conductor:
   the page and the tools give no lengths, thermal model or order quantities until routes exist.
   Every assumed size is listed as a placeholder in the project's `DECISIONS.md`.

## Checks

The registry says which checks apply to a project: lh-poc runs all nine, lh-mvp only `schematic`
(its recorded output is a baseline, not an accepted result).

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

Outside the golden runner: `node tools/check-engine-names.js` (no designation of the project in
`CABINET_PROJECT` in `engine/`).

## Bill of materials

`engine/bom.js` builds the list from the drawing, the project's `bom-defaults.js` (`Wiring.bomDefaults`)
and the user's saved edits. Quantities are per unit; `units` in the defaults orders several units
(line totals and pack counts for all of them, `perOrder` rows once for the order). Rows may carry
`responsibility` (titles and order in `responsibilities`), `stock`, `leadTime` and `source`
(`procurementColumns` shows them); `groupBy` sets the default grouping (by responsibility and
supplier, `engine/bom-view.js`) and `displayCurrency: 'EUR'` shows the totals in EUR. A placement layout with BOM defaults gets the list as a cost
estimate (`Wiring.settings.hasBom()`): its wire and cable rows are estimates (quantities from the
defaults, status "estimate", marked est.), never order quantities (hard rule 3).

## Board view

The Boards section (`wiring.html?project=<id>#board`) shows the printed circuit boards a project
lists in the registry (`"boards"`: id, ref (and `refs` for more devices of the same board), title, `kicad` .kicad_pro, `spec` JSON with a `parts`
list, `view` folder): layers, BOM, connectors and functions, 3D board and schematic pages. Its files are generated, not
versioned (`projects/*/pcb/view/`); after every routing or schematic change run

    python3 tools/pcb-view-export.py --project lh-mvp [--board KF2|SB1]

It copies the KiCad project to a temporary folder (the source stays untouched) and runs kicad-cli:
GLB (merged into one primitive per material by `tools/lib/glb-merge.js`, else the routed board's
tens of thousands of primitives freeze the page), one SVG per layer on the page frame, schematic SVGs, BOM (joined with the spec's parts and the mating plugs, in the spec's currency),
`connectors.json` (`tools/pcbview/functions.py`: the spec's connectors with pins, branch fuse, switch,
state without firmware and rating, its `board_functions`, `board_tables` and `open_questions`; shown by
`engine/board-connectors.js`), footprint positions, DRC summary and `manifest.json`. In the cabinet 3D view a double click on the
board's device (`ref` or one of `refs`) opens it.

## Air simulation

A project with a site assembly may carry a flow and heat study (registry `"sim": { config, dir }`:
the project's Node-only `tower-sim.js` and its results folder). `tools/sim/` is the native solver
(build with `make -C tools/sim`; `tools/sim/build/` is gitignored). `node tools/sim-run.js` is the
menu runner (it remembers the last choice; 7 = build, export, validate, run all, collect; flags
`--build --export --validate --all --run <id> --collect --cell 4 --coarse 8 --jobs 2` for scripts).
`tools/sim-export.js` voxelises the site parts (`tools/lib/voxel-prims.js`, `glb-voxel.js`,
`sim-grid.js`; a step may take another model file such as a scan's light copy (`model`), fill a
scan with open ends layer by layer across an axis (`fill: { slices: 1 }`), keep a box of it as
its own part (`clip`, `id`, `label`) and set a material per primitive (`materialOf`); a site part's primitive marked `sim: false` (a detail under the cell size, such as the lh-mvp optics shroud's saw teeth and gill slats) is drawn but not voxelised; a `shell` step builds a thin duct
from its closed air models: the air inside and a closed one-cell wall round it, `open` prims left free). The lh-mvp
study models the box and the tower in one domain: `tower-sim.js` builds
the box from the 3D cabinet layout (`tools/lib/sim-project.js` loads the engine modules it needs);
the climate unit, booster (one fan since 2026-12-12), hose, conduit and box fans (lh-mvp has none since the layout study of
2026-12-11; the links follow the drawn fans) are lumped links (`tools/sim/src/links.cpp`); a
drawn or variant return duct carries the conduit's air to the unit intake; the booster's cylindrical filter, its adapter neck and the fan are the booster's port block with the link face round the filter mantle (a face patch may take several directions, `tools/lib/sim-grid.js`); the drawn paths' printed fittings (foot, head) are boxes with 2 mm walls and their flexible hoses (cabinet.js `hoses`, left out of boxgen variants) an aluminium wall (a pipe per straight segment) with the bore carved through; the box breather is a vent. The air model joins the tower's supply to its inside through one lumped transfer (`patches.transfer`: take, law, slot and bypass shares): face patches cannot join two ports' air, the grid build refuses it as a leak. lh-mvp's loop sized for 120 m3/h (2026-12-14) uses it for the curtain path and the supply stub's bulk spout at once (take at the stub bore, the slot share to the pane, the bypass at the spout's mouth in the annulus), with the 4114 N/2H8PU curve at `--option boosterSpeed=<s>` (default 0.72), a DN 100 return straight out of the motor space and the annulus baffle; the earlier return collector problem is retired (fittings/out/_retired). Each run is solved on an 8 mm grid, then on a finer one from it
(lh-mvp uses `--cell 5`: about 30 min per run, two at a time, about 1 h for the study). Results go
to `projects/<id>/sim/`, which is generated and never committed: `<run>.json` plus the whole 3D
field `<run>.field.json/.bin` (about 10 MB per run at 5 mm); each run summary carries `lossByPart`
(W per part and face direction). What-if grids: `tools/sim-export.js --option key=value --tag name`
(for example `--option boxLining=20 --tag lined20`) writes `grid-<h>mm-<tag>.*` and leaves
`runs.json` alone; `--dir <folder>` writes the grid and runs.json into a folder of their own
instead (a what-if study; `tools/sim-run.js` exports `runMany(ctx, ids)` to solve it). lh-mvp's
`--option boxVariant=<file.json>` takes a boxgen layout variant (its items, cold supply duct,
return duct, fans and baffle) in place of the drawn box layout, `--option boxItems=<file.json>` a boxtune design's layout items (the drawn cold path and return logic on them); without them the study's fingerprints are unchanged. The 3D panel's Sunlight section (`engine/cabinet3d-light.js`, shown when the site assembly gives `light`: the camera window's pane, mirror face, lens front, the parts that pass or stop light) traces sun rays for the environment's day and hour and the head's turn (its own Head slider while Motion is off) through the drawn parts in the head's frame (a BVH built at switch-on, once the listed models have loaded) and animates them like the flow particles: yellow in, red where they reach the lens front within the danger angle (focused), orange glancing or sent elsewhere by the mirror, blue the pane's reflection; its note gives the sun's angle off the axis and the shares that reach the lens front. The 3D panel's Air result overlay
(`engine/sim-results.js`, `engine/cabinet3d-sim.js`) reads them by GET, cuts the field exactly at
the section plane (air cells only) and, with Flow, animates particles on the kept side
(`engine/cabinet3d-sim-flow.js`; still streamlines under reduced motion). After any change to the
tower geometry or the cabinet layout (`cabinet.js`), run the study again before quoting its numbers.

Between the computed runs, `projects/lh-mvp/site-climate.js` (`Wiring.siteClimate`) maps an outside
environment (the `Wiring.siteEnv` fields) to a solver case and to the stage 1 network, and
`engine/sim-estimate.js` (`Wiring.simEstimate`: `snapPoints()`, `estimate(env)`, `leaveOneOut()`)
adds to the network the residual (solver minus network) of the computed runs of the same unit
regime, weighted by inverse squared distance; it answers computed, calibrated, extrapolated or
uncalibrated with its basis runs. `engine/sim-runs.js` (`Wiring.simRuns.request(env)`) asks the
local server for an 8 mm run: `POST /api/sim/run?project=<id>`, then `GET` or `DELETE
/api/sim/jobs/<id>` (`tools/sim_jobs.py` in serve.py: one job at a time at nice 10, the env
checked, `node tools/sim-env-run.js` started with an argument list). Its runs go to
`projects/<id>/sim/ondemand/` with their own `index.json`, which the Air result lists after the
study's runs; `runs.json` and the study's index stay as they are. serve.py must be restarted to
take a change of these routes. Every run records the site inputs it depends on (`site`:
`siteClimate.siteKey(env)`, the place, time zone, home bearing and north while the sun is up);
`engine/sim-results.js` marks a run whose record no longer fits the current site as `stale`
(`siteClimate.siteChanged`), the estimate leaves it out (`staleRuns()` lists it) and the Air result
lists it last, marked stale; such a run has to be computed again. A place moved within 0.01 deg keeps
the runs. Every run also records the fingerprints of its geometry and model (`tools/lib/sim-geometry.js`:
the export writes them into the grid description and runs.json, the solver echoes them in its summary,
collect puts the study's current ones on the index as `fingerprint`); a run whose own differ is stale.

## 3D fans and exploded view

Site part primitives (engine/assembly-geom.js, the same in tools/lib/voxel-prims.js) include `loft` (a wall along z whose section changes, with partial spans and holes; engine/loft-shape.js, shared by both) and, on any primitive, `clip` (plane, vertical or horizontal cylinder; the cut is left open in the view); a ring's `step` splits its walls for a clip. engine/loft-shape.js also gives `squareR` and `rectR` (a rounded square's or rectangle's radius for a section list); it loads before the project files on the page (page-scripts.js) and in Node (tools/lib/modules.js binds `Wiring.loftShape` in its prelude), so project files may use it while they load. A free device (cabinet.js `free`) with `shape: 'cylinder'` and `axis` is drawn and voxelised as a cylinder in its box (the lh-mvp booster filter and its cap); one with `prims` (assembly-geom specs in the enclosure frame: x, y up, z) is drawn from them, its box the envelope, and may carry `profile` ({ axis: 'x', c: [y, z], r: [[x, r], ...] }) for the air model (lh-mvp tower-sim.js profileCyls: the booster funnel). A cabinet's `hoses` (cabinet.js: ref, bore d, outer od, bend radius, path through enclosure points) are drawn as round tubes along the centreline with its corners rounded (`engine/cabinet3d.js` layoutHoses; the item carries `hose` for the air model), and an `airDucts` entry with `solid: true` (a printed fitting) is drawn solid in its material instead of see-through.

A project's `settings.view3d.fans` (project.js) draws the listed devices as axial fans in place of
their boxes (`engine/fan-geom.js`, `engine/cabinet3d-fans.js`; the box stays the hidden picking
proxy); the blades turn while the air result shows Flow or Motion is on, at a speed from the
run's link flow. `settings.view3d.explode` gives the site assembly an exploded view on the panel's
slider (`engine/cabinet3d-explode.js`): rules by part id, id prefix or group, each with a step,
lift = step x spacing x slider, optionally a level move towards an angle (`side: { phi, step }`)
or `hide` (hidden while apart); the air result is hidden while the parts are apart. lh-mvp's
steps stack every layer of the new tower so that nothing overlapping in plan meets. Motion only
sweeps the rotating parts (or plays the arrival); the parts keep their materials. A 'flexible' site
part may carry `morph` (its primitives at listed turns of the head, tubes with the same number of
points): while Motion sweeps, `engine/cabinet3d-site.js` interpolates its tubes and meshes to the turn (lh-mvp:
the cable band of the cassette study with its carrier strip and clips, `tower-loop.js`, layer Cable cassette, or the cable chain on the layer Cable chain); the Sunlight Head
slider and the arrival turn the rotating parts only.

## 3D materials

The cabinet 3D view draws its solids with named surface presets (`engine/cabinet3d-materials.js`:
MeshStandardMaterial, a procedural 256 px detail texture per pattern mapped from three sides in
the object's own frame, both sides drawn) under an own studio room light (`engine/studio-room.js`,
PMREM, also used by the board view), ACES tone mapping and sRGB output with colour management on.
A part names its preset (`material` in parts/devices.js, on a site part or a fan entry, or by
source colour of a model); `settings.view3d.materials` overrides by ref, by rules (id, prefix,
own preset, a preset per primitive) and by kind. Powder coats (orange peel, edge wear), K-Flex
foam (skin, cut cells, adhesive back, joint tape) and printed PPS (carbon grain) use generated maps
(`engine/surface-textures.js`) in both views and shape details from the primitive's frame on the
geometry (`engine/material-details.js`); air paths are tinted supply blue and return red as
materials (DECISIONS view-material-code). Data overlays and
label faces are not tone mapped. Markings (site parts, door decals, inside decals `cab.decals`) may give a printed
face (`face`: a standard sign cut to its shape, a label with a sign and text, a rating plate;
`engine/sticker-faces.js`); the signs and the CE marking are the standard SVGs in `vendor/signs/`, loaded with CORS (a sandboxed microsite is an opaque origin: without it the canvas is tainted and WebGL refuses it). Switching Render on (either renderer) shows the enclosure door closed, drawn solid while Render is on; Door and Door open still work (`stage.setToggles`, `cabinet3d-view.js`). With the section on, the printed faces stay one-sided and the enclosure's sheets (open geometry) get no cap. The working view's patterns are generated; with Render on, a
preset that names a texture set (`set`) takes photographic maps instead (`engine/cabinet3d-pbr.js`,
below).

## 3D controls and rendered view

The 3D view's controls are in the IO Builder IDE style (`css/c3d-panel.css`: the
iobuilder-design skill's tokens, scoped to `.c3d-ide`, following the app's light or dark state;
Roboto, Roboto Mono and Material Design Icons vendored in `vendor/fonts/` and `vendor/mdi-7.4.47/`
with their licences): on wide screens a toolbar of dropdowns over the view, below 1200 px a
drawer (`engine/cabinet3d-panel.js`; below 1200 px the component list is a drawer from the right, opened by a button over the view; below 900 px the view takes the screen's height under what stands above it, `engine/cabinet3d-fill.js`, and the drawing data's summary, file buttons, warnings and drawing number hide while the 3D section shows; DECISIONS view-narrow), with a fullscreen button that leaves only the scene and the
toolbar (`engine/cabinet3d-fullscreen.js`; the browser's fullscreen where it is allowed, else the
view fills the window or the frame) and a WASD button that flies the camera with the keyboard
(`engine/cabinet3d-fly.js`: W A S D, Q up, E down, Shift, drag to look; it moves the camera and the
orbit target together through the orbit controls' `update()`): View, Layers (Layers > Box > Solid walls draws the
enclosure walls and the door solid instead of see-through: `makeShell` in engine/cabinet3d.js
builds both sets, `shellLook` shows one), Hide, Environment, Air, Section, Explode,
Arrival, Place and Wiring, with an air status strip above the view that says whether the air
shown is computed, estimated or from the fast model. Parts can be hidden by selecting them
(Hide at the foot of the view, with Show all beside it while anything is hidden), by a click in
the Hide modes or from the component list, and come back from the hidden list beside it (`engine/cabinet3d-hide.js`, kept
per project in localStorage only). View > Renderer offers an experimental WebGPU renderer
(`engine/cabinet3d-webgpu*.js`, three's WebGPU bundle and node add-ons vendored; full device
pixel ratio; the presets as TSL node materials with the WebGL patterns, texture sets, shape
details and weather; View > Render on WebGPU ports the WebGL rendered view: the same site from
the same scenery code (`engine/cabinet3d-site-sources.js` loads it for both), the baked sky with
drifting clouds and the night sky, sun shadows, probe light, height fog with lamp halos, rain and
snow stepped on the GPU, the wet mirror, Place and the arrival with its inset; Photo stays on
WebGL. Modules mark the materials WebGL draws with GLSL in `material.userData.gpu`, and
`cabinet3d-webgpu-site.js` / `-marked.js` rebuild them in TSL; the section clips through
clipping groups. WebGL stays the default; DECISIONS view-webgpu-spike, -port, -sky-fog, -site,
-weather, -rest, -parity). View > Frame time measures either renderer; `?backend=webgl2` runs the
WebGPU renderer on its WebGL 2 backend (the fallback, and the headless check mode). The renderer choice and Render on
or off survive a reload (`engine/cabinet3d-choice.js`: `?renderer=webgpu&render=1` in the page
address, which wins, and localStorage). One outside environment,
`Wiring.siteEnv` (`engine/site-env.js`: date, hour, temperature, humidity, cloud, precipitation,
wind, visibility), drives both the rendered view and the air estimate; the Environment sliders
(`engine/cabinet3d-env-panel.js`) snap to the computed runs (`Wiring.simEstimate.snapPoints()`,
else the project's `scenery.js` caseEnv by case id), choosing a run sets the environment, and any
other environment shows `Wiring.simEstimate.estimate(env)` with Compute this
(`Wiring.simRuns.request`). View > Render (off by default; `engine/cabinet3d-render.js`) draws
the site's surroundings (`engine/scenery-geom.js`, data in the project's `scenery.js`: display
only, no sim input, no lengths) under a physical sky (`engine/cabinet3d-sky.js`: Preetham
daylight, raymarched clouds to the cloud cover drifting with the wind, night sky with stars,
baked into an equirectangular image in bands and prefiltered as the light), the sun from the
place and the local time (`engine/sun-position.js`, `engine/cabinet3d-weather.js`) with cascaded
shadows whose range follows the view, rain and snow
(`engine/cabinet3d-precip.js`), wet, snowy and frosted surfaces (the materials' weather uniforms),
photographic texture sets (`engine/cabinet3d-pbr.js`: concrete, asphalt, grass, brushed metal,
powder coat, rubber; mapped from three sides with a second rotated read against tiling) and a
mirror image on wet paving (`engine/cabinet3d-reflect.js`), drawn through
`engine/cabinet3d-render-pipeline.js` (float depth with stencil, GTAO, height fog with lamp halos
from `engine/cabinet3d-fog.js`, bloom, temporal accumulation while the view stands still and,
with a floor on the new frame's weight, while rain, grass or clouds move; PBR Neutral tone
mapping with a gentle grade and dithering, FXAA while moving) with cascaded sun shadows (three's
SunLight) and a reflection probe beside the unit as the image-based light. The section plane
cuts only the unit: per-material clipping on the materials of `stage.sections`; the surroundings
use their own `context` material instances. View > Photo (`engine/cabinet3d-photo.js`) path-traces
the view with three-gpu-pathtracer while the camera stands still, lit by the same sky; it leaves
out the section, the texture sets, grass, trees, aircraft and vehicles, the overlays, fog, rain and
snow, and its note says so.

A project's `scenery.js` may give `osm`: the site from an OpenStreetMap extract stored in the
project (lh-mvp: `projects/lh-mvp/site-osm/`, the raw Overpass JSON with its query and ODbL note;
the view shows the OpenStreetMap credit while it is drawn). The engine turns it into 3D generically:
`engine/osm-site.js` (features in the site plan, local east-north metres around the place),
`engine/osm-ground.js` (land use, aprons, roads, taxiways and runways at width with their paint),
`engine/osm-build.js` (buildings by height and look, barriers, aviation lights, lamps, windsocks),
`engine/scenery-trees.js` (instanced trees, two levels of detail split per tree),
`engine/scenery-grass.js` (instanced blades near the camera on the grass near the site, swaying with
the wind) and `engine/scenery-traffic.js` (generic white airliners on the stands, tugs, carts,
vans); what each kind is drawn with, widths, heights and shares stay in the project's `osm` rules.
Entries of the project scenery marked `generic` are the stand-in without the extract. `osm.detail`
names a second extract for the near field (lh-mvp: site-osm/detail.json, 400 m: parking spaces,
signs, gates and other street furniture), merged with the first (each element once) and drawn
within its radius; lh-mvp also keeps site-osm/surface.json (surface and area polygons near the
unit). The ground rules: shoulders only against grass, airside roads as lane paint, wheel tracks,
stains and parked cars and equipment near the site (scenery.js osm airside, tyreMarks, stains,
traffic.fill).

`terrain` in scenery.js lists elevation tiles (lh-mvp: six Hessen DGM1 1 km tiles and the GLO-30 tile
N50 E008, in `projects/lh-mvp/site-terrain/raw/`, gitignored; sources, licences and hashes in its
SOURCE.txt); `node tools/terrain-build.js projects/<id>` builds the committed terrain.json / .bin
(three grids around the site point). `terrain.dom` lists surface model tiles (lh-mvp: four Hessen
DOM1 squares over the orthophoto's square) and `node tools/building-heights.js projects/<id>`
measures every mapped building in them into the committed `terrain.buildings` (heights and roof
forms per way id, engine/building-roof.js; DECISIONS view-building-heights): measured buildings
replace the rule heights in the view and in the arrival's line of sight. `engine/site-terrain.js` reads them; every flat ground piece
is cut on one shared triangulation of the ground and laid on it (osm-ground.js `tin`), everything
else stands on it. Aircraft come from the user's model when the project names one
(`traffic.model`): `/opt/blender/blender -b --factory-startup --python tools/aircraft-to-glb.py --
<model.fbx> cad/aircraft <name>` writes the near and far GLB and the gear JSON
(`engine/scenery-aircraft-model.js` draws them). `arrival` in scenery.js gives a taxi-in path by OSM
way ids: `engine/arrival-sim.js` simulates it and the camera head tracking the tyres in turn,
`engine/cabinet3d-arrival.js` plays it (Arrival section: timeline, chart, readout, the camera's
view inset with its close button, kept across reloads as `?inset=0`; line of sight against buildings, aircraft and terrain in `engine/arrival-occlusion.js`),
and `node tools/arrival-report.js projects/<id>` prints the engineering readout. With
Render on, Motion plays the arrival (the sweep of the sector stays a choice in the Arrival
section); the site frame's north follows from the project's home bearing (scenery.js `home`).
The arrival's from and to are metres from its own `origin`, so the path stays put when the unit
moves.

`ortho` in scenery.js lists orthophoto tiles (lh-mvp: four 1 km squares of the Hessen DOP20 in
`projects/lh-mvp/site-ortho/raw/`, gitignored; source, licence and hashes in its SOURCE.txt);
`python3 -I tools/ortho-build.py projects/<id>` builds the committed levels (ortho.json and
ortho-0..2.jpg: square JPEGs in the site's east-north plane around the site point). After the
site point moves, run it and `node tools/terrain-build.js` again (both are centred on it).
`engine/site-ortho.js` loads them; the ground materials take their colour from the photo
(cabinet3d-pbr.js keeps the set's fine detail, roughness and normals), the mapped paint is drawn
only where the photo shows it (`engine/ortho-paint.js`), roofs take the photo's colour, stands are
taken where it shows an aircraft, the generic vehicles stay out, grass blades take its colour
and grow only where it shows vegetation (DECISIONS view-ortho). The Place section (`engine/cabinet3d-place.js`) moves and turns the unit
on the map with live latitude, longitude and home bearing; Save writes the location and HOME lines
of the project's scenery.js through serve.py (`POST /api/site/place`, tools/site_place.py: those
two lines only, checked ranges, atomic, a backup outside the repository; serve.py must be restarted
to take a change of the route) and reloads the page; until saved the sun and the air runs' stale
marks follow the placement in memory (DECISIONS view-place-tool, view-place-save). The terrain and
photo levels follow a saved point shifted until their tools are run again.

three.js is r187 as ES modules: the import map in wiring.html maps `three`, `three/addons/`,
`three-mesh-bvh` and `three-gpu-pathtracer` into vendor/, and `engine/three-boot.js` (core,
OrbitControls, GLTFLoader, CSS2DRenderer), `engine/three-render-boot.js` (render add-ons) and
`engine/three-photo-boot.js` (path tracer) put them on the global `THREE` the engine uses. The
page therefore needs the server (browsers do not load modules from file://). Light intensities
are in three's physical units (`Wiring.cabinet3dStage.LIGHT` = pi), textures set `colorSpace`,
and the renderer has a stencil and a reversed depth buffer (a shader that writes or reads depth
checks `USE_REVERSED_DEPTH_BUFFER`). Vendored (MIT unless noted; hashes checked against the
jsDelivr listing, Poly Haven and ambientCG; the texture list with URLs, sizes and sha256 in
`vendor/textures/SOURCES.txt`): three@0.187.0 build and the examples/jsm files used
(`vendor/three-0.187.0/`), three-mesh-bvh@0.9.18, three-gpu-pathtracer@0.0.28, CC0 maps from Poly
Haven (brushed_concrete_03 2k, clean_asphalt 1k, sparse_grass 1k) and ambientCG (Metal012,
Metal027, Rubber004, 1K). The place was sent once, in the user-approved Overpass query of the
OpenStreetMap extract, and only as tile bounds to the Hessen DGM1 and DOP20 services and the
GLO-30 degree cell; nothing else is sent or downloaded at run time.
