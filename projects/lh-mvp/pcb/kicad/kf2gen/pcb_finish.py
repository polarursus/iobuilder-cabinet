"""After routing: thermal relief settings, via tidy-up, silkscreen tidy, dangling copper removal."""

import math
import os

import pcbnew

from .gridroute import GRAVEYARD

from .geom import from_k, to_k, W, H
from .pcb_build import zone, rect

MM = pcbnew.FromMM
FULL_CONNECT = {('X01', '1'), ('X01', '2'), ('X02', '1'), ('X02', '2'), ('F13', '1'), ('X14', '2')}


class Obstacles:
    """Copper of all nets per layer for the stitching-via search (bounding boxes and segments)."""

    def __init__(self, board):
        self.items = []    # (layer or None for all, kind, geometry, net)
        for fp in board.GetFootprints():
            for p in fp.Pads():
                bb = p.GetBoundingBox()
                x0, y1 = from_k(pcbnew.VECTOR2I(bb.GetLeft(), bb.GetTop()))
                x1, y0 = from_k(pcbnew.VECTOR2I(bb.GetRight(), bb.GetBottom()))
                layer = None if p.GetAttribute() in (pcbnew.PAD_ATTRIB_PTH, pcbnew.PAD_ATTRIB_NPTH) else 'F'
                self.items.append((layer, 'box', (x0, y0, x1, y1), p.GetNetname()))
        for t in board.GetTracks():
            if t.GetClass() == 'PCB_VIA':
                x, y = from_k(t.GetPosition())
                self.items.append((None, 'circle', (x, y, pcbnew.ToMM(t.GetWidth()) / 2), t.GetNetname()))
            else:
                a, b = from_k(t.GetStart()), from_k(t.GetEnd())
                layer = {pcbnew.F_Cu: 'F', pcbnew.B_Cu: 'B'}.get(t.GetLayer(), 'I')
                self.items.append((layer, 'seg', (a, b, pcbnew.ToMM(t.GetWidth()) / 2), t.GetNetname()))
        self.grid = {}
        for it in self.items:
            for key in self._cells(it):
                self.grid.setdefault(key, []).append(it)

    @staticmethod
    def _bbox(it):
        kind, g = it[1], it[2]
        if kind == 'box':
            return g
        if kind == 'circle':
            return (g[0] - g[2], g[1] - g[2], g[0] + g[2], g[1] + g[2])
        (ax, ay), (bx, by), r = g
        return (min(ax, bx) - r, min(ay, by) - r, max(ax, bx) + r, max(ay, by) + r)

    def _cells(self, it):
        x0, y0, x1, y1 = self._bbox(it)
        for i in range(int(x0 // 5) - 1, int(x1 // 5) + 2):
            for j in range(int(y0 // 5) - 1, int(y1 // 5) + 2):
                yield (i, j)

    def free(self, x, y, r, net, clearance, layer=None):
        """layer 'F' or 'B': only copper on that layer (and through-hole items) counts."""
        mine = net.startswith('CHASSIS_H')
        for it in self.grid.get((int(x // 5), int(y // 5)), []):
            if it[3] == net:
                continue
            if layer is not None and it[0] is not None and it[0] != layer:
                continue
            need = max(clearance, 1.0) if mine or it[3].startswith('CHASSIS_H') else clearance
            kind, g = it[1], it[2]
            if kind == 'box':
                dx = max(g[0] - x, 0, x - g[2])
                dy = max(g[1] - y, 0, y - g[3])
                d = math.hypot(dx, dy)
            elif kind == 'circle':
                d = math.hypot(x - g[0], y - g[1]) - g[2]
            else:
                (ax, ay), (bx, by), rr = g
                vx, vy = bx - ax, by - ay
                ln2 = vx * vx + vy * vy
                t = 0 if ln2 == 0 else max(0, min(1, ((x - ax) * vx + (y - ay) * vy) / ln2))
                d = math.hypot(x - (ax + t * vx), y - (ay + t * vy)) - rr
            if d < r + need:
                return False
        return True


def stitching(board, pitch=10.0, keepouts=()):
    from . import gridroute
    obs = Obstacles(board)
    r = gridroute.Router(board)        # exact keep-out, hole and class clearance checks (field side 2 mm)
    have = [from_k(t.GetPosition()) for t in board.GetTracks()
            if t.GetClass() == 'PCB_VIA' and t.GetNetname() == 'GND']
    gnd = board.FindNet('GND')
    fz = [z for z in board.Zones() if not z.GetIsRuleArea() and z.GetNetname() == 'GND' and z.GetLayer() == pcbnew.F_Cu]
    bz = [z for z in board.Zones() if not z.GetIsRuleArea() and z.GetNetname() == 'GND' and z.GetLayer() == pcbnew.B_Cu]
    n = 0
    y = 3.0
    while y < H - 2.5:
        x = 3.0
        while x < W - 2.5:
            if any(k[0] <= x <= k[2] and k[1] <= y <= k[3] for k in keepouts):
                x += pitch
                continue
            p = to_k(x, y)
            on_f = any(z.HitTestFilledArea(pcbnew.F_Cu, p, MM(0.45)) for z in fz)
            on_b = any(z.HitTestFilledArea(pcbnew.B_Cu, p, MM(0.45)) for z in bz)
            kx, ky = pcbnew.ToMM(p.x), pcbnew.ToMM(p.y)
            if any(abs(hx - x) < 1.0 and abs(hy - y) < 1.0 for hx, hy in have):
                x += pitch
                continue                       # a GND via is already there (finish run again)
            if (on_f or on_b) and obs.free(x, y, 0.3, 'GND', 0.55) and r.via_clear('GND', 'SUPPLY', kx, ky):
                v = pcbnew.PCB_VIA(board)
                v.SetPosition(p)
                v.SetWidth(MM(0.6))
                v.SetDrill(MM(0.3))
                v.SetNet(gnd)
                v.SetLocked(True)              # the router's cleanup sees no copper on them and must leave them
                board.Add(v)
                n += 1
            x += pitch
        y += pitch
    return n


def edge_stitching(board, pitch=5.0, inset=1.6, log=print):
    """GND via fence 1.6 mm inside the board edge and along the inboard side of every edge connector
    body: ties L2 and L5 together where the cables come in. Spots taken by copper are skipped."""
    from . import gridroute
    from .silk_tidy import _silk_box
    obs = Obstacles(board)
    r = gridroute.Router(board)
    gnd = board.FindNet('GND')
    have = [from_k(t.GetPosition()) for t in board.GetTracks()
            if t.GetClass() == 'PCB_VIA' and t.GetNetname() == 'GND']
    from . import geom
    spots = []
    polys = [(geom.OUTLINE, 1)] + [(c, -1) for c in geom.CUTOUTS]
    for poly, sense in polys:
        for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
            ln = math.hypot(x2 - x1, y2 - y1)
            ux, uy = (x2 - x1) / ln, (y2 - y1) / ln
            nx, ny = -uy * sense, ux * sense             # into the board
            k = 1
            while k * pitch < ln - 2.0:
                t = k * pitch
                spots.append((x1 + ux * t + nx * inset, y1 + uy * t + ny * inset))
                k += 1
    spots = [(x, y) for x, y in spots if geom.on_board((x - 0.3, y - 0.3, x + 0.3, y + 0.3), 0.6)]
    for fp in board.GetFootprints():
        if not fp.GetReference().startswith('X'):
            continue
        b = _silk_box(fp)
        cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
        horiz = (b[2] - b[0]) >= (b[3] - b[1])
        if horiz:
            yy = b[3] + 1.2 if cy < H / 2 else b[1] - 1.2
            spots += [(b[0] + k * 4.0, yy) for k in range(int((b[2] - b[0]) / 4.0) + 1)]
        else:
            xx = b[2] + 1.2 if cx < W / 2 else b[0] - 1.2
            spots += [(xx, b[1] + k * 4.0) for k in range(int((b[3] - b[1]) / 4.0) + 1)]
    n = 0
    for x, y in spots:
        if any(abs(hx - x) < 1.2 and abs(hy - y) < 1.2 for hx, hy in have):
            continue
        p = to_k(x, y)
        kx, ky = pcbnew.ToMM(p.x), pcbnew.ToMM(p.y)
        if not (obs.free(x, y, 0.3, 'GND', 0.35) and r.via_clear('GND', 'SUPPLY', kx, ky)):
            continue
        v = pcbnew.PCB_VIA(board)
        v.SetPosition(p)
        v.SetWidth(MM(0.6))
        v.SetDrill(MM(0.3))
        v.SetNet(gnd)
        v.SetLocked(True)
        board.Add(v)
        have.append((x, y))
        obs.items.append((None, 'circle', (x, y, 0.3), 'GND'))
        for key in obs._cells(obs.items[-1]):
            obs.grid.setdefault(key, []).append(obs.items[-1])
        n += 1
    log('edge stitching: %d GND vias along the edges and the connectors' % n)
    return n


def _unconnected(board):
    board.BuildConnectivity()
    return board.GetConnectivity().GetUnconnectedCount(False)


def tidy_vias(board, log=print):
    """Drop signal vias that join copper on one layer only (fanout vias the route did not use) with
    their stubs, and one of two same-net vias whose drills come closer than 0.25 mm; KiCad's
    connectivity must stay as it is for every removal."""
    from .pcb_route import PLANE_NETS
    mm = pcbnew.ToMM
    base = _unconnected(board)
    tracks = [t for t in board.GetTracks() if t.GetClass() == 'PCB_TRACK']
    vias = [t for t in board.GetTracks() if t.GetClass() == 'PCB_VIA']
    pads = [(p, fp) for fp in board.GetFootprints() for p in fp.Pads()]

    def ends_at(t, v):
        r = mm(v.GetWidth(pcbnew.F_Cu)) / 2
        c = v.GetPosition()
        return any(math.hypot(mm(e.x - c.x), mm(e.y - c.y)) <= r for e in (t.GetStart(), t.GetEnd()))

    def try_remove(objs):
        for o in objs:
            board.Remove(o)
        if _unconnected(board) > base:
            for o in objs:
                board.Add(o)
            return False
        GRAVEYARD.extend(objs)
        return True

    seen, twins = set(), []
    for t in tracks:
        a, b = (t.GetStart().x, t.GetStart().y), (t.GetEnd().x, t.GetEnd().y)
        key = (t.GetNetname(), t.GetLayer(), t.GetWidth(), min(a, b), max(a, b))
        if key in seen:
            twins.append(t)
        seen.add(key)
    for t in twins:
        board.Remove(t)
        GRAVEYARD.append(t)
    tracks = [t for t in tracks if t not in twins]
    dropped = 0
    for v in vias:
        net = v.GetNetname()
        if net in PLANE_NETS:
            continue
        mine = [t for t in tracks if t.GetNetname() == net and ends_at(t, v)]
        layers = {t.GetLayer() for t in mine}
        tht = any(p.GetNetname() == net and p.GetAttribute() == pcbnew.PAD_ATTRIB_PTH and
                  p.HitTest(v.GetPosition()) for p, fp in pads)
        if len(layers) >= 2 or tht:
            continue
        # tracks meeting at the via stay joined end to end without it; a lone stub goes with it
        if try_remove([v]):
            dropped += 1
        elif try_remove([v] + mine):
            dropped += 1
            tracks = [t for t in tracks if t not in mine]
    loose = 0
    for _ in range(5):
        by_net = {}
        for o in board.GetTracks():
            by_net.setdefault(o.GetNetname(), []).append(o)
        free = [t for t in board.GetTracks() if t.GetClass() == 'PCB_TRACK' and _free_end(by_net, t, pads)]
        n = sum(1 for t in free if try_remove([t]))
        loose += n
        if not n:
            break
    doubled = 0
    vias = [t for t in board.GetTracks() if t.GetClass() == 'PCB_VIA']
    gone = set()
    for i, a in enumerate(vias):
        for b in vias[i + 1:]:
            if id(a) in gone or id(b) in gone or a.GetNetname() != b.GetNetname():
                continue
            pa, pb = a.GetPosition(), b.GetPosition()
            gap = math.hypot(mm(pa.x - pb.x), mm(pa.y - pb.y)) - (mm(a.GetDrillValue()) + mm(b.GetDrillValue())) / 2
            if gap < 0.25:
                victim = b if not b.IsLocked() or a.IsLocked() else a
                if try_remove([victim]):
                    gone.add(id(victim))
                    doubled += 1
    log('vias: %d unused fanout vias, %d doubled vias, %d duplicate and %d loose track pieces removed' % (
        dropped, doubled, len(twins), loose))


def _cut_tail(board, t, pads, base):
    """Shorten track t from its free end back to the last copper that joins it."""
    by_net = {t.GetNetname(): [o for o in board.GetTracks() if o.GetNetname() == t.GetNetname()]}
    ends = (t.GetStart(), t.GetEnd())
    free = [k for k, e in enumerate(ends) if _end_free(by_net, t, e, pads)]
    if len(free) != 1:
        return False
    k = free[0]
    fixed, loose = ends[1 - k], ends[k]
    vx, vy = loose.x - fixed.x, loose.y - fixed.y
    ln2 = float(vx * vx + vy * vy) or 1.0
    best = None
    for o in by_net[t.GetNetname()]:
        if o.m_Uuid == t.m_Uuid:
            continue
        pts = [o.GetPosition()] if o.GetClass() == 'PCB_VIA' else ([o.GetStart(), o.GetEnd()]
                                                                    if o.GetLayer() == t.GetLayer() else [])
        for q in pts:
            if t.HitTest(q, 0):
                u = ((q.x - fixed.x) * vx + (q.y - fixed.y) * vy) / ln2
                if 0.0 < u < 1.0 and (best is None or u > best[0]):
                    best = (u, q)
    if best is None:
        return False
    old = loose
    (t.SetStart if k == 0 else t.SetEnd)(best[1])
    if _unconnected(board) > base:
        (t.SetStart if k == 0 else t.SetEnd)(old)
        return False
    return True


def _end_free(by_net, t, e, pads):
    mm = pcbnew.ToMM
    net, layer = t.GetNetname(), t.GetLayer()
    for o in by_net.get(net, []):
        if o.m_Uuid == t.m_Uuid:
            continue
        if o.GetClass() == 'PCB_VIA':
            c = o.GetPosition()
            if math.hypot(mm(e.x - c.x), mm(e.y - c.y)) <= mm(o.GetWidth(pcbnew.F_Cu)) / 2:
                return False
        elif o.GetLayer() == layer and o.HitTest(e, 0):
            return False
    return not any(p.GetNetname() == net and p.IsOnLayer(layer) and p.HitTest(e, pcbnew.FromMM(0.01))
                   for p, fp in pads)


def _free_end(by_net, t, pads):
    """True when one end of track t touches no other copper of its net on its layer."""
    mm = pcbnew.ToMM
    net, layer = t.GetNetname(), t.GetLayer()
    for e in (t.GetStart(), t.GetEnd()):
        joined = False
        for o in by_net.get(net, []):
            if o.m_Uuid == t.m_Uuid:
                continue
            if o.GetClass() == 'PCB_VIA':
                c = o.GetPosition()
                joined = math.hypot(mm(e.x - c.x), mm(e.y - c.y)) <= mm(o.GetWidth(pcbnew.F_Cu)) / 2
            elif o.GetLayer() == layer:
                joined = o.HitTest(e, 0)
            if joined:
                break
        if not joined:
            joined = any(p.GetNetname() == net and p.IsOnLayer(layer) and p.HitTest(e, pcbnew.FromMM(0.01))
                         for p, fp in pads)
        if not joined:
            return True
    return False


def thermals(board):
    for fp in board.GetFootprints():
        ref = fp.GetReference()
        for p in fp.Pads():
            # the UP header GND pins sit between dense rows where a thermal relief keeps one spoke at most
            if (ref, p.GetNumber()) in FULL_CONNECT or (ref == 'J1' and p.GetNetname() == 'GND'):
                p.SetLocalZoneConnection(pcbnew.ZONE_CONNECTION_FULL)


class _Pos:
    def __init__(self, board):
        self.pos = {fp.GetReference(): from_k(fp.GetPosition()) + (fp.GetOrientationDegrees(),)
                    for fp in board.GetFootprints()}


def refresh_silk(board, design):
    from . import silk
    pos = _Pos(board)
    old = [d for d in board.GetDrawings()
           if d.GetLayer() in (pcbnew.F_SilkS, pcbnew.B_SilkS, pcbnew.F_Fab, pcbnew.Cmts_User)
           and d.GetClass() in ('PCB_TEXT', 'PCB_SHAPE')]
    for d in old:
        board.Remove(d)
        GRAVEYARD.append(d)
    silk.add(board, design, pos)


def fanout_l(board, log=print):
    """Second-chance plane fanout: out along the pad axis past the neighbouring pins, then to a free via spot."""
    from .pcb_route import PLANE_NETS, _seg_free
    from .route_tools import Copper
    from . import gridroute, planes
    r = gridroute.Router(board)
    obs = Obstacles(board)
    c = Copper(board)
    added = 0
    for net in PLANE_NETS:
        for comp in r.components(net):
            if any(len(it.layers) == gridroute.NL for it in comp) or len(comp) != 1 or comp[0].kind != 'rect':
                continue
            it = comp[0]
            x0, y0, x1, y1 = it.geo
            cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
            sx, sy = from_k(pcbnew.VECTOR2I(pcbnew.FromMM(cx), pcbnew.FromMM(cy)))
            if not planes.covers(net, sx, sy, 1.5):
                continue
            w, h = x1 - x0, y1 - y0
            axes = [(1, 0), (-1, 0)] if w > h else [(0, 1), (0, -1)]
            done = False
            for ax, ay in axes:
                for out in (0.6, 0.9, 1.3):
                    reach = (w if ax else h) / 2 + out
                    ax_pt = (cx + ax * reach, cy + ay * reach)
                    for k in range(16):
                        a = 2 * math.pi * k / 16
                        for d in (0.0, 0.7, 1.1, 1.6, 2.2):
                            vx, vy = ax_pt[0] + d * math.cos(a), ax_pt[1] + d * math.sin(a)
                            sv = from_k(pcbnew.VECTOR2I(pcbnew.FromMM(vx), pcbnew.FromMM(vy)))
                            if not obs.free(sv[0], sv[1], 0.3, net, 0.3):
                                continue
                            pa = from_k(pcbnew.VECTOR2I(pcbnew.FromMM(ax_pt[0]), pcbnew.FromMM(ax_pt[1])))
                            if not _seg_free(obs, (sx, sy), pa, 0.1, net, 0.2) or not _seg_free(obs, pa, sv, 0.1, net, 0.2):
                                continue
                            if r.holes[int(round((vy - gridroute.Y0) / gridroute.G)) * gridroute.NX +
                                       int(round((vx - gridroute.X0) / gridroute.G))]:
                                continue
                            c.track(net, [(sx, sy), pa, sv], 0.2)
                            c.via(net, sv[0], sv[1])
                            for itm in ((None, 'circle', (sv[0], sv[1], 0.3), net), ('F', 'seg', ((sx, sy), pa, 0.1), net),
                                        ('F', 'seg', (pa, sv, 0.1), net)):
                                obs.items.append(itm)
                                for key in obs._cells(itm):
                                    obs.grid.setdefault(key, []).append(itm)
                            done = True
                            break
                        if done:
                            break
                    if done:
                        break
                if done:
                    break
            added += done
    log('L-fanout: %d more plane vias' % added)


def repair(here, design=None, log=print):
    """Remove routed copper that breaks a rule and route the open connections again."""
    from . import gridcomplete
    from .pcb_route import _drc_offenders, unconnected_nets, width_of
    pcb = os.path.join(here, 'kf2.kicad_pcb')
    workdir = os.path.join(here, 'build')
    os.makedirs(workdir, exist_ok=True)
    left = None
    board = pcbnew.LoadBoard(pcb)
    fanout_l(board, log)
    pcbnew.ZONE_FILLER(board).Fill(board.Zones())
    board.Save(pcb)
    for attempt in range(3):
        bad = _drc_offenders(pcb, workdir)
        board = pcbnew.LoadBoard(pcb)
        removed = 0
        for t in list(board.GetTracks()):
            if t.m_Uuid.AsString() in bad and not t.IsLocked():
                board.Remove(t)
                GRAVEYARD.append(t)
                removed += 1
        log('repair %d: %d offending tracks/vias removed' % (attempt + 1, removed))
        left = gridcomplete.complete(board, width_of, log=log)
        pcbnew.ZONE_FILLER(board).Fill(board.Zones())
        board.Save(pcb)
        if not removed and not left:
            break
    # KiCad's connectivity is the reference: nets it still reports open are routed again from scratch
    for attempt in range(4):
        nets = unconnected_nets(pcb, workdir)
        log('KiCad: unconnected nets %s' % (nets or 'none'))
        if not nets:
            break
        board = pcbnew.LoadBoard(pcb)
        for t in list(board.GetTracks()):
            if t.GetNetname() in nets and not t.IsLocked():
                board.Remove(t)
                GRAVEYARD.append(t)
        left = gridcomplete.complete(board, width_of, log=log)
        pcbnew.ZONE_FILLER(board).Fill(board.Zones())
        board.Save(pcb)
    return left


def finish(here, design=None):
    pcb = os.path.join(here, 'kf2.kicad_pcb')
    board = pcbnew.LoadBoard(pcb)
    if design is not None:
        from .pcb_build import sync_meta, stand_in_models
        stand_in_models(board)
        refresh_silk(board, design)
        sync_meta(board, design, here)
        board.Save(pcb)
        board = pcbnew.LoadBoard(pcb)
    # six layers: L2 and L5 are solid GND planes, so L1 and L6 carry no ground pour and no stitching vias
    for z in board.Zones():
        if not z.GetIsRuleArea():
            z.SetThermalReliefSpokeWidth(MM(0.6))
            z.SetThermalReliefGap(MM(0.4))
            if z.GetZoneName() in ('GND top', 'GND bottom'):
                z.SetPadConnection(pcbnew.ZONE_CONNECTION_THT_THERMAL)
                z.SetIslandRemovalMode(pcbnew.ISLAND_REMOVAL_MODE_ALWAYS)
    thermals(board)
    tidy_vias(board, print)
    edge_stitching(board, log=print)
    from .silk_tidy import tidy
    tidy(board)
    filler = pcbnew.ZONE_FILLER(board)
    filler.Fill(board.Zones())
    board.Save(pcb)
    print('finish: zones filled, thermals set, silkscreen tidied')
    drop_dangling(pcb)


def drop_dangling(pcb):
    """Remove the tracks and vias KiCad's DRC reports as dangling, as long as nothing disconnects."""
    import json
    import subprocess
    import tempfile
    rpt = os.path.join(tempfile.mkdtemp(prefix='kf2-dangling-'), 'drc.json')
    subprocess.run(['kicad-cli', 'pcb', 'drc', '--format', 'json', '-o', rpt, pcb], capture_output=True)
    ids = set()
    for v in json.load(open(rpt)).get('violations', []):
        if v.get('type') in ('track_dangling', 'via_dangling'):
            ids.update(it.get('uuid') for it in v.get('items', []))
    if not ids:
        return
    board = pcbnew.LoadBoard(pcb)
    base = _unconnected(board)
    n = 0
    pads = [(p, fp) for fp in board.GetFootprints() for p in fp.Pads()]
    for t in list(board.GetTracks()):
        if t.m_Uuid.AsString() not in ids:
            continue
        board.Remove(t)
        if _unconnected(board) <= base:
            GRAVEYARD.append(t)
            n += 1
            continue
        board.Add(t)
        if t.GetClass() == 'PCB_TRACK' and _cut_tail(board, t, pads, base):
            n += 1
    pcbnew.ZONE_FILLER(board).Fill(board.Zones())
    board.Save(pcb)
    print('finish: %d dangling tracks and vias removed' % n)
