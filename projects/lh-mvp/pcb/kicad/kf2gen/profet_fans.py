"""Scripted fan between the logic pins of a PROFET and its resistor row (IN, DEN, DSEL, GND, IS).

Each pin runs straight out to its own level, across to the resistor it belongs to and into the
pad. On each side the pin farthest out takes the level nearest the IC, so no two runs cross; the IS
pin in the middle takes the deepest level and branches to R_IS and R_SENSE.
Works in the spec frame (route_tools.Copper)."""

from .geom import from_k

WIDTH = 0.25
FIRST = 0.75        # first level beyond the pad tips
PITCH = 0.45        # level spacing: track 0.25 + clearance 0.2


def _half_len(pad, along_x):
    bb = pad.GetBoundingBox()
    a, b = from_k(bb.GetOrigin()), from_k(bb.GetEnd())
    return abs(b[0] - a[0]) / 2 if along_x else abs(b[1] - a[1]) / 2


def logic_fan(c, ic):
    cx, cy = c.pos(ic)
    pins = []
    for p in c.fps[ic].Pads():
        net = p.GetNetname()
        if net.startswith(ic + '_') or net == 'IS_' + ic:
            pins.append((p, net, from_k(p.GetPosition())))
    if not pins:
        return 0
    ys = [q[2][1] for q in pins]
    horizontal_row = max(ys) - min(ys) < 0.1          # pins share y: escape along y
    if horizontal_row:
        d = (0.0, 1.0 if pins[0][2][1] > cy else -1.0)
    else:
        d = (1.0 if pins[0][2][0] > cx else -1.0, 0.0)

    def lat(pt):
        return pt[0] if horizontal_row else pt[1]

    def dep(pt):
        return pt[0] * d[0] + pt[1] * d[1]

    def pt(la, de):
        return (la, de * d[1]) if horizontal_row else (de * d[0], la)

    tip = max(dep(q[2]) + _half_len(q[0], not horizontal_row) for q in pins)
    runs = []
    for pad, net, pos in pins:
        targets = []
        for ref, fp in c.fps.items():
            if ref == ic:
                continue
            for tp in fp.Pads():
                if tp.GetNetname() != net:
                    continue
                tpos = from_k(tp.GetPosition())
                if 2.0 < dep(tpos) - dep(pos) < 9.0 and abs(lat(tpos) - lat(pos)) < 9.0:
                    targets.append(tpos)
        if targets:
            runs.append((lat(pos), pos, net, targets))
    right = sorted((r for r in runs if len(r[3]) == 1 and lat(r[3][0]) > r[0] + 0.05), key=lambda r: -r[0])
    left = sorted((r for r in runs if len(r[3]) == 1 and lat(r[3][0]) < r[0] - 0.05), key=lambda r: r[0])
    rest = [r for r in runs if r not in right and r not in left]
    n = 0
    for group in (right, left):
        for i, (la, pos, net, (t,)) in enumerate(group):
            level = tip + FIRST + i * PITCH
            c.track(net, [pos, pt(la, level), pt(lat(t), level), t], WIDTH)
            n += 1
    deepest = tip + FIRST + max(len(right), len(left)) * PITCH
    for la, pos, net, targets in rest:
        if len(targets) == 1 and abs(lat(targets[0]) - la) <= 0.05:
            c.track(net, [pos, targets[0]], WIDTH)
        else:
            lats = [lat(t) for t in targets] + [la]
            c.track(net, [pos, pt(la, deepest)], WIDTH)
            c.track(net, [pt(min(lats), deepest), pt(max(lats), deepest)], WIDTH)
            for t in targets:
                c.track(net, [pt(lat(t), deepest), t], WIDTH)
        n += 1
    return n
