# The whole design as STEP from the manifest of tools/design-step.js: every part built as a
# solid (or, for a faceted source, its triangles), placed by the manifest's matrix (local ->
# the box's world) and the manifest's output frame, written as one STEP per part under
# <out>/<group>/ and all of them as named parts in <out>/design.step, with a summary (kind,
# source, validity, volume, box) in <out>/summary.json. FreeCAD, headless:
#   env DESIGN_SRC=design.json DESIGN_OUT=folder [DESIGN_ONLY=id,id] /snap/bin/freecad.cmd tools/design-step.py
import json, math, os, struct, sys
import FreeCAD, Part, Import, Mesh

V = FreeCAD.Vector
D2R = math.pi / 180
BIG = 5000.0


def matrix(cm):
    # Column-major 4x4 (three.js) to a FreeCAD matrix (row-major arguments).
    return FreeCAD.Matrix(cm[0], cm[4], cm[8], cm[12], cm[1], cm[5], cm[9], cm[13], cm[2], cm[6], cm[10], cm[14], cm[3], cm[7], cm[11], cm[15])


def rigid(m):
    # Whether the matrix only turns and moves (orthonormal 3x3, no scale).
    cols = [V(m.A11, m.A21, m.A31), V(m.A12, m.A22, m.A32), V(m.A13, m.A23, m.A33)]
    ok = all(abs(c.Length - 1) < 1e-6 for c in cols)
    return ok and abs(cols[0].dot(cols[1])) < 1e-6 and abs(cols[0].dot(cols[2])) < 1e-6 and abs(cols[1].dot(cols[2])) < 1e-6


def moved(shape, m):
    # A rigid move copies the geometry moved (fast, and the STEP writer keeps it); a scale
    # (a rail stretched to its length) rebuilds the geometry.
    if rigid(m):
        s = shape.copy()
        s.transformShape(m, True)
        return s
    return shape.transformGeometry(m)


# ---- primitives (engine/assembly-geom.js specs; semantics of tools/lib/voxel-prims.js) -------

def polar(r, phi, y):
    return V(r * math.sin(phi * D2R), y, r * math.cos(phi * D2R))


def sector(r0, r1, y0, y1, start, length):
    if length >= 360 - 1e-9:
        s = Part.makeCylinder(r1, y1 - y0, V(0, y0, 0), V(0, 1, 0))
        return s.cut(Part.makeCylinder(r0, y1 - y0, V(0, y0, 0), V(0, 1, 0))) if r0 > 1e-9 else s
    if r0 > 1e-9:
        pts = [polar(r0, start, y0), polar(r1, start, y0), polar(r1, start, y1), polar(r0, start, y1)]
    else:
        pts = [V(0, y0, 0), polar(r1, start, y0), polar(r1, start, y1), V(0, y1, 0)]
    face = Part.Face(Part.makePolygon(pts + [pts[0]]))
    return face.revolve(V(0, 0, 0), V(0, 1, 0), length)


def half_space_below(n, d):
    # The solid n . p <= d, as a big box turned onto the plane.
    nv = V(*n)
    ln = nv.Length
    nv = nv * (1.0 / ln)
    d = d / ln
    box = Part.makeBox(2 * BIG, 2 * BIG, 2 * BIG, V(-BIG, -BIG, -2 * BIG))
    rot = FreeCAD.Rotation(V(0, 0, 1), nv)
    box.Placement = FreeCAD.Placement(nv * d, rot)
    return box


