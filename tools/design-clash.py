# Pairwise interference of the parts of a design-step export (tools/design-step.py): every pair
# whose boxes overlap is intersected solid by solid, and the pairs that share volume are listed
# with the shared volume, its box and its depth across (the smallest edge of that box). Open
# shells (a model drawn as surfaces) and faceted reference bodies take part only through their
# bounding boxes, reported as such. FreeCAD, headless:
#   env CLASH_DIR=<export folder> CLASH_OUT=clash.json [CLASH_MIN=1] /snap/bin/freecad.cmd tools/design-clash.py
import glob, json, os, sys
import Part

root = os.environ['CLASH_DIR']
min_vol = float(os.environ.get('CLASH_MIN', '1'))
# Bodies made from a model's triangles (summary.json 'faceted') are reference bodies: their
# solids are not reliable in a boolean, so they take part through their boxes only.
faceted = set()
summ = os.path.join(root, 'summary.json')
if os.path.exists(summ):
    faceted = {p['id'] for p in json.load(open(summ))['parts'] if 'faceted' in (p.get('geometry') or '')}
parts = []
for f in sorted(glob.glob(os.path.join(root, '*', '*.step'))):
    s = Part.read(f)
    pid = os.path.basename(f)[:-5]
    parts.append({'id': pid, 'group': os.path.basename(os.path.dirname(f)), 'shape': s, 'bb': s.BoundBox,
                  'solids': s.Solids, 'open': len(s.Solids) == 0 or pid in faceted})
print(len(parts), 'parts', file=sys.stderr)
rows = []
for i in range(len(parts)):
    a = parts[i]
    for j in range(i + 1, len(parts)):
        b = parts[j]
        if not a['bb'].intersect(b['bb']):
            continue
        if a['open'] or b['open']:
            ov = a['bb'].intersected(b['bb'])
            if ov.isValid() and min(ov.XLength, ov.YLength, ov.ZLength) > 1:
                rows.append({'a': a['id'], 'b': b['id'], 'groups': [a['group'], b['group']], 'kind': 'surface or faceted model, boxes overlap', 'depth': round(min(ov.XLength, ov.YLength, ov.ZLength), 1)})
            continue
        vol = 0.0
        box = None
        for sa in a['solids']:
            for sb in b['solids']:
                if not sa.BoundBox.intersect(sb.BoundBox):
                    continue
                try:
                    c = sa.common(sb)
                except Exception:
                    continue
                if c.Volume > 1e-6:
                    vol += c.Volume
                    box = c.BoundBox if box is None else box.united(c.BoundBox)
        if vol >= min_vol:
            rows.append({'a': a['id'], 'b': b['id'], 'groups': [a['group'], b['group']], 'kind': 'solids overlap', 'volume': round(vol, 1),
                         'depth': round(min(box.XLength, box.YLength, box.ZLength), 2),
                         'box': [round(v, 1) for v in (box.XMin, box.YMin, box.ZMin, box.XMax, box.YMax, box.ZMax)]})
            print(json.dumps(rows[-1]), file=sys.stderr)
rows.sort(key=lambda r: -r.get('volume', 0))
json.dump(rows, open(os.environ['CLASH_OUT'], 'w'), indent=1)
print(len(rows), 'pairs', file=sys.stderr)
