"""Checks: ERC, schematic netlist against the PCB pads, DRC with schematic parity."""

import os
import subprocess
import tempfile

import pcbnew

from . import board
from .sexpr import parse, find, find_all


def _run(args):
    r = subprocess.run(args, capture_output=True, text=True)
    return r.returncode, r.stdout + r.stderr


def schematic_netlist(sch_path, out_path):
    code, out = _run(['kicad-cli', 'sch', 'export', 'netlist', '--format', 'kicadsexpr', '-o', out_path, sch_path])
    if code:
        raise RuntimeError(out)
    tree = parse(open(out_path, encoding='utf-8').read())
    nets = find(tree, 'nets')
    conn = {}
    for n in find_all(nets, 'net'):
        name = str(find(n, 'name')[1]).lstrip('/')
        for node in find_all(n, 'node'):
            ref = str(find(node, 'ref')[1])
            pin = str(find(node, 'pin')[1])
            conn[(ref, pin)] = name
    return conn


def pcb_pads(pcb_path):
    conn = {}
    for fp in pcbnew.LoadBoard(pcb_path).GetFootprints():
        ref = fp.GetReference()
        for pad in fp.Pads():
            num = pad.GetNumber()
            if not num:
                continue
            net = pad.GetNetname()
            prev = conn.get((ref, num))
            if prev is not None and prev != net:
                conn[(ref, num)] = '<conflict %s/%s>' % (prev, net)
            else:
                conn[(ref, num)] = net
    return conn


def compare(sch, pcb):
    """Returns a list of differences; unconnected schematic pins are named unconnected-(...)."""
    diffs = []
    for key in sorted(set(sch) | set(pcb)):
        a = sch.get(key)
        b = pcb.get(key)
        if a is not None and a.startswith('unconnected-'):
            a = ''
        if b is not None and b.startswith('unconnected-'):
            b = ''
        if a is None and b in ('', None):
            continue
        if (a or '') != (b or ''):
            diffs.append('%s.%s: schematic %r, pcb %r' % (key[0], key[1], a, b))
    return diffs


def run(design, here, report_dir=None):
    report_dir = report_dir or tempfile.mkdtemp(prefix=board.NAME + '-checks-')
    sch = os.path.join(here, board.NAME + '.kicad_sch')
    pcb = os.path.join(here, board.NAME + '.kicad_pcb')
    net_path = os.path.join(report_dir, board.NAME + '.net')
    diffs = compare(schematic_netlist(sch, net_path), pcb_pads(pcb))
    print('netlist check: %d schematic pins, %d differences' % (len(schematic_netlist(sch, net_path)), len(diffs)))
    for d in diffs[:40]:
        print('  ' + d)
    erc = os.path.join(report_dir, 'erc.rpt')
    _run(['kicad-cli', 'sch', 'erc', '--severity-all', '-o', erc, sch])
    n_erc = sum(1 for line in open(erc) if line.startswith('['))
    print('ERC: %d violations (%s)' % (n_erc, erc))
    drc = os.path.join(report_dir, 'drc.rpt')
    _run(['kicad-cli', 'pcb', 'drc', '--severity-all', '--schematic-parity', '-o', drc, pcb])
    counts = {}
    sev = {}
    cur = None
    for line in open(drc):
        if line.startswith('['):
            cur = line.split(']')[0][1:]
            counts[cur] = counts.get(cur, 0) + 1
        elif cur and line.strip().startswith(';'):
            pass
        elif cur and ('error' in line or 'warning' in line) and line.strip().endswith(('error', 'warning')):
            sev.setdefault(cur, line.strip().split(';')[-1].strip())
    print('DRC (%s):' % drc)
    for k, v in sorted(counts.items(), key=lambda kv: -kv[1]):
        print('  %-28s %4d  %s' % (k, v, sev.get(k, '')))
    return diffs, n_erc, counts


def stats(pcb_path):
    """Board statistics for the report."""
    from .geom import W, H
    board = pcbnew.LoadBoard(pcb_path)
    tracks = [t for t in board.GetTracks() if t.GetClass() == 'PCB_TRACK']
    vias = [t for t in board.GetTracks() if t.GetClass() == 'PCB_VIA']
    length = sum(pcbnew.ToMM(t.GetLength()) for t in tracks)
    by_layer = {}
    for t in tracks:
        name = board.GetLayerName(t.GetLayer())
        by_layer[name] = by_layer.get(name, 0) + 1
    area = W * H
    cover = {}
    for z in board.Zones():
        if z.GetIsRuleArea():
            continue
        for layer in z.GetLayerSet().Seq():
            a = z.GetFilledPolysList(layer).Area() if z.IsFilled() else 0
            name = board.GetLayerName(layer)
            cover[name] = cover.get(name, 0) + a / 1e12
    widths = {}
    for t in tracks:
        w = round(pcbnew.ToMM(t.GetWidth()), 2)
        widths[w] = widths.get(w, 0) + 1
    vsizes = {}
    for v in vias:
        k = '%.1f/%.1f' % (pcbnew.ToMM(v.GetWidth(pcbnew.F_Cu)), pcbnew.ToMM(v.GetDrillValue()))
        vsizes[k] = vsizes.get(k, 0) + 1
    return {
        'footprints': len(board.GetFootprints()), 'nets': board.GetNetCount(), 'tracks': len(tracks),
        'track_length_m': round(length / 1000, 2), 'tracks_by_layer': by_layer, 'vias': len(vias), 'via_sizes': vsizes,
        'zone_cover_pct': {k: round(100 * v / area, 1) for k, v in cover.items()}, 'track_widths': widths,
    }