def ring(g):
    start, length = (g.get('phi') or [0, 360])
    r0, r1, y0, y1 = g.get('rIn', 0) or 0, g['rOut'], g['y0'], g['y1']
    sl = g.get('slope')
    if sl:
        tan = math.tan(sl['deg'] * D2R)
        at = sl.get('at', r1)
        ux, uz = math.sin(sl['phi'] * D2R), math.cos(sl['phi'] * D2R)
        drop_max = (abs(at) + r1) * abs(tan)
        if sl.get('whole'):
            s = sector(r0, r1, y0 - drop_max - 1, y1 + 1, start, length)
            # between the planes y = y0 - drop and y = y1 - drop, drop = (at - (x ux + z uz)) tan
            top = half_space_below([-tan * ux, 1, -tan * uz], y1 - at * tan)
            bot = half_space_below([tan * ux, -1, tan * uz], -(y0 - at * tan))
            s = s.common(top).common(bot)
        else:
            s = sector(r0, r1, y0, y1 + drop_max + 1, start, length)
            s = s.common(half_space_below([-tan * ux, 1, -tan * uz], y1 - at * tan))
    else:
        s = sector(r0, r1, y0, y1, start, length)
    for c in g.get('cuts') or []:
        if 'half' in c and c['half'] is not None:
            n = V(math.sin(c['phi'] * D2R), 0, math.cos(c['phi'] * D2R))
            box = Part.makeBox(r1 + 2, 2 * c['half'], c['y1'] - c['y0'], V(0, c['y0'], -c['half']))
            box.rotate(V(0, 0, 0), V(0, 1, 0), c['phi'] - 90)
            s = s.cut(box)
        else:
            a, b = c['gap']
            s = s.cut(sector(max(0.0, r0 - 1), r1 + 1, c['y0'], c['y1'], a, b - a))
    return s


def plate(p):
    axis = p.get('axis', 'y')
    at, t = p['at'], p['t']

    def to3(u, v):
        if axis == 'z':
            return V(u, v, at)
        if axis == 'x':
            return V(at, v, u)
        return V(u, at, v)

    def wire(poly):
        pts = [to3(u, v) for u, v in poly]
        return Part.makePolygon(pts + [pts[0]])

    face = Part.Face(wire(p['outline']))
    for h in p.get('holes') or []:
        face = face.cut(Part.Face(wire(h)))
    d = {'x': V(t, 0, 0), 'y': V(0, t, 0), 'z': V(0, 0, t)}[axis]
    return face.extrude(d)


def catmull_rom(P, samples):
    n = len(P)
    out = []

    def get(i):
        if i < 0:
            return [2 * P[0][k] - P[1][k] for k in range(3)]
        if i >= n:
            return [2 * P[n - 1][k] - P[n - 2][k] for k in range(3)]
        return P[i]
    for s in range(n - 1):
        p0, p1, p2, p3 = get(s - 1), P[s], P[s + 1], get(s + 2)
        dt = lambda a, b: max(math.sqrt(math.dist(a, b)), 1e-4)
        dt0, dt1, dt2 = dt(p0, p1), dt(p1, p2), dt(p2, p3)
        for q in range(samples):
            t = q / samples
            pt = []
            for k in range(3):
                t1 = ((p1[k] - p0[k]) / dt0 - (p2[k] - p0[k]) / (dt0 + dt1) + (p2[k] - p1[k]) / dt1) * dt1
                t2 = ((p2[k] - p1[k]) / dt1 - (p3[k] - p1[k]) / (dt1 + dt2) + (p3[k] - p2[k]) / dt2) * dt1
                c2 = -3 * p1[k] + 3 * p2[k] - 2 * t1 - t2
                c3 = 2 * p1[k] - 2 * p2[k] + t1 + t2
                pt.append(p1[k] + t1 * t + c2 * t * t + c3 * t * t * t)
            out.append(pt)
    out.append(P[-1])
    return out


