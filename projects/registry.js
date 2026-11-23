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
      "files": ["project.js", "parts.js", "site.js", "data.js", "sheets.js", "cabinet.js", "schematic-pages.js",
        "tower-params.js", "tower-shell.js", "tower-head.js", "tower-inside.js", "tower-poc.js", "site-context.js",
        "tower-sight.js", "tower-air.js", "tower-network.js", "tower-notes.js", "surroundings.js"],
      "boards": [
        {
          "id": "KF2", "ref": "KF2", "title": "-KF2 industrial control board",
          "kicad": "projects/lh-mvp/pcb/kicad/kf2.kicad_pro", "spec": "projects/lh-mvp/pcb/kf2-board.json",
          "view": "projects/lh-mvp/pcb/view/kf2",
          "attachments": [
            {
              "id": "KF1", "title": "UP Squared 7100 and standoffs",
              "model": "cad/KF1_up-squared-7100/up-squared-7100.glb",
              "frame": [0, -1000, 0, 0, -1000, 0, 0, 0, 0, 0, -1000, 0, 16.48, 160.5, 126.6, 1],
              "cylinders": [
            { "a": [14.9, 136.5, 1.6], "b": [14.9, 136.5, 26.6], "r": 2.9, "colour": "#c9b37a" },
            { "a": [14.9, 60.5, 1.6], "b": [14.9, 60.5, 26.6], "r": 2.9, "colour": "#c9b37a" },
            { "a": [48.9, 136.5, 1.6], "b": [48.9, 136.5, 26.6], "r": 2.9, "colour": "#c9b37a" },
            { "a": [97.9, 136.5, 1.6], "b": [97.9, 136.5, 26.6], "r": 2.9, "colour": "#c9b37a" },
            { "a": [97.9, 78.5, 1.6], "b": [97.9, 78.5, 26.6], "r": 2.9, "colour": "#c9b37a" }
              ]
            }
          ]
        }
      ],
      "sim": { "config": "tower-sim.js", "dir": "projects/lh-mvp/sim" },
      "checks": ["schematic"]
    }
  ]
};
