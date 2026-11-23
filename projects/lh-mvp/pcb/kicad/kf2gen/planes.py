"""Inner planes in the spec frame, and where a via of a plane net really reaches its plane.

L2 (In1.Cu) and L5 (In4.Cu) are solid GND. L4 (In3.Cu) is the power split: the +12V camera rail
around U7 and U24, the +12V_A UP rail between U6 and F13, a 3V3_SYS island under the logic and
fan control, +24V everywhere else. L3 (In2.Cu) carries signals."""

from .geom import OX, OY, H

PLANE_12V = [(84.0, 39.0), (128.0, 39.0), (128.0, 61.0), (84.0, 61.0)]
PLANE_12VA = [(53.0, 39.0), (83.0, 39.0), (83.0, 53.0), (53.0, 53.0)]
ISLAND_3V3 = (104.0, 97.0, 190.0, 146.0)
PLANE_24V = [(0.5, 0.5), (269.5, 0.5), (269.5, 179.5), (0.5, 179.5)]
MARGIN = 1.0        # vias keep this far inside their plane's outline


def _inside(poly, x, y):
    inside = False
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
            inside = not inside
    return inside


def _edge_dist(poly, x, y):
    best = 1e9
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
        vx, vy = x2 - x1, y2 - y1
        ln2 = vx * vx + vy * vy
        t = 0.0 if ln2 == 0 else max(0.0, min(1.0, ((x - x1) * vx + (y - y1) * vy) / ln2))
        best = min(best, ((x - x1 - t * vx) ** 2 + (y - y1 - t * vy) ** 2) ** 0.5)
    return best


def _in_rect(r, x, y, grow):
    return r[0] - grow <= x <= r[2] + grow and r[1] - grow <= y <= r[3] + grow


def covers(net, x, y, margin=MARGIN):
    """True where a via of `net` at spec (x, y) lands on that net's plane."""
    if net == 'GND':
        return True
    if net == '3V3_SYS':
        return _in_rect(ISLAND_3V3, x, y, -margin)
    if net == '+12V':
        return _inside(PLANE_12V, x, y) and _edge_dist(PLANE_12V, x, y) >= margin
    if net == '+12V_A':
        return _inside(PLANE_12VA, x, y) and _edge_dist(PLANE_12VA, x, y) >= margin
    if net == '+24V':
        return (_inside(PLANE_24V, x, y) and _edge_dist(PLANE_24V, x, y) >= margin
                and not _in_rect(ISLAND_3V3, x, y, margin)
                and not any(_inside(p, x, y) or _edge_dist(p, x, y) < margin for p in (PLANE_12V, PLANE_12VA)))
    return False


def covers_k(net, kx, ky, margin=MARGIN):
    """covers() for KiCad millimetres."""
    return covers(net, kx - OX, OY + H - ky, margin)