def tube(s):
    # A round section along the points (a centripetal Catmull-Rom curve when curve is set). A
    # swept pipe is kept when it stays inside the path's box grown by the radius (a thick hose
    # on a tight bend folds into itself and comes out wrong); otherwise the tube is cylinders
    # along the sampled path joined by balls, fused.
    pts = catmull_rom(s['points'], 8) if s.get('curve') and len(s['points']) > 2 else s['points']
    pts = [V(*p) for p in pts]
    clean = [pts[0]]
    for p in pts[1:]:
        if (p - clean[-1]).Length > 0.05:
            clean.append(p)
    r = s['r']
    if len(clean) < 2:
        return None
    lo = [min(p[k] for p in clean) - r - 1 for k in range(3)]
    hi = [max(p[k] for p in clean) + r + 1 for k in range(3)]
    length = sum((b - a).Length for a, b in zip(clean, clean[1:]))
    try:
        if s.get('curve') and len(clean) > 2:
            c = Part.BSplineCurve()
            c.interpolate(clean)
            path = Part.Wire([c.toShape()])
        else:
            path = Part.makePolygon(clean)
        circ = Part.Wire([Part.makeCircle(r, clean[0], clean[1] - clean[0])])
        sweep = path.makePipeShell([circ], True, False, 2)
        b = sweep.BoundBox
        inside = b.XMin >= lo[0] and b.YMin >= lo[1] and b.ZMin >= lo[2] and b.XMax <= hi[0] and b.YMax <= hi[1] and b.ZMax <= hi[2]
        if sweep.isValid() and inside and abs(sweep.Volume - math.pi * r * r * length) < 0.15 * math.pi * r * r * length:
            return sweep
    except Exception:
        pass
    parts = [Part.makeCylinder(r, (b - a).Length, a, b - a) for a, b in zip(clean, clean[1:])]
    parts += [Part.makeSphere(r, p) for p in clean[1:-1]]
    out = parts[0].fuse(parts[1:]) if len(parts) > 1 else parts[0]
    return out.removeSplitter()


def mesh_prim(s):
    pts = [V(*p) for p in s['points']]
    faces = []
    for f in s['faces']:
        poly = [pts[i] for i in f]
        try:
            faces.append(Part.Face(Part.makePolygon(poly + [poly[0]])))
        except Exception:
            pass
    sh = Part.Shell(faces) if faces else None
    if sh is None:
        return None
    sh.sewShape()
    try:
        so = Part.Solid(sh)
        if so.isValid() and abs(so.Volume) > 1e-6:
            return so if so.Volume > 0 else so.reversed()
    except Exception:
        pass
    return sh


def loft(s):
    n = s.get('n')
    secs = sorted(s['sections'], key=lambda q: q['z'])
    lens = [len(q[k]) for q in secs for k in ('rIn', 'rOut') if isinstance(q[k], list)]
    span = s.get('span')
    if not n:
        n = max(lens) if lens else (max(4, int(math.ceil((span[1] - span[0]) / 3)) + 1) if span else 120)
    angles = [span[0] + i * (span[1] - span[0]) / (n - 1) for i in range(n)] if span else [i * 360.0 / n for i in range(n)]
    lst = lambda v: v if isinstance(v, list) else [v] * n

    def ring_pts(q, key):
        c = q.get('c') or [0, 0]
        rr = lst(q[key])
        return [V(c[0] + rr[i] * math.sin(a * D2R), c[1] + rr[i] * math.cos(a * D2R), q['z']) for i, a in enumerate(angles)]

    def closed(pts):
        c = Part.BSplineCurve()
        c.interpolate(pts, PeriodicFlag=True)
        return Part.Wire([c.toShape()])

    if span:
        wires = []
        for q in secs:
            out = ring_pts(q, 'rOut')
            inn = ring_pts(q, 'rIn')
            poly = out + inn[::-1]
            wires.append(Part.makePolygon(poly + [poly[0]]))
        solid = Part.makeLoft(wires, True, True)
    else:
        outer = Part.makeLoft([closed(ring_pts(q, 'rOut')) for q in secs], True, True)
        has_in = any(max(lst(q['rIn'])) > 1e-6 for q in secs)
        solid = outer.cut(Part.makeLoft([closed(ring_pts(q, 'rIn')) for q in secs], True, True)) if has_in else outer
    for h in s.get('holes') or []:
        zm = (h['z0'] + h['z1']) / 2
        q = min(secs, key=lambda x: abs(x['z'] - zm))
        c = q.get('c') or [0, 0]
        rmax = max(lst(q['rOut'])) + 20
        steps = max(2, int(math.ceil((h['a1'] - h['a0']) / 5)))
        pts = [V(c[0], c[1], h['z0'])] + [V(c[0] + rmax * math.sin((h['a0'] + (h['a1'] - h['a0']) * i / steps) * D2R), c[1] + rmax * math.cos((h['a0'] + (h['a1'] - h['a0']) * i / steps) * D2R), h['z0']) for i in range(steps + 1)]
        wedge = Part.Face(Part.makePolygon(pts + [pts[0]])).extrude(V(0, 0, h['z1'] - h['z0']))
        solid = solid.cut(wedge)
    return solid


