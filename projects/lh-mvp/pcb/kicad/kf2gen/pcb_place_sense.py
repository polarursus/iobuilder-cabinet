"""Placement of the field interfaces: RS-485 bus 3 behind X42, the CAN bus behind X49 on the right edge, the
NTC inputs under the UP behind X45, the spare I2C port and the board SHT40 in the top-right corner, the digital inputs behind the
top headers, the -KF5 cross-link behind X36, the modem alarm behind X19, the UP reset drivers at J4
and the RF bond capacitor at every mounting hole. Spec frame (origin bottom-left, y up, mm)."""

from .pcb_place import pin_xy

# U43 on an island cut free by slots left, top and right; it opens downward
SHT40_XY = (252.5, 133.5)


def rs485(P):
    f = P.find
    xa, ya = pin_xy(P, 'X42', 3)                   # bus A
    xb, _ = pin_xy(P, 'X42', 4)                    # bus B
    P.near('D40', (xa + xb) / 2, ya - 5.2, 0, radius=3)
    xs, ys = pin_xy(P, 'X42', 5)
    # shield RC side by side under X42 pin 5, CHASSIS pads up toward the pin, 1 mm from the 0 V pads
    P.near(f('C', 'CHASSIS_H5', 'GND', sheet='rs485'), xs - 1.2, ys - 9.0, 270, radius=2)
    P.near(f('R', 'CHASSIS_H5', 'GND', sheet='rs485'), xs + 2.0, ys - 9.0, 270, radius=2)
    P.near(f('R', 'RS485_3_AU', 'RS485_3_A'), xa, ya - 10.0, 90, radius=3)
    P.near(f('R', 'RS485_3_BU', 'RS485_3_B'), xb, ya - 10.0, 90, radius=3)
    P.near('U55', (xa + xb) / 2, ya - 18.0, 90, radius=4)
    P.near(f('C', '3V3_SYS', 'GND', sheet='rs485'), xa + 3.4, ya - 18.0, 90, radius=6)
    P.near(f('R', 'RS485_3_RXD', '3V3_SYS'), xa + 3.4, ya - 21.0, 90, radius=6)
    P.near('SW3', 125.0, 110.0, 0, radius=4)
    sx, sy, _ = P.pos['SW3']
    P.near(f('R', 'TERM_3', 'RS485_3_B'), sx - 6.6, sy, 90, radius=3)
    P.near(f('R', 'BIAS3_UP', '5V_SYS'), sx + 6.2, sy + 1.6, 0, radius=3)
    P.near(f('R', 'BIAS3_DN', 'GND'), sx + 6.2, sy - 1.6, 0, radius=3)


def ntc(P):
    """NTC1-2 (X45) right of the M.2 window, under the UP."""
    f = P.find
    for cid, ic, x0, dx in (('X45', 'U46', 70.5, 3.6),):
        c = P.d.by_ref[cid]
        nets = sorted(n for n in c.resolved.values() if n and n.startswith('NTC'))
        px = [pin_xy(P, cid, num)[0] for num, n in c.resolved.items() if n in nets]
        P.near(ic, sum(px) / len(px), 138.4, 0, radius=6)
        for i, net in enumerate(nets):
            x = x0 + i * dx
            P.near(f('R', 'VREF_2V5', net), x, 132.0, 90, radius=4)
            P.near(f('R', net, net + '_ADC'), x, 127.4, 90, radius=4)
            P.near(f('C', net + '_ADC', 'GND'), x, 122.8, 90, radius=4)
            P.near('D%d' % (52 + int(net[3:])), x + 0.6, 117.6, 90, radius=5)


def probes(P):
    f = P.find
    P.near('Q25', 236.0, 128.0, 0, radius=3)
    P.near('Q26', 240.0, 128.0, 0, radius=3)
    P.near(f('R', '3V3_SYS', 'PRB_EN_N'), 238.0, 124.6, 0, radius=3)
    P.near(f('C', '3V3_PRB', 'GND'), 244.6, 126.0, 90, radius=3)
    P.near(f('C', '3V3_PRB', 'GND'), 246.6, 126.0, 90, radius=3)
    P.near('TP31', 243.0, 121.0, radius=3)
    for sig, num in (('SDA', 3), ('SCL', 4)):
        px, py = pin_xy(P, 'X47', num)
        P.near(f('R', 'PRB2_%s_M' % sig, 'PRB2_%s' % sig), px, py - 8.0, 90, radius=3)
        P.near(f('R', 'PRB2_%s_M' % sig, '3V3_PRB'), px, py - 11.6, 90, radius=3)
    P.near('U45', 236.0, 133.0, 0, radius=5)


