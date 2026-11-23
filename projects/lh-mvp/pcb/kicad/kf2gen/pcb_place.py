"""Placement of every part, in the spec frame (origin bottom-left, y up, mm).

Connectors, fuse holders and holes sit where kf2-board.json puts them; ICs follow its
placement groups; passives are clustered at the pins they serve.
"""

from .placer import Placer

DEPTH = {'MSTB-GF': 10.0, 'MC-GF': 8.0}   # pin row to mating face (KiCad footprint geometry)
NUDGE = {'J4': 1.3, 'J2': 1.6, 'J3': 1.95}   # KiCad MC/MSTB courtyards are wider than the spec bodies


def connector_origin(c):
    """Pin 1 position and KiCad rotation of a spec connector."""
    p = c['pitch_mm']
    n = c['poles']
    rot = c['orientation']['rotation_deg']
    body = c['position']['body']
    face = c['position']['face_centre_xy']
    depth = DEPTH[c['family']]
    cx, cy = body['x'] + body['w'] / 2.0 + NUDGE.get(c['id'], 0.0), body['y'] + body['h'] / 2.0
    span = (n - 1) * p / 2.0
    if rot == 0:
        return cx - span, face[1] + depth, 0
    if rot == 90:
        return face[0] - depth, cy - span, 90
    if rot == 180:
        return cx + span, face[1] - depth, 180
    return face[0] + depth, cy + span, 270


def fuse_origin(f):
    r = f['rect']
    if r['h'] > r['w']:
        cx = r['x'] + r['w'] / 2.0
        if r['y'] < 90:
            return cx, r['y'] + r['h'] - 1.25, 270      # bottom row: pin 1 on top, output down
        return cx, r['y'] + 0.65, 90                    # top row: pin 1 below, output up
    cy = r['y'] + r['h'] / 2.0
    if r['x'] > 200:
        return r['x'] + 1.25, cy, 0                     # right column: output to the right
    return r['x'] + r['w'] - 1.25, cy, 180              # F12: output to the left


def place(d):
    P = Placer(d)
    spec = d.spec
    # keep-outs: mounting holes, the UP footprint
    for h in spec['board']['mounting_holes']:
        x, y = h['xy']
        P.keepout(x - 5.2, y - 5.2, x + 5.2, y + 5.2, h['id'])
    ko = spec['board']['keepouts'][0]['rect']
    P.keepout(ko['x'], ko['y'], ko['x'] + ko['w'], ko['y'] + ko['h'], 'UP')

    # fixed mechanics --------------------------------------------------------------
    for c in spec['connectors']:
        if c['id'] == 'J1':
            P.fix('J1', 100.18, 146.73, 0)
        else:
            x, y, r = connector_origin(c)
            P.fix(c['id'], x, y, r)
    for f in spec['fuse_holders_placed']:
        x, y, r = fuse_origin(f)
        P.fix(f['ref'], x, y, r)
    for h in spec['board']['mounting_holes']:
        P.fix(h['id'], h['xy'][0], h['xy'][1], 0, check=False)
    for i, s in enumerate(spec['stack']['up_board']['standoffs']):
        P.fix('H%d' % (11 + i), s['xy'][0], s['xy'][1], 0, check=False)
    P.fix('FID1', 40.0, 4.0)
    P.fix('FID2', 251.0, 176.0)
    P.fix('FID3', 100.0, 62.0)

    power_inputs(P)
    logic_supply(P)
    for ic, x, y in (('U20', 178.8, 47.0), ('U21', 222.3, 47.0), ('U24', 92.8, 47.0)):
        profet_dual(P, ic, x, y)
    profet_quad_up(P, 'U22', 197.0, 132.0)
    profet_quad_left(P, 'U23', 219.0, 72.0)
    branch_parts(P)
    up_link(P)
    expanders(P)
    monitoring(P)
    fans(P)
    rs485(P)
    inputs(P)
    crosslink(P)
    leftovers = P.unplaced()
    if leftovers:
        raise ValueError('unplaced parts: %s' % leftovers)
    return P


