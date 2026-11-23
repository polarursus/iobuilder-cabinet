"""Placement of the logic: UP link (J1, U5), I/O expanders, rail ADC, watchdog and fan control.
The expanders, U5 and U41 sit under the UP (low parts); the watchdog with its DIP and LED, and the
fan control sit right of J1 where they stay reachable. Spec frame (origin bottom-left, y up, mm)."""

from .pcb_place import pin_xy


def up_link(P):
    f = P.find
    j1x, j1y = pin_xy(P, 'J1', 1)                 # pin 1 at the top of J1, pins step down
    P.near(f('C', '3V3_UP', 'GND', sheet='up_link'), j1x - 6.0, j1y + 0.6, 90, radius=3)
    P.near(f('C', '3V3_UP', 'GND', sheet='up_link'), j1x - 8.0, j1y + 0.6, 90, radius=3)
    P.near('U5', 94.0, 114.0, 0, radius=2)
    P.near(f('C', '3V3_SYS', 'GND', sheet='up_link'), 94.0, 110.6, 0, radius=2)
    P.near(f('R', 'I2C_UP_SDA', '3V3_UP'), 100.8, 117.6, 0, radius=3)
    P.near(f('R', 'I2C_UP_SCL', '3V3_UP'), 100.8, 115.8, 0, radius=3)
    P.near(f('R', 'I2C_SDA', '3V3_SYS'), 86.2, 116.6, 0, radius=3)
    P.near(f('R', 'I2C_SCL', '3V3_SYS'), 86.2, 114.8, 0, radius=3)
    P.near(f('R', 'U5_READY', '3V3_SYS'), 86.2, 113.0, 0, radius=3)
    P.near(f('R', 'BOARD_INT_N', '3V3_UP'), 99.0, 104.0, 0, radius=3)
    # RUN LED beside J1 where it stays visible; its driver under the UP
    P.near('Q13', 98.4, 90.6, 0, radius=3)
    P.near(f('R', 'HEARTBEAT', 'RUN_LED_G'), 98.4, 87.0, 0, radius=3)
    P.near(f('R', 'RUN_LED_G', 'GND'), 98.4, 85.2, 0, radius=3)
    P.near(f('R', '3V3_UP', 'LED21_A'), 78.0, 52.4, 0, radius=3)
    P.near('LED21', 78.0, 50.4, 0, radius=3)
    P.near('Q14', 88.6, 76.0, 0, radius=3)
    P.near(f('R', 'EXP_RST_REQ', 'EXP_RST_G'), 88.6, 72.6, 0, radius=3)
    P.near(f('R', 'EXP_RST_G', 'GND'), 84.6, 74.2, 90, radius=3)
    P.near(f('C', 'EXP_RST_G', 'GND'), 82.6, 74.2, 90, radius=3)
    P.near(f('R', 'EXP_RESET_N', '3V3_SYS'), 80.6, 74.2, 90, radius=3)
    for tp, x, y in (('TP7', 99.0, 106.0), ('TP22', 99.0, 103.0), ('TP32', 96.0, 106.0), ('TP33', 96.0, 103.0),
                     ('TP8', 100.0, 122.0), ('TP10', 88.0, 120.0), ('TP11', 91.0, 120.0), ('TP12', 94.0, 120.0),
                     ('TP20', 99.0, 100.0), ('TP21', 92.0, 72.0)):
        P.near(tp, x, y, radius=6)


def _pull(P, net):
    for other in ('3V3_SYS', 'GND'):
        try:
            return P.find('R', net, other)
        except KeyError:
            pass
    raise KeyError(net)


def _expander_pulls(P, x, y, pins_left, pins_right):
    """Pull resistors in two staggered columns per side, so tracks can leave the expander between them."""
    for i, net in enumerate(pins_left):
        if net:
            P.near(_pull(P, net), x - (8.0 if i % 2 == 0 else 11.4), y + 6.3 - i * 1.8, 180, radius=4)
    for i, net in enumerate(pins_right):
        if net:
            P.near(_pull(P, net), x + (8.0 if i % 2 == 0 else 11.4), y + 6.3 - i * 1.8, 0, radius=4)


