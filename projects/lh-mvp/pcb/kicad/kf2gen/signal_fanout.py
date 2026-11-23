"""Signal fanout: every signal pin of the fine-pitch ICs gets a short stub and its own via before
any routing, so that nets routed first cannot wall in the pins routed later.

Pitch 0.6 mm and more: straight stubs along the pad axis to vias in two staggered columns.
Finer pitch: the stubs splay out at a 1:2 slope to one row of vias 1.1 mm apart."""

import math

import pcbnew

from . import gridgeom, gridroute as g

FANOUT_REFS = ('U10', 'U50', 'U51')
LOCAL = 12.0                      # mm: a net whose pads all lie this close to the pin is routed on L1
FANOUT_ALL = ()
STUB_W = 0.2
COLUMNS = (0.95, 2.05, 3.15)      # via centre beyond the pad tip, straight fanout
SPLAY_PITCH = 1.1
SPLAY_SLOPE = 2.0                 # mm along the axis per mm sideways
CLASSES = ('LOGIC', 'Default')


def _pad_items(r, fp):
    out = []
    for pad in fp.Pads():
        if pad.GetAttribute() != pcbnew.PAD_ATTRIB_SMD:
            continue
        bb = pad.GetBoundingBox()
        cx, cy = g.mm(bb.GetCenter().x), g.mm(bb.GetCenter().y)
        for it in r.by_net.get(pad.GetNetname(), []):
            if it.kind == 'rect' and it.esc and pcbnew.F_Cu in it.layers:
                x0, y0, x1, y1 = it.geo
                if abs((x0 + x1) / 2 - cx) < 0.02 and abs((y0 + y1) / 2 - cy) < 0.02:
                    out.append((pad, it))
                    break
    return out


def _sides(items):
    """Pads grouped by escape direction, each side sorted along the pad row."""
    sides = {}
    for pad, it in items:
        dx, dy = it.esc[0][0] - it.tip[0], it.esc[0][1] - it.tip[1]
        ln = math.hypot(dx, dy)
        d = (round(dx / ln), round(dy / ln))
        sides.setdefault(d, []).append((pad, it))
    for d, row in sides.items():
        lat = (lambda it: it.tip[1]) if d[0] else (lambda it: it.tip[0])
        row.sort(key=lambda pi: lat(pi[1]))
    return sides


def _wants(r, pad, it, pads_of, local_ok=False):
    """Logic pins whose net leaves the neighbourhood and has no copper yet; local nets stay on L1."""
    net = pad.GetNetname()
    if not net or net.startswith('unconnected-') or net in g.PLANE_NETS or r.cls.get(net) not in CLASSES:
        return False
    others = [q for q in pads_of.get(net, []) if q is not pad]
    if not others:
        return False
    c = pad.GetPosition()
    if not local_ok and all(math.hypot(g.mm(q.GetPosition().x - c.x), g.mm(q.GetPosition().y - c.y)) < LOCAL
                            for q in others):
        return False
    return not any(o is not it and o.kind in ('seg', 'circle') and gridgeom._touch(o, it) for o in r.by_net.get(net, []))


def _path_ok(r, net, cls, pts):
    if not r.via_clear(net, cls, *pts[-1]):
        return False
    return all(r.seg_clear(net, cls, a, b, STUB_W) for a, b in zip(pts, pts[1:]))


def _place(r, board, net, pts):
    ni = board.FindNet(net)
    objs = [r._track(ni, a, b, pcbnew.F_Cu, STUB_W) for a, b in zip(pts, pts[1:])]
    objs.append(r._via(ni, *pts[-1]))
    return objs


def _straight(r, row, d, wanted):
    """Yields (net, points) per pin; the caller places each before the next is checked."""
    for idx, (pad, it) in enumerate(row):
        if not wanted(pad, it):
            continue
        order = (COLUMNS[0], COLUMNS[1], COLUMNS[2]) if idx % 2 == 0 else (COLUMNS[1], COLUMNS[2], COLUMNS[0])
        for off in order:
            pts = [it.tip, (it.tip[0] + d[0] * off, it.tip[1] + d[1] * off)]
            if _path_ok(r, it.net, it.cls, pts):
                yield (it.net, pts)
                break
        else:
            yield ('FAIL', pad)


def _splay(r, row, d, wanted):
    lat_axis = (0, 1) if d[0] else (1, 0)
    lats = [it.tip[1] if d[0] else it.tip[0] for _, it in row]
    c = (lats[0] + lats[-1]) / 2
    n = len(row)
    targets = [c + (k - (n - 1) / 2) * SPLAY_PITCH for k in range(n)]
    reach = 0.45 + SPLAY_SLOPE * max(abs(t - l) for t, l in zip(targets, lats)) + 0.55
    for k, (pad, it) in enumerate(row):
        if not wanted(pad, it):
            continue
        dl = targets[k] - lats[k]
        tx, ty = it.tip
        p1 = (tx + d[0] * 0.45, ty + d[1] * 0.45)
        along = 0.45 + SPLAY_SLOPE * abs(dl)
        p2 = (tx + d[0] * along + lat_axis[0] * dl, ty + d[1] * along + lat_axis[1] * dl)
        p3 = (tx + d[0] * reach + lat_axis[0] * dl, ty + d[1] * reach + lat_axis[1] * dl)
        pts = [it.tip, p1] + ([p2] if abs(dl) > 0.01 else []) + [p3]
        if _path_ok(r, it.net, it.cls, pts):
            yield (it.net, pts)
        else:
            yield ('FAIL', pad)


