"""Placement of every part, in the spec frame (origin bottom-left, y up, mm).

Connectors, fuse holders and holes sit where kf2-board.json puts them; ICs follow its
placement groups; passives are clustered at the pins they serve.
"""

from .placer import Placer
from . import pcb_place_power as power
from . import pcb_place_sense as sense

DEPTH = {'MSTB-GF': 10.0, 'MC-GF': 8.0}   # pin row to mating face (KiCad footprint geometry)
NUDGE = {'J4': 1.3}   # KiCad MC/MSTB courtyards are wider than the spec bodies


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
    P.fix('FID1', 4.0, 18.0)
    P.fix('FID2', 251.0, 176.0)
    P.fix('FID3', 96.0, 66.0)

    power.power_input(P)
    power.heater_coil(P, _pr, _src_of, _cout)
    for ic, x, y in (('U20', 178.8, 47.0), ('U21', 222.3, 47.0), ('U24', 90.5, 47.0)):
        profet_dual(P, ic, x, y)
    power.bucks(P)
    power.logic_supply(P)
    branch_parts(P)
    up_link(P)
    expanders(P)
    monitoring(P)
    fans(P)
    rs485(P)
    sense.watchdog(P)
    sense.probes(P)
    sense.sht40(P)
    sense.ntc(P)
    inputs(P)
    crosslink(P)
    leftovers = P.unplaced()
    if leftovers:
        raise ValueError('unplaced parts: %s' % leftovers)
    return P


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


# ---------------------------------------------------------------------------------
# branch output parts: TVS, LED resistor and LED beside each fuse
BRANCH_SIDE = {  # fuse: (dx of the TVS/LED column from the fuse axis)
    'F13': 8.0, 'F14': 8.0, 'F15': 8.0, 'F01': -8.0, 'F02': 8.0, 'F03': 8.0, 'F11': 8.0, 'F04': 8.0, 'F05': 8.0,
    'F09': -8.0, 'F10': 8.0,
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
        else:                                        # F12, horizontal, output to the left
            P.near(tvs, fx - 26.0, 151.0, 0)
            P.near(rled, fx - 19.0, 147.0, 0)
            P.near(led, fx - 19.0, 145.0, 180)
    f = P.find
    # fuse sense dividers next to their fuses
    P.near(f('R', '+24V_S2', 'F02_OK'), 154.5, 24.6, 90)
    P.near(f('R', 'F02_OK', 'GND'), 154.5, 28.4, 90)
    P.near(f('R', '+12V_UP', 'F13_OK'), 70.5, 31.0, 90)
    P.near(f('R', 'F13_OK', 'GND'), 70.5, 34.6, 90)
    P.near(f('R', '+24V_DI', 'F12_OK'), 121.6, 156.6, 0, radius=4)
    P.near(f('R', 'F12_OK', 'GND'), 121.6, 154.8, 0, radius=4)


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
    P.near(f('R', 'HEARTBEAT', 'RUN_LED_G'), 110.5, 97.6, 0)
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
                    ['IN_IEP', 'IN_SP24', 'IN_NET', 'IN_SENS', 'IN_HEAT', 'IN_QA1', 'IN_CAM1', 'IN_CAM2'],
                    ['U30_P17', 'U30_P16', 'U30_P15', 'U30_P14', 'U30_P13', 'MUX_RESET_N', 'DSEL0', 'DEN'],
                    'expanders')
    P.near(f('C', '3V3_SYS', 'GND', sheet='expanders'), 126.0, 106.4, 0)
    P.near(f('C', '3V3_SYS', 'GND', sheet='expanders'), 132.0, 106.4, 0)
    P.near(f('R', 'U30_INT', '3V3_SYS'), 124.0, 93.0, 0)
    P.near('TP14', 121.0, 93.0)
    P.fix('U31', 129.0, 117.0, 0)
    P.near(f('C', '3V3_SYS', 'GND', sheet='expanders'), 126.0, 122.9, 0)
    P.near(f('C', '3V3_SYS', 'GND', sheet='expanders'), 132.0, 122.9, 0)
    _expander_pulls(P, 'U31', 129.0, 117.0, [None] * 8,
                    ['U31_P17', None, 'KF5_PB_DRV', 'REV2', 'REV1', 'REV0', None, None], 'expanders')
    P.near('TP15', 120.5, 112.0)
    P.near('TP16', 139.0, 112.0)
    P.near('TP17', 139.0, 109.0)


def monitoring(P):
    f = P.find
    P.fix('U41', 152.0, 100.5, 0)
    P.near(f('C', '3V3_SYS', 'GND', sheet='monitoring'), 148.0, 104.6, 90)
    P.near(f('C', '3V3_SYS', 'GND', sheet='monitoring'), 155.6, 97.0, 90)
    P.near(f('C', 'U41_DECAP', 'GND'), 156.6, 104.6, 0)
    for i, (top, mid) in enumerate((('+24V', 'V24_SENSE'), ('+12V', 'V12_SENSE'), ('+12V_A', 'V12A_SENSE'),
                                    ('+24V_S1', 'S1_SENSE'))):
        x = 141.0 + i * 3.2
        P.near(f('R', top, mid), x, 92.0, 90)
        P.near(f('R', mid, 'GND'), x + 1.6, 88.4, 90)
        P.near(f('C', mid, 'GND'), x, 88.4, 90)


def fans(P):
    f = P.find
    P.fix('U40', 176.0, 121.5, 180)
    P.near(f('C', '3V3_SYS', 'GND', sheet='fans'), 172.0, 118.6, 90)
    P.near(f('C', '3V3_SYS', 'GND', sheet='fans'), 170.2, 118.6, 90)
    P.near(f('R', 'U40_ADDR', '3V3_SYS'), 180.6, 118.4, 90)
    P.near(f('R', 'U40_CLK', '3V3_SYS'), 182.6, 118.4, 90)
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
        P.near('Q%d' % (20 + k), x + 2.4, 129.6, 0, radius=4)


def rs485(P):
    f = P.find
    cy = 30.0
    P.near('SW3', 250.0, cy, 90)
    P.near(f('R', 'TERM_3', 'RS485_3_B'), 244.5, cy + 3.0, 90)
    P.near(f('R', 'BIAS3_UP', '5V_SYS'), 244.6, cy - 1.6, 90)
    P.near(f('R', 'BIAS3_DN', 'GND'), 242.8, cy - 1.6, 90)
    P.near(f('C', 'SHLD_3', 'GND'), 254.0, cy + 7.0, 0)
    P.near(f('R', 'SHLD_3', 'GND'), 254.0, cy + 9.0, 0)
    P.near(f('R', 'RS485_3_AU', 'RS485_3_A'), 244.0, cy - 6.0, 0)
    P.near(f('R', 'RS485_3_BU', 'RS485_3_B'), 244.0, cy - 8.4, 0)
    P.near('D40', 256.0, 34.6, 90)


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
