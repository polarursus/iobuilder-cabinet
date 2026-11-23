"""SVG artwork to filled silkscreen polygons: path (M L H V C S Q T A Z, absolute and relative) and
polygon elements with translate transforms, curves flattened to short segments, contours filled
even-odd (a contour inside an odd number of others is a hole)."""

import math
import re

import pcbnew

from .geom import to_k

_NUM = re.compile(r'[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?')
_TOKEN = re.compile(r'[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?')
ARITY = {'M': 2, 'L': 2, 'H': 1, 'V': 1, 'C': 6, 'S': 4, 'Q': 4, 'T': 2, 'A': 7, 'Z': 0}
CURVE_STEPS = 10
ARC_STEP = math.radians(8)


def _arc(p0, rx, ry, phi, large, sweep, p1):
    """SVG endpoint arc to points (implementation notes F.6.5), without p0."""
    if rx == 0 or ry == 0 or p0 == p1:
        return [p1]
    cp, sp = math.cos(math.radians(phi)), math.sin(math.radians(phi))
    dx, dy = (p0[0] - p1[0]) / 2, (p0[1] - p1[1]) / 2
    x1, y1 = cp * dx + sp * dy, -sp * dx + cp * dy
    rx, ry = abs(rx), abs(ry)
    lam = x1 * x1 / (rx * rx) + y1 * y1 / (ry * ry)
    if lam > 1:
        rx, ry = rx * math.sqrt(lam), ry * math.sqrt(lam)
    num = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1
    den = rx * rx * y1 * y1 + ry * ry * x1 * x1
    k = math.sqrt(max(0.0, num / den)) * (-1 if large == sweep else 1)
    cx1, cy1 = k * rx * y1 / ry, -k * ry * x1 / rx
    cx = cp * cx1 - sp * cy1 + (p0[0] + p1[0]) / 2
    cy = sp * cx1 + cp * cy1 + (p0[1] + p1[1]) / 2

    def ang(ux, uy, vx, vy):
        a = math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
        return a

    t1 = ang(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry)
    dt = ang((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry)
    if not sweep and dt > 0:
        dt -= 2 * math.pi
    elif sweep and dt < 0:
        dt += 2 * math.pi
    n = max(2, int(abs(dt) / ARC_STEP) + 1)
    out = []
    for i in range(1, n + 1):
        t = t1 + dt * i / n
        x, y = rx * math.cos(t), ry * math.sin(t)
        out.append((cp * x - sp * y + cx, sp * x + cp * y + cy))
    out[-1] = p1
    return out


def _bezier(pts, steps=CURVE_STEPS):
    out = []
    for i in range(1, steps + 1):
        t = i / steps
        q = list(pts)
        while len(q) > 1:
            q = [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for a, b in zip(q, q[1:])]
        out.append(q[0])
    return out


def path_contours(d):
    """Closed contours of an SVG path as point lists."""
    toks = _TOKEN.findall(d)
    contours, cur = [], []
    pos = start = (0.0, 0.0)
    last_ctrl, last_cmd = None, ''
    i, cmd = 0, None
    while i < len(toks):
        if toks[i].isalpha():
            cmd = toks[i]
            i += 1
            if cmd in 'Zz':
                if cur:
                    contours.append(cur)
                cur, pos, last_cmd = [], start, 'Z'
                continue
        n = ARITY[cmd.upper()]
        args = [float(v) for v in toks[i:i + n]]
        i += n
        rel = cmd.islower()
        up = cmd.upper()
        ox, oy = pos if rel else (0.0, 0.0)
        if up == 'M':
            if cur:
                contours.append(cur)
            pos = (ox + args[0], oy + args[1])
            start, cur = pos, [pos]
            cmd = 'l' if rel else 'L'          # further pairs are line-to
        elif up == 'L':
            pos = (ox + args[0], oy + args[1])
            cur.append(pos)
        elif up == 'H':
            pos = ((pos[0] if rel else 0.0) + args[0], pos[1])
            cur.append(pos)
        elif up == 'V':
            pos = (pos[0], (pos[1] if rel else 0.0) + args[0])
            cur.append(pos)
        elif up in 'CS':
            if up == 'C':
                c1 = (ox + args[0], oy + args[1])
                c2, p = (ox + args[2], oy + args[3]), (ox + args[4], oy + args[5])
            else:
                c1 = ((2 * pos[0] - last_ctrl[0], 2 * pos[1] - last_ctrl[1]) if last_cmd in 'CS' else pos)
                c2, p = (ox + args[0], oy + args[1]), (ox + args[2], oy + args[3])
            cur += _bezier([pos, c1, c2, p])
            last_ctrl, pos = c2, p
        elif up in 'QT':
            if up == 'Q':
                c1, p = (ox + args[0], oy + args[1]), (ox + args[2], oy + args[3])
            else:
                c1 = ((2 * pos[0] - last_ctrl[0], 2 * pos[1] - last_ctrl[1]) if last_cmd in 'QT' else pos)
                p = (ox + args[0], oy + args[1])
            cur += _bezier([pos, c1, p])
            last_ctrl, pos = c1, p
        elif up == 'A':
            p = (ox + args[5], oy + args[6])
            cur += _arc(pos, args[0], args[1], args[2], int(args[3]), int(args[4]), p)
            pos = p
        last_cmd = up
    if cur:
        contours.append(cur)
    return [c for c in contours if len(c) >= 3]


def svg_shapes(path):
    """One list of contours per filled SVG element, translate transforms applied."""
    s = open(path).read()
    shapes = []
    for m in re.finditer(r'<(path|polygon)\b([^>]*)>', s):
        tag, attrs = m.group(1), m.group(2)
        tx = ty = 0.0
        tr = re.search(r'transform="translate\(([^)]*)\)"', attrs)
        if tr:
            v = [float(x) for x in _NUM.findall(tr.group(1))]
            tx, ty = v[0], (v[1] if len(v) > 1 else 0.0)
        if tag == 'path':
            contours = path_contours(re.search(r'\sd="([^"]*)"', attrs).group(1))
        else:
            v = [float(x) for x in _NUM.findall(re.search(r'points="([^"]*)"', attrs).group(1))]
            contours = [list(zip(v[0::2], v[1::2]))]
        shapes.append([[(x + tx, y + ty) for x, y in c] for c in contours])
    return shapes


def bbox(shapes):
    pts = [p for sh in shapes for c in sh for p in c]
    return (min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts))