def clip(shape, clips):
    for c in clips or []:
        if 'plane' in c:
            nx, ny, nz, d = c['plane']
            shape = shape.common(half_space_below([nx, ny, nz], d))
        elif 'cylY' in c:
            cx, cz, r = c['cylY']
            shape = shape.cut(Part.makeCylinder(r, 2 * BIG, V(cx, -BIG, cz), V(0, 1, 0)))
        elif 'cylZ' in c:
            cx, cy, r = c['cylZ']
            shape = shape.cut(Part.makeCylinder(r, 2 * BIG, V(cx, cy, -BIG), V(0, 0, 1)))
    return shape


def prim(spec):
    s = None
    if 'box' in spec:
        x0, x1, y0, y1, z0, z1 = spec['box']
        if x1 - x0 > 1e-6 and y1 - y0 > 1e-6 and z1 - z0 > 1e-6:
            s = Part.makeBox(x1 - x0, y1 - y0, z1 - z0, V(x0, y0, z0))
    elif 'cyl' in spec:
        a, b = V(*spec['cyl']['a']), V(*spec['cyl']['b'])
        s = Part.makeCylinder(spec['cyl']['r'], (b - a).Length, a, b - a)
    elif 'pipe' in spec:
        p = spec['pipe']
        a, b = V(*p['a']), V(*p['b'])
        s = Part.makeCylinder(p['rOut'], (b - a).Length, a, b - a)
        if p.get('rIn', 0) > 0:
            s = s.cut(Part.makeCylinder(p['rIn'], (b - a).Length, a, b - a))
    elif 'ring' in spec:
        s = ring(spec['ring'])
    elif 'plate' in spec:
        s = plate(spec['plate'])
    elif 'tube' in spec:
        s = tube(spec['tube'])
    elif 'mesh' in spec:
        s = mesh_prim(spec['mesh'])
    elif 'loft' in spec:
        s = loft(spec['loft'])
    if s is None:
        return None
    if spec.get('rotY'):
        s.rotate(V(0, 0, 0), V(0, 1, 0), spec['rotY'])
    if spec.get('move'):
        s.translate(V(*spec['move']))
    return clip(s, spec.get('clip'))


# ---- sources ---------------------------------------------------------------------------------

_steps = {}


def read_step(path):
    if path not in _steps:
        _steps[path] = Part.read(path)
    return _steps[path]


def bodies(shape):
    # Solids, and the shells that belong to none (a model drawn as surfaces).
    out = list(shape.Solids)
    inside = set()
    for s in shape.Solids:
        for sh in s.Shells:
            inside.add(sh.hashCode())
    out += [sh for sh in shape.Shells if sh.hashCode() not in inside]
    return out


def split_matrix(t):
    # tools/step-split.js mapper: out_j = s_j * v[i_j] + offset_j, then turned about Y.
    m = FreeCAD.Matrix()
    if not t:
        return m
    axes, off = t.get('axes', ['x', 'y', 'z']), t.get('offset', [0, 0, 0])
    rows = []
    for a in axes:
        r = [0.0, 0.0, 0.0]
        r['xyz'.index(a[-1])] = -1.0 if a.startswith('-') else 1.0
        rows.append(r)
    m = FreeCAD.Matrix(rows[0][0], rows[0][1], rows[0][2], off[0], rows[1][0], rows[1][1], rows[1][2], off[1], rows[2][0], rows[2][1], rows[2][2], off[2], 0, 0, 0, 1)
    a = (t.get('turnY') or 0) * D2R
    if a:
        c, s = math.cos(a), math.sin(a)
        m = FreeCAD.Matrix(c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1).multiply(m)
    return m


