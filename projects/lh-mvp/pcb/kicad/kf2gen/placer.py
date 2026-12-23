"""Placement helper: part lookup by nets, courtyard occupancy and a nearest-free-spot search."""

import math

from . import geom

GAP = 0.2499        # extra space between courtyards (0.25 with a rounding margin)
MIN_EDGE = 1.0      # courtyard to board edge (connectors excepted)
# approximate maximum body height above the board (mm) by footprint, longest prefix first
HEIGHT = (('Resistor_SMD:', 0.7), ('Capacitor_SMD:C_0603', 0.9), ('Capacitor_SMD:C_0805', 1.35),
          ('Capacitor_SMD:C_1206', 1.8), ('Capacitor_SMD:C_1210', 2.7), ('Capacitor_SMD:CP_Elec', 6.9),
          ('LED_SMD:', 0.8), ('Package_TO_SOT_SMD:SOT-23', 1.45), ('Package_SO:ONSemi_SO-8FL', 1.1),
          ('Package_SO:', 1.75), ('Package_QFP:', 1.6), ('Package_DFN_QFN:', 1.0), ('Diode_SMD:D_SMA', 2.3),
          ('Diode_SMD:D_SMB', 2.45), ('Diode_SMD:D_SMC', 2.65), ('Diode_SMD:D_SOD-123', 1.35),
          ('kf2:Panasonic_SOP-4', 2.1), ('kf2:Infineon', 1.2), ('Fuse:Fuse_1206', 0.9), ('Fuse:Fuse_1812', 1.6), ('Fuse:Fuse_Bourns_MF-SM', 3.0), ('TestPoint:', 0.1),
          ('Jumper:', 0.1), ('Sensor_Humidity:', 0.8), ('Fiducial:', 0.0), ('MountingHole:', 0.0),
          ('Inductor_SMD:', 4.0), ('kf2:L_CommonModeChoke_TDK_ACT45B', 3.0), ('kf2:L_CommonModeChoke', 7.0), ('Crystal:', 0.9), ('Button_Switch_SMD:', 4.5))
VISIBLE = ('LED', 'SW', 'J', 'X', 'F')      # seen or reached with the UP fitted (F17 excepted)


def height(fpid):
    for prefix, h in HEIGHT:
        if fpid.startswith(prefix):
            return h
    return 20.0


def must_show(ref):
    return ref.startswith(VISIBLE) and ref != 'F17'


class Placer:
    def __init__(self, design):
        self.d = design
        self.pos = {}          # ref -> (x, y, rot)
        self.boxes = []        # (x0, y0, x1, y1, ref)
        self.keepouts = []     # (x0, y0, x1, y1, name)
        self.limits = []       # (x0, y0, x1, y1, max height, name, visible parts allowed)
        self._h = 0.0
        self._show = False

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

    def limit(self, box, max_h, name, visible=True):
        """An area for parts up to max_h (mm; below 0: no parts); visible=False also bars parts that
        must be seen or reached (LEDs, switches, headers, fuse holders)."""
        self.limits.append(tuple(box) + (max_h, name, visible))

    def _limited(self, b, h, show):
        for k in self.limits:
            if b[0] < k[2] and b[2] > k[0] and b[1] < k[3] and b[3] > k[1]:
                if h > k[4] or (show and not k[6]):
                    return True
        return False

    def _free(self, b, ignore_keepouts=False):
        if not ignore_keepouts:
            if not geom.on_board(b, MIN_EDGE):
                return False
            for k in self.keepouts:
                if b[0] < k[2] and b[2] > k[0] and b[1] < k[3] and b[3] > k[1]:
                    return False
            if self._limited(b, self._h, self._show):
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
        self._h = height(fpid)
        self._show = must_show(ref)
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

    def limit_violations(self):
        """Refs of placed parts (fixed ones included) against an area limit."""
        bad = []
        for b in self.boxes:
            ref = b[4]
            if ref.startswith(('H', 'FID')) or ref == 'J1':
                continue
            g = (b[0] + 0.01, b[1] + 0.01, b[2] - 0.01, b[3] - 0.01)
            if self._limited(g, height(self.fp(ref)), must_show(ref)):
                bad.append(ref)
        return bad