def _inside(pt, poly):
    x, y = pt
    inside = False
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
            inside = not inside
    return inside


def place(board, shapes, x0, y0, height, layer=pcbnew.F_SilkS, grow=0.0):
    """Draws the shapes with their bounding box's lower left corner at spec (x0, y0), scaled to
    `height` mm (SVG y down, board y up). grow (mm) widens thin strokes. Returns the board box."""
    bx0, by0, bx1, by1 = bbox(shapes)
    k = height / (by1 - by0)

    def tf(p):
        return (x0 + (p[0] - bx0) * k, y0 + (by1 - p[1]) * k)

    for sh in shapes:
        ps = pcbnew.SHAPE_POLY_SET()
        depth = [sum(1 for j, o in enumerate(sh) if j != i and _inside(c[0], o)) for i, c in enumerate(sh)]
        outer = {}
        for i, c in enumerate(sh):
            if depth[i] % 2 == 0:
                outer[i] = ps.NewOutline()
                for p in c:
                    v = to_k(*tf(p))
                    ps.Append(v.x, v.y, outer[i])
        for i, c in enumerate(sh):
            if depth[i] % 2 == 1:
                parents = [j for j in outer if _inside(c[0], sh[j])]
                if not parents:
                    continue
                parent = min(parents, key=lambda j: abs(_area(sh[j])))
                hole = ps.NewHole(outer[parent])
                for p in c:
                    v = to_k(*tf(p))
                    ps.Append(v.x, v.y, outer[parent], hole)
        if grow:
            ps.Inflate(pcbnew.FromMM(grow), pcbnew.CORNER_STRATEGY_ROUND_ALL_CORNERS, pcbnew.FromMM(0.005))
        ps.Fracture()
        shape = pcbnew.PCB_SHAPE(board)
        shape.SetShape(pcbnew.SHAPE_T_POLY)
        shape.SetPolyShape(ps)
        shape.SetFilled(True)
        shape.SetWidth(0)
        shape.SetLayer(layer)
        board.Add(shape)
    return (x0, y0, x0 + (bx1 - bx0) * k, y0 + height)


def _area(c):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(c, c[1:] + c[:1])) / 2