_assign = {}


def tight_box(shape):
    try:
        return shape.optimalBoundingBox(True, False)
    except Exception:
        return shape.BoundBox


def split_bodies(p):
    # The source's bodies, moved into the model frame and given to the part whose model box
    # holds them (tight boxes; the smallest such box among the parts that share the source and
    # transform). Solids first; a body drawn as surfaces only goes to a part that got no solid
    # (the file's gearbox and motor), else to the smallest box that holds it.
    sp = p['split']
    if sp['all']:
        return [moved(b, split_matrix(sp['transform'])) for b in bodies(read_step(p['file']))]
    key = sp['key']
    if key not in _assign:
        m = split_matrix(sp['transform'])
        boxes = [(q['id'], q['box']) for q in sp['siblings']]
        got = {}

        def holders(x, tol=1.0):
            out = []
            for qid, box in boxes:
                lo, hi = box['min'], box['max']
                if all(lo[k] - tol <= v for k, v in enumerate((x.XMin, x.YMin, x.ZMin))) and all(v <= hi[k] + tol for k, v in enumerate((x.XMax, x.YMax, x.ZMax))):
                    out.append(((hi[0] - lo[0]) * (hi[1] - lo[1]) * (hi[2] - lo[2]), qid))
            return sorted(out)
        src = read_step(p['file'])
        shells = []
        for b in bodies(src):
            bb = moved(b, m)
            if b.ShapeType != 'Solid':
                shells.append(bb)
                continue
            h = holders(tight_box(bb))
            if h:
                got.setdefault(h[0][1], []).append(bb)
        for bb in shells:
            h = holders(tight_box(bb))
            if not h:
                continue
            empty = [q for q in h if q[1] not in got or all(x.ShapeType != 'Solid' for x in got[q[1]])]
            got.setdefault((empty or h)[0][1], []).append(bb)
        _assign[key] = got
    return _assign[key].get(sp['part'], [])


def glb_mesh(path):
    # Triangles of a GLB (every mesh primitive under the default scene's node transforms).
    data = open(path, 'rb').read()
    jl = struct.unpack('<I', data[12:16])[0]
    js = json.loads(data[20:20 + jl])
    off = 20 + jl
    bl = struct.unpack('<I', data[off:off + 4])[0]
    binc = data[off + 8:off + 8 + bl]

    def acc(i):
        a = js['accessors'][i]
        bv = js['bufferViews'][a['bufferView']]
        start = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        n = a['count']
        comp = {'SCALAR': 1, 'VEC3': 3}[a['type']]
        fmt = {5126: 'f', 5125: 'I', 5123: 'H', 5121: 'B'}[a['componentType']]
        size = struct.calcsize(fmt)
        stride = bv.get('byteStride', size * comp)
        out = []
        for k in range(n):
            vals = struct.unpack_from('<' + fmt * comp, binc, start + k * stride)
            out.append(vals if comp > 1 else vals[0])
        return out

    def local(node):
        if 'matrix' in node:
            return matrix(node['matrix'])
        m = FreeCAD.Matrix()
        if 'scale' in node:
            sx, sy, sz = node['scale']
            m.scale(sx, sy, sz)
        if 'rotation' in node:
            x, y, z, w = node['rotation']
            r = FreeCAD.Rotation(x, y, z, w).toMatrix()
            m = r.multiply(m)
        if 'translation' in node:
            t = node['translation']
            m.move(V(*t))
        return m

    tris = []

    def walk(i, parent):
        node = js['nodes'][i]
        m = parent.multiply(local(node))
        if 'mesh' in node:
            for prim in js['meshes'][node['mesh']]['primitives']:
                pos = acc(prim['attributes']['POSITION'])
                idx = acc(prim['indices']) if 'indices' in prim else list(range(len(pos)))
                for k in range(0, len(idx) - 2, 3):
                    tris.append([m.multVec(V(*pos[idx[k + j]])) for j in range(3)])
        for c in node.get('children', []):
            walk(c, m)
    scene = js['scenes'][js.get('scene', 0)]
    for i in scene['nodes']:
        walk(i, FreeCAD.Matrix())
    return tris