# ---------------------------------------------------------------------------------
def power_inputs(P):
    f = P.find
    P.fix('D1', 19.5, 43.7, 270)
    P.fix(f('C', '+24V_IN', 'GND'), 24.5, 43.7, 270)
    P.fix('Q1', 31.5, 43.7, 0)
    P.fix('U1', 32.0, 37.2, 90)
    P.fix(f('C', 'U1_VCAP', '+24V_IN'), 29.0, 36.8, 90)
    P.fix('C1', 41.0, 43.2, 0)
    P.fix('C2', 37.6, 36.6, 0)
    P.fix('D2', 19.5, 24.0, 270)
    P.fix(f('C', '+12V_IN', 'GND'), 24.5, 24.0, 270)
    P.fix('Q2', 31.5, 24.0, 0)
    P.fix('U2', 32.0, 17.5, 90)
    P.fix(f('C', 'U2_VCAP', '+12V_IN'), 29.0, 17.1, 90)
    P.fix('C3', 41.0, 23.5, 0)
    P.fix('C4', 37.6, 16.9, 0)
    P.near(f('R', '+24V', 'LED17_A'), 43.5, 36.4, 0, radius=1.0)
    P.near('LED17', 43.5, 34.6, 180, radius=1.0)
    P.near(f('R', '+12V', 'LED18_A'), 43.5, 31.0, 0, radius=1.0)
    P.near('LED18', 43.5, 29.3, 180, radius=1.0)
    P.near('TP1', 47.6, 36.0, radius=3.0)
    P.near('TP2', 46.0, 27.0)
    P.near('TP6', 24.5, 34.0)


def logic_supply(P):
    f = P.find
    P.fix('D3', 153.0, 72.0, 180)
    P.fix('D4', 153.0, 67.0, 180)
    P.near('F17', 159.4, 69.5, 0, radius=2)
    P.fix('U3', 167.0, 66.0, 0)
    P.near(f('C', 'VLOG', 'GND'), 163.6, 71.6, 90)
    P.near(f('C', 'VLOG', 'GND'), 166.4, 71.6, 90)
    P.near(f('C', 'VLOG', 'GND'), 161.6, 71.6, 90)
    P.near(f('R', 'VLOG', 'U3_EN'), 160.4, 65.4, 0)
    P.near(f('R', 'U3_EN', 'GND'), 160.4, 63.6, 0)
    P.near(f('R', 'U3_RON', 'GND'), 160.4, 61.8, 0)
    P.near(f('C', 'U3_BST', 'U3_SW'), 172.0, 67.4, 90, radius=2)
    P.fix('L1', 176.0, 67.0, 270)
    P.near(f('R', '5V_SYS', 'U3_FB'), 172.6, 63.2, 0)
    P.near(f('R', 'U3_FB', 'GND'), 172.6, 61.4, 0)
    P.near(f('R', 'U3_SW', 'U3_RA'), 176.4, 62.4, 90)
    P.near(f('C', 'U3_RA', '5V_SYS'), 178.4, 62.4, 90)
    P.near(f('C', 'U3_RA', 'U3_FB'), 172.6, 59.6, 0)
    P.near(f('C', '5V_SYS', 'GND'), 181.2, 67.0, 90)
    P.near(f('C', '5V_SYS', 'GND'), 184.2, 67.0, 90)
    P.near(f('R', 'U3_PGOOD', '5V_SYS'), 168.0, 60.4, 0)
    P.near('TP13', 166.0, 57.5)
    P.near('U4', 182.5, 61.0, 0)
    P.near(f('C', '5V_SYS', 'GND', sheet='logic_supply'), 186.0, 61.5, 90)
    P.near(f('C', '3V3_SYS', 'GND', sheet='logic_supply'), 182.5, 57.6, 0)
    P.near(f('R', '5V_SYS', 'LED19_A'), 188.0, 69.0, 0)
    P.near('LED19', 188.0, 71.0, 0)
    P.near(f('R', '3V3_SYS', 'LED20_A'), 188.0, 66.0, 0)
    P.near('LED20', 188.0, 64.0, 0)
    P.near('TP3', 157.5, 74.5)
    P.near('TP4', 180.5, 71.5)
    P.near('TP5', 187.5, 58.0)
    P.near('TP9', 156.5, 62.0)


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


