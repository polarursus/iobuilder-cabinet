"""Placement of the sensor board, in the spec frame (origin bottom-left, y up, mm): supply top left, bus parts
left, controller in the middle, sensor inputs behind their headers at the bottom, the address switch bottom right, the
SHT40 on its tongue top right."""

from kf2gen.pcb_place import connector_origin, pin_xy
from kf2gen.placer import Placer

SHT_XY = (72.0, 48.0)           # inside the three slots of the spec outline
FIDUCIALS = (('FID1', 11.5, 53.5), ('FID2', 78.5, 3.0), ('FID3', 80.5, 50.5))


def place(d):
    P = Placer(d)
    for h in d.spec['board']['mounting_holes']:
        x, y = h['xy']
        P.fix(h['id'], x, y, 0, check=False)
        P.keepout(x - 4.4, y - 4.4, x + 4.4, y + 4.4, h['id'])
    for c in d.spec['connectors']:
        x, y, r = connector_origin(c)
        P.fix(c['id'], x, y, r)
    for ref, x, y in FIDUCIALS:
        P.near(ref, x, y, radius=6)
    sht(P)
    supply(P)
    controller(P)
    bus(P)
    ntc(P)
    port(P)
    left = P.unplaced()
    if left:
        raise ValueError('unplaced parts: %s' % left)
    return P


def sht(P):
    x, y = SHT_XY
    P.fix('U5', x, y, 0)
    P.near(P.find('C', '3V3_SYS', 'GND', sheet='sensors'), x, y - 3.0, 0, radius=2)
    P.keepout(x - 5.4, y - 1.8, x + 5.4, y + 5.6, 'SHT40 tongue')
    P.near(P.find('R', 'SHT_SDA', '3V3_SYS'), x - 5.0, y - 6.4, 90, radius=6)
    P.near(P.find('R', 'SHT_SCL', '3V3_SYS'), x - 3.0, y - 6.4, 90, radius=6)


def supply(P):
    """24 V enters at X1 pin 1 (top left); the 5 V stage runs from left to right along the top edge."""
    f = P.find
    xin, yin = pin_xy(P, 'X1', 1)
    P.near('D1', xin + 10.4, yin + 0.4, 0, radius=5)
    P.near(f('C', '+24V', 'GND'), xin + 10.0, yin + 5.0, 0, radius=5)
    P.near('D3', xin + 12.2, yin + 9.2, 180, radius=5)
    x, y = 31.5, 44.6
    P.fix('U3', x, y, 0)
    for dx in (-2.6, 0.0, 2.2):
        P.near(f('C', 'VLOG', 'GND'), x + dx, y + 6.0, 90, radius=5)
    for k, nets in enumerate((('VLOG', 'U3_EN'), ('U3_EN', 'GND'), ('U3_RON', 'GND'))):
        P.near(f('R', *nets), x - 6.4, y + 0.8 - 1.8 * k, 0, radius=5)
    P.near(f('C', 'U3_BST', 'U3_SW'), x + 5.0, y + 1.4, 90, radius=5)
    P.fix('L1', x + 9.4, y + 1.6, 270)
    P.near(f('R', '5V_SYS', 'U3_FB'), x + 4.8, y - 2.6, 0, radius=5)
    P.near(f('R', 'U3_FB', 'GND'), x + 1.6, y - 4.6, 0, radius=5)
    P.near(f('R', 'U3_SW', 'U3_RA'), x + 8.4, y - 3.4, 90, radius=5)
    P.near(f('C', 'U3_RA', '5V_SYS'), x + 10.4, y - 3.4, 90, radius=5)
    P.near(f('C', 'U3_RA', 'U3_FB'), x + 4.8, y - 4.6, 0, radius=5)
    for dx in (14.6, 18.0):
        P.near(f('C', '5V_SYS', 'GND', sheet='logic_supply'), x + dx, y + 3.0, 90, radius=5)
    P.near(f('R', 'U3_PGOOD', '5V_SYS'), x - 2.0, y - 4.6, 0, radius=5)
    P.near('TP13', x - 6.0, y - 6.0, radius=8)
    P.near(f('C', '5V_SYS', 'GND', sheet='logic_supply'), x + 21.0, y + 4.0, 90, radius=6)
    P.near('U4', x + 24.0, y + 4.0, 0, radius=6)
    P.near(f('C', '3V3_SYS', 'GND', sheet='logic_supply'), x + 27.2, y + 4.0, 90, radius=6)
    P.near(f('R', '5V_SYS', 'LED19_A'), x + 9.0, y + 9.0, 0, radius=8)
    P.near('LED19', x + 12.6, y + 9.0, 180, radius=8)
    P.near(f('R', '3V3_SYS', 'LED20_A'), x + 21.0, y + 9.4, 0, radius=8)
    P.near('LED20', x + 24.6, y + 9.4, 180, radius=8)
    P.near('TP3', x - 8.0, y + 4.6, radius=8)
    P.near('TP4', x + 14.0, y - 2.0, radius=8)
    P.near('TP5', x + 25.0, y - 0.6, radius=8)
    P.near('TP9', x - 10.4, y - 6.0, radius=8)


