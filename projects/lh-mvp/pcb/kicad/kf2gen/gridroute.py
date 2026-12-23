"""Grid router: A* on a 0.2 mm grid over the signal layers L1 (horizontal), L3 (vertical) and L6
(horizontal) for every connection the scripted copper leaves open. Vias are through vias; a layer
change costs VIA_COST, so a net stays on L1 unless a long run or a crossing pays for the via.

It works in KiCad millimetres (y down). Obstacles are inflated per net-class pair: 0.2 mm
default clearance, 0.5 mm between 24/12 V power copper and 3.3 V logic (PELV rule), 2 mm between
field-side input nets and logic, 2 mm around the photoMOS contacts and 1 mm around CHASSIS copper.
"""

import heapq
import math
from array import array

import pcbnew

from . import planes

G = 0.2
GRAVEYARD = []   # removed board items stay referenced: their garbage collection breaks the SWIG type table
from .geom import OX as X0, OY as Y0, W as WB, H as HB  # noqa: E402
NX, NY = int(WB / G) + 1, int(HB / G) + 1
LAYERS = (pcbnew.F_Cu, pcbnew.In2_Cu, pcbnew.B_Cu)
NL = len(LAYERS)
POWER = ('PWR_IN', 'BR_8A', 'BR_5A', 'BR_3A', 'BR_2A', 'BR_1A', 'BR_05A')
WIDE_CLASSES = POWER + ('SUPPLY',)
PLANE_NETS = {'GND': pcbnew.In1_Cu, '+24V': pcbnew.In3_Cu, '+12V': pcbnew.In3_Cu, '3V3_SYS': pcbnew.In3_Cu}
PHOTOMOS = ('KF5_PB_A', 'KF5_PB_B')
CHASSIS = 'CHASSIS_H'       # one net per plated mounting hole
TRACK_W = 0.25
MARGIN = 0.1           # grid discretisation and diagonal steps
VIA_CELLS = ((-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 0), (0, 1), (1, -1), (1, 0), (1, 1), (-2, 0), (2, 0), (0, -2),
             (0, 2))
VIA_D, VIA_DRILL = 0.6, 0.3
CLR = 0.2
# preferred directions: L1 and L6 horizontal, L3 vertical; moves against them cost more (less on L1, so
# short local connections stay on the part layer without a via), and a via costs VIA_COST cells
ANTI, ANTI_L1, DIAG, VIA_COST = 2.0, 1.4, 1.6, 24.0
# nets routed on L3 by preference (the I2C bus): moves on L1/L6 cost this factor more
L3_NETS = ('I2C_SDA', 'I2C_SCL', 'I2C_UP_SDA', 'I2C_UP_SCL')
L3_BIAS = 2.5
RESV_LEN, RESV_HALF, RESV_COST = 8.0, 0.4, 4.0


def _move_costs(horizontal, anti):
    out = {}
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            if di or dj:
                if di and dj:
                    out[(di, dj)] = 1.414 * DIAG
                elif (dj == 0) == horizontal:
                    out[(di, dj)] = 1.0
                else:
                    out[(di, dj)] = anti
    return out


MOVE_COST = (_move_costs(True, ANTI_L1), _move_costs(False, ANTI), _move_costs(True, ANTI))
ESC_OUT = (0.45, 0.85, 1.25, 1.65)   # escape points beyond the end of a fine-pitch pad, along its axis
CORE = 0.11                          # cells this close to a pad's own lane axis stay open for its net
SPATIAL = 1.0                        # mm per cell of the item index used for exact clearance checks


from .gridgeom import Item, _anchors, _near_box, _pad_item, _poly_dist, _same_dir, _touch, mm  # noqa: E402,F401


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
        self.halo = {k: {L: bytearray(NX * NY) for L in LAYERS} for k in ('pwr', 'logic', 'field', 'logic2', 'pmos', 'chas')}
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
        if net != o.net and (net.startswith(CHASSIS) or o.net.startswith(CHASSIS)):
            n = max(n, 1.0)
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
        if it.net.startswith(CHASSIS):
            halos.append(('chas', 1.0 + TRACK_W / 2 + MARGIN))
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
                        'pmos': tuple(self.base), 'chas': tuple(self.base)}.get(name, ())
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
            anchor = {}
            for a, it in enumerate(its):
                if len(it.layers) != NL:
                    continue
                bx = it.bbox()
                cx, cy = (bx[0] + bx[2]) / 2, (bx[1] + bx[3]) / 2
                if not planes.covers_k(net, cx, cy, 0.5):
                    continue
                # vias and through-hole pads on the same plane area are joined through it
                key = planes.region_k(net, cx, cy)
                if key not in anchor:
                    anchor[key] = a
                else:
                    parent[find(a)] = find(anchor[key])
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
        if not net.startswith(CHASSIS) and self.halo['chas'][L][k]:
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
        if not net.startswith(CHASSIS):
            bad.append(self.halo['chas'][L])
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
        out = [bytearray(m) for m in base]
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

    def route(self, net, src, dst, max_nodes=3000000, window=None, soft=False, via_goal=False, width=TRACK_W):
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
        via_cost = VIA_COST * (2.0 if cls in POWER else 1.0)
        bias = (L3_BIAS, 1.0, L3_BIAS) if net in L3_NETS else (1.0, 1.0, 1.0)
        hist = getattr(self, 'hist', {})
        resv = self.resv
        own_resv = self.resv_own.get(net, ())
        own_l = tuple(self.own[L] for L in LAYERS)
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
            lb = bias[li]
            for di, dj, c in dirs:
                ii, jj = i + di, j + dj
                if ii < 0 or jj < 0 or ii >= NX or jj >= NY:
                    continue
                k = jj * NX + ii
                if not fm[k]:
                    continue
                if di and dj and not (fm[j * NX + ii] and fm[jj * NX + i]):
                    continue
                ng = gcost + mcost[(di, dj)] * lb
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
            ng = gcost + via_cost
            vfree = None
            for lj in range(NL):
                if lj == li:
                    continue
                t = lj * NN + rest
                if ng < best.get(t, 1e18):
                    if vfree is None:
                        vfree = self._via_free(free, i, j)
                    if not vfree:
                        break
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
            for m in free:
                if m[k] != 1:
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