def _profet_nets(P, ic):
    part = P.d.by_ref[ic]
    nets = {}
    for num, net in part.resolved.items():
        nets.setdefault(net, []).append(num)
    return part, nets


def _src_of(P, ic, dev_net):
    """Resistor between the expander-side net and the device-side pin net."""
    for p in P.d.parts:
        if p.ref.startswith('R') and p.ref not in P.pos and dev_net in p.resolved.values():
            return p.ref
    raise KeyError(dev_net)


def _cout(P, net):
    return P.find('C', net, 'GND')


# IC centre to its resistor row: leaves a fan-out band between the logic pins and their resistors
PROFET_ROW = 8.8
PROFET_ROW_DUAL = 7.5


def profet_dual(P, ic, x, y):
    """PG-TSDSO-14 turned 270: outputs face the fuses below, logic pins face up."""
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
    out0, out1 = part.resolved['12'], part.resolved['8']
    P.near(_cout(P, out1), x - 4.4, y - 1.6, 90)
    P.near(_cout(P, out0), x + 4.4, y - 2.6, 90)


def profet_quad_up(P, ic, x, y):
    """PG-TSDSO-24 turned 90: outputs face up toward F06-F08, logic pins face down."""
    P.fix(ic, x, y, 90)
    row = y - PROFET_ROW
    order = [('RGND', -9.0, 270), ('U22_IN0', -7.2, 90), ('U22_IN1', -5.4, 90), ('U22_DEN', -3.6, 90),
             ('RIS', -1.8, 270), ('RSENSE', 0.0, 270), ('U22_DSEL0', 1.8, 90), ('U22_DSEL1', 3.6, 90),
             ('U22_IN2', 5.4, 90), ('U22_IN3', 7.2, 90)]
    for role, dx, r in order:
        ref = _pr(P, ic, role) if role.isupper() and not role.startswith('U') else _src_of(P, ic, role)
        P.fix(ref, x + dx, row, r)
    P.near(_pr(P, ic, 'CSENSE'), x, row - 3.4, 270)
    P.near(P.find('C', '+24V', 'GND', sheet='sw24b'), x + 6.2, y - 1.0, 90)
    part = P.d.by_ref[ic]
    for k, (pin, dx) in enumerate((('22', -6.4), ('19', -6.4), ('16', 6.4), ('13', 6.4))):
        P.near(_cout(P, part.resolved[pin]), x + dx, y + (2.6 if k in (0, 2) else -0.8) + (0 if k < 2 else 1.6), 90)


def profet_quad_left(P, ic, x, y):
    """PG-TSDSO-24 at 0: outputs on the right, logic pins on the left."""
    P.fix(ic, x, y, 0)
    col = x - PROFET_ROW
    order = [('RGND', 8.1, 180), (ic + '_IN0', 6.3, 0), (ic + '_IN1', 4.5, 0), (ic + '_DEN', 2.7, 0),
             ('RIS', 0.9, 180), ('RSENSE', -0.9, 180), (ic + '_DSEL0', -2.7, 0), (ic + '_DSEL1', -4.5, 0),
             (ic + '_IN2', -6.3, 0), (ic + '_IN3', -8.1, 0)]
    for role, dy, r in order:
        ref = _pr(P, ic, role) if role in ('RGND', 'RIS', 'RSENSE') else _src_of(P, ic, role)
        P.fix(ref, col, y + dy, r)
    P.near(_pr(P, ic, 'CSENSE'), col - 3.4, y - 0.9, 180)
    P.near(P.find('C', '+24V', 'GND', sheet='sw24b'), x, y + 6.4, 0)
    part = P.d.by_ref[ic]
    P.near(_cout(P, part.resolved['22']), x + 6.0, y + 3.0, 0)
    P.near(_cout(P, part.resolved['19']), x + 6.0, y + 0.4, 0)
    P.near(_cout(P, part.resolved['16']), x + 6.0, y - 2.2, 0)


