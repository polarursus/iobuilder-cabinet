# Exact solids (B-rep) of evolved air fittings from their construction recipes
# (projects/<id>/fittings/brep.js -> pieces.json): ducts as lofts through closed B-spline
# section outlines, the primitives of tools/fitgen/features.js as revolved, extruded and
# lofted solids, each piece the union of its solids minus its cuts. Writes one STEP per piece
# and one STEP with all of them (named parts), optionally moved into another frame, and a
# summary with volume, bounding box and validity per piece. FreeCAD, headless:
#   env BREP_SRC=pieces.json BREP_OUT=folder [BREP_MATRIX='[16 numbers, row major]']
#       [BREP_EXTRA='[["name", "file.step"], ...]'] [BREP_STL=folder of the meshed pieces]
#       [BREP_ONLY=id,id] /snap/bin/freecad.cmd tools/fitgen-brep.py
import json, math, os, sys
import FreeCAD, Part, Import

V = FreeCAD.Vector
D2R = math.pi / 180


def polar(r, phi, y):
    return V(r * math.sin(phi * D2R), y, r * math.cos(phi * D2R))


def revolve_rect(r0, r1, y0, y1, a, b):
    # Rectangle in the half-plane at phi = a, turned about +Y to b (turning about +Y raises phi).
    pts = [polar(r0, a, y0), polar(r1, a, y0), polar(r1, a, y1), polar(r0, a, y1)]
    if r0 <= 0:
        pts = [V(0, y0, 0), polar(r1, a, y0), polar(r1, a, y1), V(0, y1, 0)]
    face = Part.Face(Part.makePolygon(pts + [pts[0]]))
    return face.revolve(V(0, 0, 0), V(0, 1, 0), b - a)


def arc_slab(n):
    r0, r1, y0, y1, a, b = n['rIn'], n['rOut'], n['y0'], n['y1'], n['a'], n['b']
    if b - a >= 360:
        s = Part.makeCylinder(r1, y1 - y0, V(0, y0, 0), V(0, 1, 0))
        return s.cut(Part.makeCylinder(r0, y1 - y0, V(0, y0, 0), V(0, 1, 0))) if r0 > 0 else s
    return revolve_rect(r0, r1, y0, y1, a, b)


def ramp_top(n, phi):
    p = n['ramp']
    return n['yTop'] + p['base'] + p['rise'] * max(0.0, 1 - abs(phi - p['centre']) / p['half'])


def ramp_slab(n):
    # Arc slab whose top rises piecewise linearly with phi: the exact revolved slab up to the
    # highest top, cut down by a ramp body lofted through radial rectangles (one loft per linear
    # stretch, split at the ramp's kinks, at most 4 deg apart) that reaches past the slab
    # everywhere but on top, so only the ramp face is lofted.
    a, b, p = n['a'], n['b'], n['ramp']
    kinks = [p['centre'] - p['half'], p['centre'], p['centre'] + p['half']]
    inner = [k for k in kinks if a < k < b]
    top_max = max(ramp_top(n, phi) for phi in [a, b] + inner)
    slab = revolve_rect(n['rIn'], n['rOut'], n['y0'], top_max, a, b)
    stops = sorted(set([a - 1, b + 1] + inner))
    parts = []
    for p0, p1 in zip(stops, stops[1:]):
        m = max(2, int(math.ceil((p1 - p0) / 4.0)) + 1)
        wires = []
        for i in range(m):
            phi = p0 + (p1 - p0) * i / (m - 1)
            top = ramp_top(n, phi)
            r0, r1, y0 = max(0.0, n['rIn'] - 5), n['rOut'] + 5, n['y0'] - 5
            pts = [polar(r0, phi, y0), polar(r1, phi, y0), polar(r1, phi, top), polar(r0, phi, top)]
            wires.append(Part.makePolygon(pts + [pts[0]]))
        parts.append(Part.makeLoft(wires, True, False, False))
    return slab.common(fuse(parts))


def kidney(n):
    rc, w, y0, y1 = n['rc'], n['w'], n['y0'], n['y1']
    s = revolve_rect(rc - w / 2, rc + w / 2, y0, y1, n['a'], n['b'])
    for phi in (n['a'], n['b']):
        c = polar(rc, phi, y0)
        s = s.fuse(Part.makeCylinder(w / 2, y1 - y0, c, V(0, 1, 0)))
    return s


def post(n):
    at, d = V(*n['at']), V(*n['dir'])
    body = Part.makeCylinder(n['r'], n['length'], at, d)
    hole = Part.makeCylinder(n['hole'], n['depth'] + 1, at + d * (n['length'] - n['depth']), d)
    return body.cut(hole)


