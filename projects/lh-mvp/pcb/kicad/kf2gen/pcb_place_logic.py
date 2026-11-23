"""Placement of the logic: the STM32G0B1 right of the UP (its SWD header, LEDs and switch stay
reachable), the UP link around J1, the analog front ends and the fan drive. Spec frame (origin
bottom-left, y up, mm)."""

from .pcb_place import pin_xy

MCU_XY = (113.0, 91.0)


def _pull(P, net):
    for other in ('3V3_SYS', 'GND'):
        try:
            return P.find('R', net, other)
        except KeyError:
            pass
    raise KeyError(net)


def mcu(P):
    f = P.find
    x, y = MCU_XY
    P.fix('U10', x, y, 0)
    # supply pins 6-9 and NRST (12) on the left side: a column of 100 nF right at the pins, the bulk
    # and the VREF+ 1 uF one column further out
    P.fix('C703', x - 9.6, y + 3.8, 0)
    P.fix('C705', x - 9.6, y + 1.9, 0)
    P.fix('C702', x - 9.6, y + 0.0, 0)
    P.fix('C706', x - 9.6, y - 1.9, 0)
    P.near('C701', x - 13.0, y + 0.0, 90, radius=2)
    P.near('C704', x - 13.0, y + 4.0, 90, radius=2)
    P.near('Q27', x - 10.6, y - 6.0, 0, radius=3)
    P.near('C707', x - 10.6, y - 9.4, 0, radius=3)
    P.near(f('R', 'MCU_RST_G', 'GND'), x - 13.6, y - 8.0, 90, radius=3)
    P.near('TP14', x - 6.0, y - 9.0, radius=3)
    # SWD header beside PA13/PA14 (pins 45/46, right side top), BOOT0 parts at the pin
    P.near('J5', x + 14.5, y + 10.5, 0, radius=4)
    P.near(f('R', 'MCU_BOOT0_REQ', 'SWCLK_BOOT0'), x + 8.4, y + 9.0, 0, radius=3)
    P.near(f('R', 'SWCLK_BOOT0', 'GND'), x + 8.4, y + 10.8, 0, radius=3)
    # RUN and ALARM LEDs and the maintenance switch on the right, reachable and visible
    P.near('LED21', x + 21.0, y + 1.2, 0, radius=4)
    P.near(f('R', '3V3_SYS', 'LED21_A'), x + 21.0, y + 3.0, 0, radius=4)
    P.near('LED23', x + 21.0, y - 1.6, 0, radius=4)
    P.near(f('R', '3V3_SYS', 'LED23_A'), x + 21.0, y - 3.4, 0, radius=4)
    P.near('SW4', x + 21.0, y - 12.0, 0, radius=4)
    # reset-default pulls: outputs on the top side (pins 49-64) above the part, the right-side ones right
    top = ['IN_CAM2', 'DSEL0', 'KF5_PB_DRV', 'UP_RESET_DRV', 'UP_PWRBTN_DRV', 'MODEM_OK_DRV', 'IN_NET', 'IN_SENS',
           'IN_HEAT', 'IN_QA1', 'DEN']
    for i, net in enumerate(top):
        P.near(_pull(P, net), x + 5.0 - i * 1.8, y + 10.6 + (i % 2) * 2.6, 90, radius=4)
    right = ['IN_CAM1', 'IN_IEP', 'FAN1_PWM_G', 'FAN2_PWM_G', 'IN_SP24', 'FAN3_PWM_G']
    for i, net in enumerate(right):
        P.near(_pull(P, net), x + 9.6, y - 5.5 + i * 1.9, 0, radius=4)
    P.near(_pull(P, 'MAINT'), x + 8.0, y - 9.4, 0, radius=4)


