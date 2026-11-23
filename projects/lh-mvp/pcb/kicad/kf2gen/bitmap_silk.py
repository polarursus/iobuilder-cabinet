"""A bitmap logo traced to filled silkscreen polygons: opaque light pixels are silk, the rest
(transparent or dark, e.g. a mark knocked out of a light field) stays bare. Marching squares on
the pixel centres, a light smoothing, Douglas-Peucker simplification, contours filled even-odd."""

import math

import pcbnew
from PIL import Image

from .geom import to_k


def silk_mask(path, alpha=128, lum=128):
    """Rows of 0/1, cropped to the silk, with a one-pixel empty border."""
    im = Image.open(path).convert('RGBA')
    w, h = im.size
    px = im.load()
    rows = []
    for y in range(h):
        row = []
        for x in range(w):
            r, g, b, a = px[x, y]
            row.append(1 if a >= alpha and (r * 299 + g * 587 + b * 114) // 1000 >= lum else 0)
        rows.append(row)
    ys = [y for y in range(h) if any(rows[y])]
    xs = [x for x in range(w) if any(rows[y][x] for y in ys)]
    x0, x1, y0, y1 = xs[0], xs[-1], ys[0], ys[-1]
    out = [[0] * (x1 - x0 + 3)]
    for y in range(y0, y1 + 1):
        out.append([0] + rows[y][x0:x1 + 1] + [0])
    out.append([0] * (x1 - x0 + 3))
    return out


# marching squares: corner bits tl=8 tr=4 br=2 bl=1; edges t r b l as midpoints
_EDGE = {'t': (0.5, 0.0), 'r': (1.0, 0.5), 'b': (0.5, 1.0), 'l': (0.0, 0.5)}
_CASES = {1: [('l', 'b')], 2: [('b', 'r')], 3: [('l', 'r')], 4: [('t', 'r')], 6: [('t', 'b')],
          7: [('l', 't')], 8: [('l', 't')], 9: [('t', 'b')], 11: [('t', 'r')], 12: [('l', 'r')],
          13: [('b', 'r')], 14: [('l', 'b')]}


def contours(m):
    """Closed boundary loops of the silk in pixel units (x right, y down)."""
    h, w = len(m), len(m[0])
    adj = {}

    def link(a, b):
        adj.setdefault(a, []).append(b)
        adj.setdefault(b, []).append(a)

    for j in range(h - 1):
        for i in range(w - 1):
            tl, tr, br, bl = m[j][i], m[j][i + 1], m[j + 1][i + 1], m[j + 1][i]
            c = tl * 8 + tr * 4 + br * 2 + bl
            if c in (0, 15):
                continue
            if c == 5:          # tr and bl silk: joined through the cell centre (8-connected silk)
                segs = [('t', 'l'), ('b', 'r')]
            elif c == 10:       # tl and br silk
                segs = [('t', 'r'), ('b', 'l')]
            else:
                segs = _CASES[c]
            for e1, e2 in segs:
                a = (i + _EDGE[e1][0], j + _EDGE[e1][1])
                b = (i + _EDGE[e2][0], j + _EDGE[e2][1])
                link(a, b)
    loops, seen = [], set()
    for start in adj:
        if start in seen:
            continue
        loop, prev, cur = [start], None, start
        seen.add(start)
        while True:
            nxt = [p for p in adj[cur] if p != prev]
            nxt = nxt[0] if nxt else adj[cur][0]
            if nxt == start:
                break
            if nxt in seen:
                break
            loop.append(nxt)
            seen.add(nxt)
            prev, cur = cur, nxt
        if len(loop) >= 3:
            loops.append(loop)
    return loops


def _dp(pts, eps):
    if len(pts) < 3:
        return pts
    (ax, ay), (bx, by) = pts[0], pts[-1]
    dx, dy = bx - ax, by - ay
    ln = math.hypot(dx, dy) or 1e-9
    k, dmax = 0, -1.0
    for i in range(1, len(pts) - 1):
        d = abs(dy * (pts[i][0] - ax) - dx * (pts[i][1] - ay)) / ln
        if d > dmax:
            k, dmax = i, d
    if dmax <= eps:
        return [pts[0], pts[-1]]
    return _dp(pts[:k + 1], eps)[:-1] + _dp(pts[k:], eps)


def smooth(loop):
    """One pass of a three-point average: takes the half-pixel steps out of the traced outline
    (corners move by less than half a pixel)."""
    n = len(loop)
    return [((loop[i - 1][0] + 2 * loop[i][0] + loop[(i + 1) % n][0]) / 4,
             (loop[i - 1][1] + 2 * loop[i][1] + loop[(i + 1) % n][1]) / 4) for i in range(n)]


def simplify(loop, eps):
    """Douglas-Peucker on a closed loop, split at its two farthest points."""
    far = max(range(len(loop)), key=lambda i: (loop[i][0] - loop[0][0]) ** 2 + (loop[i][1] - loop[0][1]) ** 2)
    a = _dp(loop[:far + 1], eps)
    b = _dp(loop[far:] + [loop[0]], eps)
    return a[:-1] + b[:-1]


def _inside(pt, poly):
    x, y = pt
    inside = False
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
            inside = not inside
    return inside


def _area(c):
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(c, c[1:] + c[:1]))) / 2