def flatten(pts):
    # The points projected onto their plane (Newell normal through the centroid) and the
    # largest distance they had from it.
    c = V(0, 0, 0)
    for p in pts:
        c = c + p
    c = c * (1.0 / len(pts))
    nrm = V(0, 0, 0)
    for i, p in enumerate(pts):
        q = pts[(i + 1) % len(pts)]
        nrm = nrm + V((p.y - q.y) * (p.z + q.z), (p.z - q.z) * (p.x + q.x), (p.x - q.x) * (p.y + q.y))
    nrm.normalize()
    dev = max(abs((p - c).dot(nrm)) for p in pts)
    return [p - nrm * (p - c).dot(nrm) for p in pts], dev


def sweep(n):
    # A duct sweep: a loft through the section outlines, closed by flat end faces. The outlines
    # come point by point in the recipe; each one is put in the order that best follows the one
    # before (a bent section whose side sign flips comes mirrored), the end ones are made exactly
    # flat (the recipe's rounding tilts them by 1e-4 mm), and the loft is built for both windings
    # and the one with the smaller side kept (OCC lofts some windings twisted, which shows as a
    # larger side); a bent end section that is not flat gets a filled face.
    secs = [[V(*p) for p in sec] for sec in n['sections']]
    for k in range(1, len(secs)):
        prev, cur = secs[k - 1], secs[k]
        m = len(cur)
        best = None
        for order in (cur, [cur[0]] + cur[1:][::-1]):
            for shift in range(m):
                cand = order[shift:] + order[:shift]
                d = sum((cand[i] - prev[i]).Length for i in range(0, m, 2))
                if best is None or d < best[0]:
                    best = (d, cand)
        secs[k] = best[1]
    flat = True
    for k in (0, len(secs) - 1):
        pts, dev = flatten(secs[k])
        if dev < 0.05:
            secs[k] = pts
        else:
            flat = False

    def wires_of(sections):
        out = []
        for pts in sections:
            c = Part.BSplineCurve()
            c.interpolate(pts, PeriodicFlag=True)
            out.append(Part.Wire([c.toShape()]))
        return out

    options = []
    for sections in (secs, [[sec[0]] + sec[1:][::-1] for sec in secs]):
        wires = wires_of(sections)
        side = Part.makeLoft(wires, False, False, False)
        options.append((side.Area, wires, side))
    _, wires, side = min(options, key=lambda o: o[0])
    caps = None
    if flat:
        try:
            caps = [Part.Face(wires[0]), Part.Face(wires[-1])]
        except Exception:
            caps = None
    if caps is None:
        caps = [Part.makeFilledFace(w.Edges) for w in (wires[0], wires[-1])]
    try:
        shell = Part.Shell(side.Faces + caps)
        if not shell.isClosed():
            shell.sewShape()
        s = Part.Solid(shell)
    except BaseException:
        s = Part.makeLoft(wires, True, False, False)
    if s.Volume < 0:
        s.reverse()
    return s


def fuse(shapes):
    shapes = [s for s in shapes if s is not None]
    if not shapes:
        return None
    out = shapes[0]
    if len(shapes) > 1:
        out = out.fuse(shapes[1:])
    return out


def build(n):
    op = n['op']
    if op == 'arcSlab':
        return arc_slab(n)
    if op == 'rampSlab':
        return ramp_slab(n)
    if op == 'kidney':
        return kidney(n)
    if op == 'upright':
        return Part.makeCylinder(n['r'], n['y1'] - n['y0'], V(n['cx'], n['y0'], n['cz']), V(0, 1, 0))
    if op == 'box':
        return Part.makeBox(n['x1'] - n['x0'], n['y1'] - n['y0'], n['z1'] - n['z0'], V(n['x0'], n['y0'], n['z0']))
    if op == 'post':
        return post(n)
    if op == 'sweep':
        return sweep(n)
    if op == 'union':
        return fuse([build(c) for c in n['of']])
    if op == 'subtract':
        s = build(n['from'])
        cut = fuse([build(c) for c in n['of']])
        return s.cut(cut) if cut is not None else s
    if op == 'intersect':
        parts = [build(c) for c in n['of']]
        s = parts[0]
        for q in parts[1:]:
            s = s.common(q)
        return s
    raise ValueError('no solid for op ' + op)