# ---------------------------------------------------------------------------------
# branch output parts: TVS, LED resistor and LED beside each fuse
BRANCH_SIDE = {  # fuse: (dx of the TVS/LED column from the fuse axis)
    'F13': 8.0, 'F14': 8.0, 'F15': 8.0, 'F01': -8.0, 'F02': 8.0, 'F03': 8.0, 'F11': 8.0, 'F04': 8.0, 'F05': 8.0,
}


def branch_parts(P):
    d = P.d
    from .design_switches import OUTPUTS
    for bid, fref, nin, nout, tvs in OUTPUTS:
        fx, fy, frot = P.pos[fref]
        led = 'LED%d' % int(bid[1:])
        rled = P.find('R', nout, led + '_A')
        if fref in BRANCH_SIDE:                      # bottom row: pin 2 at y = 15.25
            dx = BRANCH_SIDE[fref]
            P.near(tvs, fx + dx, 17.6, 90)
            P.near(rled, fx + dx - (1.2 if dx > 0 else -1.2), 24.2, 90)
            P.near(led, fx + dx - (1.2 if dx > 0 else -1.2), 27.6, 270)
        elif fref in ('F06', 'F07', 'F08'):          # top row: pin 2 at y = 167.15
            P.near(tvs, fx + 8.0, 163.0, 270)
            P.near(rled, fx + 6.8, 156.5, 270)
            P.near(led, fx + 6.8, 153.0, 90)
        elif fref == 'F12':
            P.near(tvs, fx - 26.0, 151.0, 0)
            P.near(rled, fx - 19.0, 147.0, 0)
            P.near(led, fx - 19.0, 145.0, 180)
        else:                                        # right column F16, F09, F10
            P.near(tvs, fx + 12.0, fy + 8.6, 0)
            P.near(rled, fx + 4.0, fy + 7.6, 0)
            P.near(led, fx + 4.0, fy + 9.4, 180)
    f = P.find
    # fuse sense dividers next to their fuses
    P.near(f('R', '+24V_S2', 'F02_OK'), 154.5, 24.6, 90)
    P.near(f('R', 'F02_OK', 'GND'), 154.5, 28.4, 90)
    P.near(f('R', '+12V_UP', 'F13_OK'), 70.5, 31.0, 90)
    P.near(f('R', 'F13_OK', 'GND'), 70.5, 34.6, 90)


