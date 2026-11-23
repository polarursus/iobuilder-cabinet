"""Placement of the watchdog, the T/RH sensor interface and the NTC inputs. Spec frame (origin
bottom-left, y up, mm)."""

from .geom import pad_at

# U43 on a tongue at the bottom edge: slots left, bottom and right, open toward the board (up)
SHT40_XY = (250.5, 7.5)


def sht40(P):
    f = P.find
    P.fix('U43', SHT40_XY[0], SHT40_XY[1], 0)
    P.near(f('C', '3V3_SYS', 'GND', sheet='sensors', placed=False), 250.5, 13.4, 0, radius=2)
    P.near(f('R', 'SHT_SDA', '3V3_SYS'), 248.6, 15.4, 90, radius=3)
    P.near(f('R', 'SHT_SCL', '3V3_SYS'), 252.4, 15.4, 90, radius=3)


def watchdog(P):
    f = P.find
    # heartbeat one-shot and the inverter
    P.fix('U60', 136.5, 66.0, 0)
    P.near(f('R', 'HEARTBEAT', 'HB_IN'), 132.1, 67.6, 0, radius=2)
    P.near(f('R', 'HB_IN', 'GND'), 132.1, 65.6, 0, radius=2)
    P.near(f('C', '3V3_SYS', 'GND', sheet='watchdog'), 136.5, 69.6, 0, radius=2)
    P.near(f('R', '3V3_SYS', 'U60_RC'), 141.3, 68.0, 0, radius=2)
    P.near(f('C', 'U60_RC', 'U60_CX'), 141.5, 65.0, 0, radius=2)
    P.near('Q20', 146.3, 66.6, 0, radius=2)
    P.near(f('R', 'WD_TRIP', '3V3_SYS'), 150.3, 67.6, 90, radius=2)
    P.near(f('R', 'WD_OK', 'LED23_A'), 150.3, 63.4, 90, radius=2)
    P.near('LED23', 150.3, 60.0, 90, radius=2)
    # gates
    P.near('U61', 134.1, 60.4, 0, radius=2)
    P.near(f('C', '3V3_SYS', 'GND', sheet='watchdog'), 134.1, 57.6, 0, radius=2)
    P.near('U64', 140.1, 60.4, 0, radius=2)
    P.near(f('C', '3V3_SYS', 'GND', sheet='watchdog'), 140.1, 57.6, 0, radius=2)
    # periodic reset: counter, one-shot, reset FET
    P.fix('U62', 136.5, 48.6, 0)
    P.near(f('C', '3V3_SYS', 'GND', sheet='watchdog'), 142.1, 53.4, 90, radius=2)
    P.near(f('R', 'U62_RS', 'U62_OSC'), 143.1, 49.6, 0, radius=2)
    P.near(f('R', 'U62_RT', 'U62_OSC'), 143.1, 47.8, 0, radius=2)
    P.near(f('C', 'U62_CT', 'U62_OSC'), 143.1, 45.6, 0, radius=2)
    P.near('U63', 148.1, 56.0, 0, radius=2)
    P.near(f('C', '3V3_SYS', 'GND', sheet='watchdog'), 148.1, 59.4, 0, radius=2)
    P.near(f('R', '3V3_SYS', 'U63_RC'), 148.1, 52.8, 0, radius=2)
    P.near(f('C', 'U63_RC', 'U63_CX'), 148.1, 50.0, 0, radius=2)
    P.near(f('R', 'RST_PULSE', 'GND'), 152.5, 56.0, 90, radius=2)
    P.near('Q24', 151.9, 47.0, 0, radius=3)
    for tp, x, y in (('TP26', 148.5, 63.0), ('TP27', 131.1, 70.4), ('TP28', 147.9, 44.0)):
        P.near(tp, x, y, radius=3)


def probes(P):
    f = P.find
    # probe supply switch
    P.near('Q25', 242.6, 56.0, 0, radius=2)
    P.near('Q26', 247.6, 56.0, 0, radius=2)
    P.near(f('R', '3V3_SYS', 'PRB_EN_N'), 245.2, 52.2, 0, radius=2)
    P.near(f('C', '3V3_PRB', 'GND'), 252.2, 56.4, 90, radius=2)
    P.near(f('C', '3V3_PRB', 'GND'), 254.4, 56.4, 90, radius=2)
    P.near('TP31', 251.6, 51.8, radius=3)
    # mux and its spare channel
    P.fix('U44', 244.0, 77.0, 0)
    P.near(f('C', '3V3_SYS', 'GND', sheet='sensors'), 244.0, 81.4, 0, radius=2)
    P.near(f('R', 'MUX_SD3', '3V3_SYS'), 238.0, 79.0, 90, radius=2)
    P.near(f('R', 'MUX_SC3', '3V3_SYS'), 238.0, 75.0, 90, radius=2)
    P.near('TP29', 238.4, 84.0, radius=3)
    P.near('TP30', 241.4, 84.6, radius=3)
    # per probe: pull-ups on the mux side, series resistors at the connector pins
    for cid, k in (('X46', 1), ('X47', 2)):
        cx, cy, cr = P.pos[cid]
        fp = P.fp(cid)
        for sig, pin in (('SDA', 3), ('SCL', 4)):
            px, py = pad_at(fp, cx, cy, cr, pin)
            P.near(f('R', 'PRB%d_%s_M' % (k, sig), 'PRB%d_%s' % (k, sig)), 255.0, py, 0, radius=3)
            P.near(f('R', 'PRB%d_%s_M' % (k, sig), '3V3_PRB'), 250.8, py, 0, radius=3)
    P.near('U45', 255.4, 76.6, 90, radius=3)


def ntc(P):
    f = P.find
    P.fix('U42', 244.0, 130.0, 0)
    P.near(f('C', '3V3_SYS', 'GND', sheet='monitoring'), 244.0, 126.0, 0, radius=2)
    P.near(f('C', '3V3_SYS', 'GND', sheet='monitoring'), 240.2, 130.0, 90, radius=2)
    P.near(f('C', 'U42_DECAP', 'GND'), 244.0, 134.2, 0, radius=2)
    P.near(f('R', 'U42_ADDR', 'GND'), 248.0, 133.6, 90, radius=2)
    P.near('TP18', 238.4, 136.0, radius=3)
    P.near('TP19', 238.4, 139.4, radius=3)
    pins = {}
    for cid in ('X45', 'X48'):
        cx, cy, cr = P.pos[cid]
        c = P.d.by_ref[cid]
        for num, net in c.resolved.items():
            if net and net.startswith('NTC'):
                pins[net] = pad_at(P.fp(cid), cx, cy, cr, num)
    for k in range(1, 7):
        net = 'NTC%d' % k
        py = pins[net][1]
        P.near(f('R', '3V3_SYS', net), 255.4, py, 0, radius=3)
        P.near(f('R', net, net + '_ADC'), 251.4, py, 0, radius=3)
        P.near(f('C', net + '_ADC', 'GND'), 251.4, py - 1.9, 0, radius=3)
        P.near('D%d' % (52 + k), 247.0, py, 0, radius=4)
