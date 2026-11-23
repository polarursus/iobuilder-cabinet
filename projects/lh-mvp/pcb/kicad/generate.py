#!/usr/bin/env python3
"""Generates the -KF2 KiCad project from ../kf2-board.json.

Steps (default: all): libs, sch, spec, pcb, route, repair, finish, check, outputs.
Extra step: preview (schematic PDF, placement renders and STEP before routing, written beside the outputs).
    python3 generate.py            # everything
    python3 generate.py sch check  # selected steps
"""

import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
if os.environ.get('PYTHONHASHSEED') != '0':
    # set iteration order reaches placement and routing: a fixed hash seed makes every run repeat
    os.execve(sys.executable, [sys.executable] + sys.argv, dict(os.environ, PYTHONHASHSEED='0'))

from kf2gen import custom_footprints, custom_symbols, project, schematic  # noqa: E402
from kf2gen.design import build  # noqa: E402

STEPS = ['libs', 'sch', 'spec', 'pcb', 'route', 'repair', 'finish', 'check', 'outputs']


def main(argv):
    steps = argv or STEPS
    design = None
    if 'libs' in steps:
        custom_symbols.build_library(os.path.join(HERE, 'lib', 'kf2.kicad_sym'))
        custom_footprints.build_library(os.path.join(HERE, 'lib', 'kf2.pretty'))
        project.write_lib_tables(HERE)
    if 'sch' in steps:
        design = design or build()
        schematic.write(design, HERE)
        project.write_project(HERE, sheets=[(schematic.uid('root'), 'Root')] +
                              [(schematic.uid('sheet', s.key), s.title) for s in design.sheets])
        project.write_rules(HERE)
        print('schematic: %d parts on %d sheets' % (len(design.parts), len(design.sheets)))
    if 'spec' in steps:
        from kf2gen import spec_sync
        design = design or build()
        spec_sync.sync(design)
    if 'pcb' in steps:
        from kf2gen import pcb_build
        design = design or build()
        pcb_build.build(design, HERE)
    if 'route' in steps:
        from kf2gen import pcb_route
        pcb_route.route(HERE, log=lambda m: print(m, flush=True))
    if 'repair' in steps:
        from kf2gen import pcb_finish
        pcb_finish.repair(HERE, log=lambda m: print(m, flush=True))
    if 'finish' in steps:
        from kf2gen import pcb_finish
        design = design or build()
        pcb_finish.finish(HERE, design)
    if 'check' in steps:
        from kf2gen import checks
        design = design or build()
        checks.run(design, HERE)
    if 'preview' in steps:
        from kf2gen import outputs
        outputs.preview(HERE)
    if 'outputs' in steps:
        from kf2gen import outputs
        design = design or build()
        outputs.run(design, HERE)


if __name__ == '__main__':
    main(sys.argv[1:])
