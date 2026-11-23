"""Placement helper: part lookup by nets, courtyard occupancy and a nearest-free-spot search."""

import math

from . import geom

GAP = 0.2499        # extra space between courtyards (0.25 with a rounding margin)
MIN_EDGE = 1.0      # courtyard to board edge (connectors excepted)
# footprint libraries low enough (3 mm) and cool enough for the area under the stacked UP
LOW_LIBS = ('Resistor_SMD:', 'Capacitor_SMD:C_0', 'Capacitor_SMD:C_1206', 'Capacitor_SMD:C_1210', 'LED_SMD:',
            'Package_TO_SOT_SMD:', 'Package_DFN_QFN:', 'Diode_SMD:D_SMB', 'Diode_SMD:D_SMA', 'TestPoint:',
            'Jumper:', 'NetTie:', 'kf2:Panasonic_SOP-4_GS', 'Package_SO:SOIC-8_', 'Package_SO:SOIC-16_',
            'Package_SO:TSSOP', 'Package_SO:SSOP', 'Package_SO:VSSOP', 'Sensor_Humidity:', 'MountingHole:',
            'Fiducial:')


def is_low(fpid):
    return fpid.startswith(LOW_LIBS)


class Placer:
    def __init__(self, design):
        self.d = design
        self.pos = {}          # ref -> (x, y, rot)
        self.boxes = []        # (x0, y0, x1, y1, ref)
        self.keepouts = []     # (x0, y0, x1, y1, name)
        self.low_zones = []    # (x0, y0, x1, y1): only low parts (is_low) may sit here
        self._low = True

    # lookup --------------------------------------------------------------------
    def find(self, prefix, *nets, sheet=None, placed=False):
        """First part (creation order) with this ref prefix whose net set is exactly `nets`."""
        want = set(nets)
        for p in self.d.parts:
            if not p.ref.startswith(prefix) or (p.ref in self.pos) != placed:
                continue
            if sheet and p.sheet != sheet:
                continue
            got = {n for n in p.resolved.values() if n}
            if got == want:
                return p.ref
        raise KeyError('no unplaced %s with nets %s' % (prefix, sorted(want)))

    def fp(self, ref):
        return self.d.by_ref[ref].footprint

    # occupancy -----------------------------------------------------------------
    def keepout(self, x0, y0, x1, y1, name):
        self.keepouts.append((x0, y0, x1, y1, name))

    def _free(self, b, ignore_keepouts=False):
        if not ignore_keepouts:
            if b[0] < MIN_EDGE or b[1] < MIN_EDGE or b[2] > geom.W - MIN_EDGE or b[3] > geom.H - MIN_EDGE:
                return False
            for k in self.keepouts:
                if b[0] < k[2] and b[2] > k[0] and b[1] < k[3] and b[3] > k[1]:
                    return False
            if not self._low:
                for k in self.low_zones:
                    if b[0] < k[2] and b[2] > k[0] and b[1] < k[3] and b[3] > k[1]:
                        return False
        for o in self.boxes:
            if b[0] < o[2] + GAP and b[2] + GAP > o[0] and b[1] < o[3] + GAP and b[3] + GAP > o[1]:
                return False
        return True

    def fix(self, ref, x, y, deg=0, check=True):
        if ref in self.pos:
            raise ValueError('placed twice: ' + ref)
        b = geom.box_at(self.fp(ref), x, y, deg)
        if check and not self._free(b, ignore_keepouts=True):
            hits = [o[4] for o in self.boxes if b[0] < o[2] and b[2] > o[0] and b[1] < o[3] and b[3] > o[1]]
            raise ValueError('%s at (%.2f, %.2f) overlaps %s' % (ref, x, y, hits))
        self.pos[ref] = (round(x, 3), round(y, 3), deg)
        self.boxes.append(b + (ref,))
        return ref

    def near(self, ref, x, y, deg=0, radius=14.0, step=0.25, prefer=None):
        """Place at (x, y) or the closest free spot; prefer = (dx, dy) biases the search direction."""
        fpid = self.fp(ref)
        self._low = is_low(fpid)
        best = None
        n = int(radius / step)
        cands = []
        for i in range(-n, n + 1):
            for j in range(-n, n + 1):
                dx, dy = i * step, j * step
                dist = math.hypot(dx, dy)
                if dist > radius:
                    continue
                if prefer:
                    dist -= 0.3 * (dx * prefer[0] + dy * prefer[1])
                cands.append((dist, dx, dy))
        cands.sort()
        for dist, dx, dy in cands:
            b = geom.box_at(fpid, x + dx, y + dy, deg)
            if self._free(b):
                best = (x + dx, y + dy)
                break
        if best is None:
            raise ValueError('no free spot for %s near (%.1f, %.1f)' % (ref, x, y))
        return self.fix(ref, best[0], best[1], deg, check=False)

    def unplaced(self):
        return [p.ref for p in self.d.parts if p.ref not in self.pos]

    def tall_in_low_zones(self):
        """Refs of parts that are not low but overlap a low zone (must stay empty)."""
        bad = []
        for b in self.boxes:
            if is_low(self.fp(b[4])):
                continue
            for k in self.low_zones:
                if b[0] < k[2] - 0.01 and b[2] > k[0] + 0.01 and b[1] < k[3] - 0.01 and b[3] > k[1] + 0.01:
                    bad.append(b[4])
        return bad