def can(P):
    """From the connector inwards: TVS at the pins, split termination, choke, transceiver; the shield
    capacitor at X49 pin 5."""
    f = P.find
    xl, yl = pin_xy(P, 'X49', 3)                   # CAN_L
    _, yh = pin_xy(P, 'X49', 4)                    # CAN_H
    ym = (yl + yh) / 2
    P.near('D41', xl - 5.4, ym, 180, radius=2)
    P.near('L6', xl - 11.4, ym, 0, radius=2)
    P.near('U56', xl - 19.8, ym, 0, radius=2)
    for k in range(2):
        P.near(f('R', 'CAN_H', 'CAN_SPLIT'), xl - 8.6 - 2.6 * k, ym + 5.0, 270, radius=3)
        P.near(f('R', 'CAN_L', 'CAN_SPLIT'), xl - 8.6 - 2.6 * k, ym - 5.0, 90, radius=3)
    P.near(f('C', 'CAN_SPLIT', 'GND', sheet='can'), xl - 13.8, ym - 5.0, 90, radius=4)
    P.near(f('C', '5V_SYS', 'GND', sheet='can'), xl - 25.4, ym - 0.7, 90, radius=3)
    P.near(f('C', '5V_SYS', 'GND', sheet='can'), xl - 27.4, ym - 0.7, 90, radius=3)
    P.near(f('C', '3V3_SYS', 'GND', sheet='can'), xl - 16.8, ym - 4.6, 90, radius=3)
    xs, ys = pin_xy(P, 'X49', 5)
    P.near(f('C', 'CHASSIS_H3', 'GND', sheet='can'), xs - 4.2, ys + 0.2, 270, radius=2)


def sht40(P):
    f = P.find
    x, y = SHT40_XY
    P.fix('U43', x, y, 0)
    P.keepout(x - 5.6, y - 3.0, x + 5.6, y + 5.9, 'SHT40 island')
    P.near(f('C', '3V3_SYS', 'GND', sheet='sensors'), x, y - 6.4, 0, radius=2)
    P.near(f('R', 'SHT_SDA', '3V3_SYS'), x - 3.6, y - 7.2, 90, radius=3)
    P.near(f('R', 'SHT_SCL', '3V3_SYS'), x + 3.6, y - 7.2, 90, radius=3)


def inputs(P):
    """ISO121x turned 90: field pins up toward the connectors, logic pins down; the field-side
    resistors between chip and connector keep the logic side 2 mm from field copper."""
    f = P.find
    yic, ytvs, yr = 123.6, 134.2, 129.0
    xs = {di: pin_xy(P, cid, 2)[0] for di, cid in (('DI1', 'X30'), ('DI2', 'X31'), ('DI3', 'X32'), ('DI4', 'X33'),
                                                     ('DI5', 'X34'))}
    P.fix('U50', (xs['DI1'] + xs['DI2']) / 2, yic, 90)
    P.fix('U51', (xs['DI3'] + xs['DI4']) / 2, yic, 90)
    P.fix('U52', xs['DI5'] - 4.0, yic, 90)
    for ic in ('U50', 'U51', 'U52'):
        x, y, r = P.pos[ic]
        P.near(f('C', '3V3_SYS', 'GND', sheet='inputs'), x + 4.6, y, 90, radius=3)
    for di, tvs in (('DI1', 'D23'), ('DI2', 'D24'), ('DI3', 'D25'), ('DI4', 'D26'), ('DI5', 'D27')):
        P.near(tvs, xs[di], ytvs, 0, radius=3)
    for ic, chans in (('U50', (('DI1', -1), ('DI2', 1))), ('U51', (('DI3', -1), ('DI4', 1))), ('U52', (('DI5', 1),))):
        x, y, r = P.pos[ic]
        for di, side in chans:
            P.near(f('R', di + '_S', di + '_I'), x + side * 2.0, yr, 270 if ic in ('U50', 'U51') else 90, radius=2)
            P.near(f('R', di, di + '_S'), x + side * 5.4, yr, 90, radius=3)


