"""Routing on six layers: scripted power copper first, then the grid router for everything else.

Scripted: L1 pours for each input stage (connector, TVS and choke input as one pour per line, the
filtered line from the choke to the MOSFET sources, the drain tab with a via array to its L4 plane,
a via grid under the choke's 0 V pad); the RF bond of every mounting hole to its capacitors (and
X42 pin 5 to H5 on L6); via grids under the exposed pads; the PROFET output pins joined on their
pads; the fans from the PROFET logic pins to their resistors (profet_fans.py); a via beside every
SMD pad of a plane net (GND to L2/L5, +24V, +12V and 3V3_SYS to the L4 split); a stub and via only
for fine-pitch IC pins whose net leaves the neighbourhood (signal_fanout.py).
The grid router (gridroute.py, gridcomplete.py) then routes on L1, L3 and L6: branch and supply
nets at class width first, the long logic nets, then the rest with rip-up; tracks that still break
a rule are removed and routed again.
"""

import math
import os
import re
import subprocess

import pcbnew

from . import planes
from .gridroute import GRAVEYARD

from .route_tools import Copper
from .geom import from_k
from .project import NETCLASSES

WIDTH = {}
for _name, _w, _c, _vd, _vdr, _nets, _desc in NETCLASSES:
    for _n in _nets:
        WIDTH[_n] = _w


def width_of(net):
    if net in WIDTH:
        return WIDTH[net]
    for pat, w in WIDTH.items():
        if '?' in pat and re.fullmatch(pat.replace('+', r'\+').replace('?', '.'), net):
            return w
    return 0.4


def via_grid(c, net, cx, cy, xs, ys, dia=0.6, drill=0.3):
    for dx in xs:
        for dy in ys:
            c.via(net, cx + dx, cy + dy, dia, drill)


def _zone(c, net, pts, layer=pcbnew.F_Cu, priority=6):
    """Copper pour of a power node on L1 (solid pad connection)."""
    from .pcb_build import zone
    return zone(c.b, c.net(net), layer, pts, priority=priority, clearance=0.25, min_width=0.25, thermal=False,
                name='%s pour' % net)


def _rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def _zones(c, net, rects):
    """A pour made of rectangles (one zone each, rising priority so their overlaps are not flagged):
    the grid router sees each one at its true extent."""
    for k, r in enumerate(rects):
        _zone(c, net, _rect(*r), priority=6 + k)


def _pad_box(c, ref, num, grow=0.3):
    p = c.pad_obj(ref, num)
    bb = p.GetBoundingBox()
    x0, y1 = from_k(pcbnew.VECTOR2I(bb.GetLeft(), bb.GetTop()))
    x1, y0 = from_k(pcbnew.VECTOR2I(bb.GetRight(), bb.GetBottom()))
    return (x0 - grow, y0 - grow, x1 + grow, y1 + grow)


def _hull(boxes):
    return _rect(min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))


def _hull_rect(boxes):
    return (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))


INPUTS = (('X01', 'D1', 'L4', 'Q1', 'C3', 'U1'), ('X02', 'D2', 'L5', 'Q2', 'C6', 'U2'))


