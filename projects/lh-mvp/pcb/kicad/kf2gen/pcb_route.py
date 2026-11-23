"""Routing: scripted power copper first, then the grid router for everything else.

Scripted (hand) routes: via arrays from the input MOSFET drains and the PROFET / buck exposed
pads to the inner planes, the PROFET output pins joined on their pads and run to their fuses
with the branch width, the full fuse-to-connector paths of the wide branches (5 A and 3.15 A)
with their TVS, LED and sense taps, the fans from the PROFET logic pins to their resistors
(profet_fans.py), a via beside every SMD pad of the plane nets, and a stub and via for every
logic pin of the fine-pitch ICs (signal_fanout.py).
The grid router (gridroute.py, gridcomplete.py) then routes the branch and supply nets at class
width, the long logic nets, and the rest, with rip-up; tracks that still break a rule are removed
and routed again.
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

BUS_Y = 41.0                 # level of the PROFET-to-fuse runs above the bottom fuse row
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


def input_stage(c):
    """Drain zones to the L3 planes, LM74700 pins, and short ground paths of the input stage."""
    for x in (31.0, 32.2, 33.4, 34.6, 35.8, 37.0, 38.2):
        c.via('+24V', x, 48.2, 0.8, 0.4)
        c.via('+12V', x, 28.5, 0.8, 0.4)
    for x in (35.4, 36.6, 37.8, 39.0):
        c.via('+24V', x, 40.6, 0.8, 0.4)
        c.via('+12V', x, 20.9, 0.8, 0.4)
    for dy, vin, vout, u, q, cap in ((0.0, '+24V_IN', '+24V', 'U1', 'Q1', 'U1_VCAP'),
                                     (-19.7, '+12V_IN', '+12V', 'U2', 'Q2', 'U2_VCAP')):
        anode, gate, cathode = c.pad(u, 6), c.pad(u, 5), c.pad(u, 4)
        vcap, gnd, en = c.pad(u, 1), c.pad(u, 2), c.pad(u, 3)
        qg = c.pad(q, 4)
        ccap = _part_on(c, 'C', cap, vin)
        cv, ca = _pad_of_net(c, ccap, cap), _pad_of_net(c, ccap, vin)
        c.track(q + '_GATE', [gate, (gate[0], 39.4 + dy), (qg[0] + 1.15, 39.4 + dy), (qg[0], 40.55 + dy), qg], 0.3)
        c.track(vout, [cathode, (cathode[0], 41.3 + dy)], 0.4)
        c.track(vin, [anode, (anode[0] - 1.35, anode[1]), ca], 0.4)
        c.track(vin, [ca, (27.4, ca[1]), (27.4, 43.2 + dy)], 0.5)
        c.track(vin, [en, (en[0] + 0.75, en[1] - 0.76), (en[0] + 0.75, 33.8 + dy), (27.9, 33.8 + dy), (27.9, ca[1])], 0.3)
        c.track(cap, [vcap, cv], 0.3)
        c.track('GND', [gnd, (gnd[0], 34.6 + dy)], 0.4)
        c.via('GND', gnd[0], 34.6 + dy)
    # ground vias right at the input TVS, bulk and input capacitors
    for ref, num in (('D1', 2), ('D2', 2), ('C1', 2), ('C3', 2), ('C2', 2), ('C4', 2)):
        x, y = c.pad(ref, num)
        if ref in ('D1', 'D2'):
            for dx in (-0.8, 0.0, 0.8):
                c.via('GND', x + dx, y - 2.3, 0.8, 0.4)
            c.track('GND', [(x, y), (x, y - 2.3)], 1.5)
        elif ref in ('C1', 'C3'):
            for dy2 in (-1.2, 0.0, 1.2):
                c.via('GND', x + 2.6, y + dy2, 0.8, 0.4)
            c.track('GND', [(x, y), (x + 2.6, y)], 1.5)
            c.track('GND', [(x + 2.6, y - 1.2), (x + 2.6, y + 1.2)], 0.8)
        else:
            c.via('GND', x + 1.7, y, 0.8, 0.4)
            c.track('GND', [(x, y), (x + 1.7, y)], 0.8)
    for ref in ('C2', 'C4'):
        x, y = c.pad(ref, 1)
        rail = c.pad_obj(ref, 1).GetNetname()
        c.track(rail, [(x, y), (x, y + 3.4)], 1.0)


def exposed_pads(c):
    for ic in ('U20', 'U21', 'U24'):
        x, y = c.pos(ic)
        rail = c.pad_obj(ic, '15').GetNetname()
        via_grid(c, rail, x, y, (-1.3, 0.0, 1.3), (-0.6, 0.6))
    x, y = c.pos('U22')
    via_grid(c, '+24V', x, y, (-2.6, -1.3, 0.0, 1.3, 2.6), (-0.6, 0.6))
    x, y = c.pos('U23')
    via_grid(c, '+24V', x, y, (-0.6, 0.6), (-2.6, -1.3, 0.0, 1.3, 2.6))
    x, y = c.pos('U3')
    via_grid(c, 'GND', x, y, (-0.6, 0.6), (-0.8, 0.8))
    x, y = c.pos('U40')
    via_grid(c, 'GND', x, y, (-0.5, 0.5), (-0.5, 0.5))
    x, y = c.pos('U41')
    c.via('GND', x, y)
    ep = 0.84 - 0.1
    for p in c.fps['U41'].Pads():
        if p.GetNetname() == 'GND' and p.GetNumber() != '17':
            # along the pad axis onto the exposed pad, nudged 0.03 mm away from the corner pin
            px, py = from_k(p.GetPosition())
            sz = p.GetBoundingBox()
            if sz.GetWidth() > sz.GetHeight():
                ly = py + math.copysign(0.03, y - py)
                c.track('GND', [(px, ly), (x + math.copysign(ep, px - x), ly)], 0.2)
            else:
                lx = px + math.copysign(0.03, x - px)
                c.track('GND', [(lx, py), (lx, y + math.copysign(ep, py - y))], 0.2)


def _bar(c, ref, pins, width=0.4):
    pts = [c.pad(ref, p) for p in pins]
    net = c.pad_obj(ref, pins[0]).GetNetname()
    c.track(net, [pts[0], pts[-1]], width)
    return net, pts[len(pts) // 2]


def profet_dual_outputs(c, ic, left_fuse, right_fuse):
    """Dual PROFET turned 270: OUT1 (pins 8-10) to the left fuse, OUT0 (12-14) to the right one."""
    for pins, fuse in (((8, 9, 10), left_fuse), ((12, 13, 14), right_fuse)):
        net, (mx, my) = _bar(c, ic, pins)
        w = width_of(net)
        fx, fy = c.pad(fuse, 1)
        c.track(net, [(mx, my), (mx, BUS_Y), (fx, BUS_Y), (fx, fy)], w)
        cap = _cap_on(c, net)
        if cap:
            px, py = c.pad(cap, 1)
            lo, hi = min(mx, fx), max(mx, fx)
            c.track(net, [(px, py), (px, BUS_Y)] + ([] if lo <= px <= hi else [(min(max(px, lo), hi), BUS_Y)]), 0.4)


def profet_quad_joints(c, ic):
    for pins in ((22, 23, 24), (19, 20, 21), (16, 17, 18), (13, 14, 15)):
        net = c.pad_obj(ic, pins[0]).GetNetname()
        if net and not net.startswith('unconnected-'):
            _bar(c, ic, pins)


def _cap_on(c, net):
    for ref, fp in c.fps.items():
        if ref.startswith('C') and len(fp.Pads()) == 2:
            nets = {p.GetNetname() for p in fp.Pads()}
            if nets == {net, 'GND'}:
                return ref
    return None


def _part_on(c, prefix, net, other):
    for ref, fp in c.fps.items():
        if ref.startswith(prefix) and len(fp.Pads()) == 2:
            pn = {p.GetNumber(): p.GetNetname() for p in fp.Pads()}
            if pn.get('1') == net and pn.get('2') == other:
                return ref
            if pn.get('2') == net and pn.get('1') == other:
                return ref
    return None


def _pad_of_net(c, ref, net):
    for p in c.fps[ref].Pads():
        if p.GetNetname() == net:
            from .geom import from_k
            return from_k(p.GetPosition())
    raise KeyError((ref, net))


def bottom_branch(c, fuse, conn, pin, led, extra=()):
    """Fuse pin 2 down to the connector pin, a TVS tap and an LED tap (bottom row, fuse turned 270)."""
    net = c.pad_obj(fuse, 2).GetNetname()
    w = width_of(net)
    fx, fy = c.pad(fuse, 2)
    cx, cy = c.pad(conn, pin)
    dx = fx - cx
    c.track(net, [(fx, fy), (fx, cy + abs(dx)), (cx, cy)], w)
    tvs = [r for r, fp in c.fps.items() if r.startswith('D') and {p.GetNetname() for p in fp.Pads()} == {net, 'GND'}][0]
    tx, ty = _pad_of_net(c, tvs, net)
    c.track(net, [(fx, fy), (tx, fy), (tx, ty)], w)
    rled = _part_on(c, 'R', net, led + '_A')
    lx, ly = _pad_of_net(c, rled, net)
    side = 1 if lx > fx else -1
    xm = lx - side * 1.6
    pts = [(xm, fy), (xm, ly), (lx, ly)]
    c.track(net, pts, 0.4)
    for ref in extra:
        ex, ey = _pad_of_net(c, ref, net)
        c.track(net, [(xm, ly), (xm, ey), (ex, ey)], 0.4)


def pre_route(board):
    c = Copper(board)
    input_stage(c)
    exposed_pads(c)
    profet_dual_outputs(c, 'U20', 'F03', 'F11')
    profet_dual_outputs(c, 'U21', 'F04', 'F05')
    profet_dual_outputs(c, 'U24', 'F14', 'F15')
    profet_quad_joints(c, 'U22')
    profet_quad_joints(c, 'U23')
    bottom_branch(c, 'F03', 'X12', 1, 'LED3')
    bottom_branch(c, 'F14', 'X10', 1, 'LED14')
    bottom_branch(c, 'F15', 'X13', 1, 'LED15')
    div = _part_on(c, 'R', '+12V_UP', 'F13_OK')
    bottom_branch(c, 'F13', 'X14', 1, 'LED13', extra=(div,))
    from .profet_fans import logic_fan
    for ic in ('U20', 'U21', 'U22', 'U23', 'U24'):
        logic_fan(c, ic)
    plane_fanout(board)
    from .signal_fanout import fanout
    fanout(board)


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
    r = gridroute.Router(board)
    # branch and supply nets at class width, and the plane-net pins off their plane, while the board is empty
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


def plane_fanout(board):
    """A via beside every SMD pad of the plane nets (GND on L2, +24V/+12V on L3)."""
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
            best = None
            for a in angles:
                for dist in (0.0, 0.4, 0.9, 1.5):
                    ex = max(hw, hh) * 0 + (abs(math.cos(a)) * hw + abs(math.sin(a)) * hh)
                    r = ex + 0.55 + dist
                    vx, vy = px + r * math.cos(a), py + r * math.sin(a)
                    if not (1.0 < vx < W - 1.0 and 1.0 < vy < H - 1.0):
                        continue
                    if any(k0[0] - 0.4 <= vx <= k0[2] + 0.4 and k0[1] - 0.4 <= vy <= k0[3] + 0.4 for k0 in keep):
                        continue
                    if not obs.free(vx, vy, 0.3, net, clr):
                        continue
                    if any(math.hypot(vx - hx, vy - hy) < hr + 0.15 + 0.3 for hx, hy, hr in holes):
                        continue                   # drill to drill 0.3 mm, same net included
                    if not _seg_free(obs, (px, py), (vx, vy), 0.15, net, max(clr, 0.2)):
                        continue
                    best = (vx, vy)
                    break
                if best:
                    break
            if not best:
                failed += 1
                continue
            c.track(net, [(px, py), best], 0.3)
            c.via(net, best[0], best[1])
            holes.append((best[0], best[1], 0.15))
            obs.items.append((None, 'circle', (best[0], best[1], 0.3), net))
            obs.items.append(('F', 'seg', ((px, py), best, 0.15), net))
            for it in obs.items[-2:]:
                for key in obs._cells(it):
                    obs.grid.setdefault(key, []).append(it)
            done += 1
    print('plane fanout: %d vias, %d pads left to the router' % (done, failed))


def obs_via_on(board, px, py, hw, hh, net):
    """True if a via of the same net already sits on or touches the pad."""
    from .geom import from_k
    for t in board.GetTracks():
        if t.GetClass() == 'PCB_VIA' and t.GetNetname() == net:
            vx, vy = from_k(t.GetPosition())
            if abs(vx - px) <= hw + 0.3 and abs(vy - py) <= hh + 0.3:
                return True
    return False
