"""Placement of the field interfaces: RS-485 bus 3 behind X42, the CAN bus behind X49 on the right edge, the
digital inputs behind the top headers, the restart relays behind X18, the router signals behind X19, the UP
reset drivers at J4 and the RF bond capacitor at every mounting hole. Spec frame (origin bottom-left, y up, mm)."""

from .pcb_place import pin_xy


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


def inputs(P):
    """ISO121x turned 90: field pins up toward the connectors, logic pins down; the field-side
    resistors between chip and connector keep the logic side 2 mm from field copper."""
    f = P.find
    yic, ytvs, yr = 123.6, 134.2, 129.0
    xs = {di: pin_xy(P, cid, 2)[0] for di, cid in (('DI1', 'X30'), ('DI2', 'X31'), ('DI3', 'X32'), ('DI4', 'X33'))}
    P.fix('U50', (xs['DI1'] + xs['DI2']) / 2, yic, 90)
    P.fix('U51', (xs['DI3'] + xs['DI4']) / 2, yic, 90)
    for ic in ('U50', 'U51'):
        x, y, r = P.pos[ic]
        P.near(f('C', '3V3_SYS', 'GND', sheet='inputs'), x + 4.6, y, 90, radius=3)
    for di, tvs in (('DI1', 'D23'), ('DI2', 'D24'), ('DI3', 'D25'), ('DI4', 'D26')):
        P.near(tvs, xs[di], ytvs, 0, radius=3)
    for ic, chans in (('U50', (('DI1', -1), ('DI2', 1))), ('U51', (('DI3', -1), ('DI4', 1)))):
        x, y, r = P.pos[ic]
        for di, side in chans:
            P.near(f('R', di + '_S', di + '_I'), x + side * 2.0, yr, 270, radius=2)
            P.near(f('R', di, di + '_S'), x + side * 5.4, yr, 90, radius=3)


def up_reset(P):
    """At J4 (top left): the UP reset and power button drivers."""
    jx, jy = pin_xy(P, 'J4', 1)
    P.near('U54', jx + 2.5, jy - 7.0, 0, radius=4)
    P.near('Q24', 33.0, 104.0, 0, radius=4)
    P.near('Q28', 38.0, 104.0, 0, radius=4)
    P.near('TP24', jx - 4.0, jy - 6.6, radius=4)


def relays(P):
    """The two relays stand behind X18 with their contacts toward it (common pin on top, NC and NO at the
    bottom), the contact TVS between relay and header, the coil side with its driver above."""
    from .design_restart import RELAYS
    f = P.find
    for ref, _, drv, q, dfw, tvs, led, (pc, pn) in RELAYS:
        xc, _ = pin_xy(P, 'X18', pc)
        xn, _ = pin_xy(P, 'X18', pn)
        x = (xc + xn) / 2 + (-4.4 if ref == 'K1' else 4.4)
        P.fix(ref, x, 35.0, 270)
        P.near(tvs, (xc + xn) / 2, 13.4, 0, radius=3)
        P.near(dfw, x, 39.0, 0, radius=3)
        P.near(q, x + 5.0, 40.0, 0, radius=3)
        P.near(f('R', '+24V_DI', led + '_A'), x - 5.6, 39.0, 0, radius=3)
        P.near(led, x - 5.6, 42.0, 180, radius=3)


def router(P):
    f = P.find
    x1, _ = pin_xy(P, 'X19', 1)
    x2, _ = pin_xy(P, 'X19', 2)
    P.near('D29', x1 - 1.2, 13.4, 90, radius=2)
    P.near('D28', x2 + 1.6, 13.4, 90, radius=2)
    P.near('Q29', x1 - 1.0, 19.6, 0, radius=3)
    P.near(f('R', 'MODEM_OK_DRV', 'MODEM_OK_G'), x1 - 1.0, 23.0, 0, radius=3)
    P.near(f('R', 'ROUTER_REQ', 'RST_REQ_L'), x2 + 1.6, 18.6, 90, radius=3)
    P.near('D53', x2 + 1.0, 22.4, 0, radius=3)
    P.near(f('C', 'RST_REQ_L', 'GND'), x2 + 4.6, 22.4, 90, radius=3)
    P.near(f('R', 'RST_REQ_L', '3V3_SYS'), x2 + 1.0, 25.4, 0, radius=3)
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