def piece(p):
    # Union of the solids minus the cuts. Lofted faces that nearly touch can defeat a boolean
    # (an invalid result or splinters), so the piece is tried in several ways: all cuts at
    # once, one by one, then with a fuzzy tolerance; the first valid single solid wins, else the
    # valid result with the largest main solid.
    adds = [build(n) for n in p['add']]
    subs = [build(n) for n in p['sub']]

    def at_once(tol):
        s = adds[0].fuse(adds[1:], tol) if len(adds) > 1 else adds[0]
        return s.cut(subs, tol) if subs else s

    def one_by_one(tol):
        s = adds[0]
        for a in adds[1:]:
            s = s.fuse([a], tol)
        for c in subs:
            s = s.cut([c], tol)
        return s

    tries = [('at once', lambda: at_once(0.0)), ('one by one', lambda: one_by_one(0.0)),
             ('at once, fuzzy 1e-4', lambda: at_once(1e-4)), ('one by one, fuzzy 1e-3', lambda: one_by_one(1e-3))]
    best = None
    for name, fn in tries:
        try:
            s = fn().removeSplitter()
        except BaseException as e:
            print('  ', p['id'], name, 'failed:', str(e)[:80], file=sys.stderr)
            continue
        main = max((x.Volume for x in s.Solids), default=0)
        ok = s.isValid() and len(s.Solids) == 1
        print('  ', p['id'], name, 'valid', s.isValid(), 'solids', len(s.Solids), 'main', round(main), file=sys.stderr)
        if ok:
            return s, name
        if s.isValid() and main > 0 and (best is None or main > best[2]):
            best = (s, name, main)
    if best is None:
        raise RuntimeError('no valid solid')
    return best[0], best[1]


def stl_volume(path):
    import Mesh
    return Mesh.Mesh(path).Volume if os.path.exists(path) else None


def main():
    src = json.load(open(os.environ['BREP_SRC']))
    out = os.environ['BREP_OUT']
    os.makedirs(out, exist_ok=True)
    only = set(filter(None, os.environ.get('BREP_ONLY', '').split(',')))
    mat = None
    if os.environ.get('BREP_MATRIX'):
        mat = FreeCAD.Matrix(*json.loads(os.environ['BREP_MATRIX']))
    stl_dir = os.environ.get('BREP_STL')
    doc = FreeCAD.newDocument('brep')
    objs = []
    summary = []

    def place(name, shape, folder=None):
        # The matrix goes into the geometry (transformShape only sets a location, which the
        # STEP writer dropped).
        s = shape.transformGeometry(mat) if mat is not None else shape.copy()
        o = doc.addObject('Part::Feature', name)
        o.Label = name
        o.Shape = s
        if folder:
            os.makedirs(folder, exist_ok=True)
        Import.export([o], os.path.join(folder or out, name + '.step'))
        if not folder:
            objs.append(o)
        return s

    for p in src['pieces']:
        if only and p['id'] not in only:
            continue
        try:
            s, how = piece(p)
        except BaseException as e:
            # No merged solid: its bodies go out unmerged, named for what SolidWorks (Combine)
            # does with them: <id>-add-<k> joined, then <id>-cut-<k> taken away.
            names = []
            for kind in ('add', 'sub'):
                for k, n in enumerate(p[kind]):
                    try:
                        b = build(n)
                    except BaseException:
                        continue
                    name = '%s-%s-%d' % (p['id'], 'add' if kind == 'add' else 'cut', k + 1)
                    place(name, b, os.path.join(out, 'unmerged'))
                    names.append(name)
            summary.append({'id': p['id'], 'unmerged': names, 'error': str(e)[:200]})
            print('UNMERGED', p['id'], len(names), 'bodies', file=sys.stderr)
            continue
        bb = s.BoundBox
        row = {'id': p['id'], 'how': how, 'valid': s.isValid(), 'solids': [round(x.Volume, 1) for x in s.Solids], 'faces': len(s.Faces), 'volume': round(s.Volume, 1),
               'bbox': [round(v, 2) for v in (bb.XMin, bb.YMin, bb.ZMin, bb.XMax, bb.YMax, bb.ZMax)]}
        if stl_dir:
            row['meshVolume'] = stl_volume(os.path.join(stl_dir, p['id'] + '.stl'))
        place(p['id'], s)
        summary.append(row)
        print(json.dumps(row), file=sys.stderr)
    for name, path in json.loads(os.environ.get('BREP_EXTRA', '[]')):
        s = Part.read(path)
        place(name, s)
        summary.append({'id': name, 'from': path, 'valid': s.isValid(), 'volume': round(s.Volume, 1)})
    if objs:
        Import.export(objs, os.path.join(out, 'all-parts.step'))
    json.dump({'frame': 'matrix' if mat is not None else src.get('frame'), 'pieces': summary}, open(os.path.join(out, 'summary.json'), 'w'), indent=1)


main()
