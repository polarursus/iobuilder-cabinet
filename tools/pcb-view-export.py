#!/usr/bin/env python3
"""Exports the KiCad boards of a project for the board view of the cabinet app (#board).

Usage: python3 tools/pcb-view-export.py --project <id> [--board <board id>]

The boards come from projects/registry.js ("boards": id, title, ref, kicad .kicad_pro, spec,
view folder). The KiCad project is read only: it is copied to a temporary folder first, so a
board that another process is writing is never touched. kicad-cli then writes into the view
folder (generated, gitignored):
  board.glb            3D board with tracks, pads, zones, silkscreen and mask, merged into one
                       primitive per material (tools/lib/glb-merge.js): kicad-cli writes one per
                       track, pad and via, tens of thousands, which a browser cannot draw; its
                       colours are sRGB values in a linear field, so they are converted too
  layers/<layer>.svg   one SVG per layer on the same page frame (black and white turned into
                       currentColor, so the page colours them), copper, silkscreen, mask, edge
  sch/*.svg            the schematic pages
  bom.json             KiCad BOM rows joined with the spec's parts list
  positions.json       every footprint: reference, side, position, rotation, pad box (page mm)
  connectors.json      the spec's connectors, board functions and open points (pcbview/functions.py)
  drc.json, manifest.json
"""