# ---------------------------------------------------------------------------------
def up_link(P):
    f = P.find
    P.near(f('C', '3V3_UP', 'GND', sheet='up_link'), 108.6, 147.0, 90)
    P.near(f('C', '3V3_UP', 'GND', sheet='up_link'), 108.6, 143.8, 90)
    P.near('U5', 114.0, 140.6, 0)
    P.near(f('C', '3V3_SYS', 'GND', sheet='up_link'), 114.0, 145.0, 0)
    P.near(f('R', 'I2C_UP_SDA', '3V3_UP'), 109.0, 138.0, 0)
    P.near(f('R', 'I2C_UP_SCL', '3V3_UP'), 109.0, 136.2, 0)
    P.near(f('R', 'I2C_SDA', '3V3_SYS'), 120.8, 142.4, 0)
    P.near(f('R', 'I2C_SCL', '3V3_SYS'), 120.8, 140.6, 0)
    P.near(f('R', 'U5_READY', '3V3_SYS'), 120.8, 138.8, 0)
    P.near(f('R', 'BOARD_INT_N', '3V3_UP'), 109.0, 112.6, 0)
    P.near('U55', 113.0, 129.5, 0)
    P.near(f('C', '3V3_UP', 'GND', sheet='rs485'), 113.0, 134.0, 0)
    P.near(f('R', 'RS485_3_DE', 'GND'), 108.6, 126.0, 90)
    P.near(f('R', 'RS485_3_RXD', '3V3_UP'), 110.6, 126.0, 90)
    P.near('Q13', 110.5, 101.0, 0)
    P.near(f('R', 'RUN_LED', 'RUN_LED_G'), 110.5, 97.6, 0)
    P.near(f('R', 'RUN_LED_G', 'GND'), 114.0, 99.0, 90)
    P.near(f('R', '3V3_UP', 'LED21_A'), 114.0, 103.0, 90)
    P.near('LED21', 116.0, 103.0, 90)
    P.near('Q14', 110.5, 108.6, 0)
    P.near(f('R', 'EXP_RST_REQ', 'EXP_RST_G'), 110.5, 105.4, 0)
    P.near(f('R', 'EXP_RST_G', 'GND'), 114.4, 107.0, 90)
    P.near(f('C', 'EXP_RST_G', 'GND'), 116.6, 107.0, 90)
    P.near(f('R', 'EXP_RESET_N', '3V3_SYS'), 114.4, 110.6, 90)
    for tp, x, y in (('TP7', 108.0, 116.0), ('TP22', 108.0, 119.0), ('TP32', 108.0, 122.0), ('TP33', 111.0, 122.0),
                     ('TP8', 108.5, 150.0), ('TP10', 120.0, 146.0), ('TP11', 122.6, 146.0), ('TP12', 122.6, 136.0),
                     ('TP20', 111.0, 116.0), ('TP21', 111.0, 119.0)):
        P.near(tp, x, y)


def _expander_pulls(P, ic, x, y, pins_left, pins_right, sheet):
    """Pull resistors in two staggered columns per side, so tracks can leave the expander between them."""
    for i, net in enumerate(pins_left):
        if net:
            P.near(_pull(P, net), x - (8.0 if i % 2 == 0 else 11.4), y + 6.3 - i * 1.8, 180, radius=4)
    for i, net in enumerate(pins_right):
        if net:
            P.near(_pull(P, net), x + (8.0 if i % 2 == 0 else 11.4), y + 6.3 - i * 1.8, 0, radius=4)


def _pull(P, net):
    for other in ('3V3_SYS', 'GND'):
        try:
            return P.find('R', net, other)
        except KeyError:
            pass
    raise KeyError(net)


def expanders(P):
    f = P.find
    P.fix('U30', 129.0, 100.5, 0)
    _expander_pulls(P, 'U30', 129.0, 100.5,
                    ['IN_IEP', 'IN_SP24', 'IN_MODEM', 'IN_ETH', 'IN_FAN1', 'IN_FAN2', 'IN_FAN3', 'IN_BUS1'],
                    ['DSEL1', 'DSEL0', 'DEN', 'IN_CAM2', 'IN_CAM1', 'IN_DIS', 'IN_BUS3', 'IN_BUS2'], 'expanders')
    P.near(f('C', '3V3_SYS', 'GND', sheet='expanders'), 126.0, 106.4, 0)
    P.near(f('C', '3V3_SYS', 'GND', sheet='expanders'), 132.0, 106.4, 0)
    P.near(f('R', 'U30_INT', '3V3_SYS'), 124.0, 93.0, 0)
    P.near('TP14', 121.0, 93.0)
    P.fix('U31', 129.0, 117.0, 0)
    P.near(f('C', '3V3_SYS', 'GND', sheet='expanders'), 126.0, 122.9, 0)
    P.near(f('C', '3V3_SYS', 'GND', sheet='expanders'), 132.0, 122.9, 0)
    _expander_pulls(P, 'U31', 129.0, 117.0, [None, None, None, None, None, None, 'U31_P06', None],
                    ['U31_P17', 'U31_P16', 'KF5_PB_DRV', 'REV2', 'REV1', 'REV0', None, None], 'expanders')
    P.near('TP15', 120.5, 112.0)
    P.near('TP16', 139.0, 112.0)
    P.near('TP17', 139.0, 109.0)


