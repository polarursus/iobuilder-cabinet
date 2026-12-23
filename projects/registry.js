window.Wiring = window.Wiring || {};

// Projects of this repository: id (also the folder under projects/ and the key of the saved
// state), title, the folder of its state file when it is not data/projects/<id>/ (stateDir,
// below data/), the project files the page loads, and the checks of tools/run-checks.js that
// apply to the project. The object is strict JSON (double quotes, no comments inside): serve.py
// reads the same text to check the project of every state call.
Wiring.projectRegistry = {
  "default": "lh-poc",
  "projects": [
    {
      "id": "lh-poc",
      "title": "LH PoC rotary platform (handed over 2026-11-19)",
      "stateDir": "data",
      "files": ["project.js", "parts.js", "thermal.js", "data.js", "sheets.js", "cabinet.js", "bom-defaults.js", "meter-devices.js", "schematic-pages.js"],
      "checks": ["clamps", "schematic", "map", "routes", "turnbacks", "stub-turns", "lengths", "route-vs-data", "clamp-optimiser"]
    },
    {
      "id": "lh-mvp",
      "title": "Digitize R MVP electrical box (draft)",
      "files": ["project.js", "parts.js", "site.js", "data.js", "sheets.js", "cabinet.js", "bom-tower.js", "bom-defaults.js", "schematic-pages.js",
        "tower-params.js", "tower-shell.js", "tower-head.js", "tower-inside.js", "tower-poc.js", "tower-mi.js", "fitgen.js", "tower-shroud.js", "tower-sunhood.js", "tower-fit.js", "cassette.js", "cassette-chain.js", "cassette-chain-cps.js", "cable-chain.js", "cable-chain-cps.js", "tower-loop.js", "tower-stops.js", "site-context.js",
        "tower-sight.js", "tower-air.js", "tower-network.js", "tower-notes.js", "surroundings.js", "scenery.js", "site-climate.js"],
      "boards": [
        {
          "id": "KF2", "ref": "KF2", "title": "-KF2 industrial control board",
          "kicad": "projects/lh-mvp/pcb/kicad/kf2.kicad_pro", "spec": "projects/lh-mvp/pcb/kf2-board.json",
          "view": "projects/lh-mvp/pcb/view/kf2",
          "attachments": [
            {
              "id": "KF1", "title": "UP Squared TWL and standoffs",
              "model": "cad/KF1_up-squared-7100/up-squared-7100.glb",
              "frame": [0, 1000, 0, 0, -1000, 0, 0, 0, 0, 0, 1000, 0, 5.08, 35.1, -85.8, 1],
              "cylinders": [
            { "a": [3.5, 135.1, 1.6], "b": [3.5, 135.1, 12.6], "r": 2.9, "colour": "#c9b37a" },
            { "a": [37.5, 59.1, 1.6], "b": [37.5, 59.1, 12.6], "r": 2.9, "colour": "#c9b37a" },
            { "a": [86.5, 59.1, 1.6], "b": [86.5, 59.1, 12.6], "r": 2.9, "colour": "#c9b37a" },
            { "a": [86.5, 117.1, 1.6], "b": [86.5, 117.1, 12.6], "r": 2.9, "colour": "#c9b37a" }
              ]
            }
          ]
        },
        {
          "id": "SB1", "ref": "KF8", "refs": ["KF6", "KF7"], "title": "SB1 sensor board (-KF6 tower, -KF7 head, -KF8 box)",
          "kicad": "projects/lh-mvp/pcb/sensor/kicad/sb1.kicad_pro", "spec": "projects/lh-mvp/pcb/sensor/sb1-board.json",
          "view": "projects/lh-mvp/pcb/view/sb1"
        }
      ],
      "sim": { "config": "tower-sim.js", "dir": "projects/lh-mvp/sim" },
      "step": { "frame": [0, 0, 1, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 358.9, 0, 1], "note": "tools/design-step.js output frame from the tower chain frame: the Metal Industry SW-MI-00024678 file frame (x = chain z, y = 358.9 - chain y, z = chain x)" },
      "checks": ["schematic"]
    }
  ]
};