def expanders(P):
    f = P.find
    x, y = 72.0, 93.0
    P.fix('U30', x, y, 0)
    _expander_pulls(P, x, y, ['IN_IEP', 'IN_SP24', 'IN_NET', 'IN_SENS', 'IN_HEAT', 'IN_QA1', 'IN_CAM1', 'IN_CAM2'],
                    ['U30_P17', 'U30_P16', 'U30_P15', None, 'MAINT', 'MUX_RESET_N', 'DSEL0', 'DEN'])
    P.near(f('C', '3V3_SYS', 'GND', sheet='expanders'), x - 3.0, y + 5.9, 0, radius=2)
    P.near(f('C', '3V3_SYS', 'GND', sheet='expanders'), x + 3.0, y + 5.9, 0, radius=2)
    P.near(f('R', 'U30_INT', '3V3_SYS'), x - 5.0, y - 7.5, 0, radius=3)
    P.near('TP14', x - 8.0, y - 7.5, radius=3)
    x, y = 72.0, 111.0
    P.fix('U31', x, y, 0)
    P.near(f('C', '3V3_SYS', 'GND', sheet='expanders'), x - 3.0, y + 5.9, 0, radius=2)
    P.near(f('C', '3V3_SYS', 'GND', sheet='expanders'), x + 3.0, y + 5.9, 0, radius=2)
    _expander_pulls(P, x, y, [None] * 8, [None, None, 'KF5_PB_DRV', 'REV2', 'REV1', 'REV0', None, None])
    P.near('TP15', x + 8.0, y - 7.0, radius=3)
    P.near('TP16', x + 11.0, y - 7.0, radius=3)
    P.near('TP17', x + 14.0, y - 7.0, radius=3)


def monitoring(P):
    f = P.find
    x, y = 92.0, 97.0
    P.fix('U41', x, y, 0)
    P.near(f('C', '3V3_SYS', 'GND', sheet='monitoring'), x - 4.0, y + 3.4, 90, radius=2)
    P.near(f('C', '3V3_SYS', 'GND', sheet='monitoring'), x + 3.6, y + 3.6, 90, radius=2)
    P.near(f('C', 'U41_DECAP', 'GND'), x + 4.4, y - 3.0, 0, radius=2)
    for i, (top, mid) in enumerate((('+24V', 'V24_SENSE'), ('+12V', 'V12_SENSE'), ('+12V_A', 'V12A_SENSE'),
                                    ('+24V_S1', 'S1_SENSE'))):
        xx = 80.0 + i * 4.2
        P.near(f('R', top, mid), xx, 86.6, 90, radius=5)
        P.near(f('R', mid, 'GND'), xx + 1.8, 83.0, 90, radius=5)
        P.near(f('C', mid, 'GND'), xx, 83.0, 90, radius=5)
    # fuse senses F02 and F13 are beside their fuses (pcb_place.branch_parts)


def watchdog(P):
    """Logic under the UP (low parts); SW4 and the WD OK LED below the UP where they stay reachable."""
    f = P.find
    x0, y0, k = 36.0, 63.5, 1.25          # origin and spread of the block
    P.fix('U60', x0 + k * 4.0, y0 + k * 16.0, 0)
    P.near(f('R', 'HEARTBEAT', 'HB_IN'), x0, y0 + k * 18.0, 0, radius=2)
    P.near(f('R', 'HB_IN', 'GND'), x0, y0 + k * 16.0, 0, radius=2)
    P.near(f('C', '3V3_SYS', 'GND', sheet='watchdog'), x0 + k * 4.0, y0 + k * 19.6, 0, radius=2)
    ux, uy, _ = P.pos['U60']
    P.near(f('C', 'U60_RC', 'U60_CX'), ux + 4.6, uy, 270, radius=1)          # pin 7 (RC) above pin 6 (CX)
    P.near(f('R', '3V3_SYS', 'U60_RC'), ux + 4.6, uy + 3.4, 0, radius=2)
    P.near('Q20', x0 + k * 14.0, y0 + k * 16.6, 0, radius=2)
    P.near(f('R', 'WD_TRIP', '3V3_SYS'), x0 + k * 14.0, y0 + k * 20.2, 0, radius=2)
    P.near('U61', x0 + k * 2.0, y0 + k * 10.4, 0, radius=2)
    P.near(f('C', '3V3_SYS', 'GND', sheet='watchdog'), x0 + k * 2.0, y0 + k * 7.8, 0, radius=2)
    P.near('U64', x0 + k * 8.0, y0 + k * 10.4, 0, radius=2)
    P.near(f('C', '3V3_SYS', 'GND', sheet='watchdog'), x0 + k * 8.0, y0 + k * 7.8, 0, radius=2)
    P.near('U65', x0 + k * 14.0, y0 + k * 10.4, 0, radius=2)
    P.near(f('C', '3V3_SYS', 'GND', sheet='watchdog'), x0 + k * 14.0, y0 + k * 7.8, 0, radius=2)
    P.near(f('R', '3V3_SYS', 'WD_POR_N'), x0 + k * 19.0, y0 + k * 11.6, 90, radius=2)
    P.near(f('C', 'WD_POR_N', 'GND'), x0 + k * 21.4, y0 + k * 11.6, 90, radius=2)
    P.near('D59', x0 + k * 20.0, y0 + k * 7.0, 0, radius=2)
    P.near('U66', x0 + k * 2.0, y0 + k * 3.6, 0, radius=2)
    P.near(f('C', '3V3_SYS', 'GND', sheet='watchdog'), x0 + k * 2.0, y0 + k * 1.0, 0, radius=2)
    P.fix('U62', x0 + k * 10.0, y0 - k * 2.0, 0)
    P.near(f('C', '3V3_SYS', 'GND', sheet='watchdog'), x0 + k * 15.0, y0 + k * 3.0, 90, radius=2)
    P.near(f('R', 'U62_RS', 'U62_OSC'), x0 + k * 16.4, y0 - k * 0.6, 0, radius=2)
    P.near(f('R', 'U62_RT', 'U62_OSC'), x0 + k * 16.4, y0 - k * 2.4, 0, radius=2)
    P.near(f('C', 'U62_CT', 'U62_OSC'), x0 + k * 16.4, y0 - k * 4.6, 0, radius=2)
    P.near('U63', x0 + k * 22.0, y0 + k * 2.0, 0, radius=2)
    P.near(f('C', '3V3_SYS', 'GND', sheet='watchdog'), x0 + k * 22.0, y0 + k * 5.0, 0, radius=2)
    ux, uy, _ = P.pos['U63']
    P.near(f('C', 'U63_RC', 'U63_CX'), ux + 5.0, uy, 270, radius=1)
    P.near(f('R', '3V3_SYS', 'U63_RC'), ux + 5.0, uy + 3.6, 0, radius=2)
    P.near(f('R', 'RST_PULSE', 'GND'), x0 + k * 26.4, y0 + k * 2.0, 90, radius=2)
    P.near('Q24', x0 + k * 27.0, y0 - k * 3.4, 0, radius=3)
    P.near(f('R', 'RST_DIS', 'GND'), x0 + k * 24.6, y0 + k * 10.4, 90, radius=2)
    for tp, x, y in (('TP26', x0 + k * 25.0, y0 + k * 16.0), ('TP27', x0 - k * 3.5, y0 + k * 20.4), ('TP28', x0 + k * 25.0, y0 - k * 7.0)):
        P.near(tp, x, y, radius=3)
    # indicators below the UP, visible beside J4
    P.near(f('R', 'WD_OK', 'LED23_A'), 82.0, 52.4, 0, radius=3)
    P.near('LED23', 82.0, 50.4, 0, radius=3)