def input_stage(c):
    """Per input (pcb_place_power geometry): the line and the 0 V of the connector, the TVS and the
    choke input as one pour each; the filtered line from the choke output down to the MOSFET
    sources; the drain tab with a via array to the L4 plane; a via grid under the choke's 0 V pad."""
    for cid, tvs, cmc, fet, ycap, ctl in INPUTS:
        fp = c.fps[cid]
        raw = c.pad_obj(cmc, 1).GetNetname()
        gnd_in = c.pad_obj(cmc, 2).GetNetname()
        filt = c.pad_obj(cmc, 4).GetNetname()
        for net, tnum, cnum in ((raw, '1', 1), (gnd_in, '2', 2)):
            boxes = [_pad_box(c, cid, p.GetNumber()) for p in fp.Pads() if p.GetNetname() == net]
            boxes += [_pad_box(c, tvs, tnum), _pad_box(c, cmc, cnum)]
            _zone(c, net, _rect(*_hull_rect(boxes)))
        p4 = _pad_box(c, cmc, 4, grow=0.0)
        src = [_pad_box(c, fet, n, grow=0.0) for n in (1, 2, 3)]
        gate = _pad_box(c, fet, 4, grow=0.0)
        x_right = gate[0] - 0.45
        # the filtered line also runs under the choke body, between its pad rows, to the Y capacitor
        yb = _pad_box(c, ycap, 1, grow=0.0)
        band = (min(yb[0], p4[0]), yb[1] - 0.3, max(yb[2], x_right), yb[3] + 0.3)
        _zones(c, filt, [(min(b[0] for b in src) - 0.3, p4[1], x_right, max(b[3] for b in src) + 0.2),
                         (p4[0], p4[1], x_right, p4[3]), band])
        rail = c.pad_obj(fet, 5).GetNetname()
        x0, y0, x1, y1 = _pad_box(c, fet, 5, grow=0.4)
        x1 -= 0.4                       # flush with the tab toward the controller: its 0 V pin takes a via there
        _zone(c, rail, _rect(x0, y0, x1, y1))
        for x in (x0 + 0.8, (x0 + x1) / 2, x1 - 0.8):
            for y in (y0 + 0.8, (y0 + y1) / 2, y1 - 0.8):
                c.via(rail, x, y, 0.8, 0.4)
        # the controller's anode (pin 3) takes the filtered line from a via in the pour over L6, under
        # the MOSFET gate and its run to the controller; EN (pin 6) is tied to pin 3 under the body
        ax, ay = x_right - 0.6, gate[1] - 0.6
        u3, u6 = c.pad(ctl, 3), c.pad(ctl, 6)
        u3b = _pad_box(c, ctl, 3, grow=0.0)
        bx, by = u3[0], u3b[1] - 0.75
        c.via(filt, ax, ay)
        c.via(filt, bx, by)
        c.track(filt, [(ax, ay), (bx, by)], 0.3, layer='B')
        c.track(filt, [(bx, by), u3], 0.3)
        ux = c.pos(ctl)[0]
        c.track(filt, [u3, (ux, u3[1]), (ux, u6[1]), u6], 0.25)
        gx0, gy0, gx1, gy1 = _pad_box(c, cmc, 3, grow=0.0)
        for x in (gx0 + 0.6, gx1 - 0.6):
            for y in (gy0 + 0.6, gy1 - 0.6):
                c.via('GND', x, y)


def _bond_path(obs, a, b, net, width, layer):
    """A straight or L-shaped track from a to b on one outer layer, 1 mm from other nets' copper."""
    import math
    half = width / 2
    for pts in ([a, b], [a, (b[0], a[1]), b], [a, (a[0], b[1]), b]):
        ok = True
        for p, q in zip(pts, pts[1:]):
            n = max(2, int(math.hypot(q[0] - p[0], q[1] - p[1]) / 0.1))
            for i in range(n + 1):
                t = i / n
                if not obs.free(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, half, net, 1.0, layer):
                    ok = False
                    break
            if not ok:
                break
        if ok:
            return pts
    return None