def crosslink(P):
    """Behind X36 (bottom): KF5 reset request input U53 and the photoMOS K1 for the -KF5 push
    button; at J4 (top left): the UP reset and power drivers and the photoMOS K2."""
    f = P.find
    x2, y2 = pin_xy(P, 'X36', 2)
    x4, _ = pin_xy(P, 'X36', 4)
    # the photoMOS contacts keep 2 mm from every other net: K1 first, then a 1.8 mm ring kept free
    P.near('K1', x4 + 3.4, 19.0, 180, radius=3)
    kb = [b for b in P.boxes if b[4] == 'K1'][0]
    P.keepout(kb[0] - 1.8, kb[1] - 1.8, kb[2] + 1.8, kb[3] + 1.8, 'K1 contacts')
    P.near('D28', x2 + 1.9, 17.4, 0, radius=3)
    P.near(f('R', 'KF5_RSTREQ_IN', 'RSTREQ_S'), x2 - 4.0, 22.6, 90, radius=3)
    P.near(f('R', 'RSTREQ_S', 'RSTREQ_I'), x2 - 1.6, 26.0, 90, radius=3)
    P.near('U53', x2 + 2.0, 29.0, 270, radius=3)
    P.near(f('C', '3V3_SYS', 'GND', sheet='crosslink'), x2 + 7.0, 33.0, 90, radius=3)
    P.near(f('R', 'KF5_RSTREQ_L', 'GND'), x2 + 7.0, 29.0, 90, radius=3)
    P.near('JP1', x2 - 4.4, 30.0, 90, radius=3)
    P.near('Q16', x4 + 4.0, 26.0, 0, radius=3)
    P.near(f('R', '3V3_SYS', 'K1_LED_A'), x4 + 4.0, 29.4, 0, radius=3)
    jx, jy = pin_xy(P, 'J4', 1)
    P.near('U54', jx + 2.5, jy - 7.0, 0, radius=4)
    P.near('Q24', 33.0, 104.0, 0, radius=4)
    P.near('Q28', 38.0, 104.0, 0, radius=4)
    P.near('K2', 36.0, 97.0, 0, radius=4)
    P.near('Q15', 36.0, 110.0, 0, radius=4)
    P.near(f('R', '3V3_SYS', 'K2_LED_A'), 40.0, 110.0, 90, radius=4)
    P.near('TP24', jx - 4.0, jy - 6.6, radius=4)


def modem(P):
    f = P.find
    x1, y1 = pin_xy(P, 'X19', 1)
    x2, _ = pin_xy(P, 'X19', 2)
    P.near('D29', (x1 + x2) / 2, 17.4, 0, radius=2)
    P.near('Q29', x1, 22.4, 0, radius=3)
    P.near(f('R', 'MODEM_OK_DRV', 'MODEM_OK_G'), x1, 25.8, 0, radius=3)
    x4, _ = pin_xy(P, 'X11', 4)
    P.near(f('R', '+24V_NET', 'MODEM_ALM'), x4 + 2.2, 21.5, 90, radius=3)


def hole_caps(P):
    """The 4.7 nF 1 kV RF bond of each mounting hole right beside it, CHASSIS pad toward the hole."""
    for k, h in enumerate(P.d.spec['board']['mounting_holes']):
        ref = 'C%d' % (1601 + k)
        x, y = h['xy']
        done = False
        for dx, dy, rot in ((7.7, 0, 0), (0, 7.7, 90), (-7.7, 0, 180), (0, -7.7, 270),
                            (6.0, 5.0, 0), (-6.0, 5.0, 180), (6.0, -5.0, 0), (-6.0, -5.0, 180)):
            try:
                P.near(ref, x + dx, y + dy, rot, radius=1.0)
                done = True
                break
            except ValueError:
                continue
        for dx, dy, rot in ((4.0, -9.0, 270), (-4.0, -9.0, 270), (4.0, 9.0, 90), (-4.0, 9.0, 90),
                            (9.0, 4.0, 0), (9.0, -4.0, 0), (-9.0, 4.0, 180), (-9.0, -4.0, 180)):
            if done:
                break
            try:
                P.near(ref, x + dx, y + dy, rot, radius=2.5)
                done = True
            except ValueError:
                continue
        if not done:
            raise ValueError('no room for the RF bond capacitor of ' + h['id'])
