# The lh-mvp cable chain (projects/lh-mvp/cable-chain.js) as exact solids for printing, FreeCAD
# snap, headless:
#   env CHAIN_JSON=<file from tools/chain-brep.js> CHAIN_OUT=<folder> /snap/bin/freecad.cmd tools/chain-brep.py
# One link in its own frame (x along the chain from the rear pivot to the front pivot, y across,
# negative towards the hub, z up, the pivots on the z axis through (0, 0) and (pitch, 0)), the
# two end pieces, the whole chain placed as it lies at home (printed in place standing on its
# plates, one piece), the overlap of two neighbouring links across the joint's travel, and the
# volumes. Writes link.step, link.stl, chain-print.step, chain-print.stl and summary.json.
import json, math, os
import FreeCAD, Part, Mesh, MeshPart

V = FreeCAD.Vector
J = json.load(open(os.environ['CHAIN_JSON']))
OUT = os.environ['CHAIN_OUT']
L = J['link']
P = L['pitch']
NIN, NOUT = J['nIn'], J['nOut']
H = J['h']
PLATE, GAP = L['plate'], L['gap']
DISC, CUT = J['discR'], J['cutR']
EAR_R, PIN_R, HOLE_R = L['earR'], L['pinR'], L['pinR'] + L['holeClear']
EZ0, EZ1 = J['ear']['z0'], J['ear']['z1']
HALF = L['cavity'] / 2
CH0 = HALF + L['lip']
CH1 = CH0 + L['channel']
CHN = J['channelN']
EYE_W, EYE_L = L['eye']['w'], L['eye']['l']
SZ0 = H / 2 - J['strip']['h'] / 2 - 0.3
SZ1 = H / 2 + J['strip']['h'] / 2 + 0.3
TAN_HI = math.tan(math.radians(J['stopDeg']))
TAN_LO = math.tan(math.radians(L['reverseDeg']))
BIG = 200.0


def box(x0, x1, y0, y1, z0, z1):
    return Part.makeBox(x1 - x0, y1 - y0, z1 - z0, V(x0, y0, z0))


def cyl(r, x, y, z0, z1):
    return Part.makeCylinder(r, z1 - z0, V(x, y, z0))


def prism(pts, z0, z1):
    w = Part.makePolygon([V(p[0], p[1], z0) for p in pts] + [V(pts[0][0], pts[0][1], z0)])
    return Part.Face(w).extrude(V(0, 0, z1 - z0))


def plates(rear=True, front=True, x0=0.0, x1=None):
    x1 = P if x1 is None else x1
    out = None
    for z0, z1 in ((0, PLATE), (H - PLATE, H)):
        s = box(x0, x1, NIN, NOUT, z0, z1)
        if front:
            s = s.fuse(cyl(DISC, P, 0, z0, z1).common(box(P - DISC, P + DISC, NIN, NOUT, z0, z1)))
            s = s.cut(cyl(HOLE_R, P, 0, z0 - 1, z1 + 1))
        if rear:
            s = s.cut(cyl(CUT, 0, 0, z0 - 1, z1 + 1))
        out = s if out is None else out.fuse(s)
    return out


def walls(rear=True, x0=None, x1=None):
    x1 = P if x1 is None else x1
    if rear:
        inner = prism([(HALF * TAN_HI, -HALF), (x1, -HALF), (x1, NIN), (-NIN * TAN_HI, NIN)], PLATE, H - PLATE)
        outer = prism([(HALF * TAN_LO, HALF), (NOUT * TAN_LO, NOUT), (x1, NOUT), (x1, HALF)], PLATE, H - PLATE)
    else:
        inner = box(x0, x1, NIN, -HALF, PLATE, H - PLATE)
        outer = box(x0, x1, HALF, NOUT, PLATE, H - PLATE)
    w = inner.fuse(outer)
    # the strip channel in the outer wall, an eye in the middle of the link
    w = w.cut(box(-BIG, BIG, CH0, CH1, SZ0, SZ1))
    xm = (CUT + P) / 2 if rear else (x0 + x1) / 2
    w = w.fuse(box(xm - EYE_L / 2, xm + EYE_L / 2, CH0, CHN - EYE_W / 2, SZ0, SZ1))
    w = w.fuse(box(xm - EYE_L / 2, xm + EYE_L / 2, CHN + EYE_W / 2, CH1, SZ0, SZ1))
    if rear:
        # inside the previous link's fork: one gap from its plates, the foot chamfered at 45 deg
        zone = cyl(CUT, 0, 0, -1, H + 1)
        nose = w.common(zone).common(box(-BIG, BIG, -BIG, BIG, PLATE + GAP, H - PLATE - GAP))
        nose = nose.cut(Part.makeCone(CUT + PLATE + GAP, 0, CUT + PLATE + GAP, V(0, 0, 0)))
        w = w.cut(zone).fuse(nose)
    return w


def ears():
    out = None
    for z0, z1, pz0, pz1, rz0, rz1 in ((EZ0, EZ1, 0, EZ0, 0, EZ1), (H - EZ1, H - EZ0, H - EZ0, H, H - EZ1, H)):
        e = cyl(EAR_R, 0, 0, z0, z1)
        e = e.fuse(box(0, CUT + 2, -EAR_R, EAR_R, z0, z1))
        e = e.fuse(box(CUT, CUT + 2, -EAR_R, EAR_R, rz0, rz1))
        e = e.fuse(cyl(PIN_R, 0, 0, pz0, pz1))
        out = e if out is None else out.fuse(e)
    return out