import argparse
import datetime
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pcbview import bom as bomlib  # noqa: E402
from pcbview import functions as functionlib  # noqa: E402
from pcbview import kicad_pcb  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Default colours and opacity of the layer view (KiCad's default palette).
STYLE = {
    'F.Cu': ('#c83434', 0.85), 'B.Cu': ('#4d7fc4', 0.85), 'In1.Cu': ('#7fc87f', 0.7), 'In2.Cu': ('#ce7d2c', 0.7),
    'In3.Cu': ('#4fcbcb', 0.7), 'In4.Cu': ('#db628b', 0.7), 'In5.Cu': ('#a7a5c6', 0.7), 'In6.Cu': ('#8c8c39', 0.7),
    'F.SilkS': ('#f2eda1', 0.95), 'B.SilkS': ('#e8b2a7', 0.9), 'F.Mask': ('#d864ff', 0.25), 'B.Mask': ('#02ffee', 0.25),
    'Edge.Cuts': ('#d0d2cd', 1.0)
}
EXTRA = ['F.SilkS', 'B.SilkS', 'F.Mask', 'B.Mask', 'Edge.Cuts']


def registry():
    with open(os.path.join(ROOT, 'projects', 'registry.js'), encoding='utf-8') as f:
        text = f.read()
    start = text.index('{', text.index('Wiring.projectRegistry'))
    return json.loads(text[start:text.rindex('}') + 1])


def cli(args, quiet=False):
    res = subprocess.run(['kicad-cli'] + args, capture_output=True, text=True)
    if res.returncode != 0 and not quiet:
        raise RuntimeError(f"kicad-cli {' '.join(args[:3])}: {(res.stderr or res.stdout).strip()[-400:]}")
    return res


def snapshot(kicad_dir):
    tmp = tempfile.mkdtemp(prefix='pcbview-')
    dst = os.path.join(tmp, 'kicad')
    shutil.copytree(kicad_dir, dst, ignore=shutil.ignore_patterns('build', '*-backups', '_autosave-*', 'fp-info-cache', '*.lck', '__pycache__'))
    return tmp, dst


def colour_svg(path):
    """Black and white plot -> currentColor, width and height left to the page."""
    with open(path, encoding='utf-8') as f:
        text = f.read()
    text = re.sub(r'#000000\b', 'currentColor', text)
    for _ in range(2):
        text = re.sub(r'(<svg[^>]*?)\s(?:width|height)="[^"]*"', r'\1', text, count=1)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(text)


def svg_frame(path):
    with open(path, encoding='utf-8') as f:
        head = f.read(4000)
    vb = re.search(r'viewBox="([^"]+)"', head)
    w = re.search(r'width="([\d.]+)mm"', head)
    h = re.search(r'height="([\d.]+)mm"', head)
    return {
        'viewBox': [float(v) for v in vb.group(1).split()] if vb else None,
        'w_mm': float(w.group(1)) if w else None,
        'h_mm': float(h.group(1)) if h else None
    }


def plot_layers(pcb, out, names):
    """One SVG per layer, all on the current page size without the drawing sheet."""
    os.makedirs(os.path.join(out, 'layers'), exist_ok=True)
    done = []
    frame = None
    for canonical, alias in names:
        file = os.path.join(out, 'layers', canonical.replace('.', '_') + '.svg')
        ok = False
        for name in [canonical] + ([alias] if alias else []):
            res = cli(['pcb', 'export', 'svg', '--mode-single', '-o', file, '--layers', name, '--page-size-mode', '1',
                       '--exclude-drawing-sheet', '--black-and-white', '--drill-shape-opt', '2', pcb], quiet=True)
            if res.returncode == 0 and os.path.exists(file):
                ok = True
                break
        if not ok:
            continue
        if frame is None:
            frame = svg_frame(file)
        colour_svg(file)
        colour, opacity = STYLE.get(canonical, ('#9aa0a6', 0.8))
        kind = 'copper' if canonical.endswith('.Cu') else 'edge' if canonical == 'Edge.Cuts' else 'mask' if 'Mask' in canonical else 'silk'
        done.append({'id': canonical, 'file': f"layers/{os.path.basename(file)}", 'colour': colour, 'opacity': opacity,
                     'on': kind in ('copper', 'edge') or canonical == 'F.SilkS', 'kind': kind})
    return done, frame


def drc_summary(pcb, out):
    path = os.path.join(out, 'drc.json')
    res = cli(['pcb', 'drc', '--format', 'json', '--severity-all', '-o', path, pcb], quiet=True)
    if not os.path.exists(path):
        return {'error': (res.stderr or res.stdout).strip()[-300:]}
    with open(path, encoding='utf-8') as f:
        doc = json.load(f)
    types = {}
    sev = {}
    for v in doc.get('violations', []):
        types[v.get('type', '?')] = types.get(v.get('type', '?'), 0) + 1
        sev[v.get('severity', '?')] = sev.get(v.get('severity', '?'), 0) + 1
    return {'violations': len(doc.get('violations', [])), 'bySeverity': sev, 'byType': types,
            'unconnected': len(doc.get('unconnected_items', [])), 'date': doc.get('date', '')}


def export_board(board, project):
    kicad_pro = os.path.join(ROOT, board['kicad'])
    kicad_dir = os.path.dirname(kicad_pro)
    name = os.path.splitext(os.path.basename(kicad_pro))[0]
    out = os.path.join(ROOT, board['view'])
    os.makedirs(out, exist_ok=True)
    for sub in ('layers', 'sch'):
        shutil.rmtree(os.path.join(out, sub), ignore_errors=True)
    tmp, snap = snapshot(kicad_dir)
    warnings = []
    try:
        pcb = os.path.join(snap, f'{name}.kicad_pcb')
        sch = os.path.join(snap, f'{name}.kicad_sch')
        with open(pcb, encoding='utf-8') as f:
            tree = kicad_pcb.parse(f.read())
        table = kicad_pcb.layer_table(tree)
        cu = {n: u for n, _, u in table if n.endswith('.Cu')}
        inner = sorted([n for n in cu if n.startswith('In')], key=lambda n: int(re.sub(r'\D', '', n) or 0))
        names = [(n, cu[n]) for n in ['F.Cu'] + inner + ['B.Cu'] if n in cu]
        names += [(n, next((u for t, _, u in table if t == n), '')) for n in EXTRA if any(t[0] == n for t in table)]
        layers, frame = plot_layers(pcb, out, names)
        edge = kicad_pcb.outline(tree)
        positions = kicad_pcb.footprints(tree)
        with open(os.path.join(out, 'positions.json'), 'w', encoding='utf-8') as f:
            json.dump(positions, f, indent=0)

        glb = os.path.join(out, 'board.glb')
        try:
            cli(['pcb', 'export', 'glb', '-f', '-o', glb, '--subst-models', '--include-tracks', '--include-pads', '--include-zones',
                 '--include-silkscreen', '--include-soldermask', pcb])
            merged = glb + '.merged'
            stem = re.escape(os.path.splitext(os.path.basename(pcb))[0])
            # A green mask as fabricated (kicad-cli's 20, 51, 36 at 83 % reads grey once the copper
            # under it reflects), opaque white silk, and gold pads on an ENIG board.
            sets = [f'--set=^{stem}_silkscreen$=' + json.dumps({'rgb': [245, 245, 240], 'alpha': 1, 'metallic': 0, 'roughness': 0.85}),
                    f'--set=^{stem}_soldermask$=' + json.dumps({'rgb': [18, 92, 42], 'alpha': 0.93, 'metallic': 0, 'roughness': 0.45})]
            finish = re.search(r'\(copper_finish "([^"]+)"\)', open(pcb, encoding='utf-8').read())
            if finish and re.search(r'ENIG|ENEPIG|gold', finish.group(1), re.I):
                sets.append(f'--set=^{stem}_pad$=' + json.dumps({'rgb': [222, 184, 96], 'metallic': 1, 'roughness': 0.3}))
            run = subprocess.run(['node', os.path.join(ROOT, 'tools', 'lib', 'glb-merge.js'), glb, merged, '--srgb-colours', f'--srgb-mesh=^{stem}_'] + sets, capture_output=True, text=True)
            if run.returncode != 0:
                raise RuntimeError(f'glb-merge failed: {run.stderr.strip()}')
            os.replace(merged, glb)
        except RuntimeError as err:
            warnings.append(str(err))

        sch_dir = os.path.join(out, 'sch')
        os.makedirs(sch_dir, exist_ok=True)
        try:
            cli(['sch', 'export', 'svg', '-o', sch_dir, sch])
        except RuntimeError as err:
            warnings.append(str(err))
        lead = lambda f: int(m.group(1)) if (m := re.match(rf'{re.escape(name)}-(\d+)', f)) else (0 if f == f'{name}.svg' else 9999)
        pages = sorted((f for f in os.listdir(sch_dir) if f.endswith('.svg')), key=lambda f: (lead(f), f))

        bom_csv = os.path.join(tmp, 'bom.csv')
        rows = []
        try:
            cli(['sch', 'export', 'bom', '-o', bom_csv, '--fields', ','.join(bomlib.FIELDS), '--labels', ','.join(bomlib.LABELS),
                 '--group-by', 'Value,Footprint,MPN,LCSC', '--ref-range-delimiter', '', '--sort-field', 'Reference', sch])
            with open(bom_csv, encoding='utf-8') as f:
                rows = bomlib.kicad_rows(f.read())
        except RuntimeError as err:
            warnings.append(str(err))
        spec = os.path.join(ROOT, board['spec']) if board.get('spec') else None
        spec_doc = {}
        if spec and os.path.exists(spec):
            with open(spec, encoding='utf-8') as f:
                spec_doc = json.load(f)
        parts = spec_doc.get('parts') or []
        bom = bomlib.merge(rows, parts) + bomlib.loose_parts(parts)
        bom += bomlib.plugs(spec_doc.get('connectors') or [], bomlib.currency_of(parts))
        with open(os.path.join(out, 'bom.json'), 'w', encoding='utf-8') as f:
            json.dump(bom, f, indent=0)

        drc = drc_summary(pcb, out)
        version = cli(['version'], quiet=True).stdout.strip()
        functions = functionlib.document(spec_doc)
        if functions:
            with open(os.path.join(out, 'connectors.json'), 'w', encoding='utf-8') as f:
                json.dump(functions, f, indent=0)
        manifest = {
            'format': 1,
            'project': project,
            'board': board['id'],
            'title': board.get('title') or spec_doc.get('title') or name,
            'revision': spec_doc.get('revision', ''),
            'date': spec_doc.get('date', ''),
            'generated': datetime.datetime.now().isoformat(timespec='seconds'),
            'source': {'kicad': board['kicad'], 'spec': board.get('spec', ''), 'kicadCli': version},
            'outline': {'x0': edge[0], 'y0': edge[1], 'x1': edge[2], 'y1': edge[3]} if edge else None,
            'size': {'w': round(edge[2] - edge[0], 2), 'h': round(edge[3] - edge[1], 2)} if edge else None,
            'page': frame,
            'layers': layers,
            'glb': 'board.glb' if os.path.exists(glb) else None,
            'bom': 'bom.json',
            'positions': 'positions.json',
            'connectors': 'connectors.json' if functions else None,
            'schematic': [{'file': f'sch/{p}', 'title': p[:-4].replace(f'{name}-', '').replace('_', ' ')} for p in pages],
            'drc': drc,
            'counts': {'footprints': len(positions), 'bomRows': len(bom)},
            'warnings': warnings
        }
        with open(os.path.join(out, 'manifest.json'), 'w', encoding='utf-8') as f:
            json.dump(manifest, f, indent=1)
        return manifest
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--project', required=True)
    ap.add_argument('--board')
    args = ap.parse_args()
    reg = registry()
    entry = next((p for p in reg['projects'] if p['id'] == args.project), None)
    if not entry:
        sys.exit(f'no project {args.project} in projects/registry.js')
    boards = [b for b in entry.get('boards', []) if not args.board or b['id'] == args.board]
    if not boards:
        sys.exit(f'no board{" " + args.board if args.board else "s"} for {args.project} in projects/registry.js')
    for b in boards:
        m = export_board(b, args.project)
        d = m['drc']
        print(f"{b['id']}: {len(m['layers'])} layers, {len(m['schematic'])} schematic pages, {m['counts']['footprints']} footprints, "
              f"{m['counts']['bomRows']} BOM rows, glb {'yes' if m['glb'] else 'no'}, DRC {d.get('violations', '?')} violations / "
              f"{d.get('unconnected', '?')} unconnected -> {b['view']}")
        for w in m['warnings']:
            print(f'  warning: {w}')


if __name__ == '__main__':
    main()
