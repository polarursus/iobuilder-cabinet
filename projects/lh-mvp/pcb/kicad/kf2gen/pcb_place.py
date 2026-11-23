"""Placement of every part, in the spec frame (origin bottom-left, y up, mm).

Connectors, fuse holders, holes and the UP stack sit where kf2-board.json puts them; the area
under the UP takes only low parts (placer.LOW_LIBS). The blocks are placed by the modules
pcb_place_power (input, bucks, switches, logic supply), pcb_place_logic (UP link, expanders,
watchdog, fans) and pcb_place_sense (bus 3, NTC, probes, board T/RH, inputs, cross-link).
"""

from .geom import H, W, pad_at
from .placer import Placer

DEPTH = {'MSTB-GF': 10.0, 'MC-GF': 8.0}   # pin row to mating face (KiCad footprint geometry)


def connector_origin(c):
    """Pin 1 position and KiCad rotation of a spec connector."""
    if c['family'] not in DEPTH:                        # inner headers: pin 1 as the spec gives it
        x, y = c['position']['pin1_xy']
        return x, y, c['orientation']['rotation_deg']
    p = c['pitch_mm']
    n = c['poles']
    rot = c['orientation']['rotation_deg']
    body = c['position']['body']
    face = c['position']['face_centre_xy']
    depth = DEPTH[c['family']]
    cx, cy = body['x'] + body['w'] / 2.0, body['y'] + body['h'] / 2.0
    span = (n - 1) * p / 2.0
    if rot == 0:
        return cx - span, face[1] + depth, 0
    if rot == 90:
        return face[0] - depth, cy - span, 90
    if rot == 180:
        return cx + span, face[1] - depth, 180
    return face[0] + depth, cy + span, 270


def fuse_origin(f):
    """Pin 1 position and rotation of a fuse holder from its rect and output side."""
    r = f['rect']
    if f['out'] == 'down':
        return r['x'] + r['w'] / 2.0, r['y'] + r['h'] - 1.25, 270
    if f['out'] == 'up':
        return r['x'] + r['w'] / 2.0, r['y'] + 0.65, 90
    if f['out'] == 'right':
        return r['x'] + 1.25, r['y'] + r['h'] / 2.0, 0
    return r['x'] + r['w'] - 1.25, r['y'] + r['h'] / 2.0, 180


def pin_xy(P, ref, num):
    x, y, r = P.pos[ref]
    return pad_at(P.fp(ref), x, y, r, num)


def place(d):
    from . import pcb_place_logic as logic
    from . import pcb_place_power as power
    from . import pcb_place_sense as sense
    P = Placer(d)
    spec = d.spec
    for h in spec['board']['mounting_holes']:
        x, y = h['xy']
        P.keepout(x - 5.2, y - 5.2, x + 5.2, y + 5.2, h['id'])
    ko = spec['board']['keepouts'][0]['rect']
    P.low_zones.append((ko['x'], ko['y'], ko['x'] + ko['w'], ko['y'] + ko['h']))

    for c in spec['connectors']:
        x, y, r = connector_origin(c)
        P.fix(c['id'], x, y, r)
    for f in spec['fuse_holders_placed']:
        x, y, r = fuse_origin(f)
        P.fix(f['ref'], x, y, r)
    for h in spec['board']['mounting_holes']:
        P.fix(h['id'], h['xy'][0], h['xy'][1], 0, check=False)
    for i, s in enumerate(spec['stack']['up_board']['standoffs']):
        P.fix('H%d' % (11 + i), s['xy'][0], s['xy'][1], 0, check=False)
    P.fix('FID1', 30.0, 5.0)
    P.fix('FID2', 236.0, 18.0)
    P.fix('FID3', 4.0, 139.6)

    power.power_input(P)
    power.switches(P)
    power.bucks(P)
    power.logic_supply(P)
    branch_parts(P)
    logic.up_link(P)
    logic.expanders(P)
    logic.monitoring(P)
    logic.watchdog(P)
    logic.fans(P)
    sense.rs485(P)
    sense.ntc(P)
    sense.probes(P)
    sense.sht40(P)
    sense.inputs(P)
    sense.crosslink(P)
    leftovers = P.unplaced()
    if leftovers:
        raise ValueError('unplaced parts: %s' % leftovers)
    tall = P.tall_in_low_zones()
    if tall:
        raise ValueError('tall parts under the UP: %s' % tall)
    return P