def chassis_bonds(c, log=print):
    """Each mounting hole (net CHASSIS_Hn) to the CHASSIS pads of its capacitors and shield pins:
    1 mm tracks, 1 mm from other nets, nearest target first and each from the closest point already
    joined; SMD pads on L1, through-hole pins on L6 where L1 is taken."""
    import math
    from .pcb_finish import Obstacles
    obs = Obstacles(c.b)
    failed = []
    for fp in c.b.GetFootprints():
        ref = fp.GetReference()
        if not ref.startswith('H') or not fp.Pads():
            continue
        net = list(fp.Pads())[0].GetNetname()
        if not net.startswith('CHASSIS'):
            continue
        joined = [(from_k(fp.GetPosition()), True)]            # (point, through-hole)
        targets = [(from_k(p.GetPosition()), p.GetAttribute() != pcbnew.PAD_ATTRIB_SMD, o.GetReference(), p.GetNumber())
                   for o in c.b.GetFootprints() if o is not fp for p in o.Pads() if p.GetNetname() == net]
        stuck = []
        while targets:
            targets.sort(key=lambda t: min(math.hypot(t[0][0] - j[0][0], t[0][1] - j[0][1]) for j in joined))
            (tx, ty), tht, oref, num = item = targets.pop(0)
            done = False
            for (jx, jy), jtht in sorted(joined, key=lambda j: math.hypot(tx - j[0][0], ty - j[0][1])):
                layers = ['F'] + (['B'] if tht and jtht else [])
                for layer in layers:
                    pts = _bond_path(obs, (jx, jy), (tx, ty), net, 1.0, layer)
                    if pts:
                        c.track(net, pts, 1.0, layer=layer)
                        for a, b in zip(pts, pts[1:]):
                            obs.items.append((layer, 'seg', (a, b, 0.5), net))
                            for key in obs._cells(obs.items[-1]):
                                obs.grid.setdefault(key, []).append(obs.items[-1])
                        done = True
                        break
                if done:
                    break
            if done:
                joined.append(((tx, ty), tht))
                targets += stuck              # a new joined point may reach the ones that failed so far
                stuck = []
            else:
                stuck.append(item)
        failed += ['%s-%s.%s' % (ref, t[2], t[3]) for t in stuck]
    log('chassis bonds: %s' % ('all joined' if not failed else 'open ' + ', '.join(failed)))


def exposed_pads(c):
    """Via grids under the exposed pads: PROFET tabs to their supply plane, controller pads to GND."""
    for ref, num in (('U20', '15'), ('U21', '15'), ('U22', '15'), ('U24', '15'), ('U3', '9')):
        p = c.pad_obj(ref, num)
        net = p.GetNetname()
        x0, y0, x1, y1 = _pad_box(c, ref, num, grow=0.0)
        w, h = x1 - x0, y1 - y0
        nx = max(1, int((w - 0.6) / 1.2) + 1)
        ny = max(1, int((h - 0.6) / 1.2) + 1)
        for i in range(nx):
            for j in range(ny):
                x = (x0 + x1) / 2 + (i - (nx - 1) / 2) * min(1.2, (w - 0.6) / max(nx - 1, 1))
                y = (y0 + y1) / 2 + (j - (ny - 1) / 2) * min(1.2, (h - 0.6) / max(ny - 1, 1))
                c.via(net, x, y)


def _two_pad(c, a, b):
    """The two-pad part joining nets a and b, and its pad on each."""
    for ref, fp in c.fps.items():
        pads = list(fp.Pads())
        if len(pads) == 2 and {p.GetNetname() for p in pads} == {a, b}:
            on = {p.GetNetname(): from_k(p.GetPosition()) for p in pads}
            return on[a], on[b]
    raise KeyError((a, b))


# pins tied to a neighbour pin or a hand-placed escape (none on rev 0.3; kept for plane_fanout)
TIE_OFFS = ()
TIE_PATHS = ()
ESCAPES = ()
TIED = ({(ref, a) for ref, a, _ in TIE_OFFS} | {(t[0], t[1]) for t in TIE_PATHS} |
        {(e[0], e[1]) for e in ESCAPES})


