"""Deliverables: schematic PDF, layer PDFs, 3D renders, STEP, and the JLC set (Gerbers + drill
zip, BOM and CPL in JLC column names). Written outside the repository."""

import csv
import os
import shutil
import subprocess
import zipfile

import pcbnew

from .geom import from_k

OUT = '/home/bear/Documents/LH/Engineering/MVP/PCB'
REV = 'rev0.2'
LAYERS = [('L1-F.Cu', 'F.Cu'), ('L2-In1.Cu-GND', 'In1.Cu'), ('L3-In2.Cu-signal', 'In2.Cu'),
          ('L4-In3.Cu-24V-12V-3V3', 'In3.Cu'), ('L5-In4.Cu-GND', 'In4.Cu'), ('L6-B.Cu', 'B.Cu'),
          ('silk-top', 'F.SilkS'), ('silk-bottom', 'B.SilkS')]
GERBER_LAYERS = ('F.Cu,In1.Cu,In2.Cu,In3.Cu,In4.Cu,B.Cu,F.Paste,B.Paste,F.SilkS,B.SilkS,F.Mask,B.Mask,'
                 'Edge.Cuts')


def cli(*args):
    r = subprocess.run(['kicad-cli'] + list(args), capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(' '.join(args) + '\n' + r.stdout + r.stderr)
    return r.stdout


def documents(here, out):
    cli('sch', 'export', 'pdf', '-o', os.path.join(out, 'kf2-schematic.pdf'), os.path.join(here, 'kf2.kicad_sch'))
    pcb = os.path.join(here, 'kf2.kicad_pcb')
    lay = os.path.join(out, 'layers')
    os.makedirs(lay, exist_ok=True)
    for name, layer in LAYERS:
        mirror = ['--mirror'] if layer.startswith('B.') else []
        cli('pcb', 'export', 'pdf', '--layers', layer, '--cl', 'Edge.Cuts', '--ibt', '--mode-single', *mirror,
            '-o', os.path.join(lay, 'kf2-%s.pdf' % name), pcb)
    cli('pcb', 'export', 'pdf', '--layers', 'F.Fab,F.SilkS', '--cl', 'Edge.Cuts', '--ibt', '--mode-single',
        '-o', os.path.join(lay, 'kf2-assembly-top.pdf'), pcb)


def renders(here, out):
    pcb = os.path.join(here, 'kf2.kicad_pcb')
    common = ['--quality', 'high', '--background', 'opaque', '--width', '2000']
    cli('pcb', 'render', *common, '--height', '1360', '--side', 'top', '--zoom', '1.4',
        '-o', os.path.join(out, 'kf2-render-top.png'), pcb)
    cli('pcb', 'render', *common, '--height', '1360', '--side', 'bottom', '--zoom', '1.4',
        '-o', os.path.join(out, 'kf2-render-bottom.png'), pcb)
    cli('pcb', 'render', *common, '--height', '1400', '--rotate', '-45,0,30', '--perspective', '--zoom', '1.05',
        '-o', os.path.join(out, 'kf2-render-iso.png'), pcb)


def step(here, out):
    cli('pcb', 'export', 'step', '--subst-models', '--drill-origin', '-f', '-o', os.path.join(out, 'kf2.step'),
        os.path.join(here, 'kf2.kicad_pcb'))


def jlc(design, here, out):
    pcb = os.path.join(here, 'kf2.kicad_pcb')
    jdir = os.path.join(out, 'jlcpcb')
    gdir = os.path.join(jdir, 'gerber')
    shutil.rmtree(gdir, ignore_errors=True)
    os.makedirs(gdir)
    cli('pcb', 'export', 'gerbers', '--layers', GERBER_LAYERS, '--subtract-soldermask', '-o', gdir + '/', pcb)
    cli('pcb', 'export', 'drill', '--format', 'excellon', '--excellon-separate-th', '--generate-map', '--map-format',
        'pdf', '-o', gdir + '/', pcb)
    zpath = os.path.join(jdir, 'kf2-gerber-drill.zip')
    with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as z:
        for fn in sorted(os.listdir(gdir)):
            if not fn.endswith('.pdf'):
                z.write(os.path.join(gdir, fn), fn)
    board = pcbnew.LoadBoard(pcb)
    fps = {fp.GetReference(): fp for fp in board.GetFootprints()}
    smt = [p for p in design.parts if p.assembly == 'smt']
    for variant, keep in (('', lambda p: True), ('-without-crosslink', lambda p: not p.fit)):
        groups = {}
        for p in smt:
            if not keep(p):
                continue
            fp = p.footprint.split(':')[1]
            mpn = p.mpn if p.mpn and '(' not in p.mpn else ''
            key = ('%s %s' % (p.value, mpn) if mpn and mpn != p.value else p.value, fp, p.lcsc)
            groups.setdefault(key, []).append(p.ref)
        with open(os.path.join(jdir, 'kf2-bom-jlc%s.csv' % variant), 'w', newline='') as f:
            w = csv.writer(f)
            w.writerow(['Comment', 'Designator', 'Footprint', 'LCSC'])
            for (comment, fp, lcsc), refs in sorted(groups.items(), key=lambda kv: kv[1][0]):
                w.writerow([comment, ','.join(sorted(refs, key=_refkey)), fp, lcsc])
        with open(os.path.join(jdir, 'kf2-cpl-jlc%s.csv' % variant), 'w', newline='') as f:
            w = csv.writer(f)
            w.writerow(['Designator', 'Mid X', 'Mid Y', 'Layer', 'Rotation'])
            for p in sorted(smt, key=lambda p: _refkey(p.ref)):
                if not keep(p):
                    continue
                fp = fps[p.ref]
                x, y = from_k(fp.GetPosition())
                w.writerow([p.ref, '%.3fmm' % x, '%.3fmm' % y, 'Top', '%.1f' % (fp.GetOrientationDegrees() % 360)])
    with open(os.path.join(out, 'kf2-bom-full.csv'), 'w', newline='') as f:
        w = csv.writer(f)
        w.writerow(['Designator', 'Qty', 'Value', 'Footprint', 'Manufacturer', 'MPN', 'LCSC', 'Order', 'Assembly', 'Fit',
                    'Sheet'])
        groups = {}
        for p in design.parts:
            if p.assembly == 'none':
                continue
            key = (p.value, p.footprint, p.mfr, p.mpn, p.lcsc, p.order, p.assembly, p.fit)
            groups.setdefault(key, []).append(p)
        for key, ps in sorted(groups.items(), key=lambda kv: _refkey(kv[1][0].ref)):
            value, fp, mfr, mpn, lcsc, order, asm, fit = key
            w.writerow([','.join(sorted((q.ref for q in ps), key=_refkey)), len(ps), value, fp.split(':')[1], mfr, mpn,
                        lcsc, order, {'smt': 'JLC SMT', 'tht': 'JLC THT or hand', 'hand': 'hand, certified part'}[asm],
                        fit, ps[0].sheet])


def _refkey(ref):
    i = len(ref)
    while i and ref[i - 1].isdigit():
        i -= 1
    return (ref[:i], int(ref[i:] or 0))


def preview(here, out=OUT + '/' + REV + '-placement'):
    """Placement review set before routing: schematic PDF, top and iso renders, assembly drawing, STEP."""
    os.makedirs(out, exist_ok=True)
    pcb = os.path.join(here, 'kf2.kicad_pcb')
    cli('sch', 'export', 'pdf', '-o', os.path.join(out, 'kf2-schematic.pdf'), os.path.join(here, 'kf2.kicad_sch'))
    cli('pcb', 'export', 'pdf', '--layers', 'F.Fab,F.SilkS,F.CrtYd', '--cl', 'Edge.Cuts', '--ibt', '--mode-single',
        '-o', os.path.join(out, 'kf2-placement-top.pdf'), pcb)
    common = ['--quality', 'high', '--background', 'opaque', '--width', '2000']
    cli('pcb', 'render', *common, '--height', '1360', '--side', 'top', '--zoom', '1.4',
        '-o', os.path.join(out, 'kf2-placement-render-top.png'), pcb)
    cli('pcb', 'render', *common, '--height', '1400', '--rotate', '-45,0,30', '--perspective', '--zoom', '1.05',
        '-o', os.path.join(out, 'kf2-placement-render-iso.png'), pcb)
    cli('pcb', 'export', 'step', '--subst-models', '--drill-origin', '-f', '-o', os.path.join(out, 'kf2-placement.step'),
        pcb)
    print('placement preview written to ' + out)


def run(design, here, out=OUT + '/' + REV):
    os.makedirs(out, exist_ok=True)
    documents(here, out)
    jlc(design, here, out)
    step(here, out)
    renders(here, out)
    print('outputs written to ' + out)