def fans(P):
    f = P.find
    x, y = 194.0, 106.0
    P.fix('U40', x, y, 180)
    # turned 180: SMBus and VDD (pins 1-4) right, PWM5/TACH4/5 bottom, PWM3/TACH3/CLK/ALERT left
    P.near(f('C', '3V3_SYS', 'GND', sheet='fans'), x + 4.8, y + 1.6, 90, radius=2)
    P.near(f('C', '3V3_SYS', 'GND', sheet='fans'), x + 6.8, y + 1.6, 90, radius=2)
    # 3V3 pad and its via below, clear of the SMBus escapes
    P.near(f('R', 'U40_ADDR', '3V3_SYS'), x + 4.8, y - 2.6, 270, radius=2)
    P.near(f('R', 'U40_CLK', '3V3_SYS'), x - 5.4, y - 3.4, 0, radius=2)
    P.near(f('R', 'U40_TACH4', '3V3_SYS'), x - 0.6, y - 4.8, 270, radius=2)    # signal pad toward the pin
    P.near(f('R', 'U40_TACH5', '3V3_SYS'), x + 1.2, y - 4.8, 270, radius=2)
    P.near(f('R', 'FAN_ALERT_N', '3V3_SYS'), x - 5.4, y + 3.4, 0, radius=2)
    for k, xx in ((1, 154.0), (2, 165.0), (3, 176.0)):
        P.near(f('R', 'FAN%d_PWM_L' % k, '3V3_SYS'), xx, 101.8, 0, radius=3)
        P.near('D5%d' % (k - 1), xx + 7.0, 101.8, 0, radius=3)
        P.near('Q%d' % (16 + k), xx, 105.4, 0, radius=3)
        P.near('Q%d' % (9 + k), xx + 4.4, 105.4, 0, radius=3)
        P.near(f('R', 'FAN%d_TACH_L' % k, '3V3_SYS'), xx + 8.6, 105.4, 0, radius=3)
        P.near(f('R', 'FAN%d_PWM_N' % k, '3V3_SYS'), xx, 109.2, 0, radius=3)
        P.near(f('R', 'FAN%d_PWM_D' % k, 'FAN%d_PWM' % k), xx + 4.2, 109.2, 0, radius=3)
        P.near(f('R', 'FAN%d_TACH' % k, 'FAN%d_TACH_L' % k), xx + 8.4, 109.2, 0, radius=3)
        P.near('Q%d' % (20 + k), xx + 2.2, 112.4, 0, radius=4)
