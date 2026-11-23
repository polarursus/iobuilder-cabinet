"""Placement of the field interfaces: RS-485 bus 3 and the NTC inputs on the left edge (under the
UP), the T/RH probes and the board SHT40 on the right, the digital inputs behind the top-left
headers and the -KF5 cross-link behind X36. Spec frame (origin bottom-left, y up, mm)."""

from .geom import H, W
from .pcb_place import pin_xy

# U43 on a tongue in the top-right corner: slots left, top (toward the board edge) and right
SHT40_XY = (221.5, 145.0)


def rs485(P):
    f = P.find
    ya = pin_xy(P, 'X42', 3)[1]                    # A
    yb = pin_xy(P, 'X42', 4)[1]                    # B
    ys = pin_xy(P, 'X42', 5)[1]                    # shield
    P.near('D40', 21.0, (ya + yb) / 2, 90, radius=3)
    P.near(f('R', 'RS485_3_AU', 'RS485_3_A'), 25.4, ya + 0.4, 0, radius=3)
    P.near(f('R', 'RS485_3_BU', 'RS485_3_B'), 25.4, yb - 0.4, 0, radius=3)
    P.near('U55', 32.0, (ya + yb) / 2 + 0.6, 0, radius=3)
    P.near(f('C', '3V3_UP', 'GND', sheet='rs485'), 32.0, ya + 4.4, 0, radius=3)
    P.near(f('R', 'RS485_3_DE', 'GND'), 37.4, ya + 0.8, 90, radius=3)
    P.near(f('R', 'RS485_3_RXD', '3V3_UP'), 39.4, ya + 0.8, 90, radius=3)
    P.near(f('C', 'SHLD_3', 'GND'), 20.0, 55.6, 0, radius=4)
    P.near(f('R', 'SHLD_3', 'GND'), 24.4, 55.6, 0, radius=7)
    sx, sy, sr = P.pos['SW3']
    P.near(f('R', 'TERM_3', 'RS485_3_B'), sx - 4.0, sy + 8.6, 0, radius=3)
    P.near(f('R', 'BIAS3_UP', '5V_SYS'), sx + 0.6, sy + 8.6, 0, radius=3)
    P.near(f('R', 'BIAS3_DN', 'GND'), sx + 4.4, sy + 8.6, 0, radius=3)


def ntc(P):
    f = P.find
    # WQFN-16: AIN2-5 left (to the NTC column), AIN6/7, AVDD, DECAP bottom, GND, DVDD, ADDR right, I2C top
    P.fix('U42', 33.0, 112.0, 0)
    P.near(f('C', '3V3_SYS', 'GND', sheet='monitoring'), 34.0, 107.2, 0, radius=2)
    P.near(f('C', '3V3_SYS', 'GND', sheet='monitoring'), 38.8, 112.8, 90, radius=2)
    P.near(f('C', 'U42_DECAP', 'GND'), 38.8, 108.0, 90, radius=2)
    P.near(f('R', 'U42_ADDR', 'GND'), 40.8, 112.8, 90, radius=2)
    pins = {}
    for cid in ('X45', 'X48'):
        c = P.d.by_ref[cid]
        for num, net in c.resolved.items():
            if net and net.startswith('NTC'):
                pins[net] = pin_xy(P, cid, num)
    for k in range(1, 7):
        net = 'NTC%d' % k
        py = pins[net][1]
        P.near(f('R', '3V3_SYS', net), 14.6, py + 0.9, 0, radius=3)
        P.near(f('R', net, net + '_ADC'), 18.6, py + 0.9, 0, radius=3)
        P.near(f('C', net + '_ADC', 'GND'), 18.6, py - 0.9, 0, radius=3)
        P.near('D%d' % (52 + k), 23.6, py, 0, radius=4)


def probes(P):
    f = P.find
    P.near('Q25', 212.6, 89.6, 0, radius=2)
    P.near('Q26', 218.0, 89.6, 0, radius=2)
    P.near(f('R', '3V3_SYS', 'PRB_EN_N'), 215.4, 86.2, 0, radius=2)
    P.near(f('C', '3V3_PRB', 'GND'), 222.4, 90.0, 90, radius=2)
    P.near(f('C', '3V3_PRB', 'GND'), 224.6, 90.0, 90, radius=2)
    P.near('TP31', 222.0, 86.0, radius=3)
    P.fix('U44', 212.0, 103.0, 0)
    P.near(f('C', '3V3_SYS', 'GND', sheet='sensors'), 212.0, 107.4, 0, radius=2)
    P.near(f('R', 'MUX_SD3', '3V3_SYS'), 205.4, 105.0, 90, radius=2)
    P.near(f('R', 'MUX_SC3', '3V3_SYS'), 205.4, 101.0, 90, radius=2)
    P.near('TP29', 205.6, 109.6, radius=3)
    P.near('TP30', 208.6, 109.6, radius=3)
    for cid, k in (('X46', 1), ('X47', 2)):
        for sig, num in (('SDA', 3), ('SCL', 4)):
            py = pin_xy(P, cid, num)[1]
            P.near(f('R', 'PRB%d_%s_M' % (k, sig), 'PRB%d_%s' % (k, sig)), 226.0, py, 0, radius=3)
            P.near(f('R', 'PRB%d_%s_M' % (k, sig), '3V3_PRB'), 221.8, py, 0, radius=3)
    P.near('U45', 223.6, 115.0, 90, radius=3)


