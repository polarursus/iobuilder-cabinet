"""Placement of the power parts: 24 V input, the PROFET switches, the two 12 V bucks and the logic
supply. Spec frame (origin bottom-left, y up, mm)."""


def power_input(P):
    """X01 on the left edge: pins 1-2 (+24V_IN) at y 34.4 / 29.3, 3-4 (GND) below; Q1 to the right."""
    f = P.find
    P.fix('D1', 17.6, 27.6, 270)
    P.fix('Q1', 27.2, 33.4, 0)
    P.near('U1', 33.8, 37.6, 0, radius=2)
    P.near(f('C', 'U1_VCAP', '+24V_IN'), 33.8, 40.6, 0, radius=2)
    P.near(f('C', '+24V_IN', 'GND'), 22.4, 38.8, 0, radius=2)
    P.fix('C1', 27.0, 21.0, 0)
    P.near('C2', 36.0, 28.4, 90, radius=2)
    P.near(f('R', '+24V', 'LED17_A'), 36.2, 18.8, 90, radius=3)
    P.near('LED17', 36.2, 15.4, 270, radius=3)
    P.near('TP1', 18.0, 15.0, radius=3)
    P.near('TP6', 21.0, 15.0, radius=3)
    # F05 sits on the left below the UP; SW3 (bus 3 DIP) and SW4 (maintenance) next to it, LEDs beside J4
    P.near('SW3', 46.6, 48.6, 0, radius=2)
    P.near('SW4', 57.2, 48.6, 0, radius=2)


def switches(P):
    from .pcb_place import profet_down, profet_right
    profet_down(P, 'U20', 113.6, 46.4)
    profet_down(P, 'U21', 162.6, 46.4)
    profet_down(P, 'U22', 189.6, 46.4)
    profet_right(P, 'U24', 192.4, 65.6)


# buck geometry relative to the IC centre (spec frame); pcb_route.buck_loops pours the power nodes
# from the same numbers: input capacitors in a column left of the VIN pin, catch diode and inductor
# right of SW, output capacitors in a column under the inductor's output pad
BUCK_CIN_X = -5.8
BUCK_COUT_X = 20.0
# feedback divider in two columns under pin 5 with both FB pads level, the compensation parts below
# the catch diode, and the output sense trace at SENSE_Y (pcb_route.feedback draws the three nodes)
FB_BOT_X, FB_TOP_X, FB_Y = 1.35, 3.15, -4.6
COMP_X, SENSE_Y = 5.5, -10.4


def _buck(P, ic, x, y, sheet):
    f = P.find
    n = ic
    vin = '%s_VIN' % n
    vout = '+12V_A' if ic == 'U6' else '+12V'
    lref, dref, fref, tvs = (('L2', 'D5', 'F18', 'D33') if ic == 'U6' else ('L3', 'D6', 'F19', 'D34'))
    P.fix(ic, x, y, 0)
    P.fix(dref, x + 7.6, y + 0.6, 270)          # cathode (SW) pad up, beside pin 8
    P.fix(lref, x + 19.4, y + 1.0, 0)
    P.fix(f('C', vin, 'GND'), x + BUCK_CIN_X, y - 2.1, 270)   # VIN pad up, next to pin 2
    P.fix(f('C', vin, 'GND'), x + BUCK_CIN_X, y + 2.9, 90)    # VIN pad down, next to pin 2
    P.near(f('C', vin, 'GND'), x + BUCK_CIN_X, y + 6.6, 90, radius=3)
    P.near(fref, x + BUCK_CIN_X, y + 9.8, 90, radius=3)
    P.near(f('C', '%s_BOOT' % n, '%s_SW' % n), x + 1.6, y + 4.8, 0, radius=3)
    P.fix(f('R', '%s_FB' % n, 'GND'), x + FB_BOT_X, y + FB_Y, 270)     # FB pad up
    P.fix(f('R', vout, '%s_FB' % n), x + FB_TOP_X, y + FB_Y, 90)        # FB pad up, output pad down
    P.fix(f('R', '%s_COMP' % n, '%s_CZ' % n), x + COMP_X + 1.5, y - 6.4, 0)
    P.fix(f('C', '%s_CZ' % n, 'GND'), x + COMP_X + 4.1, y - 7.0, 270)  # CZ pad up
    P.fix(f('C', '%s_COMP' % n, 'GND'), x + COMP_X + 1.5, y - 8.2, 0)
    P.near(f('R', vin, '%s_EN' % n), x - 3.6, y - 4.6, 90, radius=3)
    P.near(f('R', '%s_EN' % n, 'GND'), x - 1.8, y - 4.6, 90, radius=3)
    P.near(f('R', '%s_RT' % n, 'GND'), x - 0.3, y - 7.2, 0, radius=2)   # under the EN divider, RT pad left
    for k in range(4):
        P.fix(f('C', vout, 'GND', sheet=sheet), x + BUCK_COUT_X, y - 8.6 - 3.6 * k, 180)   # + pad right
    if ic == 'U6':
        P.near(tvs, x + BUCK_COUT_X + 4.8, y - 15.0, 90, radius=4)
    else:
        P.near(tvs, x + BUCK_COUT_X - 5.6, y - 16.0, 90, radius=4)


