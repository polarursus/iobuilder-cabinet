"""Routing on six layers: scripted power copper first, then the grid router for everything else.

Scripted: L1 pours for the input stage (+24V_IN, the Q1 drain with a via array to the L4 +24V
plane) and for the three power nodes of each buck (input, switch, output); the feedback,
compensation and output sense nodes of each buck on L1 without a via; fine-pitch rail pins tied
across the part body to a neighbour pin of the same net, and a few hand-placed escapes (TIE_PATHS,
ESCAPES); via grids under the exposed pads; the PROFET output pins joined on their pads; the fans
from the PROFET logic pins to their resistors (profet_fans.py); a via beside every SMD pad of a
plane net (GND to L2/L5, +24V, +12V and 3V3_SYS to the L4 split); a stub and via only for
fine-pitch IC pins whose net leaves the neighbourhood (signal_fanout.py).
The grid router (gridroute.py, gridcomplete.py) then routes on L1, L3 and L6: branch and supply
nets at class width first, the long logic nets (the I2C bus on L3 by preference), then the rest
with rip-up; tracks that still break a rule are removed and routed again.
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


def input_stage(c):
    """X01 -> TVS -> Q1 source as one L1 pour; the Q1 drain pour with a via array to the L4 +24V plane."""
    # X01 pins 1-2 and the TVS pad, then a strip above the Q1 gate pin to the three source pins
    a = _hull([_pad_box(c, 'X01', 1), _pad_box(c, 'X01', 2), _pad_box(c, 'D1', 1)])
    src = [_pad_box(c, 'Q1', n) for n in (1, 2, 3)]
    gate = _pad_box(c, 'Q1', 4, grow=0.0)
    _zones(c, '+24V_IN', [(a[0][0], a[0][1], a[2][0], a[2][1]),
                          (a[2][0] - 0.5, gate[3] + 0.35, max(b[2] for b in src), max(b[3] for b in src))])
    x0, y0, x1, y1 = _pad_box(c, 'Q1', 5, grow=0.4)
    _zone(c, '+24V', _rect(x0, y0, x1, y1))
    for x in (x0 + 0.8, (x0 + x1) / 2, x1 - 0.8):
        for y in (y0 + 0.8, (y0 + y1) / 2, y1 - 0.8):
            c.via('+24V', x, y, 0.8, 0.4)


def exposed_pads(c):
    """Via grids under the exposed pads: PROFET tabs to their supply plane, controller pads to GND."""
    for ref, num in (('U20', '15'), ('U21', '15'), ('U22', '15'), ('U24', '15'), ('U3', '9'), ('U40', '17'),
                     ('U41', '17'), ('U42', '17')):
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


def buck_loops(c):
    """L1 pours for the three power nodes of each buck, drawn from the placement geometry
    (pcb_place_power): the input node joins the VIN pin to the input capacitor column, the switch
    node joins pin 8, the catch diode cathode and the inductor, the output node runs from the
    inductor's second pad down the output capacitor column. GND of these parts goes to L2 through
    the plane fanout vias at each pad."""
    from .pcb_place_power import BUCK_CIN_X, BUCK_COUT_X
    for ic, vin, sw, vout in (('U6', 'U6_VIN', 'U6_SW', '+12V_A'), ('U7', 'U7_VIN', 'U7_SW', '+12V')):
        x, y = c.pos(ic)
        cx = x + BUCK_CIN_X
        # input column left of the pin row (pins 1-4 start at x - 4.75), tab only at the VIN pin
        _zones(c, vin, [(cx - 1.8, y - 1.3, x - 4.95, y + 2.3), (x - 4.95, y + 0.25, x - 1.65, y + 1.03)])
        _zones(c, sw, [(x + 1.7, y + 1.45, x + 15.4, y + 5.65)])
        ox = x + BUCK_COUT_X
        # output column under the capacitors' + pads, joined to the inductor's second pad inside its body
        _zones(c, vout, [(ox + 0.9, y - 19.6, ox + 3.4, y - 6.6), (ox + 0.9, y - 6.6, ox + 6.5, y + 3.5)])


def _two_pad(c, a, b):
    """The two-pad part joining nets a and b, and its pad on each."""
    for ref, fp in c.fps.items():
        pads = list(fp.Pads())
        if len(pads) == 2 and {p.GetNetname() for p in pads} == {a, b}:
            on = {p.GetNetname(): from_k(p.GetPosition()) for p in pads}
            return on[a], on[b]
    raise KeyError((a, b))


TIE_OFFS = (('U65', '2', '7'),)     # 74LVC1G74 D input to its PRE pin (both 3V3_SYS) under the body
# a pin joined to a pad of another part over waypoints (offsets from the pin): the EMC2305 VDD pin
# straight to its decoupling capacitor, below the SMBus escapes
TIE_PATHS = (('U40', '3', [(1.95, 0.0)], 'C1301', '1'),)
# hand-placed escapes (path offsets from the pad centre, width, via at the end): the TLA2528 U42 has
# GND (9), VDD (10) and the ADDR strap (11) side by side, so GND leaves diagonally below the corner
# and VDD straight out under the ADDR track; the EMC2305 SMBus pins take vias in two columns
ESCAPES = (('U42', '9', [(0.95, -0.55)], 0.25), ('U42', '10', [(1.25, 0.0), (1.4, -0.15)], 0.25),
           ('U40', '1', [(1.4, 0.0)], 0.2), ('U40', '2', [(2.5, 0.0)], 0.2))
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


def feedback(c):
    """Feedback, compensation and output sense of each buck on L1 without a via, from the placement
    geometry (pcb_place_power): pin 5 drops to the level FB pads of the divider, pin 6 runs right of
    the divider down to the compensation parts under the catch diode, and the sense trace leaves the
    top resistor downwards and joins the output pour between the first two output capacitors."""
    from .pcb_place_power import BUCK_COUT_X, COMP_X, SENSE_Y
    for ic, vout in (('U6', '+12V_A'), ('U7', '+12V')):
        x, y = c.pos(ic)
        fb, comp, cz = ic + '_FB', ic + '_COMP', ic + '_CZ'
        p5, p6 = c.pad(ic, 5), c.pad(ic, 6)
        fb_bot, _ = _two_pad(c, fb, 'GND')
        sense, fb_top = _two_pad(c, vout, fb)
        r_comp, r_cz = _two_pad(c, comp, cz)
        c_comp, _ = _two_pad(c, comp, 'GND')
        c_cz, _ = _two_pad(c, cz, 'GND')
        knee = (fb_bot[0], p5[1] + fb_bot[0] - p5[0] - 0.45)     # 45 degrees down from the pin tip
        c.track(fb, [(p5[0] + 0.45, p5[1]), knee, fb_bot, fb_top], 0.25)
        cx = x + COMP_X
        c.track(comp, [(p6[0] + 0.45, p6[1]), (cx, p6[1]), (cx, c_comp[1]), c_comp], 0.25)
        c.track(comp, [(cx, r_comp[1]), r_comp], 0.25)
        c.track(cz, [r_cz, (c_cz[0], r_cz[1])], 0.25)
        ty = y + SENSE_Y
        c.track(vout, [sense, (sense[0], ty + 0.8), (sense[0] + 0.8, ty), (x + BUCK_COUT_X + 1.8, ty)], 0.3)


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
    buck_loops(c)
    feedback(c)
    tie_offs(c)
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
