"""Inner planes in the spec frame, and where a via of a plane net really reaches its plane.

L2 (In1.Cu) and L5 (In4.Cu) are solid GND. L4 (In3.Cu) is the power split: +12V in the right
band from the X02 input stage over F13, the camera switch U24 and the fan fuses F06-F08; 3V3_SYS
islands around the MCU and under the input isolators along the top headers; +24V everywhere else."""

from .geom import OX, OY, H, W

PLANE_12V = [(173.0, 40.0), (258.0, 40.0), (258.0, 102.0), (173.0, 102.0)]
ISLAND_3V3 = (96.0, 76.0, 138.0, 108.0)
ISLAND_3V3_B = (114.0, 112.0, 234.0, 128.0)
PLANE_24V = [(0.5, 0.5), (W - 0.5, 0.5), (W - 0.5, H - 0.5), (0.5, H - 0.5)]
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
        return _in_rect(ISLAND_3V3, x, y, -margin) or _in_rect(ISLAND_3V3_B, x, y, -margin)
    if net == '+12V':
        return _inside(PLANE_12V, x, y) and _edge_dist(PLANE_12V, x, y) >= margin
    if net == '+24V':
        return (_inside(PLANE_24V, x, y) and _edge_dist(PLANE_24V, x, y) >= margin
                and not _in_rect(ISLAND_3V3, x, y, margin) and not _in_rect(ISLAND_3V3_B, x, y, margin)
                and not (_inside(PLANE_12V, x, y) or _edge_dist(PLANE_12V, x, y) < margin))
    return False


def region(net, x, y):
    """Which separate copper area of the net's plane a covered point lies on: the two 3V3_SYS
    islands are not joined on L4, every other plane is one area."""
    if net == '3V3_SYS':
        return 'B' if _in_rect(ISLAND_3V3_B, x, y, 0.0) else 'A'
    return ''


def region_k(net, kx, ky):
    return region(net, kx - OX, OY + H - ky)


def covers_k(net, kx, ky, margin=MARGIN):
    """covers() for KiCad millimetres."""
    return covers(net, kx - OX, OY + H - ky, margin)
