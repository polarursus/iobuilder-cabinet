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
    P.fix('C703', x - 14.4, y + 3.8, 0)
    P.fix('C705', x - 14.4, y + 1.9, 0)
    P.fix('C702', x - 14.4, y + 0.0, 0)
    P.fix('C706', x - 14.4, y - 1.9, 0)
    P.near('C701', x - 17.8, y + 0.0, 90, radius=2)
    P.near('C704', x - 17.8, y + 4.0, 90, radius=2)
    # crystal at pins 10 and 11, a load capacitor at each of its ends
    P.near('Y1', x - 9.6, y - 2.6, 90, radius=2)
    P.near('C708', x - 9.6, y - 5.6, 180, radius=2)
    P.near('C709', x - 9.6, y + 0.4, 0, radius=2)
    P.near('Q27', x - 13.4, y - 7.0, 0, radius=3)
    P.near('C707', x - 13.4, y - 10.4, 0, radius=3)
    P.near(f('R', 'MCU_RST_G', 'GND'), x - 16.6, y - 9.0, 90, radius=3)
    P.near('TP14', x - 9.0, y - 13.0, radius=3)
    # SWD header beside PA13/PA14 (pins 45/46, right side top), recovery-request parts at the pin
    P.near('J5', x + 14.5, y + 10.5, 0, radius=4)
    P.near(f('R', 'MCU_RECOVERY_REQ', 'SWCLK_RECOVERY'), x + 8.4, y + 9.0, 0, radius=3)
    P.near(f('R', 'SWCLK_RECOVERY', 'GND'), x + 8.4, y + 10.8, 0, radius=3)
    # RUN and ALARM LEDs and the maintenance switch on the right, reachable and visible
    P.near('LED21', x + 21.0, y + 1.2, 0, radius=4)
    P.near(f('R', '3V3_SYS', 'LED21_A'), x + 21.0, y + 3.0, 0, radius=4)
    P.near('LED23', x + 21.0, y - 1.6, 0, radius=4)
    P.near(f('R', '3V3_SYS', 'LED23_A'), x + 21.0, y - 3.4, 0, radius=4)
    P.near('SW4', x + 21.0, y - 12.0, 0, radius=4)


def far_pulls(P):
    """The reset-default pull of each MCU output at the far end of its net (the PROFET input row,
    the fan driver, the transistor it drives), which keeps the ring around the MCU free for the
    escapes. Placed after everything else."""
    import math
    x0, y0 = MCU_XY
    nets = ['IN_CAM', 'IN_IEP', 'IN_SP24', 'IN_NET', 'IN_SENS', 'DEN', 'DSEL0', 'FAN1_PWM_G', 'FAN2_PWM_G',
            'FAN3_PWM_G', 'UP_OFF_DRV', 'DRIVE_OFF_DRV', 'CLIMATE_OFF_DRV', 'UP_RESET_DRV', 'UP_PWRBTN_DRV',
            'MODEM_OK_DRV', 'MAINT']
    for net in nets:
        ref = _pull(P, net)
        ends = []
        for p in P.d.parts:
            if p.ref in (ref, 'U10') or p.ref not in P.pos or net not in p.resolved.values():
                continue
            for num, n in p.resolved.items():
                if n == net:
                    px, py = pin_xy(P, p.ref, num)
                    ends.append((math.hypot(px - x0, py - y0), px, py))
        # shared lines (DEN, DSEL0) take the nearest PROFET, single ones their far end
        d, px, py = min(ends) if net in ('DEN', 'DSEL0') else max(ends)
        ux, uy = (x0 - px) / d, (y0 - py) / d
        for radius in (6, 10, 16):
            try:
                P.near(ref, px + ux * 3.0, py + uy * 3.0, 0 if abs(ux) > abs(uy) else 90, radius=radius)
                break
            except ValueError:
                if radius == 16:
                    raise