def monitoring(P):
    f = P.find
    P.fix('U41', 152.0, 100.5, 0)
    P.near(f('C', '3V3_SYS', 'GND', sheet='monitoring'), 148.0, 103.8, 90)
    P.near(f('C', 'U41_DECAP', 'GND'), 156.6, 104.6, 0)
    for i, (top, mid) in enumerate((('+24V', 'V24_SENSE'), ('+12V', 'V12_SENSE'), ('+24V_S1', 'S1_SENSE'))):
        x = 141.0 + i * 3.2
        P.near(f('R', top, mid), x, 92.0, 90)
        P.near(f('R', mid, 'GND'), x + 1.6, 88.4, 90)
        P.near(f('C', mid, 'GND'), x, 88.4, 90)
    # NTC block at X45
    P.near('U42', 250.0, 153.0, 90)
    P.near(f('C', '3V3_SYS', 'AGND'), 246.6, 153.0, 90)
    P.near('NT1', 246.0, 149.0, 0)
    for k, y in ((1, 149.0), (2, 157.0)):
        P.near(f('R', '3V3_SYS', 'NTC%d' % k), 255.0, y + 1.6, 0)
        P.near(f('R', 'NTC%d' % k, 'NTC%d_ADC' % k), 255.0, y - 0.2, 0)
        P.near(f('C', 'NTC%d_ADC' % k, 'AGND'), 252.0, y - 2.0, 0)
        P.near('D53' if k == 1 else 'D54', 255.0 if k == 1 else 255.5, y - 3.0 if k == 1 else y + 4.5, 0)
    P.near('TP18', 245.0, 160.0)
    P.near('TP19', 245.0, 163.0)
    # board T/RH sensor in its slotted island
    P.fix('U43', 200.0, 90.0, 0)
    P.near(f('C', '3V3_SYS', 'GND', sheet='monitoring'), 200.0, 85.0, 0)


def fans(P):
    f = P.find
    P.fix('U40', 176.0, 121.5, 180)
    P.near(f('C', '3V3_SYS', 'GND', sheet='fans'), 172.0, 118.6, 90)
    P.near(f('C', '3V3_SYS', 'GND', sheet='fans'), 170.2, 118.6, 90)
    P.near(f('R', 'U40_ADDR', 'GND'), 180.6, 118.4, 90)
    P.near(f('R', 'U40_CLK', 'GND'), 182.6, 118.4, 90)
    P.near(f('R', 'U40_TACH4', '3V3_SYS'), 171.0, 125.2, 90)
    P.near(f('R', 'U40_TACH5', '3V3_SYS'), 169.0, 125.2, 90)
    P.near(f('R', 'FAN_ALERT_N', '3V3_SYS'), 184.6, 118.4, 90)
    for k, x in ((1, 157.0), (2, 168.0), (3, 179.0)):
        P.near(f('R', 'FAN%d_PWM_L' % k, '3V3_SYS'), x, 133.4, 0, radius=3)
        P.near('D5%d' % (k - 1), x + 7.0, 133.4, 0, radius=3)
        P.near('Q%d' % (16 + k), x, 137.0, 0, radius=3)
        P.near('Q%d' % (9 + k), x + 4.4, 137.0, 0, radius=3)
        P.near(f('R', 'FAN%d_TACH_L' % k, '3V3_SYS'), x + 8.6, 137.0, 0, radius=3)
        P.near(f('R', 'FAN%d_PWM_N' % k, '3V3_SYS'), x, 140.8, 0, radius=3)
        P.near(f('R', 'FAN%d_PWM_D' % k, 'FAN%d_PWM' % k), x + 4.2, 140.8, 0, radius=3)
        P.near(f('R', 'FAN%d_TACH' % k, 'FAN%d_TACH_L' % k), x + 8.4, 140.8, 0, radius=3)