def bucks(P):
    _buck(P, 'U6', 121.3, 71.0, 'buck12')
    _buck(P, 'U7', 157.0, 78.0, 'buck12')
    f = P.find
    P.near(f('R', '+12V', 'LED18_A'), 183.0, 89.0, 0, radius=3)
    P.near('LED18', 183.0, 91.0, 0, radius=3)
    P.near(f('R', '+12V_A', 'LED22_A'), 145.6, 82.0, 0, radius=3)
    P.near('LED22', 145.6, 84.0, 0, radius=3)
    P.near('TP2', 187.0, 89.5, radius=3)
    P.near('TP25', 149.6, 83.0, radius=3)


def logic_supply(P):
    f = P.find
    x0, y0 = 131.0, 98.0           # U3 centre
    P.fix('U3', x0, y0, 0)
    P.near('D3', x0 - 13.4, y0 + 4.0, 180, radius=3)
    P.near('F17', x0 - 7.8, y0 + 3.8, 0, radius=3)
    for dx in (-3.4, -0.6, -5.4):
        P.near(f('C', 'VLOG', 'GND'), x0 + dx, y0 + 5.6, 90, radius=3)
    P.near(f('R', 'VLOG', 'U3_EN'), x0 - 6.6, y0 - 0.6, 0, radius=3)
    P.near(f('R', 'U3_EN', 'GND'), x0 - 6.6, y0 - 2.4, 0, radius=3)
    P.near(f('R', 'U3_RON', 'GND'), x0 - 6.6, y0 - 4.2, 0, radius=3)
    P.near(f('C', 'U3_BST', 'U3_SW'), x0 + 5.0, y0 + 1.4, 90, radius=2)
    P.fix('L1', x0 + 9.0, y0 + 1.0, 270)
    P.near(f('R', '5V_SYS', 'U3_FB'), x0 + 5.6, y0 - 2.8, 0, radius=3)
    P.near(f('R', 'U3_FB', 'GND'), x0 + 5.6, y0 - 4.6, 0, radius=3)
    P.near(f('R', 'U3_SW', 'U3_RA'), x0 + 9.4, y0 - 3.6, 90, radius=3)
    P.near(f('C', 'U3_RA', '5V_SYS'), x0 + 11.4, y0 - 3.6, 90, radius=3)
    P.near(f('C', 'U3_RA', 'U3_FB'), x0 + 5.6, y0 - 6.4, 0, radius=3)
    P.near(f('C', '5V_SYS', 'GND'), x0 + 14.2, y0 + 1.0, 90, radius=3)
    P.near(f('C', '5V_SYS', 'GND'), x0 + 17.2, y0 + 1.0, 90, radius=3)
    P.near(f('R', 'U3_PGOOD', '5V_SYS'), x0 + 1.0, y0 - 5.6, 0, radius=3)
    P.near('TP13', x0 - 1.0, y0 - 8.5, radius=3)
    P.near('U4', x0 + 15.5, y0 - 5.0, 0, radius=3)
    P.near(f('C', '5V_SYS', 'GND', sheet='logic_supply'), x0 + 19.0, y0 - 4.5, 90, radius=3)
    P.near(f('C', '3V3_SYS', 'GND', sheet='logic_supply'), x0 + 15.5, y0 - 8.4, 0, radius=3)
    P.near(f('R', '5V_SYS', 'LED19_A'), x0 + 21.0, y0 + 3.0, 0, radius=4)
    P.near('LED19', x0 + 21.0, y0 + 5.0, 0, radius=4)
    P.near(f('R', '3V3_SYS', 'LED20_A'), x0 + 21.0, y0 - 6.0, 0, radius=4)
    P.near('LED20', x0 + 21.0, y0 - 8.0, 0, radius=4)
    P.near('TP3', x0 - 9.5, y0 + 8.5, radius=3)
    P.near('TP4', x0 + 13.5, y0 + 5.5, radius=3)
    P.near('TP5', x0 + 17.0, y0 - 11.0, radius=5)
    P.near('TP9', x0 - 10.5, y0 - 6.0, radius=3)
