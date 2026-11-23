"""Board frame: the spec frame (origin bottom-left, y up, mm) and the KiCad frame (y down).

KiCad footprint orientation is counter-clockwise as seen from the top, the same sense as a
counter-clockwise rotation in the spec frame.
"""

import functools
import math
import os

import pcbnew

OX, OY = 20.0, 20.0          # KiCad position of the spec origin's x and of the board top edge
STD_FP = '/usr/share/kicad/footprints'
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOCAL_FP = {'kf2': os.path.join(HERE, 'lib', 'kf2.pretty')}


def _outline():
    import json
    spec = json.load(open(os.path.join(HERE, '..', 'kf2-board.json'), encoding='utf-8'))
    o = spec['board']['outline']
    return float(o['w']), float(o['h'])


W, H = _outline()                # board size from the spec outline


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
