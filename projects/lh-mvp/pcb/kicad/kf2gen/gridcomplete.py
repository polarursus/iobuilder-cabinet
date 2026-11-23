"""Completion layer of the grid router: route every open connection with rip-up, window reroutes,
and the clean-up of copper that leads nowhere (checked against KiCad's own connectivity)."""

import math

import pcbnew

from .gridgeom import Item, _anchors, _touch, mm
from .gridroute import GRAVEYARD, NL, PLANE_NETS, TRACK_W, WIDE_CLASSES, Router


def local_nets(board, max_span=12.0, classes=('LOGIC', 'Default', 'FIELD')):
    """Signal nets whose pads all lie within max_span mm: a pin and its resistor or capacitor. Routed
    first, on L1, before long nets can wall the fine-pitch pins in."""
    return _nets_by_span(board, classes, lambda span: span <= max_span)


def long_nets(board, min_span=35.0, classes=('LOGIC', 'Default', 'FIELD', 'SUPPLY')):
    """Signal nets whose pads span more than min_span mm (the ones a local router struggles with)."""
    return _nets_by_span(board, classes, lambda span: span > min_span)


def _nets_by_span(board, classes, keep):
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
        if keep(math.hypot(max(xs) - min(xs), max(ys) - min(ys))):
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
                            if not any(len(it.layers) == NL for it in comp):
                                res = r.route(net, comp, [], width=wid(net))
                                if res:
                                    r.commit(net, res, wid(net))
                        comps = r.components(net)
                        if len([cm for cm in comps if not any(len(it.layers) == NL for it in cm)]) == 0:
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
        # the smallest component is usually the stuck pin: clear a window around it; a component
        # that already spans the board gets the window at its item nearest to another component
        comp = min(comps, key=len)
        bx = [it.bbox() for it in comp]
        span = max(max(b[2] for b in bx) - min(b[0] for b in bx), max(b[3] for b in bx) - min(b[1] for b in bx))
        if span > 20.0:
            others = [it for cm in comps if cm is not comp for it in cm]
            near = min(comp, key=lambda it: _gap([it], others))
            bx = [near.bbox()]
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
                if len(layers) < need and not any(len(o.layers) == NL and o.kind != 'circle' for o in touching):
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