# ---------------------------------------------------------------------------------
def branch_parts(P):
    """TVS, LED resistor and LED of every fused branch, beside its fuse or at its connector."""
    from .design_switches import OUTPUTS
    side = {f['ref']: (f['out'], f.get('side')) for f in P.d.spec['fuse_holders_placed']}
    for bid, fref, nin, nout, tvs in OUTPUTS:
        fx, fy, frot = P.pos[fref]
        led = 'LED%d' % int(bid[1:])
        rled = P.find('R', nout, led + '_A')
        out, dx = side[fref]
        if out == 'down':                       # bottom row, pin 2 at y 15.25
            P.near(tvs, fx + dx, 17.6, 90, radius=3)
            P.near(rled, fx + dx - (1.2 if dx > 0 else -1.2), 24.2, 90, radius=3)
            P.near(led, fx + dx - (1.2 if dx > 0 else -1.2), 27.6, 270, radius=3)
        elif out == 'up':                       # top row, pin 2 at y 138.65
            P.near(tvs, fx + dx, H - 17.4, 270, radius=3)
            P.near(rled, fx + dx - (1.2 if dx > 0 else -1.2), H - 24.0, 270, radius=3)
            P.near(led, fx + dx - (1.2 if dx > 0 else -1.2), H - 27.4, 90, radius=3)
        elif out == 'right':                    # right column: parts above the holder, at the connector
            P.near(tvs, W - 17.6, fy + 8.6, 0, radius=3)
            P.near(rled, W - 29.0, fy + 7.8, 0, radius=3)
            P.near(led, W - 32.4, fy + 7.8, 180, radius=3)
        else:                                   # F05 on the left: parts at X42 pin 1, under the UP
            px, py = pin_xy(P, 'X42', 1)
            P.near(tvs, px + 8.0, py + 1.5, 0, radius=4)
            P.near(rled, 40.6, 49.6, 90, radius=3)
            P.near(led, 40.6, 46.0, 270, radius=3)
    f = P.find
    P.near(f('R', '+24V_S2', 'F02_OK'), P.pos['F02'][0] + 8.0 - 1.2, 31.0, 90, radius=3)
    P.near(f('R', 'F02_OK', 'GND'), P.pos['F02'][0] + 8.0 - 1.2, 34.6, 90, radius=3)
    P.near(f('R', '+12V_UP', 'F13_OK'), P.pos['F13'][0] + 8.0 - 1.2, 31.0, 90, radius=3)
    P.near(f('R', 'F13_OK', 'GND'), P.pos['F13'][0] + 8.0 - 1.2, 34.6, 90, radius=3)
    P.near(f('R', '+24V_DI', 'F12_OK'), P.pos['F12'][0] + 8.0 - 1.2, H - 31.0, 90, radius=3)
    P.near(f('R', 'F12_OK', 'GND'), P.pos['F12'][0] + 8.0 - 1.2, H - 34.6, 90, radius=3)


# ---------------------------------------------------------------------------------
# PROFET helpers shared by the placement modules
PROFET_ROW_DUAL = 7.5


def _pr(P, ic, kind):
    """Parts of a PROFET application circuit by role."""
    f = P.find
    g = '%s_GND' % ic
    roles = {
        'RGND': lambda: f('R', g, 'GND'),
        'RIS': lambda: f('R', 'IS_' + ic, 'GND'),
        'RSENSE': lambda: f('R', 'IS_' + ic, 'IS_%s_ADC' % ic),
        'CSENSE': lambda: f('C', 'IS_%s_ADC' % ic, 'GND'),
    }
    return roles[kind]()


def _src_of(P, ic, dev_net):
    """Resistor between the control net and the device-side pin net."""
    for p in P.d.parts:
        if p.ref.startswith('R') and p.ref not in P.pos and dev_net in p.resolved.values():
            return p.ref
    raise KeyError(dev_net)


def _cout(P, net):
    return P.find('C', net, 'GND')


def profet_down(P, ic, x, y):
    """PG-TSDSO-14 turned 270: outputs face the fuses below, logic pins and resistor row above."""
    P.fix(ic, x, y, 270)
    row = y + PROFET_ROW_DUAL
    P.fix(_src_of(P, ic, ic + '_IN1'), x - 5.4, row, 270)
    P.fix(_src_of(P, ic, ic + '_DSEL'), x - 3.6, row, 270)
    P.fix(_pr(P, ic, 'RSENSE'), x - 1.8, row, 90)
    P.fix(_pr(P, ic, 'RIS'), x, row, 90)
    P.fix(_src_of(P, ic, ic + '_DEN'), x + 1.8, row, 270)
    P.fix(_src_of(P, ic, ic + '_IN0'), x + 3.6, row, 270)
    P.fix(_pr(P, ic, 'RGND'), x + 5.4, row, 90)
    P.near(_pr(P, ic, 'CSENSE'), x - 1.8, row + 3.4, 90)
    rail = P.d.by_ref[ic].resolved['15']
    P.near(P.find('C', rail, 'GND', sheet=P.d.by_ref[ic].sheet), x + 4.4, y + 0.8, 90)
    part = P.d.by_ref[ic]
    P.near(_cout(P, part.resolved['8']), x - 4.4, y - 1.6, 90)
    P.near(_cout(P, part.resolved['12']), x + 4.4, y - 2.6, 90)


def profet_right(P, ic, x, y):
    """PG-TSDSO-14 at 0: OUT0 (12-14) top right, OUT1 (8-10) bottom right, logic pins and resistors left."""
    P.fix(ic, x, y, 0)
    col = x - PROFET_ROW_DUAL
    # pin 1 (GND) at the top, then IN0, DEN, IS, DSEL, IN1: the resistor column follows the pin order
    for ref, dy, r in ((_pr(P, ic, 'RGND'), 5.4, 180), (_src_of(P, ic, ic + '_IN0'), 3.6, 0),
                       (_src_of(P, ic, ic + '_DEN'), 1.8, 0), (_pr(P, ic, 'RIS'), 0.0, 180),
                       (_pr(P, ic, 'RSENSE'), -1.8, 180), (_src_of(P, ic, ic + '_DSEL'), -3.6, 0),
                       (_src_of(P, ic, ic + '_IN1'), -5.4, 0)):
        P.fix(ref, col, y + dy, r)
    P.near(_pr(P, ic, 'CSENSE'), col - 3.4, y, 180)
    rail = P.d.by_ref[ic].resolved['15']
    P.near(P.find('C', rail, 'GND', sheet=P.d.by_ref[ic].sheet), x - 0.8, y + 4.4, 0)
    part = P.d.by_ref[ic]
    P.near(_cout(P, part.resolved['12']), x + 2.6, y + 4.4, 0)
    P.near(_cout(P, part.resolved['8']), x + 2.6, y - 4.4, 0)