def rs485(P):
    f = P.find
    for k, (sw, cy) in ((3, ('SW3', 30.0)), (1, ('SW1', 70.0)), (2, ('SW2', 131.0))):
        P.near(sw, 250.0, cy, 90)
        P.near(f('R', 'TERM_%d' % k, 'RS485_%d_B' % k), 244.5, cy + 3.0, 90)
        P.near(f('R', 'BIAS%d_UP' % k, '5V_SYS'), 244.6, cy - 1.6, 90)
        P.near(f('R', 'BIAS%d_DN' % k, 'GND'), 242.8, cy - 1.6, 90)
        P.near(f('C', 'SHLD_%d' % k, 'GND'), 254.0, cy + 7.0, 0)
        P.near(f('R', 'SHLD_%d' % k, 'GND'), 254.0, cy + 9.0, 0)
        P.near(f('R', 'RS485_%d_AU' % k, 'RS485_%d_A' % k), 244.0, cy - 6.0, 0)
        P.near(f('R', 'RS485_%d_BU' % k, 'RS485_%d_B' % k), 244.0, cy - 8.4, 0)
    P.near('D40', 256.0, 34.6, 90)
    P.near('D41', 256.0, 65.6, 90)
    P.near('D42', 256.0, 96.5, 90)
    P.near('D43', 256.0, 127.4, 90)


def inputs(P):
    """ISO121x turned 90: field pins up toward the connectors, logic pins down. The field-side
    resistors sit between chip and connector, so the logic side keeps its 2 mm from field copper."""
    f = P.find
    P.fix('U50', 28.5, 161.0, 90)
    P.fix('U51', 75.0, 161.0, 90)
    P.fix('U52', 99.5, 161.5, 90)
    for ic in ('U50', 'U51', 'U52'):
        x, y, r = P.pos[ic]
        P.near(f('C', '3V3_SYS', 'GND', sheet='inputs'), x + 4.6, y - 2.6, 90)
    for di, tvs, x in (('DI1', 'D23', 17.4), ('DI2', 'D24', 40.4), ('DI3', 'D25', 63.4), ('DI4', 'D26', 86.8),
                       ('DI5', 'D27', 110.4)):
        P.near(tvs, x, 163.2, 0)
    for ic, chans in (('U50', (('DI1', -1), ('DI2', 1))), ('U51', (('DI3', -1), ('DI4', 1))), ('U52', (('DI5', -1),))):
        x, y, r = P.pos[ic]
        for di, side in chans:
            # R_SENSE with its IN pad towards the IC, so SENSE can pass on the outside to R_THR
            P.near(f('R', di + '_S', di + '_I'), x + side * 2.0, 166.6, 270 if ic in ('U50', 'U51') else 90, radius=2)
            P.near(f('R', di, di + '_S'), x + side * 4.6, 166.6, 90, radius=2)


def crosslink(P):
    f = P.find
    P.near('D28', 137.5, 163.6, 0)
    P.near('U53', 146.5, 160.0, 90)
    P.near(f('R', 'RSTREQ_S', 'RSTREQ_I'), 145.2, 166.6, 90, radius=2)
    P.near(f('R', 'KF5_RSTREQ_IN', 'RSTREQ_S'), 142.6, 166.6, 90, radius=2)
    P.near(f('C', '3V3_SYS', 'GND', sheet='crosslink'), 150.6, 158.0, 90)
    P.near('JP1', 135.0, 157.6, 0)
    P.near(f('R', 'KF5_RSTREQ_L', 'GND'), 151.0, 163.0, 90)
    P.near('K1', 128.5, 163.0, 0)
    P.near('K2', 128.0, 157.6, 0)
    P.near('Q15', 122.4, 157.6, 90)
    P.near(f('R', '3V3_SYS', 'K2_LED_A'), 122.4, 161.2, 90)
    P.near('Q16', 122.4, 164.4, 90)
    P.near(f('R', '3V3_SYS', 'K1_LED_A'), 124.6, 164.4, 90)
    P.near('TP24', 26.0, 64.0)