def up_link(P):
    """Series resistors, pulls and test points left of J1 under the UP, level with their pins: the
    channel between J1 and the MCU stays free for the MCU escapes."""
    f = P.find
    jx = 80.8
    for net, pin in (('UP_TXD', 8), ('UP_RXD', 10)):
        _, py = pin_xy(P, 'J1', pin)
        P.near(f('R', 'UP_TXD', 'MCU_UART_RX') if net == 'UP_TXD' else f('R', 'MCU_UART_TX', 'UP_RXD'),
               jx, py, 0, radius=3)
    _, py = pin_xy(P, 'J1', 8)
    P.near(f('R', 'MCU_UART_RX', '3V3_SYS'), jx - 3.4, py, 0, radius=3)
    _, py = pin_xy(P, 'J1', 37)
    P.near(f('R', 'HEARTBEAT', 'HEARTBEAT_M'), jx, py, 0, radius=3)
    P.near(f('R', 'HEARTBEAT_M', 'GND'), jx - 3.4, py, 0, radius=3)
    _, py = pin_xy(P, 'J1', 31)
    P.near(f('R', 'MCU_RST_REQ', 'GND'), jx, py, 0, radius=3)
    _, py = pin_xy(P, 'J1', 29)
    P.near(f('R', 'MCU_RECOVERY_REQ', 'GND'), jx, py, 0, radius=3)
    _, py = pin_xy(P, 'J1', 17)
    P.near(f('R', '3V3_UP', 'UP_3V3_SENSE'), jx, py, 0, radius=3)
    P.near(f('R', 'UP_3V3_SENSE', 'GND'), jx - 3.4, py, 0, radius=3)
    _, py = pin_xy(P, 'J1', 1)
    P.near(f('C', '3V3_UP', 'GND'), jx + 0.6, py + 1.0, 90, radius=3)
    for tp, x, y in (('TP8', 73.5, 66.0), ('TP10', 73.5, 72.0), ('TP11', 73.5, 76.0), ('TP12', 73.5, 108.0)):
        P.near(tp, x, y, radius=4)


def analog(P):
    f = P.find
    x, y = MCU_XY
    # IS clamps under the ADC side (pins 27-30), rail dividers right of them (pins 31-32)
    from .design_mcu import IS_CLAMPS
    for k, ref in enumerate(IS_CLAMPS.values()):
        P.near(ref, x - 4.0 + k * 4.3, y - 13.0, 0, radius=4)
    # each rail divider on its own plane: +24V beside the MCU, +12V at the edge of the +12V band
    for (top, mid), (xx, yy) in zip((('+24V', 'V24_SENSE'), ('+12V', 'V12_SENSE')),
                                    ((x + 13.0, y - 9.8), (178.0, 56.0))):
        P.near(f('R', top, mid), xx, yy, 90, radius=4)
        P.near(f('R', mid, 'GND'), xx + 1.8, yy, 90, radius=4)
        P.near(f('C', mid, 'GND'), xx + 0.9, yy - 3.4, 0, radius=4)
    # branch ladders: each weight resistor beside its branch LED resistor, the 4.7k and 10 nF beside
    # the weight-4 resistor (the ring around the MCU stays free for the escapes)
    from .design_mcu import BRANCH_LADDERS
    from .design_switches import OUTPUTS
    led_r = {nout: f('R', nout, 'LED%d_A' % int(bid[1:]), placed=True) for bid, _, _, nout, _ in OUTPUTS}
    for node, nets in BRANCH_LADDERS.items():
        for net in nets:
            rx, ry, rr = P.pos[led_r[net]]
            dx, dy = (1.8, 0.0) if rr in (90, 270) else (0.0, 1.8)
            ref = f('R', net, node)
            P.near(ref, rx + dx, ry + dy, rr, radius=4)
            if net == nets[0]:
                lx, ly, lr = P.pos[ref]
                P.near(f('R', node, 'GND'), lx + dx, ly + dy, lr, radius=7)
                P.near(f('C', node, 'GND'), lx + 2 * dx, ly + 2 * dy, lr, radius=7)
    fx, fy = pin_xy(P, 'F13', 2)
    P.near(f('R', '+12V_UP', 'F13_OK'), fx - 4.0, fy + 7.0, 0, radius=4)
    P.near(f('R', 'F13_OK', 'GND'), fx - 4.0, fy + 8.8, 0, radius=4)


def fans(P):
    f = P.find
    for k, cid in ((1, 'X20'), (2, 'X22'), (3, 'X21')):
        # the booster's X21 sits on the right edge (rev 0.4): its driver stays in the fan row
        px, py = (208.43, 108.0) if cid == 'X21' else pin_xy(P, cid, 1)
        q = 'Q%d' % (9 + k)
        P.near(q, px + 5.0, py - 7.0, 0, radius=3)
        P.near(f('R', 'FAN%d_PWM_G' % k, 'FAN%d_PWM_GG' % k), px + 5.0, py - 10.4, 0, radius=3)
        P.near(f('R', 'FAN%d_PWM_D' % k, 'FAN%d_PWM' % k), px + 8.6, py - 7.0, 90, radius=3)
        if cid != 'X21':
            P.near(f('R', 'FAN%d_PWM' % k, '5V_SYS'), px + 10.4, py - 7.0, 90, radius=4)
        P.near(f('R', 'FAN%d_TACH' % k, 'FAN%d_TACH_L' % k), px + 1.0, py - 7.0, 90, radius=3)
        P.near(f('R', '3V3_SYS', 'FAN%d_TACH_L' % k), px + 1.0, py - 10.4, 90, radius=3)
        P.near('D%d' % (49 + k), px + 9.4, py - 11.0, 0, radius=3)
    P.near('U48', 175.0, 108.0, 90, radius=3)
    P.near('U49', 255.5, 44.0, 0, radius=4)