SPREAD = 1.3            # two-row splay: lateral spread factor (0.5 mm pitch -> 0.65 mm between the rows)
ROW_GAP = 1.25          # second via row this much beyond the first


def _splay2(r, row, d, wanted):
    """Long fine-pitch rows (LQFP sides): alternate pins go to two staggered via rows. Each stub runs
    straight out, at a 1:2 slope to its spread position (SPREAD times its offset from the row centre;
    neighbours stay 0.45 mm apart on the slope) and straight on to its via; the second-row stubs pass
    midway between the first-row vias."""
    lat_axis = (0, 1) if d[0] else (1, 0)
    lats = [it.tip[1] if d[0] else it.tip[0] for _, it in row]
    c = (lats[0] + lats[-1]) / 2
    shift = [(l - c) * (SPREAD - 1.0) for l in lats]
    run = 0.45 + SPLAY_SLOPE * max(abs(s) for s in shift)
    reach = (run + 0.6, run + 0.6 + ROW_GAP)
    for k, (pad, it) in enumerate(row):
        if not wanted(pad, it):
            continue
        dl = shift[k]
        tx, ty = it.tip
        p1 = (tx + d[0] * 0.45, ty + d[1] * 0.45)
        along = 0.45 + SPLAY_SLOPE * abs(dl)
        p2 = (tx + d[0] * along + lat_axis[0] * dl, ty + d[1] * along + lat_axis[1] * dl)
        far = reach[k % 2]
        p3 = (tx + d[0] * far + lat_axis[0] * dl, ty + d[1] * far + lat_axis[1] * dl)
        pts = [it.tip, p1] + ([p2] if abs(dl) > 0.01 else []) + [p3]
        if _path_ok(r, it.net, it.cls, pts):
            yield (it.net, pts)
        else:
            yield ('FAIL', pad)


def fanout(board, log=print, refs=FANOUT_REFS):
    """Adds locked stubs and vias; returns the board objects added."""
    pads_of = {}
    for fp in board.GetFootprints():
        for p in fp.Pads():
            pads_of.setdefault(p.GetNetname(), []).append(p)
    r = g.Router(board)
    added, failed = [], []
    for fp in board.GetFootprints():
        ref = fp.GetReference()
        if ref not in refs:
            continue
        for d, row in _sides(_pad_items(r, fp)).items():
            lats = [it.tip[1] if d[0] else it.tip[0] for _, it in row]
            pitch = min((b - a for a, b in zip(lats, lats[1:])), default=1.0)
            gen = _straight if pitch >= 0.6 else _splay2 if len(row) >= 10 else _splay
            # fine-pitch splayed rows: every connected pin takes a via, a local pin would be walled in
            every = pitch < 0.6 or ref in FANOUT_ALL
            want = (lambda pad, it: _wants(r, pad, it, pads_of, local_ok=every))
            if gen is _splay2:
                # the supply pins of a long row take their plane via in the same pattern
                want = (lambda pad, it, w=want: w(pad, it) or pad.GetNetname() in g.PLANE_NETS)
            for net, pts in gen(r, row, d, want):
                if net == 'FAIL':
                    failed.append((ref, pts))
                    continue
                added += _place(r, board, net, pts)
    # pins without a column spot: shortest free way to any via spot
    left = []
    for ref, pad in failed:
        it = next((it for p, it in _pad_items(r, pad.GetParentFootprint()) if p.GetNumber() == pad.GetNumber()), None)
        res = r.route(it.net, [it], [], max_nodes=30000, via_goal=True) if it else None
        if res:
            added += r.commit(it.net, res, STUB_W)
        else:
            left.append('%s.%s' % (ref, pad.GetNumber()))
    stubs = escape_stubs(r, board, pads_of)
    added += stubs
    for obj in added:
        obj.SetLocked(True)
    log('signal fanout: %d stubs and vias (%d pins by search), no spot for %s; %d escape stubs without via' % (
        len(added) - len(stubs), len(failed) - len(left), left or 'none', len(stubs)))
    return added


ESCAPE = (3.75, 3.3, 2.8, 2.3, 1.8, 1.3)     # stub lengths beyond the pad tip, longest first


def escape_stubs(r, board, pads_of):
    """An exact L1 stub out of every fine-pitch signal pin that has no copper yet. The neighbours'
    fanout and plane vias sit 0.65 mm to the side; on the 0.2 mm grid the router can miss that
    channel, so the stub carries the pin past them on its exact axis and the router starts there."""
    out = []
    for fp in board.GetFootprints():
        items = _pad_items(r, fp)
        if len(items) < 4:
            continue
        for d, row in _sides(items).items():
            lats = [it.tip[1] if d[0] else it.tip[0] for _, it in row]
            pitch = min((b - a for a, b in zip(lats, lats[1:])), default=9.0)
            if pitch > 1.0:
                continue
            for pad, it in row:
                net = pad.GetNetname()
                if not net or net.startswith('unconnected-') or net in g.PLANE_NETS:
                    continue
                if len(pads_of.get(net, [])) < 2:
                    continue
                if any(o is not it and o.kind in ('seg', 'circle') and gridgeom._touch(o, it)
                       for o in r.by_net.get(net, [])):
                    continue
                for ln in ESCAPE:
                    end = (it.tip[0] + d[0] * ln, it.tip[1] + d[1] * ln)
                    if r.seg_clear(net, it.cls, it.tip, end, STUB_W):
                        out.append(r._track(board.FindNet(net), it.tip, end, pcbnew.F_Cu, STUB_W))
                        break
    return out