def features(m):
    """Smallest hole (shorter side of its box) and thinnest silk (twice the smallest ridge of the
    distance to the bare area), both in pixels."""
    h, w = len(m), len(m[0])
    seen = [[0] * w for _ in range(h)]
    holes = []
    for y in range(h):
        for x in range(w):
            if m[y][x] or seen[y][x]:
                continue
            stack, xs, ys, edge = [(x, y)], [], [], False
            seen[y][x] = 1
            while stack:
                cx, cy = stack.pop()
                xs.append(cx)
                ys.append(cy)
                edge = edge or cx in (0, w - 1) or cy in (0, h - 1)
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < w and 0 <= ny < h and not m[ny][nx] and not seen[ny][nx]:
                        seen[ny][nx] = 1
                        stack.append((nx, ny))
            if not edge:
                holes.append(min(max(xs) - min(xs), max(ys) - min(ys)) + 1)
    big = 1e9
    d = [[big if m[y][x] else 0.0 for x in range(w)] for y in range(h)]
    passes = (((-1, 0, 1.0), (0, -1, 1.0), (-1, -1, 1.414), (1, -1, 1.414)), range(h), range(w))
    for nb, ry, rx in (passes, (((1, 0, 1.0), (0, 1, 1.0), (1, 1, 1.414), (-1, 1, 1.414)),
                                range(h - 1, -1, -1), range(w - 1, -1, -1))):
        for y in ry:
            for x in rx:
                if d[y][x]:
                    for dx, dy, c in nb:
                        nx, ny = x + dx, y + dy
                        if 0 <= nx < w and 0 <= ny < h and d[ny][nx] + c < d[y][x]:
                            d[y][x] = d[ny][nx] + c
    ridge = big
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            v = d[y][x]
            if v >= 1.5 and v < ridge and all(v >= d[y + j][x + i] for i in (-1, 0, 1) for j in (-1, 0, 1)):
                ridge = v
    return (min(holes) if holes else None), 2 * ridge


def place(board, m, x0, y0, width, eps_mm=0.03, layer=pcbnew.F_SilkS):
    """Draws mask m with its lower left corner at spec (x0, y0), `width` mm wide (image y down,
    board y up). Returns (x0, y0, x1, y1) and the mm per pixel."""
    w = len(m[0]) - 2                  # silk pixels 1 .. w; their outline runs from 0.5 to w + 0.5
    h = len(m) - 2
    k = width / w
    loops = []
    for lp in contours(m):
        # small loops (the dots of the mark) keep their roundness: at most 1/8 of their size
        size = min(max(p[0] for p in lp) - min(p[0] for p in lp), max(p[1] for p in lp) - min(p[1] for p in lp))
        loops.append(simplify(smooth(lp), min(eps_mm / k, size / 8.0)))
    loops = [lp for lp in loops if len(lp) >= 3]
    depth = [sum(1 for j, o in enumerate(loops) if j != i and _inside(lp[0], o)) for i, lp in enumerate(loops)]

    def tf(p):
        return to_k(x0 + (p[0] - 0.5) * k, y0 + (h + 0.5 - p[1]) * k)

    outers = [i for i in range(len(loops)) if depth[i] % 2 == 0]
    for i in outers:
        ps = pcbnew.SHAPE_POLY_SET()
        o = ps.NewOutline()
        for p in loops[i]:
            v = tf(p)
            ps.Append(v.x, v.y, o)
        for j in range(len(loops)):
            if depth[j] % 2 == 1 and depth[j] == depth[i] + 1 and _inside(loops[j][0], loops[i]):
                hole = ps.NewHole(o)
                for p in loops[j]:
                    v = tf(p)
                    ps.Append(v.x, v.y, o, hole)
        ps.Fracture()
        shape = pcbnew.PCB_SHAPE(board)
        shape.SetShape(pcbnew.SHAPE_T_POLY)
        shape.SetPolyShape(ps)
        shape.SetFilled(True)
        shape.SetWidth(0)
        shape.SetLayer(layer)
        board.Add(shape)
    return (x0, y0, x0 + width, y0 + h * k), k
