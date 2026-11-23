"""Grid router: A* on a 0.2 mm grid over L1 (horizontal) and L4 (vertical) for every connection the
scripted copper leaves open.

It works in KiCad millimetres (y down). Obstacles are inflated per net-class pair: 0.2 mm
default clearance, 0.5 mm between 24/12 V power copper and 3.3 V logic (PELV rule), 2 mm between
field-side input nets and logic, and 2 mm around the photoMOS contacts.
"""

import heapq
import math
from array import array

import pcbnew

from . import planes

G = 0.2
GRAVEYARD = []   # removed board items stay referenced: their garbage collection breaks the SWIG type table
X0, Y0, WB, HB = 20.0, 20.0, 270.0, 180.0
NX, NY = int(WB / G) + 1, int(HB / G) + 1
LAYERS = (pcbnew.F_Cu, pcbnew.B_Cu)
POWER = ('PWR_IN', 'BR_5A', 'BR_3A', 'BR_2A', 'BR_1A', 'BR_05A')
WIDE_CLASSES = POWER + ('SUPPLY',)
PLANE_NETS = {'GND': pcbnew.In1_Cu, '+24V': pcbnew.In2_Cu, '+12V': pcbnew.In2_Cu, '3V3_SYS': pcbnew.In2_Cu}
PHOTOMOS = ('KF5_PB_A', 'KF5_PB_B')
TRACK_W = 0.25
MARGIN = 0.1           # grid discretisation and diagonal steps
VIA_CELLS = ((-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 0), (0, 1), (1, -1), (1, 0), (1, 1), (-2, 0), (2, 0), (0, -2),
             (0, 2))
VIA_D, VIA_DRILL = 0.6, 0.3
CLR = 0.2
# preferred directions: L1 horizontal, L4 vertical; moves against them cost more, so each layer keeps
# mostly parallel tracks and a net that meets a wall changes layer instead of being enclosed
ANTI, DIAG, VIA_COST = 2.0, 1.6, 10.0
RESV_LEN, RESV_HALF, RESV_COST = 8.0, 0.4, 4.0


def _move_costs(horizontal):
    out = {}
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            if di or dj:
                if di and dj:
                    out[(di, dj)] = 1.414 * DIAG
                elif (dj == 0) == horizontal:
                    out[(di, dj)] = 1.0
                else:
                    out[(di, dj)] = ANTI
    return out


MOVE_COST = (_move_costs(True), _move_costs(False))
ESC_OUT = (0.45, 0.85, 1.25, 1.65)   # escape points beyond the end of a fine-pitch pad, along its axis
CORE = 0.11                          # cells this close to a pad's own lane axis stay open for its net
SPATIAL = 1.0                        # mm per cell of the item index used for exact clearance checks


def mm(v):
    return pcbnew.ToMM(v)


class Item:
    __slots__ = ('kind', 'geo', 'layers', 'net', 'cls', 'esc', 'tip')

    def __init__(self, kind, geo, layers, net, cls, esc=None):
        self.kind, self.geo, self.layers, self.net, self.cls = kind, geo, layers, net, cls
        self.esc = esc      # escape points along the pad axis, nearest first
        self.tip = None     # end of the pad on the escape side

    def dist(self, x, y):
        if self.kind == 'rect':
            x0, y0, x1, y1 = self.geo
            return math.hypot(max(x0 - x, 0, x - x1), max(y0 - y, 0, y - y1))
        if self.kind == 'circle':
            cx, cy, r = self.geo
            return math.hypot(x - cx, y - cy) - r
        (ax, ay), (bx, by), r = self.geo
        vx, vy = bx - ax, by - ay
        ln2 = vx * vx + vy * vy
        t = 0 if ln2 == 0 else max(0.0, min(1.0, ((x - ax) * vx + (y - ay) * vy) / ln2))
        return math.hypot(x - ax - t * vx, y - ay - t * vy) - r

    def bbox(self):
        if self.kind == 'rect':
            return self.geo
        if self.kind == 'circle':
            cx, cy, r = self.geo
            return (cx - r, cy - r, cx + r, cy + r)
        (ax, ay), (bx, by), r = self.geo
        return (min(ax, bx) - r, min(ay, by) - r, max(ax, bx) + r, max(ay, by) + r)


def _pad_item(p, net, cls):
    bb = p.GetBoundingBox()
    lay = LAYERS if p.GetAttribute() in (pcbnew.PAD_ATTRIB_PTH, pcbnew.PAD_ATTRIB_NPTH) else (pcbnew.F_Cu,)
    if p.GetAttribute() == pcbnew.PAD_ATTRIB_SMD and not p.IsOnLayer(pcbnew.F_Cu):
        lay = (pcbnew.B_Cu,)
    if p.GetShape() == pcbnew.PAD_SHAPE_CIRCLE:
        c = p.GetPosition()
        return Item('circle', (mm(c.x), mm(c.y), mm(p.GetSize().x) / 2), lay, net, cls)
    return Item('rect', (mm(bb.GetLeft()), mm(bb.GetTop()), mm(bb.GetRight()), mm(bb.GetBottom())), lay, net, cls)


