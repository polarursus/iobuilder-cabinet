"""Geometry of the grid router: board items as segments, circles and rectangles (KiCad millimetres),
distances, and joints the way KiCad joins copper (an anchor of one item inside the other)."""

import math

import pcbnew

LAYERS = (pcbnew.F_Cu, pcbnew.In2_Cu, pcbnew.B_Cu)    # signal layers L1, L3, L6


def mm(v):
    return pcbnew.ToMM(v)


class Item:
    __slots__ = ('kind', 'geo', 'layers', 'net', 'cls', 'esc', 'tip')

    def __init__(self, kind, geo, layers, net, cls, esc=None):
        self.kind, self.geo, self.layers, self.net, self.cls = kind, geo, layers, net, cls
        self.esc = esc      # escape points along the pad axis, nearest first
        self.tip = None     # end of the pad on the escape side

    def dist(self, x, y):
        if self.kind == 'rect':
            x0, y0, x1, y1 = self.geo
            return math.hypot(max(x0 - x, 0, x - x1), max(y0 - y, 0, y - y1))
        if self.kind == 'circle':
            cx, cy, r = self.geo
            return math.hypot(x - cx, y - cy) - r
        (ax, ay), (bx, by), r = self.geo
        vx, vy = bx - ax, by - ay
        ln2 = vx * vx + vy * vy
        t = 0 if ln2 == 0 else max(0.0, min(1.0, ((x - ax) * vx + (y - ay) * vy) / ln2))
        return math.hypot(x - ax - t * vx, y - ay - t * vy) - r

    def bbox(self):
        if self.kind == 'rect':
            return self.geo
        if self.kind == 'circle':
            cx, cy, r = self.geo
            return (cx - r, cy - r, cx + r, cy + r)
        (ax, ay), (bx, by), r = self.geo
        return (min(ax, bx) - r, min(ay, by) - r, max(ax, bx) + r, max(ay, by) + r)


def _pad_item(p, net, cls):
    bb = p.GetBoundingBox()
    lay = LAYERS if p.GetAttribute() in (pcbnew.PAD_ATTRIB_PTH, pcbnew.PAD_ATTRIB_NPTH) else (pcbnew.F_Cu,)
    if p.GetAttribute() == pcbnew.PAD_ATTRIB_SMD and not p.IsOnLayer(pcbnew.F_Cu):
        lay = (pcbnew.B_Cu,)
    if p.GetShape() == pcbnew.PAD_SHAPE_CIRCLE:
        c = p.GetPosition()
        return Item('circle', (mm(c.x), mm(c.y), mm(p.GetSize().x) / 2), lay, net, cls)
    return Item('rect', (mm(bb.GetLeft()), mm(bb.GetTop()), mm(bb.GetRight()), mm(bb.GetBottom())), lay, net, cls)


def _near_box(bb, x, y, r):
    return bb[0] - r <= x <= bb[2] + r and bb[1] - r <= y <= bb[3] + r


def _poly_dist(pts, x, y):
    """Distance from (x, y) to a closed polygon outline; 0 inside."""
    inside = False
    best = 1e9
    n = len(pts)
    for a in range(n):
        (x1, y1), (x2, y2) = pts[a], pts[(a + 1) % n]
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
            inside = not inside
        vx, vy = x2 - x1, y2 - y1
        ln2 = vx * vx + vy * vy
        t = 0 if ln2 == 0 else max(0.0, min(1.0, ((x - x1) * vx + (y - y1) * vy) / ln2))
        best = min(best, math.hypot(x - x1 - t * vx, y - y1 - t * vy))
    return 0.0 if inside else best


def _same_dir(d1, d2):
    def norm(d):
        g = math.gcd(abs(d[0]), abs(d[1])) or 1
        return (d[0] // g, d[1] // g)
    return norm(d1) == norm(d2)


def _seg_seg(a1, a2, b1, b2):
    def cross(o, p, q):
        return (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0])
    d1, d2 = cross(b1, b2, a1), cross(b1, b2, a2)
    d3, d4 = cross(a1, a2, b1), cross(a1, a2, b2)
    if ((d1 > 0) != (d2 > 0)) and ((d3 > 0) != (d4 > 0)):
        return 0.0
    def pd(p, s1, s2):
        vx, vy = s2[0] - s1[0], s2[1] - s1[1]
        ln2 = vx * vx + vy * vy
        t = 0 if ln2 == 0 else max(0.0, min(1.0, ((p[0] - s1[0]) * vx + (p[1] - s1[1]) * vy) / ln2))
        return math.hypot(p[0] - s1[0] - t * vx, p[1] - s1[1] - t * vy)
    return min(pd(a1, b1, b2), pd(a2, b1, b2), pd(b1, a1, a2), pd(b2, a1, a2))


def _anchors(it):
    if it.kind == 'seg':
        return (it.geo[0], it.geo[1])
    if it.kind == 'circle':
        return ((it.geo[0], it.geo[1]),)
    x0, y0, x1, y1 = it.geo
    return (((x0 + x1) / 2, (y0 + y1) / 2),)


def _touch(A, B):
    """Joined as KiCad joins copper: an anchor (track end, via or pad centre) of one lies inside the other."""
    for P, Q in ((A, B), (B, A)):
        for x, y in _anchors(P):
            if Q.dist(x, y) <= 0.005:
                return True
    if A.kind == 'rect' and B.kind == 'rect':
        a, b = A.geo, B.geo
        return not (a[2] < b[0] or b[2] < a[0] or a[3] < b[1] or b[3] < a[1])
    return False