def faceted(path, place, max_tris=30000):
    # The model's triangles, thinned to about max_tris (a reference body, not a part to make),
    # sewn into shells; every closed shell becomes a solid.
    tris = glb_mesh(path)
    me = Mesh.Mesh([[tuple(p) for p in t] for t in tris])
    me.transform(place)
    if me.CountFacets > max_tris:
        me.decimate(0.5, 1 - max_tris / float(me.CountFacets))
    me.harmonizeNormals()
    if me.Volume < 0:
        me.flipNormals()
    sh = Part.Shape()
    sh.makeShapeFromMesh(me.Topology, 0.05, True)
    out = []
    for shell in sh.Shells:
        if shell.isClosed():
            try:
                so = Part.Solid(shell)
                if so.Volume < 0:
                    so.reverse()
                b = so.BoundBox
                far = V(b.XMax + 1000, b.YMax + 1000, b.ZMax + 1000)
                # a solid that holds a far point is inside out (a shell the mesh could not
                # orient): it stays a surface body
                if so.isValid() and so.Volume > 0 and not so.isInside(far, 1e-3, True):
                    out.append(so)
                    continue
            except Exception:
                pass
        out.append(shell)
    if not out:
        out = list(sh.Faces)
    return (Part.makeCompound(out) if len(out) > 1 else out[0]), me.CountFacets


def cut_tool(c):
    if 'cyl' in c:
        b, axis = c['cyl']['box'], c['cyl'].get('axis') or 'y'
        lo, hi = b['min'], b['max']
        k = 'xyz'.index(axis)
        dims = [hi[i] - lo[i] for i in range(3)]
        r = min(dims[i] for i in range(3) if i != k) / 2
        centre = [(hi[i] + lo[i]) / 2 for i in range(3)]
        base = list(centre)
        base[k] = lo[k] - 2
        d = [0, 0, 0]
        d[k] = 1
        return Part.makeCylinder(r, dims[k] + 4, V(*base), V(*d))
    b = c['box']
    lo, hi = b['min'], b['max']
    return Part.makeBox(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], V(*lo))


def build(p, place):
    k = p['kind']
    if k in ('step', 'brep'):
        if p.get('split'):
            got = split_bodies(p)
            return (Part.makeCompound(got) if got else None), 'exact'
        shape = read_step(p['file'])
        bs = bodies(shape)
        return (Part.makeCompound(bs) if len(bs) != 1 else bs[0]), 'exact'
    if k == 'glb':
        s, n = faceted(p['file'], place)
        return s, 'faceted %d triangles (placed)' % n
    if k == 'prims':
        got = [x for x in (prim(q) for q in p['prims']) if x is not None]
        return (Part.makeCompound(got) if len(got) > 1 else (got[0] if got else None)), 'exact'
    if k == 'box':
        b = p['box']
        lo, hi = b['min'], b['max']
        if min(hi[i] - lo[i] for i in range(3)) <= 1e-6:
            return None, 'empty'
        return Part.makeBox(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], V(*lo)), 'placeholder box'
    if k == 'cyl':
        b, axis = p['box'], p.get('axis') or 'y'
        lo, hi = b['min'], b['max']
        kk = 'xyz'.index(axis)
        dims = [hi[i] - lo[i] for i in range(3)]
        r = min(dims[i] for i in range(3) if i != kk) / 2
        base = [(hi[i] + lo[i]) / 2 for i in range(3)]
        base[kk] = lo[kk]
        d = [0, 0, 0]
        d[kk] = 1
        s = Part.makeCylinder(r, dims[kk], V(*base), V(*d))
        if p.get('cuts'):
            s = s.cut([cut_tool(c) for c in p['cuts']])
        return s, 'placeholder cylinder'
    if k == 'shell':
        panels = [Part.makeBox(b[1] - b[0], b[3] - b[2], b[5] - b[4], V(b[0], b[2], b[4])) for b in p['panels']]
        s = panels[0].fuse(panels[1:]).removeSplitter()
        if p.get('cuts'):
            s = s.cut([cut_tool(c) for c in p['cuts']])
        return s, 'drawn'
    raise ValueError('kind ' + k)