class Router:
    def __init__(self, board):
        self.b = board
        self.net_id = {}
        self.cls = {}
        for name, ni in board.GetNetsByName().items():
            name = str(name)
            if not name:
                continue
            self.net_id[name] = len(self.net_id) + 1
            self.cls[name] = ni.GetNetClassName()
        self.items = []
        self.version = 0
        self.own = {L: array('i', [0]) * (NX * NY) for L in LAYERS}
        self.halo = {k: {L: bytearray(NX * NY) for L in LAYERS} for k in ('pwr', 'logic', 'field', 'logic2', 'pmos')}
        self.block = {L: bytearray(NX * NY) for L in LAYERS}
        self.hard = {L: bytearray(NX * NY) for L in LAYERS}
        self.holes = bytearray(NX * NY)
        self.occ = {L: bytearray(NX * NY) for L in LAYERS}   # 1 where any copper (inflated) is   # 1 where a new via drill would come closer than 0.25 mm to a hole
        self.soft_items = []      # (item, board object) of unlocked tracks and vias
        self.by_net = {}
        self.base = None
        self.resv = None          # corridors of short open connections (other nets pay RESV_COST to cross)
        self.resv_own = {}
        self.spatial = {}
        self.npth = []
        self.keepouts = []          # (layers, outline points, no tracks, no vias, bbox)
        self.lane = {L: bytearray(NX * NY) for L in LAYERS}   # escape lanes of unconnected fine-pitch pads
        self.cores = {}                                        # net -> [(a, b)] lane axes kept open for the net
        self._collect()
        self._lanes()
        self._init_base()

    # obstacle maps ------------------------------------------------------------------
    def _collect(self):
        b = self.b
        for fp in b.GetFootprints():
            for p in fp.Pads():
                if p.GetAttribute() in (pcbnew.PAD_ATTRIB_PTH, pcbnew.PAD_ATTRIB_NPTH):
                    c = p.GetPosition()
                    self._hole(mm(c.x), mm(c.y), mm(p.GetDrillSize().x) / 2)
                net = p.GetNetname()
                if p.GetAttribute() == pcbnew.PAD_ATTRIB_NPTH:
                    c = p.GetPosition()
                    hole = Item('circle', (mm(c.x), mm(c.y), mm(p.GetDrillSize().x) / 2 + 0.1), LAYERS, '', '')
                    self._mark(hole, hard=True)
                    self.npth.append(hole)
                    continue
                it = _pad_item(p, net, self.cls.get(net, ''))
                lc = p.GetLocalClearance()
                if lc and mm(lc) > CLR:
                    grow = mm(lc) - CLR      # e.g. fiducials: their own clearance is larger than the default
                    if it.kind == 'circle':
                        it.geo = (it.geo[0], it.geo[1], it.geo[2] + grow)
                    else:
                        it.geo = (it.geo[0] - grow, it.geo[1] - grow, it.geo[2] + grow, it.geo[3] + grow)
                if it.kind == 'rect' and p.GetAttribute() == pcbnew.PAD_ATTRIB_SMD:
                    w, h = it.geo[2] - it.geo[0], it.geo[3] - it.geo[1]
                    if min(w, h) < 0.55 and max(w, h) > 1.4 * min(w, h):
                        cx, cy = (it.geo[0] + it.geo[2]) / 2, (it.geo[1] + it.geo[3]) / 2
                        fx, fy = mm(fp.GetPosition().x), mm(fp.GetPosition().y)
                        if w > h:
                            sg = math.copysign(1.0, cx - fx)
                            it.tip = (cx + sg * w / 2, cy)
                            it.esc = [(cx + sg * (w / 2 + d), cy) for d in ESC_OUT]
                        else:
                            sg = math.copysign(1.0, cy - fy)
                            it.tip = (cx, cy + sg * h / 2)
                            it.esc = [(cx, cy + sg * (h / 2 + d)) for d in ESC_OUT]
                self._add(it)
        for t in b.GetTracks():
            net = t.GetNetname()
            if t.GetClass() == 'PCB_VIA':
                c = t.GetPosition()
                self._hole(mm(c.x), mm(c.y), mm(t.GetDrillValue()) / 2)
                it = Item('circle', (mm(c.x), mm(c.y), mm(t.GetWidth(pcbnew.F_Cu)) / 2), LAYERS, net,
                          self.cls.get(net, ''))
            elif t.GetLayer() in LAYERS:
                it = Item('seg', ((mm(t.GetStart().x), mm(t.GetStart().y)), (mm(t.GetEnd().x), mm(t.GetEnd().y)),
                                  mm(t.GetWidth()) / 2), (t.GetLayer(),), net, self.cls.get(net, ''))
            else:
                continue
            self._add(it, hard=t.IsLocked())
            if not t.IsLocked():
                self.soft_items.append((it, t))
        rule_areas = [z for z in b.Zones() if z.GetIsRuleArea()]
        for fp in b.GetFootprints():
            rule_areas += [z for z in fp.Zones() if z.GetIsRuleArea()]
        for z in rule_areas:
            if not (z.GetDoNotAllowTracks() or z.GetDoNotAllowVias()):
                continue
            layers = tuple(L for L in LAYERS if z.GetLayerSet().Contains(L))
            bb = z.GetBoundingBox()
            self._mark(Item('rect', (mm(bb.GetLeft()), mm(bb.GetTop()), mm(bb.GetRight()), mm(bb.GetBottom())),
                            layers, '', ''), hard=True)
            ol = z.Outline()
            pts = [(mm(ol.CVertex(i).x), mm(ol.CVertex(i).y)) for i in range(ol.TotalVertices())]
            xs, ys = [q[0] for q in pts], [q[1] for q in pts]
            self.keepouts.append((layers, pts, z.GetDoNotAllowTracks(), z.GetDoNotAllowVias(),
                                  (min(xs), min(ys), max(xs), max(ys))))
        for z in b.Zones():
            if z.GetIsRuleArea():
                continue
            if z.GetLayer() in LAYERS and z.GetNetname() != 'GND':
                ol = z.Outline()
                pts = [(mm(ol.CVertex(i).x), mm(ol.CVertex(i).y)) for i in range(ol.TotalVertices())]
                self._poly(pts, z.GetLayer(), z.GetNetname())
        # board edge band
        band = int(0.8 / G) + 1
        self.edge = bytearray(NX * NY)
        for j in range(NY):
            for i in list(range(band)) + list(range(NX - band, NX)):
                self.edge[j * NX + i] = 1
        for i in range(NX):
            for j in list(range(band)) + list(range(NY - band, NY)):
                self.edge[j * NX + i] = 1
        for L in LAYERS:
            blk = self.block[L]
            for k in range(NX * NY):
                if self.edge[k]:
                    blk[k] = 1

    def _hole(self, x, y, r):
        rr = r + 0.25 + VIA_DRILL / 2 + 0.05
        for j in range(int((y - rr - Y0) / G), int((y + rr - Y0) / G) + 2):
            for i in range(int((x - rr - X0) / G), int((x + rr - X0) / G) + 2):
                if 0 <= i < NX and 0 <= j < NY and math.hypot(X0 + i * G - x, Y0 + j * G - y) <= rr:
                    self.holes[j * NX + i] = 1

    def _poly(self, pts, layer, net):
        nid = self.net_id.get(net, -1)
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        it = Item('rect', (min(xs), min(ys), max(xs), max(ys)), (layer,), net, self.cls.get(net, ''))
        self.items.append(it)
        self.by_net.setdefault(net, []).append(it)
        self._index(it)
        i0, i1 = int((min(xs) - X0) / G) - 2, int((max(xs) - X0) / G) + 3
        j0, j1 = int((min(ys) - Y0) / G) - 2, int((max(ys) - Y0) / G) + 3
        for j in range(max(j0, 0), min(j1, NY)):
            for i in range(max(i0, 0), min(i1, NX)):
                k = j * NX + i
                o = self.own[layer][k]
                self.occ[layer][k] = 1
                self.hard[layer][k] = 1
                if o != nid:
                    self.own[layer][k] = nid if o == 0 else -1

    def _cells(self, it, infl):
        x0, y0, x1, y1 = it.bbox()
        i0, i1 = int((x0 - infl - X0) / G), int((x1 + infl - X0) / G) + 1
        j0, j1 = int((y0 - infl - Y0) / G), int((y1 + infl - Y0) / G) + 1
        if it.kind == 'seg' and (i1 - i0) * (j1 - j0) > 4000:
            (ax, ay), (bx, by), r = it.geo
            n = int(math.hypot(bx - ax, by - ay) / (G * 0.5)) + 1
            seen = set()
            rr = r + infl
            for s in range(n + 1):
                px, py = ax + (bx - ax) * s / n, ay + (by - ay) * s / n
                for j in range(int((py - rr - Y0) / G), int((py + rr - Y0) / G) + 2):
                    for i in range(int((px - rr - X0) / G), int((px + rr - X0) / G) + 2):
                        if 0 <= i < NX and 0 <= j < NY and (i, j) not in seen:
                            if it.dist(X0 + i * G, Y0 + j * G) <= infl:
                                seen.add((i, j))
                                yield j * NX + i
            return
        for j in range(max(j0, 0), min(j1, NY)):
            for i in range(max(i0, 0), min(i1, NX)):
                if it.dist(X0 + i * G, Y0 + j * G) <= infl:
                    yield j * NX + i

    def _mark(self, it, hard=False):
        infl = CLR + TRACK_W / 2 + MARGIN
        for L in it.layers:
            for k in self._cells(it, infl):
                self.block[L][k] = 1

    def _index(self, it):
        x0, y0, x1, y1 = it.bbox()
        for gj in range(int(y0 // SPATIAL), int(y1 // SPATIAL) + 1):
            for gi in range(int(x0 // SPATIAL), int(x1 // SPATIAL) + 1):
                self.spatial.setdefault((gi, gj), []).append(it)

    def _near(self, x0, y0, x1, y1):
        seen = {}
        for gj in range(int(y0 // SPATIAL), int(y1 // SPATIAL) + 1):
            for gi in range(int(x0 // SPATIAL), int(x1 // SPATIAL) + 1):
                for it in self.spatial.get((gi, gj), ()):
                    seen[id(it)] = it
        return seen.values()

    def _lanes(self):
        """Reserve the escape lane of every unconnected fine-pitch signal pad against other nets."""
        infl = CLR + TRACK_W / 2 + MARGIN
        lane = self.lane[pcbnew.F_Cu]
        for it in list(self.items):
            if not it.esc or not it.net or it.net in PLANE_NETS or it.net.startswith('unconnected-'):
                continue
            if any(o is not it and o.kind in ('seg', 'circle') and pcbnew.F_Cu in o.layers and _touch(o, it)
                   for o in self.by_net.get(it.net, [])):
                continue
            seg = Item('seg', (it.tip, it.esc[0], 0.1), (pcbnew.F_Cu,), it.net, it.cls)
            for k in self._cells(seg, infl):
                lane[k] = 1
            ex, ey = it.esc[0]
            tx, ty = it.tip
            ln = math.hypot(ex - tx, ey - ty) or 1.0
            far = (ex + (ex - tx) / ln * 0.6, ey + (ey - ty) / ln * 0.6)
            self.cores.setdefault(it.net, []).append(Item('seg', (it.tip, far, 0.0), (pcbnew.F_Cu,), it.net, it.cls))

    def _need(self, cls, net, o):
        """Copper-to-copper distance required between a track of (cls, net) and item o."""
        n = CLR
        if (cls == 'LOGIC' and o.cls in POWER) or (cls in POWER and o.cls == 'LOGIC'):
            n = 0.5
        if (cls == 'LOGIC' and o.cls == 'FIELD') or (cls == 'FIELD' and o.cls == 'LOGIC'):
            n = 2.0
        if net != o.net and (net in PHOTOMOS or o.net in PHOTOMOS):
            n = 2.0
        return n

    def _stub_ok(self, it, end, width=0.2):
        """Exact clearance check of the straight stub from the pad tip to an escape point."""
        return self.seg_clear(it.net, it.cls, it.tip, end, width)

    def via_clear(self, net, cls, x, y, dia=VIA_D):
        """Exact clearance check of a new via (both outer layers, hole spacing, keep-outs)."""
        i, j = int(round((x - X0) / G)), int(round((y - Y0) / G))
        if not (0 <= i < NX and 0 <= j < NY):
            return False
        k = j * NX + i
        if self.holes[k] or self.edge[k]:
            return False
        for layers, pts, _, no_vias, bb in self.keepouts:
            if no_vias and _near_box(bb, x, y, dia / 2) and _poly_dist(pts, x, y) < dia / 2:
                return False
        for o in self.npth:
            if o.dist(x, y) < CLR + dia / 2:
                return False
        for o in self._near(x - 2.5, y - 2.5, x + 2.5, y + 2.5):
            if o.net == net:
                continue
            if o.dist(x, y) < self._need(cls, net, o) + dia / 2 - 0.005:
                return False
        return True

    def seg_clear(self, net, cls, a, b, width=0.2, layer=pcbnew.F_Cu):
        """Exact clearance check of a straight track piece against other nets' copper."""
        (tx, ty), (ex, ey) = a, b
        half = width / 2
        near = self._near(min(tx, ex) - 2.5, min(ty, ey) - 2.5, max(tx, ex) + 2.5, max(ty, ey) + 2.5)
        n = max(2, int(math.hypot(ex - tx, ey - ty) / 0.05))
        pts = [(tx + (ex - tx) * s / n, ty + (ey - ty) * s / n) for s in range(n + 1)]
        sb = (min(tx, ex), min(ty, ey), max(tx, ex), max(ty, ey))
        kos = [k for k in self.keepouts if k[2] and layer in k[0] and k[4][0] - half <= sb[2] and k[4][2] + half >= sb[0]
               and k[4][1] - half <= sb[3] and k[4][3] + half >= sb[1]]
        holes = [o for o in self.npth if _near_box(o.bbox(), (sb[0] + sb[2]) / 2, (sb[1] + sb[3]) / 2,
                                                   CLR + half + max(sb[2] - sb[0], sb[3] - sb[1]))]
        for x, y in pts:
            if self.edge[int(round((y - Y0) / G)) * NX + int(round((x - X0) / G))]:
                return False
            for layers, poly, no_tracks, _, bb in kos:
                if _near_box(bb, x, y, half) and _poly_dist(poly, x, y) < half:
                    return False
            for o in holes:
                if o.dist(x, y) < CLR + half:
                    return False
        for o in near:
            if o.net == net or layer not in o.layers:
                continue
            need = self._need(cls, net, o) + half - 0.005
            bx = o.bbox()
            if bx[0] - need > max(tx, ex) or bx[2] + need < min(tx, ex) or bx[1] - need > max(ty, ey) \
                    or bx[3] + need < min(ty, ey):
                continue
            for x, y in pts:
                if o.dist(x, y) < need:
                    return False
        return True

    def _add(self, it, hard=True):
        self.items.append(it)
        self.by_net.setdefault(it.net, []).append(it)
        self._index(it)
        self.version += 1
        nid = self.net_id.get(it.net, -1) if it.net else -1
        base = CLR + TRACK_W / 2 + MARGIN
        for L in it.layers:
            own = self.own[L]
            hm = self.hard[L]
            occ = self.occ[L]
            for k in self._cells(it, base):
                o = own[k]
                occ[k] = 1
                if o != nid:
                    own[k] = nid if o == 0 else -1
                if hard:
                    hm[k] = 1
        halos = []
        if it.cls in POWER:
            halos.append(('pwr', 0.5 + TRACK_W / 2 + MARGIN))
        if it.cls == 'LOGIC':
            halos += [('logic', 0.5 + 0.2 + MARGIN), ('logic2', 2.0 + 0.15 + MARGIN)]
        if it.cls == 'FIELD':
            halos.append(('field', 2.0 + TRACK_W / 2 + MARGIN))
        if it.net in PHOTOMOS:
            halos.append(('pmos', 2.0 + TRACK_W / 2 + MARGIN))
        for name, infl in halos:
            for L in it.layers:
                h = self.halo[name][L]
                for k in self._cells(it, infl):
                    h[k] = 1
        if self.base is not None:
            for L in it.layers:
                li = LAYERS.index(L)
                cells = list(self._cells(it, base))
                for key in self.base:
                    m = self.base[key][li]
                    for k in cells:
                        m[k] = 0
            for name, infl in halos:
                keys = {'pwr': ('LOGIC',), 'field': ('LOGIC',), 'logic': ('POWER',), 'logic2': ('FIELD',),
                        'pmos': tuple(self.base)}.get(name, ())
                for L in it.layers:
                    li = LAYERS.index(L)
                    for k in self._cells(it, infl):
                        for key in keys:
                            self.base[key][li][k] = 0

    # connectivity -----------------------------------------------------------------
    def components(self, net, its=None):
        if its is None:
            its = [it for it in self.items if it.net == net]
        parent = list(range(len(its)))

        def find(a):
            while parent[a] != a:
                parent[a] = parent[parent[a]]
                a = parent[a]
            return a

        for a in range(len(its)):
            for c in range(a + 1, len(its)):
                A, B = its[a], its[c]
                if not set(A.layers) & set(B.layers):
                    continue
                ba, bb = A.bbox(), B.bbox()
                if ba[0] > bb[2] + 0.01 or bb[0] > ba[2] + 0.01 or ba[1] > bb[3] + 0.01 or bb[1] > ba[3] + 0.01:
                    continue
                if _touch(A, B):
                    parent[find(a)] = find(c)
        if net in PLANE_NETS:
            anchor = None
            for a, it in enumerate(its):
                if len(it.layers) != 2:
                    continue
                bx = it.bbox()
                if not planes.covers_k(net, (bx[0] + bx[2]) / 2, (bx[1] + bx[3]) / 2, 0.5):
                    continue
                # vias and through-hole pads on the plane are joined through it
                if anchor is None:
                    anchor = a
                else:
                    parent[find(a)] = find(anchor)
        groups = {}
        for a, it in enumerate(its):
            groups.setdefault(find(a), []).append(it)
        return list(groups.values())

    # search -----------------------------------------------------------------------
    def _free(self, L, k, nid, cls, net):
        if self.block[L][k]:
            return False
        o = self.own[L][k]
        if o != 0 and o != nid:
            return False
        if cls == 'LOGIC' and (self.halo['pwr'][L][k] or self.halo['field'][L][k]):
            return False
        if cls in POWER and self.halo['logic'][L][k]:
            return False
        if cls == 'FIELD' and self.halo['logic2'][L][k]:
            return False
        if net not in PHOTOMOS and self.halo['pmos'][L][k]:
            return False
        return True

    def _via_ok(self, i, j, nid, cls, net):
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                ii, jj = i + di, j + dj
                if not (0 <= ii < NX and 0 <= jj < NY):
                    return False
                for L in LAYERS:
                    if not self._free(L, jj * NX + ii, nid, cls, net):
                        return False
        return True

    def _seed(self, group, nid, cls, net, free=None):
        cells = []
        for it in group:
            x0, y0, x1, y1 = it.bbox()
            for L in it.layers:
                li = LAYERS.index(L)
                for j in range(int((y0 - Y0) / G), int((y1 - Y0) / G) + 2):
                    for i in range(int((x0 - X0) / G), int((x1 - X0) / G) + 2):
                        if 0 <= i < NX and 0 <= j < NY and it.dist(X0 + i * G, Y0 + j * G) <= 0.15:
                            k = j * NX + i
                            if free is not None and not free[li][k]:
                                continue
                            if self.own[L][k] in (0, nid) and not self.block[L][k]:
                                cells.append((i, j, L, it))
                if it.esc and L == pcbnew.F_Cu:
                    for e in it.esc:
                        i, j = int(round((e[0] - X0) / G)), int(round((e[1] - Y0) / G))
                        if 0 <= i < NX and 0 <= j < NY and (free is None or free[li][j * NX + i]) \
                                and self._stub_ok(it, e):
                            cells.append((i, j, L, it))
                            break
        return cells

    @staticmethod
    def _key_of(cls):
        return 'LOGIC' if cls == 'LOGIC' else 'POWER' if cls in POWER else 'FIELD' if cls == 'FIELD' else 'OTHER'

    def _bad_halos(self, cls, net, L):
        bad = [self.halo['pmos'][L]] if net not in PHOTOMOS else []
        if cls == 'LOGIC':
            bad += [self.halo['pwr'][L], self.halo['field'][L]]
        elif cls in POWER:
            bad.append(self.halo['logic'][L])
        elif cls == 'FIELD':
            bad.append(self.halo['logic2'][L])
        return bad

    def _init_base(self):
        """Per class: 1 where no copper of any net, no keep-out and no forbidding halo is near."""
        self.base = {}
        rep = {'LOGIC': 'LOGIC', 'POWER': 'PWR_IN', 'FIELD': 'FIELD', 'OTHER': 'Default'}
        for key, cls in rep.items():
            maps = []
            for L in LAYERS:
                bad = [self.occ[L], self.block[L], self.lane[L]] + self._bad_halos(cls, '', L)
                maps.append(_bnot_or(bad))
            self.base[key] = maps

    def _free_map(self, nid, cls, net):
        """Per-layer bytearray: 1 where the net may run."""
        if net in PHOTOMOS:
            return self._free_map_slow(nid, cls, net)
        base = self.base[self._key_of(cls)]
        out = [bytearray(base[0]), bytearray(base[1])]
        infl = CLR + TRACK_W / 2 + MARGIN
        for it in self.by_net.get(net, []):
            for L in it.layers:
                li = LAYERS.index(L)
                own, blk = self.own[L], self.block[L]
                bad = self._bad_halos(cls, net, L)
                m = out[li]
                for k in self._cells(it, infl):
                    if own[k] == nid and not blk[k] and not any(h[k] for h in bad):
                        m[k] = 1
        for it in self.cores.get(net, []):
            L = pcbnew.F_Cu
            own, blk = self.own[L], self.block[L]
            bad = self._bad_halos(cls, net, L)
            m = out[LAYERS.index(L)]
            for k in self._cells(it, CORE):
                if own[k] in (0, nid) and not blk[k] and not any(h[k] for h in bad):
                    m[k] = 1
        return out

    def _free_map_slow(self, nid, cls, net):
        out = []
        for L in LAYERS:
            own, blk = self.own[L], self.block[L]
            m = bytearray(NX * NY)
            for k in range(NX * NY):
                if not blk[k] and own[k] in (0, nid):
                    m[k] = 1
            for hm in self._bad_halos(cls, net, L):
                for k in range(NX * NY):
                    if hm[k]:
                        m[k] = 0
            if net in PHOTOMOS:
                # the photoMOS contacts keep 2 mm from every other net, the other contact included
                mine = self.by_net.get(net, [])
                x0 = min(it.bbox()[0] for it in mine) - 15.0
                y0 = min(it.bbox()[1] for it in mine) - 15.0
                x1 = max(it.bbox()[2] for it in mine) + 15.0
                y1 = max(it.bbox()[3] for it in mine) + 15.0
                infl = 2.0 + TRACK_W / 2 + MARGIN
                for it in self._near(x0, y0, x1, y1):
                    if it.net != net and L in it.layers:
                        for k in self._cells(it, infl):
                            m[k] = 0
            out.append(m)
        return out

    def route(self, net, src, dst, max_nodes=800000, window=None, soft=False, via_goal=False, width=TRACK_W):
        """A* from src to dst; with dst empty, a plane net (or any net with via_goal) ends on a new via."""
        nid = self.net_id[net]
        cls = self.cls.get(net, '')
        free = self._free_map_cached(nid, cls, net)
        k = int(math.ceil(max(0.0, (width - TRACK_W) / 2 - 0.03) / G))
        if k:
            free = self._eroded(free, k)
        starts = self._seed(src, nid, cls, net, free)
        goals = {}
        for i, j, L, it in self._seed(dst, nid, cls, net, free):
            goals[(LAYERS.index(L) * NY + j) * NX + i] = it
        plane_goal = (net in PLANE_NETS or via_goal) and not dst
        if not starts or (not goals and not plane_goal):
            return None
        NN = NX * NY
        gx = [g % NX for g in goals] or [starts[0][0]]
        gy = [(g // NX) % NY for g in goals] or [starts[0][1]]
        tx0, tx1, ty0, ty1 = min(gx), max(gx), min(gy), max(gy)
        via_cost = VIA_COST * (4.0 if cls in POWER else 1.0)
        hist = getattr(self, 'hist', {})
        resv = self.resv
        own_resv = self.resv_own.get(net, ())
        own_l = (self.own[LAYERS[0]], self.own[LAYERS[1]])
        best = {}
        prev = {}
        openl = []
        start_items = {}
        for i, j, L, it in starts:
            sidx = (LAYERS.index(L) * NY + j) * NX + i
            best[sidx] = 0.0
            prev[sidx] = -1
            start_items[sidx] = it
            dx = max(tx0 - i, 0, i - tx1)
            dy = max(ty0 - j, 0, j - ty1)
            hh = 0 if plane_goal else max(dx, dy) + 0.414 * min(dx, dy)
            heapq.heappush(openl, (hh, 0.0, sidx))
        dirs = [(1, 0, 1.0), (-1, 0, 1.0), (0, 1, 1.0), (0, -1, 1.0), (1, 1, 1.414), (1, -1, 1.414), (-1, 1, 1.414),
                (-1, -1, 1.414)]
        n = 0
        end = None
        drop = False
        while openl:
            f, gcost, sidx = heapq.heappop(openl)
            if gcost > best.get(sidx, 1e18):
                continue
            n += 1
            if n > max_nodes:
                return None
            if sidx in goals:
                end = sidx
                break
            li, rest = divmod(sidx, NN)
            j, i = divmod(rest, NX)
            if plane_goal and prev[sidx] != -1 and self._via_free(free, i, j) and self._plane_at(net, i, j):
                end = sidx
                drop = True
                break
            fm = free[li]
            p = prev[sidx]
            pdi = pdj = None
            if p >= 0 and p // NN == li:
                pj, pi = divmod(p % NN, NX)
                pdi, pdj = i - pi, j - pj
            mcost = MOVE_COST[li]
            for di, dj, c in dirs:
                ii, jj = i + di, j + dj
                if ii < 0 or jj < 0 or ii >= NX or jj >= NY:
                    continue
                k = jj * NX + ii
                if not fm[k]:
                    continue
                if di and dj and not (fm[j * NX + ii] and fm[jj * NX + i]):
                    continue
                ng = gcost + mcost[(di, dj)]
                if fm[k] == 2:
                    ng += 8.0 + 10.0 * hist.get(own_l[li][k], 0)
                if resv is not None and resv[k] and k not in own_resv:
                    ng += RESV_COST
                if pdi is not None and (pdi, pdj) != (di, dj):
                    ng += 0.6
                t = li * NN + k
                if ng < best.get(t, 1e18):
                    best[t] = ng
                    prev[t] = sidx
                    dx = max(tx0 - ii, 0, ii - tx1)
                    dy = max(ty0 - jj, 0, jj - ty1)
                    hh = 0 if plane_goal else max(dx, dy) + 0.414 * min(dx, dy)
                    heapq.heappush(openl, (ng + hh, ng, t))
            t = (1 - li) * NN + rest
            ng = gcost + via_cost
            if ng < best.get(t, 1e18) and self._via_free(free, i, j):
                best[t] = ng
                prev[t] = sidx
                dx = max(tx0 - i, 0, i - tx1)
                dy = max(ty0 - j, 0, j - ty1)
                hh = 0 if plane_goal else max(dx, dy) + 0.414 * min(dx, dy)
                heapq.heappush(openl, (ng + hh, ng, t))
        if end is None:
            return None
        path = []
        s2 = end
        while s2 != -1:
            li, rest = divmod(s2, NN)
            j, i = divmod(rest, NX)
            path.append((i, j, li))
            s2 = prev[s2]
        path.reverse()
        first = (path[0][2] * NY + path[0][1]) * NX + path[0][0]
        return path, drop, start_items[first], goals.get(end)

    def _via_free(self, free, i, j):
        if self.holes[j * NX + i]:
            return False
        for di, dj in VIA_CELLS:
            ii, jj = i + di, j + dj
            if ii < 0 or jj < 0 or ii >= NX or jj >= NY:
                return False
            k = jj * NX + ii
            if free[0][k] != 1 or free[1][k] != 1:
                return False
        return True

    def _soft_map(self, nid, cls, net):
        base = self._free_map(nid, cls, net)
        out = []
        for li, L in enumerate(LAYERS):
            hard_or_halo = [self.hard[L], self.block[L]] + self._bad_halos(cls, net, L)
            soft = _band_not(self.occ[L], hard_or_halo)      # occupied, but only by unlocked copper
            free = int.from_bytes(base[li], 'little')
            soft &= _ONES ^ free
            out.append(bytearray((free | (soft << 1)).to_bytes(NN_BYTES, 'little')))
        return out

    def ripup_route(self, net, src, dst, max_nodes=2500000, width=TRACK_W):
        """Search that may cross other nets' unlocked copper (cost 8 per cell); returns the items in the way."""
        nid = self.net_id[net]
        cls = self.cls.get(net, '')
        saved = getattr(self, '_fm', None), getattr(self, '_fm_key', None)
        self._fm = self._soft_map(nid, cls, net)
        self._fm_key = ('soft', nid, self.version)
        try:
            res = self.route(net, src, dst, max_nodes=max_nodes, soft=True, width=width)
        finally:
            self._fm, self._fm_key = saved
        if not res:
            return None
        path = res[0]
        pts = [(X0 + i * G, Y0 + j * G, LAYERS[li]) for i, j, li in path]
        infl = CLR + TRACK_W / 2 + MARGIN
        hit = []
        for it, obj in self.soft_items:
            if it.net == net:
                continue
            bx = it.bbox()
            for x, y, L in pts:
                if L in it.layers and bx[0] - infl <= x <= bx[2] + infl and bx[1] - infl <= y <= bx[3] + infl \
                        and it.dist(x, y) <= infl:
                    hit.append(obj)
                    break
        return hit

    def _eroded(self, free, k):
        """Free map shrunk by k cells around everything blocked, for tracks wider than TRACK_W."""
        key = (id(free), getattr(self, '_fm_key', None), k)
        if getattr(self, '_er_key', None) == key:
            return self._er
        out = []
        for m in free:
            blocked = int.from_bytes(m.translate(_ZERO_TO_ONE), 'little')
            acc = blocked
            for dy in range(-k, k + 1):
                for dx in range(-k, k + 1):
                    if (dx or dy) and dx * dx + dy * dy <= k * k + k:
                        sh = (dy * NX + dx) * 8
                        acc |= (blocked << sh) if sh > 0 else (blocked >> -sh)
            keep = (acc & _ONES) ^ _ONES
            out.append(bytearray((int.from_bytes(m, 'little') & (keep * 3)).to_bytes(NN_BYTES, 'little')))
        self._er_key, self._er = key, out
        return out

    def reserve_short(self, max_len=RESV_LEN):
        """Mark a corridor along every open connection shorter than max_len, so that long nets routed
        earlier leave room for the short local ones (a pin and its series resistor)."""
        resv = bytearray(NX * NY)
        own = {}
        for net in self.net_id:
            if net in PLANE_NETS:
                continue
            comps = self.components(net)
            if len(comps) < 2:
                continue
            cells = set()
            for a, ca in enumerate(comps):
                best = None
                for c, cb in enumerate(comps):
                    if c == a:
                        continue
                    for ia in ca:
                        xa, ya = (ia.bbox()[0] + ia.bbox()[2]) / 2, (ia.bbox()[1] + ia.bbox()[3]) / 2
                        for ib in cb:
                            xb, yb = (ib.bbox()[0] + ib.bbox()[2]) / 2, (ib.bbox()[1] + ib.bbox()[3]) / 2
                            d = math.hypot(xa - xb, ya - yb)
                            if best is None or d < best[0]:
                                best = (d, (xa, ya), (xb, yb))
                if best and best[0] <= max_len:
                    seg = Item('seg', (best[1], best[2], 0.0), LAYERS, net, '')
                    cells.update(self._cells(seg, RESV_HALF))
            for k in cells:
                resv[k] = min(resv[k] + 1, 255)
            if cells:
                own[net] = cells
        self.resv, self.resv_own = resv, own

    def _free_map_cached(self, nid, cls, net):
        key = (nid, self.version)
        fk = getattr(self, '_fm_key', None)
        if isinstance(fk, tuple) and fk and fk[0] == 'soft':
            return self._fm
        if fk != key:
            self._fm = self._free_map(nid, cls, net)
            self._fm_key = key
        return self._fm

    def _plane_at(self, net, i, j):
        """A via drop of a plane net must land on its plane; a signal fanout via may go anywhere."""
        return net not in PLANE_NETS or planes.covers_k(net, X0 + i * G, Y0 + j * G)

    # commit -----------------------------------------------------------------------
    def commit(self, net, result, width):
        path, drop_via, sit, git = result
        ni = self.b.FindNet(net)
        pts = [(X0 + i * G, Y0 + j * G, li) for i, j, li in path]
        segs = []
        cur = [pts[0]]
        for p in pts[1:]:
            if p[2] != cur[-1][2]:
                segs.append(cur)
                cur = [p]
            else:
                cur.append(p)
        segs.append(cur)
        new = []
        for run in segs:
            simp = [run[0]]
            for p in run[1:]:
                if len(simp) >= 2:
                    a, b2 = simp[-2], simp[-1]
                    d1 = (round((b2[0] - a[0]) / G), round((b2[1] - a[1]) / G))
                    d2 = (round((p[0] - b2[0]) / G), round((p[1] - b2[1]) / G))
                    if _same_dir(d1, d2):
                        simp[-1] = p
                        continue
                simp.append(p)
            L = LAYERS[run[0][2]]
            for a, b2 in zip(simp, simp[1:]):
                new.append(self._track(ni, (a[0], a[1]), (b2[0], b2[1]), L, width))
        vsize = (0.8, 0.4) if width >= 0.6 else (VIA_D, VIA_DRILL)
        for a, b2 in zip(pts, pts[1:]):
            if a[2] != b2[2]:
                new.append(self._via(ni, a[0], a[1], *vsize))
        if drop_via:
            new.append(self._via(ni, pts[-1][0], pts[-1][1], *vsize))
        # stubs from the first and last grid points to the copper they start and end on
        for it, p in ((sit, pts[0]), (git, pts[-1])):
            if it is None or LAYERS[p[2]] not in it.layers:
                continue
            esc = min(it.esc, key=lambda e: math.hypot(e[0] - p[0], e[1] - p[1])) if it.esc else None
            if esc and LAYERS[p[2]] == pcbnew.F_Cu and math.hypot(esc[0] - p[0], esc[1] - p[1]) < 0.16:
                cx, cy = (it.geo[0] + it.geo[2]) / 2, (it.geo[1] + it.geo[3]) / 2
                if math.hypot(esc[0] - p[0], esc[1] - p[1]) > 0.005:
                    new.append(self._track(ni, (p[0], p[1]), esc, LAYERS[p[2]], min(width, 0.2)))
                new.append(self._track(ni, esc, (cx, cy), LAYERS[p[2]], min(width, 0.2)))
                continue
            if it.kind == 'seg':
                (ax, ay), (bx, by), _ = it.geo
                vx, vy = bx - ax, by - ay
                ln2 = vx * vx + vy * vy
                t = 0 if ln2 == 0 else max(0.0, min(1.0, ((p[0] - ax) * vx + (p[1] - ay) * vy) / ln2))
                cx, cy = ax + t * vx, ay + t * vy
            elif it.kind == 'circle':
                cx, cy = it.geo[0], it.geo[1]
            else:
                cx, cy = (it.geo[0] + it.geo[2]) / 2, (it.geo[1] + it.geo[3]) / 2
            if math.hypot(cx - p[0], cy - p[1]) > 0.005:
                new.append(self._track(ni, (p[0], p[1]), (cx, cy), LAYERS[p[2]], width if width > TRACK_W else min(width, 0.2)))
        return new

    def _track(self, ni, a, b2, L, width):
        t = pcbnew.PCB_TRACK(self.b)
        t.SetStart(pcbnew.VECTOR2I(pcbnew.FromMM(a[0]), pcbnew.FromMM(a[1])))
        t.SetEnd(pcbnew.VECTOR2I(pcbnew.FromMM(b2[0]), pcbnew.FromMM(b2[1])))
        t.SetWidth(pcbnew.FromMM(width))
        t.SetLayer(L)
        t.SetNet(ni)
        self.b.Add(t)
        net = ni.GetNetname()
        self._add(Item('seg', (a, b2, width / 2), (L,), net, self.cls.get(net, '')))
        return t

    def _via(self, ni, x, y, dia=VIA_D, drill=VIA_DRILL):
        v = pcbnew.PCB_VIA(self.b)
        v.SetPosition(pcbnew.VECTOR2I(pcbnew.FromMM(x), pcbnew.FromMM(y)))
        v.SetWidth(pcbnew.FromMM(dia))
        v.SetDrill(pcbnew.FromMM(drill))
        v.SetNet(ni)
        self.b.Add(v)
        self._hole(x, y, drill / 2)
        net = ni.GetNetname()
        self._add(Item('circle', (x, y, dia / 2), LAYERS, net, self.cls.get(net, '')))
        return v


def _near_box(bb, x, y, r):
    return bb[0] - r <= x <= bb[2] + r and bb[1] - r <= y <= bb[3] + r


def _poly_dist(pts, x, y):
    """Distance from (x, y) to a closed polygon outline; 0 inside."""
    inside = False
    best = 1e9
    n = len(pts)
    for a in range(n):
        (x1, y1), (x2, y2) = pts[a], pts[(a + 1) % n]
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
            inside = not inside
        vx, vy = x2 - x1, y2 - y1
        ln2 = vx * vx + vy * vy
        t = 0 if ln2 == 0 else max(0.0, min(1.0, ((x - x1) * vx + (y - y1) * vy) / ln2))
        best = min(best, math.hypot(x - x1 - t * vx, y - y1 - t * vy))
    return 0.0 if inside else best


def _same_dir(d1, d2):
    def norm(d):
        g = math.gcd(abs(d[0]), abs(d[1])) or 1
        return (d[0] // g, d[1] // g)
    return norm(d1) == norm(d2)


def _seg_seg(a1, a2, b1, b2):
    def cross(o, p, q):
        return (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0])
    d1, d2 = cross(b1, b2, a1), cross(b1, b2, a2)
    d3, d4 = cross(a1, a2, b1), cross(a1, a2, b2)
    if ((d1 > 0) != (d2 > 0)) and ((d3 > 0) != (d4 > 0)):
        return 0.0
    def pd(p, s1, s2):
        vx, vy = s2[0] - s1[0], s2[1] - s1[1]
        ln2 = vx * vx + vy * vy
        t = 0 if ln2 == 0 else max(0.0, min(1.0, ((p[0] - s1[0]) * vx + (p[1] - s1[1]) * vy) / ln2))
        return math.hypot(p[0] - s1[0] - t * vx, p[1] - s1[1] - t * vy)
    return min(pd(a1, b1, b2), pd(a2, b1, b2), pd(b1, a1, a2), pd(b2, a1, a2))


def _anchors(it):
    if it.kind == 'seg':
        return (it.geo[0], it.geo[1])
    if it.kind == 'circle':
        return ((it.geo[0], it.geo[1]),)
    x0, y0, x1, y1 = it.geo
    return (((x0 + x1) / 2, (y0 + y1) / 2),)


def _touch(A, B):
    """Joined as KiCad joins copper: an anchor (track end, via or pad centre) of one lies inside the other."""
    for P, Q in ((A, B), (B, A)):
        for x, y in _anchors(P):
            if Q.dist(x, y) <= 0.005:
                return True
    if A.kind == 'rect' and B.kind == 'rect':
        a, b = A.geo, B.geo
        return not (a[2] < b[0] or b[2] < a[0] or a[3] < b[1] or b[3] < a[1])
    return False


def long_nets(board, min_span=35.0, classes=('LOGIC', 'Default', 'FIELD', 'SUPPLY')):
    """Signal nets whose pads span more than min_span mm (the ones a local router struggles with)."""
    spans = {}
    for fp in board.GetFootprints():
        for p in fp.Pads():
            net = p.GetNetname()
            if not net or net in PLANE_NETS or net.startswith('unconnected-'):
                continue
            c = p.GetPosition()
            spans.setdefault(net, []).append((mm(c.x), mm(c.y)))
    out = []
    for net, pts in spans.items():
        ni = board.FindNet(net)
        if ni is None or ni.GetNetClassName() not in classes or len(pts) < 2:
            continue
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        if math.hypot(max(xs) - min(xs), max(ys) - min(ys)) > min_span:
            out.append(net)
    return sorted(out)


def complete(board, width_of, log=print, max_rounds=5, max_ripups=120, windows=True, only=None):
    """Route every open connection (with rip-up and reroute); returns the nets that stayed open.
    only: restrict to these nets (used to lay the long signal nets before Freerouting)."""
    r = Router(board)
    hist = {}
    r.hist = hist
    r.reserve_short()
    resv = (r.resv, r.resv_own)
    cls_of = dict(r.cls)

    def wid(net):
        """Class width for branch and supply nets, TRACK_W for signals."""
        if net in PLANE_NETS or cls_of.get(net) not in WIDE_CLASSES:
            return min(width_of(net), TRACK_W)
        return width_of(net)
    ripups = [0]
    open_nets = []
    prev_open = set()
    for rnd in range(max_rounds):
        todo = []
        for net in (only if only is not None else r.net_id):
            comps = r.components(net)
            if len(comps) > 1 or (net in PLANE_NETS and comps and all(len(it.layers) == 1 for c in comps for it in c)):
                todo.append((net, comps))
        if not todo:
            break
        open_nets = []
        # nets that stayed open in the previous round go first
        for net, comps in sorted(todo, key=lambda t: len(t[1])):
            comps = r.components(net)
            guard = 0
            while len(comps) > 1 and guard < 3 * len(comps) + 5:
                guard += 1
                before = len(comps)
                pairs = []
                for a in range(len(comps)):
                    for c in range(a + 1, len(comps)):
                        pairs.append((_gap(comps[a], comps[c]), a, c))
                pairs.sort()
                done = False
                for _, a, c in pairs[:3]:
                    w = wid(net)
                    res = r.route(net, comps[a], comps[c], width=w)
                    if not res and w > TRACK_W:
                        w = TRACK_W        # a fine-pitch pin of a supply net: signal width rather than open
                        res = r.route(net, comps[a], comps[c], width=w)
                    if res:
                        r.commit(net, res, w)
                        log('  routed %s (%d steps)' % (net, len(res[0])))
                        done = True
                        break
                if not done and ripups[0] < max_ripups:
                    a, c = pairs[0][1], pairs[0][2]
                    hit = r.ripup_route(net, comps[a], comps[c], width=wid(net))
                    if hit:
                        for obj in hit:
                            nid_hit = r.net_id.get(obj.GetNetname())
                            hist[nid_hit] = hist.get(nid_hit, 0) + 1
                            board.Remove(obj)
                            GRAVEYARD.append(obj)
                        ripups[0] += 1
                        log('  rip-up for %s: removed %d items of %s' % (
                            net, len(hit), sorted({o.GetNetname() for o in hit})))
                        r = Router(board)
                        r.hist = hist
                        r.resv, r.resv_own = resv
                        comps2 = r.components(net)
                        for a2 in range(len(comps2)):
                            if done:
                                break
                            for c2 in range(a2 + 1, len(comps2)):
                                res = r.route(net, comps2[a2], comps2[c2], width=wid(net))
                                if res:
                                    r.commit(net, res, wid(net))
                                    done = True
                                    break
                if not done:
                    if net in PLANE_NETS:
                        for comp in comps:
                            if not any(len(it.layers) == 2 for it in comp):
                                res = r.route(net, comp, [], width=wid(net))
                                if res:
                                    r.commit(net, res, wid(net))
                        comps = r.components(net)
                        if len([cm for cm in comps if not any(len(it.layers) == 2 for it in cm)]) == 0:
                            break
                    open_nets.append(net)
                    break
                comps = r.components(net)
                if len(comps) >= before:
                    log('  no progress on %s' % net)
                    open_nets.append(net)
                    break
        # rip-up may have opened nets routed earlier in the round: count every net again
        r = Router(board)
        r.hist = hist
        r.resv, r.resv_own = resv
        open_nets = open_nets_of(r, list(only) if only is not None else list(r.net_id))
        log('grid router round %d: %d nets open %s' % (rnd + 1, len(open_nets), open_nets[:20]))
        prev_open = set(open_nets)
        if not open_nets:
            break
    for attempt in range(12 if windows else 0):
        if not open_nets:
            break
        net = open_nets[attempt % len(open_nets)]
        r = Router(board)
        comps = r.components(net)
        if len(comps) < 2:
            continue
        # the smallest component is usually the stuck pin: clear a window around it
        comp = min(comps, key=len)
        bx = [it.bbox() for it in comp]
        x0, y0 = min(b[0] for b in bx) - 5.0, min(b[1] for b in bx) - 5.0
        x1, y1 = max(b[2] for b in bx) + 5.0, max(b[3] for b in bx) + 5.0
        cleared = set()
        for it, obj in r.soft_items:
            b = it.bbox()
            if b[0] < x1 and b[2] > x0 and b[1] < y1 and b[3] > y0:
                cleared.add(obj.GetNetname())
                board.Remove(obj)
                GRAVEYARD.append(obj)
        log('window reroute around %s: cleared %s' % (net, sorted(cleared)))
        r = Router(board)
        comps = r.components(net)
        for a in range(len(comps)):
            for c in range(a + 1, len(comps)):
                res = r.route(net, comps[a], comps[c], max_nodes=2500000, width=wid(net))
                if res:
                    r.commit(net, res, wid(net))
                    break
            comps = r.components(net)
            if len(comps) < 2:
                break
        open_nets = complete(board, width_of, log=log, max_rounds=2, max_ripups=40, windows=False)
    if cleanup_dangling(board, log):
        r = Router(board)
        open_nets = open_nets_of(r, only if only is not None else list(r.net_id))
        if open_nets:
            log('after cleanup: %d nets open %s' % (len(open_nets), open_nets[:20]))
    return open_nets


def open_nets_of(r, nets):
    out = []
    for net in nets:
        comps = r.components(net)
        if len(comps) > 1 or (net in PLANE_NETS and comps and all(len(it.layers) == 1 for c in comps for it in c)):
            out.append(net)
    return out


def _gap(ca, cb):
    best = 1e9
    for a in ca:
        xa = (a.bbox()[0] + a.bbox()[2]) / 2
        ya = (a.bbox()[1] + a.bbox()[3]) / 2
        for b in cb:
            xb = (b.bbox()[0] + b.bbox()[2]) / 2
            yb = (b.bbox()[1] + b.bbox()[3]) / 2
            d = abs(xa - xb) + abs(ya - yb)
            if d < best:
                best = d
    return best


def cleanup_dangling(board, log=print):
    """Remove unlocked copper that leads nowhere (left over from rip-up), repeatedly. A track with a
    free end that another route has joined in its middle is cut back to that joint, not removed."""
    total = trimmed = 0
    for _ in range(20):
        r = Router(board)
        by_net = {}
        for it in r.items:
            by_net.setdefault(it.net, []).append(it)
        remove, trim = [], []
        for it, obj in r.soft_items:
            if it.kind == 'circle':
                touching = [o for o in by_net.get(it.net, []) if o is not it and _touch(o, it)]
                layers = set()
                for o in touching:
                    layers |= set(o.layers)
                need = 1 if it.net in PLANE_NETS else 2
                if len(layers) < need and not any(len(o.layers) == 2 and o.kind != 'circle' for o in touching):
                    remove.append(obj)
                continue
            if it.kind != 'seg':
                continue
            mates = [o for o in by_net.get(it.net, []) if o is not it and set(o.layers) & set(it.layers)]
            rad = it.geo[2]
            for k, end in enumerate((it.geo[0], it.geo[1])):
                if any(o.dist(end[0], end[1]) <= 0.005 for o in mates):
                    continue                    # the end sits in other copper of the net
                if any(math.hypot(ax - end[0], ay - end[1]) <= rad for o in mates for ax, ay in _anchors(o)):
                    continue                    # another item ends here, on this track's end
                cut = _last_joint(it, k, mates)
                if cut is None:
                    remove.append(obj)
                else:
                    trim.append((obj, k, cut))
                break
        remove, trim = _safe_cleanup(r, by_net, remove, trim)
        if not remove and not trim:
            break
        # KiCad's own connectivity decides: a change that adds an unconnected item is undone
        board.BuildConnectivity()
        base = board.GetConnectivity().GetUnconnectedCount(False)
        done = 0
        for obj in remove:
            board.Remove(obj)
            board.BuildConnectivity()
            if board.GetConnectivity().GetUnconnectedCount(False) > base:
                board.Add(obj)
                continue
            GRAVEYARD.append(obj)
            total += 1
            done += 1
        for obj, k, (x, y) in trim:
            old_pt = obj.GetStart() if k == 0 else obj.GetEnd()
            p = pcbnew.VECTOR2I(pcbnew.FromMM(x), pcbnew.FromMM(y))
            (obj.SetStart if k == 0 else obj.SetEnd)(p)
            board.BuildConnectivity()
            if board.GetConnectivity().GetUnconnectedCount(False) > base:
                (obj.SetStart if k == 0 else obj.SetEnd)(old_pt)
                continue
            trimmed += 1
            done += 1
        if not done:
            break
    log('cleanup: %d dangling track pieces removed, %d cut back' % (total, trimmed))
    return total + trimmed


def _safe_cleanup(r, by_net, remove, trim):
    """Keep only the removals and cuts of nets whose piece count they leave unchanged."""
    item_of = {id(obj): it for it, obj in r.soft_items}
    nets = {}
    for obj in remove:
        nets.setdefault(item_of[id(obj)].net, ([], []))[0].append(obj)
    for t in trim:
        nets.setdefault(item_of[id(t[0])].net, ([], []))[1].append(t)
    keep_r, keep_t = [], []
    for net, (rm, tr) in nets.items():
        its = by_net.get(net, [])
        gone = {id(item_of[id(o)]) for o in rm}
        cut = {}
        for obj, k, pt in tr:
            it = item_of[id(obj)]
            a, b, rad = it.geo
            cut[id(it)] = Item('seg', (pt, b, rad) if k == 0 else (a, pt, rad), it.layers, it.net, it.cls)
        after = [cut.get(id(it), it) for it in its if id(it) not in gone]
        soft = {id(it) for it in item_of.values()} | {id(c) for c in cut.values()}
        if _anchored(r.components(net, after), soft) <= _anchored(r.components(net, its), soft):
            keep_r += rm
            keep_t += tr
    return keep_r, keep_t


def _anchored(comps, soft):
    """Pieces that hold a pad or fixed copper (orphan scraps do not count)."""
    return sum(1 for c in comps if any(id(it) not in soft for it in c))


def _last_joint(it, k, mates):
    """Point on segment `it` nearest its free end k that keeps every joint of other copper on it (an
    anchor of other copper inside the track); None when nothing joins it away from its other end."""
    (ax, ay), (bx, by), r = it.geo
    if k == 0:
        (ax, ay), (bx, by) = (bx, by), (ax, ay)        # a = the joined end, b = the free end
    vx, vy = bx - ax, by - ay
    ln = math.hypot(vx, vy)
    if ln < 1e-6:
        return None
    far = 0.0
    for o in mates:
        for px, py in _anchors(o):
            if it.dist(px, py) <= 0.005:
                far = max(far, ((px - ax) * vx + (py - ay) * vy) / ln)
    if far <= r + 0.05:
        return None
    t = min(ln, far + 0.05) / ln
    return (ax + vx * t, ay + vy * t)


NN_BYTES = NX * NY
_ONES = int.from_bytes(b'\x01' * NN_BYTES, 'little')
_ZERO_TO_ONE = bytes([1] + [0] * 255)


def _bnot_or(maps):
    """bytearray 1 where every map is 0."""
    acc = 0
    for m in maps:
        acc |= int.from_bytes(m, 'little')
    return bytearray((acc ^ _ONES).to_bytes(NN_BYTES, 'little'))


def _band_not(a, maps):
    """int with byte 1 where a is 1 and every map is 0."""
    acc = 0
    for m in maps:
        acc |= int.from_bytes(m, 'little')
    return int.from_bytes(a, 'little') & (acc ^ _ONES)