def up_link(P):
    """Series resistors and pulls right of J1 at their pins; J1 test points under the UP."""
    f = P.find
    jx = 92.4
    for net, pin in (('UP_TXD', 8), ('UP_RXD', 10)):
        _, py = pin_xy(P, 'J1', pin)
        P.near(f('R', 'UP_TXD', 'MCU_UART_RX') if net == 'UP_TXD' else f('R', 'MCU_UART_TX', 'UP_RXD'),
               jx, py, 0, radius=3)
    _, py = pin_xy(P, 'J1', 8)
    P.near(f('R', 'MCU_UART_RX', '3V3_SYS'), jx + 3.4, py, 0, radius=3)
    _, py = pin_xy(P, 'J1', 37)
    P.near(f('R', 'HEARTBEAT', 'HEARTBEAT_M'), jx, py, 0, radius=3)
    P.near(f('R', 'HEARTBEAT_M', 'GND'), jx + 3.4, py, 0, radius=3)
    _, py = pin_xy(P, 'J1', 31)
    P.near(f('R', 'MCU_RST_REQ', 'GND'), jx, py, 0, radius=3)
    _, py = pin_xy(P, 'J1', 29)
    P.near(f('R', 'MCU_BOOT0_REQ', 'GND'), jx, py, 0, radius=3)
    _, py = pin_xy(P, 'J1', 17)
    P.near(f('R', '3V3_UP', 'UP_3V3_SENSE'), jx, py, 0, radius=3)
    P.near(f('R', 'UP_3V3_SENSE', 'GND'), jx + 3.4, py, 0, radius=3)
    _, py = pin_xy(P, 'J1', 1)
    P.near(f('C', '3V3_UP', 'GND'), jx - 0.4, py + 1.0, 90, radius=3)
    for tp, x, y in (('TP8', 80.5, 66.0), ('TP10', 80.5, 72.0), ('TP11', 80.5, 76.0), ('TP12', 80.5, 108.0)):
        P.near(tp, x, y, radius=4)


def analog(P):
    f = P.find
    x, y = MCU_XY
    # IS clamps under the ADC side (pins 27-30), rail dividers right of them (pins 31-32)
    for k, ic in enumerate(('U20', 'U21', 'U22', 'U24')):
        P.near('D%d' % (60 + k), x - 4.0 + k * 4.3, y - 10.8, 0, radius=4)
    for i, (top, mid) in enumerate((('+24V', 'V24_SENSE'), ('+12V', 'V12_SENSE'))):
        xx = x + 13.0 + i * 4.4
        P.near(f('R', top, mid), xx, y - 9.8, 90, radius=4)
        P.near(f('R', mid, 'GND'), xx + 1.8, y - 9.8, 90, radius=4)
        P.near(f('C', mid, 'GND'), xx + 0.9, y - 13.2, 0, radius=4)
    # fuse senses at the fused side of F02, F12 and F13
    fx, fy = pin_xy(P, 'F02', 2)
    P.near(f('R', '+24V_S2', 'F02_OK'), fx + 6.6, fy + 6.0, 90, radius=4)
    P.near(f('R', 'F02_OK', 'GND'), fx + 6.6, fy + 9.4, 90, radius=4)
    fx, fy = pin_xy(P, 'F12', 2)
    P.near(f('R', '+24V_DI', 'F12_OK'), fx - 7.0, fy - 2.0, 90, radius=4)
    P.near(f('R', 'F12_OK', 'GND'), fx - 7.0, fy - 5.4, 90, radius=4)
    fx, fy = pin_xy(P, 'F13', 2)
    P.near(f('R', '+12V_UP', 'F13_OK'), fx - 4.0, fy + 7.0, 0, radius=4)
    P.near(f('R', 'F13_OK', 'GND'), fx - 4.0, fy + 8.8, 0, radius=4)


def fans(P):
    f = P.find
    for k, cid in ((1, 'X20'), (2, 'X22'), (3, 'X21')):
        px, py = pin_xy(P, cid, 1)
        q = 'Q%d' % (9 + k)
        P.near(q, px + 5.0, py - 7.0, 0, radius=3)
        P.near(f('R', 'FAN%d_PWM_G' % k, 'FAN%d_PWM_GG' % k), px + 5.0, py - 10.4, 0, radius=3)
        P.near(f('R', 'FAN%d_PWM_D' % k, 'FAN%d_PWM' % k), px + 8.6, py - 7.0, 90, radius=3)
        P.near(f('R', 'FAN%d_TACH' % k, 'FAN%d_TACH_L' % k), px + 1.0, py - 7.0, 90, radius=3)
        P.near(f('R', '3V3_SYS', 'FAN%d_TACH_L' % k), px + 1.0, py - 10.4, 90, radius=3)
        P.near('D%d' % (49 + k), px + 9.4, py - 11.0, 0, radius=3)
    P.near('U48', 175.0, 108.0, 90, radius=3)
    P.near('U49', 221.0, 108.0, 90, radius=3)