def tie_offs(c):
    """Pins held at a rail joined to a neighbour pin of the same net across the part body, so the
    fine-pitch pin needs no via between its neighbours; the pin-to-capacitor ties; then the
    hand-placed escapes."""
    for ref, a, b in TIE_OFFS:
        c.track(c.pad_obj(ref, a).GetNetname(), [c.pad(ref, a), c.pad(ref, b)], 0.2)
    for ref, num, path, ref2, num2 in TIE_PATHS:
        x, y = c.pad(ref, num)
        c.track(c.pad_obj(ref, num).GetNetname(), [(x, y)] + [(x + dx, y + dy) for dx, dy in path] +
                [c.pad(ref2, num2)], 0.25)
    for ref, num, path, width in ESCAPES:
        net = c.pad_obj(ref, num).GetNetname()
        x, y = c.pad(ref, num)
        pts = [(x, y)] + [(x + dx, y + dy) for dx, dy in path]
        c.track(net, pts, width)
        c.via(net, *pts[-1])


def _num_of(c, ref, net):
    for p in c.fps[ref].Pads():
        if p.GetNetname() == net:
            return p.GetNumber()
    raise KeyError((ref, net))


def _bar(c, ref, pins, width=0.4):
    pts = [c.pad(ref, p) for p in pins]
    net = c.pad_obj(ref, pins[0]).GetNetname()
    c.track(net, [pts[0], pts[-1]], width)
    return net, pts[len(pts) // 2]


def profet_bars(c):
    for ic in ('U20', 'U21', 'U22', 'U24'):
        for pins in ((8, 9, 10), (12, 13, 14)):
            _bar(c, ic, pins)


def pre_route(board):
    c = Copper(board)
    input_stage(c)
    exposed_pads(c)
    tie_offs(c)
    chassis_bonds(c)
    profet_bars(c)
    from .profet_fans import logic_fan
    for ic in ('U20', 'U21', 'U22', 'U24'):
        logic_fan(c, ic)
    pcbnew.ZONE_FILLER(board).Fill(board.Zones())
    fanned = plane_fanout(board)
    from .signal_fanout import fanout
    fanout(board)
    plane_fanout(board, modes=('narrow', 'dogleg'), skip=fanned)


# ---------------------------------------------------------------------------------
def _drc_offenders(pcb, workdir):
    """UUIDs of unlocked tracks/vias in clearance, edge or keep-out violations (to be routed again)."""
    import json
    rpt = os.path.join(workdir, 'drc.json')
    subprocess.run(['kicad-cli', 'pcb', 'drc', '--format', 'json', '--severity-error', '-o', rpt, pcb],
                   capture_output=True)
    data = json.load(open(rpt))
    bad = set()
    for v in data.get('violations', []):
        if v.get('type') not in ('clearance', 'copper_edge_clearance', 'items_not_allowed', 'hole_clearance',
                                 'tracks_crossing', 'shorting_items', 'track_width'):
            continue
        for it in v.get('items', []):
            d = it.get('description', '')
            if d.startswith(('Track', 'Via')):
                bad.add(it.get('uuid'))
    return bad


def unconnected_nets(pcb, workdir):
    """Names of the nets KiCad's DRC reports as not fully connected."""
    import json
    rpt = os.path.join(workdir, 'drc_unconnected.json')
    subprocess.run(['kicad-cli', 'pcb', 'drc', '--format', 'json', '--severity-error', '-o', rpt, pcb],
                   capture_output=True)
    nets = set()
    for v in json.load(open(rpt)).get('unconnected_items', []):
        for it in v.get('items', []):
            m = re.search(r'\[(.+?)\]', it.get('description', ''))
            if m:
                nets.add(m.group(1))
    return sorted(nets)


def route(here, workdir=None, log=print):
    from . import gridcomplete, gridroute
    pcb = os.path.join(here, 'kf2.kicad_pcb')
    workdir = workdir or os.path.join(here, 'build')
    os.makedirs(workdir, exist_ok=True)
    board = pcbnew.LoadBoard(pcb)
    pre_route(board)
    pcbnew.ZONE_FILLER(board).Fill(board.Zones())
    board.Save(pcb)
    board = pcbnew.LoadBoard(pcb)
    local = gridcomplete.local_nets(board)
    log('grid router: %d local nets first (pin to its resistor or capacitor)' % len(local))
    gridcomplete.complete(board, width_of, log=log, max_rounds=2, max_ripups=10, windows=False, only=local)
    r = gridroute.Router(board)
    # branch and supply nets at class width, and the plane-net pins off their plane
    wide = sorted(n for n, c in r.cls.items() if c in gridroute.WIDE_CLASSES or n in gridroute.PLANE_NETS)
    log('grid router: %d branch, supply and plane nets first' % len(wide))
    gridcomplete.complete(board, width_of, log=log, max_rounds=2, max_ripups=20, windows=False, only=wide)
    longs = gridcomplete.long_nets(board)
    log('grid router: %d long logic nets' % len(longs))
    gridcomplete.complete(board, width_of, log=log, max_rounds=2, max_ripups=40, windows=False, only=longs)
    log('grid router: all nets')
    left = gridcomplete.complete(board, width_of, log=log)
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
        log('DRC pass %d: %d offending tracks/vias removed' % (attempt + 1, removed))
        if not removed and not left:
            break
        left = gridcomplete.complete(board, width_of, log=log)
        pcbnew.ZONE_FILLER(board).Fill(board.Zones())
        board.Save(pcb)
    log('routing done; nets still open: %s' % left)
    return left


# ---------------------------------------------------------------------------------
PLANE_NETS = {'GND': 0.3, '+24V': 0.55, '+12V': 0.55, '3V3_SYS': 0.3}


def _seg_free(obs, a, b, half, net, clearance):
    import math
    n = max(2, int(math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1))
    for i in range(n + 1):
        t = i / n
        if not obs.free(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, half, net, clearance):
            return False
    return True


def plane_fanout(board, modes=('straight',), skip=()):
    """A via beside every SMD pad of the plane nets (GND on L2 and L5, +24V, +12V and 3V3_SYS on L4).
    modes 'narrow' and 'dogleg' serve the fine-pitch pins only, after the signal fanout has taken its
    escapes; skip holds the pads an earlier pass connected. Returns the pads connected here."""
    import math
    from .pcb_finish import Obstacles
    from .geom import from_k, W, H
    keep = []
    for z in board.Zones():
        if z.GetIsRuleArea():
            bb = z.GetBoundingBox()
            x0, y1 = from_k(pcbnew.VECTOR2I(bb.GetLeft(), bb.GetTop()))
            x1, y0 = from_k(pcbnew.VECTOR2I(bb.GetRight(), bb.GetBottom()))
            keep.append((x0, y0, x1, y1))
    obs = Obstacles(board)
    c = Copper(board)
    holes = [from_k(t.GetPosition()) + (pcbnew.ToMM(t.GetDrillValue()) / 2,) for t in board.GetTracks()
             if t.GetClass() == 'PCB_VIA']
    for fp in board.GetFootprints():
        for p in fp.Pads():
            if p.GetAttribute() in (pcbnew.PAD_ATTRIB_PTH, pcbnew.PAD_ATTRIB_NPTH):
                holes.append(from_k(p.GetPosition()) + (pcbnew.ToMM(p.GetDrillSize().x) / 2,))
    done = failed = 0
    fanned = set()
    for fp in board.GetFootprints():
        fcx, fcy = from_k(fp.GetPosition())
        for p in fp.Pads():
            net = p.GetNetname()
            if net not in PLANE_NETS or p.GetAttribute() != pcbnew.PAD_ATTRIB_SMD:
                continue
            px, py = from_k(p.GetPosition())
            if not planes.covers(net, px, py, 1.5):
                continue                       # off its plane: the router connects it by track
            bb = p.GetBoundingBox()
            hw = pcbnew.ToMM(bb.GetWidth()) / 2
            hh = pcbnew.ToMM(bb.GetHeight()) / 2
            if hw > 1.2 and hh > 1.2:
                continue                       # exposed pads and big pads carry their own vias
            if any(obs_via_on(board, px, py, hw, hh, net) for _ in [0]):
                continue
            pkey = (fp.GetReference(), p.GetNumber())
            if pkey in TIED or pkey in skip:
                continue                       # tied to a neighbour pin that carries the via
            clr = PLANE_NETS[net]
            ang0 = math.atan2(py - fcy, px - fcx) if (px, py) != (fcx, fcy) else 0.0
            # the pad's own long axis, pointing away from the part, is tried first
            if hw > hh * 1.4:
                axis = 0.0 if px >= fcx else math.pi
            elif hh > hw * 1.4:
                axis = math.pi / 2 if py >= fcy else -math.pi / 2
            else:
                axis = ang0
            angles = [axis] + [ang0 + (k // 2) * (math.pi / 8) * (1 if k % 2 == 0 else -1) for k in range(16)]
            # a 0.3 mm stub straight from the pad; for fine-pitch pins also a 0.2 mm stub at the plain
            # clearance, and a dogleg that leaves along the pad axis before it turns to the via
            fine = min(hw, hh) < 0.25
            if 'straight' not in modes and not fine:
                continue
            path = None
            for mode in modes:
                if mode != 'straight' and not fine:
                    continue
                half, sclr = (0.15, max(clr, 0.2)) if mode == 'straight' else (0.1, 0.2)
                start = (px, py)
                if mode == 'dogleg':
                    reach = abs(math.cos(axis)) * hw + abs(math.sin(axis)) * hh + 0.1
                    start = (px + reach * math.cos(axis), py + reach * math.sin(axis))
                for a in angles:
                    for dist in (0.0, 0.4, 0.9, 1.5):
                        if mode == 'dogleg':
                            r = 0.55 + dist
                            vx, vy = start[0] + r * math.cos(a), start[1] + r * math.sin(a)
                        else:
                            r = abs(math.cos(a)) * hw + abs(math.sin(a)) * hh + 0.55 + dist
                            vx, vy = px + r * math.cos(a), py + r * math.sin(a)
                        if not (1.0 < vx < W - 1.0 and 1.0 < vy < H - 1.0):
                            continue
                        if any(k0[0] - 0.4 <= vx <= k0[2] + 0.4 and k0[1] - 0.4 <= vy <= k0[3] + 0.4 for k0 in keep):
                            continue
                        if not obs.free(vx, vy, 0.3, net, clr):
                            continue
                        if any(math.hypot(vx - hx, vy - hy) < hr + 0.15 + 0.3 for hx, hy, hr in holes):
                            continue                   # drill to drill 0.3 mm, same net included
                        pts = [(px, py)] + ([start] if mode == 'dogleg' else []) + [(vx, vy)]
                        if not all(_seg_free(obs, a0, b0, half, net, sclr) for a0, b0 in zip(pts, pts[1:])):
                            continue
                        path = pts
                        break
                    if path:
                        break
                if path:
                    break
            if not path:
                failed += 1
                continue
            vx, vy = path[-1]
            c.track(net, path, 2 * half)
            c.via(net, vx, vy)
            holes.append((vx, vy, 0.15))
            obs.items.append((None, 'circle', (vx, vy, 0.3), net))
            for a0, b0 in zip(path, path[1:]):
                obs.items.append(('F', 'seg', (a0, b0, half), net))
            for it in obs.items[-len(path):]:
                for key in obs._cells(it):
                    obs.grid.setdefault(key, []).append(it)
            done += 1
            fanned.add(pkey)
    print('plane fanout (%s): %d vias, %d pads left to the router' % ('+'.join(modes), done, failed))
    return fanned


def obs_via_on(board, px, py, hw, hh, net):
    """True if a via of the same net already sits on or touches the pad."""
    from .geom import from_k
    for t in board.GetTracks():
        if t.GetClass() == 'PCB_VIA' and t.GetNetname() == net:
            vx, vy = from_k(t.GetPosition())
            if abs(vx - px) <= hw + 0.3 and abs(vy - py) <= hh + 0.3:
                return True
    return False