def sht40(P):
    f = P.find
    x, y = SHT40_XY
    P.fix('U43', x, y, 0)
    P.near(f('C', '3V3_SYS', 'GND', sheet='sensors'), x, y - 6.4, 0, radius=2)
    P.near(f('R', 'SHT_SDA', '3V3_SYS'), x - 3.6, y - 7.2, 90, radius=3)
    P.near(f('R', 'SHT_SCL', '3V3_SYS'), x + 3.6, y - 7.2, 90, radius=3)


def inputs(P):
    """ISO121x turned 90: field pins up toward the connectors, logic pins down; the field-side
    resistors between chip and connector keep the logic side 2 mm from field copper."""
    f = P.find
    yic, ytvs, yr = 125.0, 127.2, 129.6
    xs = {di: pin_xy(P, cid, 2)[0] for di, cid in (('DI1', 'X30'), ('DI2', 'X31'), ('DI3', 'X32'), ('DI4', 'X33'),
                                                     ('DI5', 'X34'))}
    P.fix('U50', (xs['DI1'] + xs['DI2']) / 2, yic, 90)
    P.fix('U51', (xs['DI3'] + xs['DI4']) / 2, yic, 90)
    P.fix('U52', xs['DI5'], yic, 90)
    for ic in ('U50', 'U51', 'U52'):
        x, y, r = P.pos[ic]
        P.near(f('C', '3V3_SYS', 'GND', sheet='inputs'), x + 4.6, y - 2.6, 90, radius=3)
    spot = {'DI1': (28.4, 134.2), 'DI5': (xs['DI5'], 118.6)}
    for di, tvs in (('DI1', 'D23'), ('DI2', 'D24'), ('DI3', 'D25'), ('DI4', 'D26'), ('DI5', 'D27')):
        x, y = spot.get(di, (xs[di] + 0.4, ytvs))
        P.near(tvs, x, y, 0, radius=3)
    for ic, chans in (('U50', (('DI1', -1), ('DI2', 1))), ('U51', (('DI3', -1), ('DI4', 1))), ('U52', (('DI5', 1),))):
        x, y, r = P.pos[ic]
        for di, side in chans:
            P.near(f('R', di + '_S', di + '_I'), x + side * 2.0, yr, 270 if ic in ('U50', 'U51') else 90, radius=2)
            P.near(f('R', di, di + '_S'), x + side * 4.6, yr, 90, radius=2)


def crosslink(P):
    """Behind X36 (bottom right): KF5 reset request input (U53 turned 270, field pins down toward
    X36) and the photoMOS K1 turned 180 (contacts left toward X36 pins 4/5, 2 mm to everything)."""
    f = P.find
    P.near('D28', 203.0, 15.5, 90, radius=2)
    P.near(f('R', 'KF5_RSTREQ_IN', 'RSTREQ_S'), 206.6, 15.6, 90, radius=2)
    P.near(f('R', 'RSTREQ_S', 'RSTREQ_I'), 209.0, 15.6, 90, radius=2)
    P.near('U53', 207.6, 22.6, 270, radius=2)
    P.near(f('C', '3V3_SYS', 'GND', sheet='crosslink'), 202.4, 25.4, 90, radius=3)
    P.near(f('R', 'KF5_RSTREQ_L', 'GND'), 212.0, 24.8, 90, radius=3)
    P.near('JP1', 199.0, 20.4, 90, radius=3)
    P.near('K1', 216.8, 14.4, 180, radius=2)
    P.near('Q16', 225.0, 14.0, 0, radius=3)
    P.near(f('R', '3V3_SYS', 'K1_LED_A'), 225.0, 17.8, 0, radius=3)
    P.near('K2', 218.0, 23.4, 0, radius=3)
    P.near('Q15', 225.6, 24.0, 0, radius=3)
    P.near(f('R', '3V3_SYS', 'K2_LED_A'), 225.6, 20.6, 0, radius=3)
    jx, jy, jr = P.pos['J4']
    P.near('TP24', jx + 9.4, jy - 1.0, radius=3)
