"""Board frame: the spec frame (origin bottom-left, y up, mm) and the KiCad frame (y down).

KiCad footprint orientation is counter-clockwise as seen from the top, the same sense as a
counter-clockwise rotation in the spec frame.
"""

import functools
import math
import os

import pcbnew

from . import board as project_board

OX, OY = 20.0, 20.0          # KiCad position of the spec origin's x and of the board top edge
STD_FP = '/usr/share/kicad/footprints'
LOCAL_FP = {'kf2': os.path.join(project_board.HERE, 'lib', 'kf2.pretty')}


def _outline():
    import json
    spec = json.load(open(project_board.SPEC, encoding='utf-8'))
    o = spec['board']['outline']
    w, h = float(o['w']), float(o['h'])
    pts = [tuple(p) for p in o.get('points') or [(0, 0), (w, 0), (w, h), (0, h)]]
    cuts = [[tuple(p) for p in c['points']] for c in o.get('cutouts', [])]
    slots = [(tuple(s['from']), tuple(s['to']), float(s['width'])) for s in o.get('slots', [])]
    return w, h, pts, cuts, slots, float(o.get('corner_radius', 3.0)), float(o.get('inner_radius', 1.0))


# board size (bounding box), the rectilinear outline (counter-clockwise, spec frame), the cut-outs and the milled slots
W, H, OUTLINE, CUTOUTS, SLOTS, CORNER_R, INNER_R = _outline()


def _edges(poly):
    return list(zip(poly, poly[1:] + poly[:1]))


def point_in(poly, x, y):
    inside = False
    for (x1, y1), (x2, y2) in _edges(poly):
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
            inside = not inside
    return inside


def _crosses(poly, b):
    """True if an edge of the rectilinear polygon passes through the open box b."""
    for (x1, y1), (x2, y2) in _edges(poly):
        if x1 == x2 and b[0] < x1 < b[2] and min(y1, y2) < b[3] and max(y1, y2) > b[1]:
            return True
        if y1 == y2 and b[1] < y1 < b[3] and min(x1, x2) < b[2] and max(x1, x2) > b[0]:
            return True
    return False


def on_board(b, margin=0.0):
    """True if the box (x0, y0, x1, y1), grown by margin, lies on the board: inside the outline and
    clear of every cut-out."""
    g = (b[0] - margin, b[1] - margin, b[2] + margin, b[3] + margin)
    corners = ((g[0], g[1]), (g[2], g[1]), (g[2], g[3]), (g[0], g[3]))
    if not all(point_in(OUTLINE, x, y) for x, y in corners) or _crosses(OUTLINE, g):
        return False
    for c in CUTOUTS:
        if any(point_in(c, x, y) for x, y in corners) or _crosses(c, g):
            return False
        cx, cy = c[0]
        if g[0] < cx < g[2] and g[1] < cy < g[3]:
            return False
    return True


def vertex_radii(poly, outer=True):
    """Fillet radius per vertex: the board's outer corners get CORNER_R, notch and cut-out corners INNER_R."""
    out = []
    for x, y in poly:
        corner = outer and x in (0.0, W) and y in (0.0, H)
        out.append(CORNER_R if corner else INNER_R)
    return out


def filleted(poly, radii):
    """Segments and arcs (spec frame) of a rectilinear polygon with every corner rounded:
    [('seg', a, b), ('arc', a, mid, b), ...]."""
    n = len(poly)
    tang = []
    for i in range(n):
        px, py = poly[i]
        ax, ay = poly[i - 1]
        bx, by = poly[(i + 1) % n]
        r = radii[i]
        d1 = ((px - ax) / math.hypot(px - ax, py - ay), (py - ay) / math.hypot(px - ax, py - ay))
        d2 = ((bx - px) / math.hypot(bx - px, by - py), (by - py) / math.hypot(bx - px, by - py))
        a = (px - d1[0] * r, py - d1[1] * r)
        b = (px + d2[0] * r, py + d2[1] * r)
        c = (a[0] + d2[0] * r, a[1] + d2[1] * r)
        ln = math.hypot(px - c[0], py - c[1])
        mid = (c[0] + (px - c[0]) / ln * r, c[1] + (py - c[1]) / ln * r)
        tang.append((a, mid, b))
    out = []
    for i in range(n):
        a, mid, b = tang[i]
        out.append(('arc', a, mid, b))
        out.append(('seg', b, tang[(i + 1) % n][0]))
    return out


def to_k(x, y):
    """Spec (x, y) to KiCad internal units."""
    return pcbnew.VECTOR2I(pcbnew.FromMM(OX + x), pcbnew.FromMM(OY + H - y))


def from_k(v):
    return (pcbnew.ToMM(v.x) - OX, OY + H - pcbnew.ToMM(v.y))


def rot(dx, dy, deg):
    """Rotate a spec-frame vector counter-clockwise."""
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    return (dx * c - dy * s, dx * s + dy * c)


def load_footprint(fpid):
    lib, name = fpid.split(':', 1)
    path = LOCAL_FP.get(lib) or os.path.join(STD_FP, lib + '.pretty')
    fp = pcbnew.FootprintLoad(path, name)
    if fp is None:
        raise KeyError('footprint not found: ' + fpid)
    return fp


@functools.lru_cache(None)
def fp_info(fpid):
    """Courtyard box (spec frame, rot 0, relative to the origin) and pad offsets {num: [(dx, dy)]}."""
    fp = load_footprint(fpid)
    fp.BuildCourtyardCaches()
    c = fp.GetCourtyard(pcbnew.F_CrtYd)
    if c.OutlineCount():
        bb = c.BBox()
    else:
        bb = fp.GetBoundingBox(False)
    x0, x1 = pcbnew.ToMM(bb.GetLeft()), pcbnew.ToMM(bb.GetRight())
    y0, y1 = -pcbnew.ToMM(bb.GetBottom()), -pcbnew.ToMM(bb.GetTop())
    pads = {}
    for p in fp.Pads():
        pos = p.GetPosition()
        pads.setdefault(p.GetNumber(), []).append((pcbnew.ToMM(pos.x), -pcbnew.ToMM(pos.y)))
    return (x0, y0, x1, y1), pads


def box_at(fpid, x, y, deg):
    (x0, y0, x1, y1), _ = fp_info(fpid)
    pts = [rot(px, py, deg) for px, py in ((x0, y0), (x0, y1), (x1, y0), (x1, y1))]
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    return (x + min(xs), y + min(ys), x + max(xs), y + max(ys))


def pad_at(fpid, x, y, deg, num, index=0):
    _, pads = fp_info(fpid)
    dx, dy = pads[str(num)][index]
    rx, ry = rot(dx, dy, deg)
    return (round(x + rx, 4), round(y + ry, 4))