def main():
    src = json.load(open(os.environ['DESIGN_SRC']))
    out = os.environ['DESIGN_OUT']
    only = set(filter(None, os.environ.get('DESIGN_ONLY', '').split(',')))
    # DESIGN_RESUME=1 takes the parts an earlier run wrote (a crash in OCC ends the process).
    resume = os.environ.get('DESIGN_RESUME') == '1'
    M_out = matrix(src['out'])
    doc = FreeCAD.newDocument('design')
    objs, summary = [], []
    os.makedirs(out, exist_ok=True)
    # The part being built is noted in <out>/.building: a resumed run skips a part that crashed.
    marker = os.path.join(out, '.building')
    crashed = set(open(os.path.join(out, '.crashed')).read().split()) if resume and os.path.exists(os.path.join(out, '.crashed')) else set()
    if resume and os.path.exists(marker):
        crashed.add(open(marker).read().strip())
        open(os.path.join(out, '.crashed'), 'w').write('\n'.join(sorted(crashed)))
    for p in src['parts']:
        if only and p['id'] not in only:
            continue
        target = os.path.join(out, p['group'], p['id'] + '.step')
        if p['id'] in crashed:
            summary.append({'id': p['id'], 'kind': p['kind'], 'error': 'crashed OpenCASCADE, left out'})
            continue
        if resume and os.path.exists(target):
            s = Part.read(target)
            how = 'from an earlier run'
        else:
            open(marker, 'w').write(p['id'])
            try:
                place = M_out.multiply(matrix(p['matrix']))
                s, how = build(p, place)
                if p['kind'] == 'box' and p.get('cuts'):
                    s = s.cut([cut_tool(c) for c in p['cuts']])
                if s is None:
                    summary.append({'id': p['id'], 'kind': p['kind'], 'error': 'no geometry'})
                    continue
                if p['kind'] != 'glb':
                    s = moved(s, place)
            except BaseException as e:
                summary.append({'id': p['id'], 'kind': p['kind'], 'error': str(e)[:200]})
                print('FAILED', p['id'], e, file=sys.stderr)
                continue
        folder = os.path.join(out, p['group'])
        os.makedirs(folder, exist_ok=True)
        o = doc.addObject('Part::Feature', p['id'].replace('.', '_'))
        o.Label = p['id']
        o.Shape = s
        if how != 'from an earlier run':
            Import.export([o], target)
            if os.path.exists(marker):
                os.remove(marker)
        objs.append(o)
        bb = s.BoundBox
        vol = sum(x.Volume for x in s.Solids)
        row = {'id': p['id'], 'group': p['group'], 'kind': p['kind'], 'geometry': how, 'source': os.path.basename(p.get('file', '')) or None,
               'valid': s.isValid(), 'solids': len(s.Solids), 'shells_open': len([x for x in s.Shells if not x.isClosed()]),
               'volume': round(vol, 1), 'bbox': [round(v, 1) for v in (bb.XMin, bb.YMin, bb.ZMin, bb.XMax, bb.YMax, bb.ZMax)]}
        summary.append(row)
        print(json.dumps(row), file=sys.stderr)
    if objs and not only:
        Import.export(objs, os.path.join(out, 'design.step'))
    json.dump({'project': src['project'], 'parts': summary}, open(os.path.join(out, 'summary.json' if not only else 'summary-only.json'), 'w'), indent=1)


main()
