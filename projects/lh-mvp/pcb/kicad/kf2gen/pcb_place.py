"""Placement of every part, in the spec frame (origin bottom-left, y up, mm).

Connectors, fuse holders, holes and the UP standoffs sit where kf2-board.json puts them. Under the
upside-down UP only flat SMD parts may go (placer.HEIGHT against the spec's under-UP limits), and
nothing that must be seen or reached with the UP fitted. The blocks are placed by pcb_place_power
(input filters, switches, logic supply), pcb_place_logic (MCU, UP link, analog, fans) and
pcb_place_sense (bus 3, NTC, probes, board T/RH, inputs, cross-link, modem alarm).
"""

from .geom import pad_at
from .placer import Placer

# pin row to the board edge: Degson 15EDGRM 8.0 mm (front flush); Degson 2EDGRM pins sit 10.5 mm behind
# its mating face but 10.0 mm from the edge, so its front stands 0.5 mm beyond the edge
DEPTH = {'TB508-GF': 10.0, 'TB381-GF': 8.0}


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


OUT_ROT = {'down': 270, 'up': 90, 'right': 0, 'left': 180}   # rotation that puts pad 2 (output) toward "out"


def fuse_origin(f):
    """Pin 1 position and rotation of a Littelfuse 646 holder from its body rect (26.6 x 9 mm, pin 1
    2.0 mm inside the body end, pin 2 22.6 mm further) and the side its output (pin 2) faces."""
    r = f['rect']
    if f['out'] == 'down':
        return r['x'] + r['w'] / 2.0, r['y'] + r['h'] - 2.0, 270
    if f['out'] == 'up':
        return r['x'] + r['w'] / 2.0, r['y'] + 2.0, 90
    if f['out'] == 'right':
        return r['x'] + 2.0, r['y'] + r['h'] / 2.0, 0
    return r['x'] + r['w'] - 2.0, r['y'] + r['h'] / 2.0, 180


def pin_xy(P, ref, num):
    x, y, r = P.pos[ref]
    return pad_at(P.fp(ref), x, y, r, num)


def _limits(P, spec):
    for k in spec['board']['keepouts']:
        r = k['rect']
        box = (r['x'], r['y'], r['x'] + r['w'], r['y'] + r['h'])
        if k['id'] == 'KO-UP':
            P.limit(box, 2.6, k['id'], visible=False)
        else:
            P.limit(box, -1.0, k['id'])


def place(d):
    from . import pcb_place_logic as logic
    from . import pcb_place_power as power
    from . import pcb_place_sense as sense
    P = Placer(d)
    spec = d.spec
    for h in spec['board']['mounting_holes']:
        x, y = h['xy']
        P.keepout(x - 5.2, y - 5.2, x + 5.2, y + 5.2, h['id'])
    _limits(P, spec)
    from .silk import BRAND_BOX
    P.keepout(*BRAND_BOX, 'branding')
    for c in spec['connectors']:
        x, y, r = connector_origin(c)
        P.fix(c['id'], x, y, r)
    for f in spec['fuse_holders_placed']:
        x, y, r = fuse_origin(f)
        P.fix(f['ref'], x, y, r)
    for f in spec['ptcs_placed']:
        P.near(f['ref'], f['xy'][0], f['xy'][1], OUT_ROT[f['out']], radius=2)
    for h in spec['board']['mounting_holes']:
        P.fix(h['id'], h['xy'][0], h['xy'][1], 0, check=False)
    for i, s in enumerate(spec['stack']['up_board']['standoffs']):
        x, y = s['xy']
        P.fix('H%d' % (11 + i), x, y, 0, check=False)
        P.keepout(x - 2.6, y - 2.6, x + 2.6, y + 2.6, 'H%d' % (11 + i))
    for ref, x, y in FIDUCIALS:
        P.fix(ref, x, y)

    power.inputs(P)
    sense.hole_caps(P)
    power.switches(P)
    power.logic_supply(P)
    branch_parts(P)
    logic.mcu(P)
    logic.up_link(P)
    logic.analog(P)
    logic.fans(P)
    sense.rs485(P)
    sense.ntc(P)
    sense.sht40(P)
    sense.probes(P)
    sense.can(P)
    sense.inputs(P)
    sense.crosslink(P)
    sense.modem(P)
    logic.far_pulls(P)
    leftovers = P.unplaced()
    if leftovers:
        raise ValueError('unplaced parts: %s' % leftovers)
    bad = P.limit_violations()
    if bad:
        raise ValueError('parts against the under-UP limits: %s' % bad)
    return P


FIDUCIALS = (('FID1', 2.5, 18.5), ('FID2', 265.0, 18.0), ('FID3', 14.0, 137.0))


# ---------------------------------------------------------------------------------
def branch_parts(P):
    """TVS, LED resistor and LED of every fused branch, in a column beside the output end of the holder
    or PTC rect."""
    from .design_switches import OUTPUTS
    spec = {f['ref']: f for f in P.d.spec['fuse_holders_placed'] + P.d.spec['ptcs_placed']}
    for bid, fref, nin, nout, tvs in OUTPUTS:
        f = spec[fref]
        r = f['rect']
        led = 'LED%d' % int(bid[1:])
        rled = P.find('R', nout, led + '_A')
        if f['out'] in ('down', 'up'):
            cx = r['x'] + r['w'] / 2.0 + f['side']
            if f['out'] == 'down':
                y0, step = r['y'] + 3.6, 1
            else:
                y0, step = r['y'] + r['h'] - 3.6, -1
            P.near(tvs, cx, y0, 90, radius=3)
            P.near(rled, cx, y0 + step * 6.4, 90, radius=3)
            P.near(led, cx, y0 + step * 9.6, 270 if step > 0 else 90, radius=3)
        else:
            cy = r['y'] - 3.4 if f.get('side') == 'below' else r['y'] + r['h'] + 3.4
            if f['out'] == 'right':
                x0, step = r['x'] + r['w'] - 5.0, -1
            else:
                x0, step = r['x'] + 5.0, 1
            P.near(tvs, x0, cy, 0, radius=3)
            P.near(rled, x0 + step * 7.0, cy, 0, radius=3)
            P.near(led, x0 + step * 10.4, cy, 180 if step < 0 else 0, radius=3)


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