def link():
    return plates().fuse(walls()).fuse(ears()).removeSplitter()


def tab(x0, x1, side):
    # a mounting tab towards the hub (side -1) or the wall (+1), two M3 clearance holes across
    y0, y1 = (NIN - 4, NIN) if side < 0 else (NOUT, NOUT + 4)
    t = box(x0, x1, y0, y1, 4, H - 4)
    for zc in (H / 2 - 5, H / 2 + 5):
        t = t.cut(Part.makeCylinder(1.7, 20, V((x0 + x1) / 2, (y0 + y1) / 2 - 10, zc), V(0, 1, 0)))
    return t


def hub_end():
    # the hub end: the front of a link (its fork takes the first link's ears) on a short body
    # with the tab
    b = plates(rear=False, x0=2).fuse(walls(rear=False, x0=2)).fuse(tab(2, 12, -1))
    return b.removeSplitter()


def wall_end():
    # the wall end: the rear of a link (its ears in the last link's fork) on a short body with
    # the tab; the strip is clamped here (an M3 set screw through the outer wall)
    b = plates(front=False, x1=P + 10).fuse(walls(x1=P + 10)).fuse(ears()).fuse(tab(P - 2, P + 10, +1))
    b = b.cut(Part.makeCylinder(1.25, 10, V(P + 4, CHN, H / 2), V(0, 1, 0)))
    return b.removeSplitter()


def placed(shape, at, ang):
    s = shape.copy()
    s.rotate(V(0, 0, 0), V(0, 0, 1), math.degrees(ang))
    s.translate(V(at[0], at[1], 0))
    return s


def turned(shape, deg):
    s = shape.copy()
    s.rotate(V(P, 0, 0), V(0, 0, 1), deg)
    return s


os.makedirs(OUT, exist_ok=True)
lk = link()
summary = {'linkVolumeMm3': round(lk.Volume, 1), 'valid': lk.isValid(), 'joints': []}

# two links across the joint: the next link's rear pivot on this link's front pivot, bent by deg
# (positive towards the hub, -y: a turn clockwise seen from above); free inside the stops, the
# walls meeting just past them
nxt = lk.copy()
nxt.translate(V(P, 0, 0))
for deg in (-L['reverseDeg'] - 0.5, -L['reverseDeg'] + 0.3, -3, 0, 6, 12.3, J['stopDeg'] - 0.3, J['stopDeg'] + 0.5):
    ov = lk.common(turned(nxt, -deg)).Volume
    summary['joints'].append({'deg': round(deg, 2), 'overlapMm3': round(ov, 3)})

he = hub_end()
we = wall_end()
pv = J['pivots']
# the hub end's fork round pivot 0, its body behind it along the chain
parts = []
a0 = math.atan2(pv[1][1] - pv[0][1], pv[1][0] - pv[0][0])
hub = he.copy()
hub.translate(V(-P, 0, 0))
parts.append(placed(hub, pv[0], a0))
for k in range(len(pv) - 1):
    a = math.atan2(pv[k + 1][1] - pv[k][1], pv[k + 1][0] - pv[k][0])
    parts.append(placed(lk, pv[k], a))
an = math.atan2(pv[-1][1] - pv[-2][1], pv[-1][0] - pv[-2][0])
parts.append(placed(we, pv[-1], an))

# printed in place: neighbours must not touch anywhere (the smallest gap is the pins' clearance)
clash = []
gaps = []
for i in range(len(parts) - 1):
    v = parts[i].common(parts[i + 1]).Volume
    if v > 0.01:
        clash.append({'between': [i, i + 1], 'mm3': round(v, 3)})
    gaps.append(parts[i].distToShape(parts[i + 1])[0])
summary['neighbourOverlaps'] = clash
# the turns of the coil: every other pair whose boxes meet
other = []
for i in range(len(parts)):
    for j in range(i + 2, len(parts)):
        if parts[i].BoundBox.intersect(parts[j].BoundBox):
            d = parts[i].distToShape(parts[j])[0]
            if d < 0.5:
                other.append({'between': [i, j], 'gap': round(d, 3)})
summary['otherCloseOrOverlapping'] = other
summary['gapStraight'] = round(lk.distToShape(nxt)[0], 3)
summary['gapPrinted'] = [round(min(gaps), 3), gaps.index(min(gaps))]
summary['parts'] = len(parts)
summary['endVolumesMm3'] = [round(he.Volume, 1), round(we.Volume, 1)]
summary['chainVolumeMm3'] = round(sum(p.Volume for p in parts), 1)
bb = Part.makeCompound(parts).BoundBox
summary['bedMm'] = [round(bb.XLength, 1), round(bb.YLength, 1), round(bb.ZLength, 1)]

lk.exportStep(os.path.join(OUT, 'link.step'))
Part.makeCompound(parts).exportStep(os.path.join(OUT, 'chain-print.step'))
Mesh.Mesh(MeshPart.meshFromShape(Shape=lk, LinearDeflection=0.02, AngularDeflection=0.2).Topology).write(os.path.join(OUT, 'link.stl'))
m = Mesh.Mesh()
for p in parts:
    m.addMesh(MeshPart.meshFromShape(Shape=p, LinearDeflection=0.02, AngularDeflection=0.2))
m.write(os.path.join(OUT, 'chain-print.stl'))
json.dump(summary, open(os.path.join(OUT, 'summary.json'), 'w'), indent=1)
print(json.dumps(summary))