def controller(P):
    f = P.find
    x, y = 47.0, 32.6
    P.fix('U1', x, y, 0)
    # supply pins 4-7 on the left side: the 100 nF at the pins, the bulk outside; crystal at pins 8 and 9 below
    P.near(f('C', '3V3_SYS', 'GND', sheet='mcu'), x - 11.2, y + 4.2, 0, radius=5)     # bulk, first in the list
    P.near(f('C', '3V3_SYS', 'GND', sheet='mcu'), x - 7.1, y + 1.5, 0, radius=2)
    P.near(f('C', '3V3_SYS', 'GND', sheet='mcu'), x - 7.1, y + 3.4, 0, radius=2)
    P.near(f('C', 'VREF_2V5', 'GND'), x - 10.4, y + 1.0, 90, radius=5)
    P.near(f('C', 'VREF_2V5', 'GND'), x - 7.1, y - 0.3, 0, radius=2)
    P.near('Y1', x - 7.8, y - 3.4, 90, radius=5)
    P.near(f('C', 'OSC_IN', 'GND'), x - 10.6, y - 3.4, 90, radius=5)
    P.near(f('C', 'OSC_OUT', 'GND'), x - 8.0, y - 6.4, 0, radius=5)
    P.near(f('C', 'MCU_NRST', 'GND'), x + 8.6, y + 9.4, 0, radius=6)
    P.near('J5', x + 13.4, y + 5.6, 0, radius=5)
    P.near(f('R', 'SWCLK', 'GND'), x + 7.6, y + 5.6, 90, radius=5)
    P.near('LED1', x + 20.8, y + 6.0, 0, radius=6)
    P.near(f('R', '3V3_SYS', 'LED1_A'), x + 20.8, y + 4.0, 0, radius=6)
    P.near(f('R', '+24V', 'V24_SENSE'), x + 0.2, y - 9.0, 90, radius=5)
    P.near(f('R', 'V24_SENSE', 'GND'), x + 2.0, y - 9.0, 90, radius=5)
    P.near(f('C', 'V24_SENSE', 'GND'), x - 4.4, y - 7.8, 0, radius=6)


def bus(P):
    f = P.find
    xl, yl = pin_xy(P, 'X1', 3)
    _, yh = pin_xy(P, 'X1', 4)
    ym = (yl + yh) / 2
    P.near('D2', xl + 8.6, ym, 0, radius=5)
    P.near('L6', xl + 14.2, ym, 180, radius=5)
    P.near('U6', xl + 22.0, ym, 180, radius=5)
    P.near(f('C', '5V_SYS', 'GND', sheet='bus'), xl + 17.0, ym + 5.0, 0, radius=6)
    P.near(f('C', '5V_SYS', 'GND', sheet='bus'), xl + 20.6, ym + 5.0, 0, radius=6)
    P.near(f('C', '3V3_SYS', 'GND', sheet='bus'), xl + 20.6, ym - 4.2, 0, radius=6)
    xs, ys = pin_xy(P, 'X1', 5)
    P.near(f('C', 'CHASSIS_H1', 'GND'), xs + 7.4, ys + 1.4, 90, radius=6)
    # address in the free corner between X4 and X2; bit rate and termination beside X2
    P.near('SW2', 73.2, 15.6, 0, radius=3)
    P.near('SW1', 69.6, 30.6, 0, radius=6)
    for k in range(2):
        P.near(f('R', 'CAN_TH', 'CAN_SPLIT'), 60.0, 32.8 - 2.6 * k, 0, radius=6)
        P.near(f('R', 'CAN_TL', 'CAN_SPLIT'), 60.0, 27.6 - 2.6 * k, 0, radius=6)
    P.near(f('C', 'CAN_SPLIT', 'GND'), 55.8, 28.6, 90, radius=6)


def ntc(P):
    """ESD array behind the header, then per input the divider and series resistors, the capacitor and the clamp.
    The strip up to y = 14.2 stays free for the header texts."""
    f = P.find
    P.near('U7', pin_xy(P, 'X3', 3)[0] + 1.9, 16.3, 90, radius=3)
    for k in (1, 2, 3):
        x, _ = pin_xy(P, 'X3', 2 * k - 1)
        net, adc = 'NTC%d' % k, 'NTC%d_ADC' % k
        P.near(f('R', 'VREF_2V5', net), x - 0.6, 20.6, 90, radius=4)
        P.near(f('R', net, adc), x + 1.2, 20.6, 90, radius=4)
        P.near(f('C', adc, 'GND'), x + 3.0, 20.6, 90, radius=4)
        P.near('D%d' % (3 + k), x + 5.6, 20.6, 90, radius=4)


def port(P):
    f = P.find
    x1, _ = pin_xy(P, 'X4', 1)
    x3, _ = pin_xy(P, 'X4', 3)
    P.near('Q1', x1 + 0.6, 16.4, 90, radius=4)
    P.near(f('R', 'I2C_PWR_N', '3V3_SYS'), x1 - 2.4, 16.2, 90, radius=4)
    P.near(f('C', '3V3_EXT', 'GND'), x1 + 3.4, 16.2, 90, radius=4)
    P.near('U8', x3 + 1.9, 16.3, 90, radius=4)
    for i, sig in enumerate(('SDA', 'SCL')):
        P.near(f('R', 'I2C_%s_M' % sig, 'I2C_%s' % sig), x3 + 1.0 + 1.8 * i, 20.6, 90, radius=4)
        P.near(f('R', 'I2C_%s_M' % sig, '3V3_EXT'), x3 - 2.6 + 1.8 * i, 20.6, 90, radius=4)
