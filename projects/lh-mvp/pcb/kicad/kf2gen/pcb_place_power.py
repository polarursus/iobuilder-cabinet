"""Placement of the power parts: 24 V input, the two 12 V bucks, the heater / -QA1 switch and the
logic supply. Spec frame (origin bottom-left, y up, mm)."""


def power_input(P):
    """X01 pins 1-2 (+24V_IN) at y 48.4 / 43.4, 3-4 (GND) below; current runs left to right into Q1."""
    f = P.find
    P.fix('D1', 18.0, 46.3, 0)
    P.fix('Q1', 27.0, 46.3, 0)
    P.near('U1', 34.0, 46.4, 90, radius=2)
    P.near(f('C', 'U1_VCAP', '+24V_IN'), 34.0, 41.8, 90, radius=2)
    P.near(f('C', '+24V_IN', 'GND'), 28.6, 41.3, 0, radius=2)
    P.fix('C1', 42.5, 46.4, 0)
    P.near('C2', 40.0, 34.5, 90, radius=2)
    P.near(f('R', '+24V', 'LED17_A'), 49.6, 42.0, 90, radius=3)
    P.near('LED17', 51.4, 42.0, 90, radius=3)
    P.near('TP1', 43.0, 39.6, radius=3)
    P.near('TP6', 46.2, 39.6, radius=3)


def heater_coil(P, profet_role, src_of, cout):
    """U22 turned 90: outputs face up toward the tops of F09/F10, logic pins face down."""
    f = P.find
    x, y = 48.6, 31.0
    P.fix('U22', x, y, 90)
    row = y - 7.6
    for ref, dx, r in ((src_of(P, 'U22', 'U22_IN0'), -4.5, 90), (src_of(P, 'U22', 'U22_IN1'), -2.7, 90),
                       (profet_role(P, 'U22', 'RGND'), -0.9, 270), (src_of(P, 'U22', 'U22_DEN'), 0.9, 90),
                       (src_of(P, 'U22', 'U22_DSEL'), 2.7, 90), (profet_role(P, 'U22', 'RIS'), 4.5, 270)):
        P.fix(ref, x + dx, row, r)
    P.near(profet_role(P, 'U22', 'RSENSE'), x + 2.7, row - 3.6, 90, radius=3)
    P.near(profet_role(P, 'U22', 'CSENSE'), x + 4.5, row - 3.6, 90, radius=3)
    P.near(f('C', '+24V', 'GND', sheet='sw24safe'), x + 4.2, y + 0.4, 90, radius=2)
    part = P.d.by_ref['U22']
    P.near(cout(P, part.resolved['12']), x - 3.0, y + 5.4, 0, radius=3)
    P.near(cout(P, part.resolved['8']), x + 1.8, y + 5.4, 0, radius=3)


def _buck(P, ic, x, y, sheet):
    """IC at (x, y) turned 0: input side left, catch diode and inductor to the right, small parts below."""
    f = P.find
    n = ic
    vin = '%s_VIN' % n
    vout = '+12V_A' if ic == 'U6' else '+12V'
    lref, dref, fref, tvs = (('L2', 'D5', 'F18', 'D33') if ic == 'U6' else ('L3', 'D6', 'F19', 'D34'))
    P.fix(ic, x, y, 0)
    P.fix(dref, x + 7.6, y + 0.6, 90)
    P.fix(lref, x + 19.4, y + 1.0, 0)
    P.near(f('C', vin, 'GND'), x - 5.7, y - 2.2, 90, radius=3)
    P.near(f('C', vin, 'GND'), x - 5.7, y + 2.6, 90, radius=3)
    P.near(fref, x - 9.2, y + 4.4, 90, radius=3)
    P.near(f('C', vin, 'GND'), x - 2.6, y + 4.8, 0, radius=3)
    P.near(f('C', '%s_BOOT' % n, '%s_SW' % n), x + 1.6, y + 4.8, 0, radius=3)
    P.near(f('R', vin, '%s_EN' % n), x - 3.6, y - 4.6, 90, radius=3)
    P.near(f('R', '%s_EN' % n, 'GND'), x - 1.8, y - 4.6, 90, radius=3)
    P.near(f('R', '%s_RT' % n, 'GND'), x, y - 4.6, 90, radius=3)
    P.near(f('R', '%s_COMP' % n, '%s_CZ' % n), x + 1.8, y - 4.6, 90, radius=3)
    P.near(f('R', vout, '%s_FB' % n), x + 3.6, y - 4.6, 90, radius=3)
    P.near(f('C', '%s_CZ' % n, 'GND'), x + 1.8, y - 8.0, 90, radius=3)
    P.near(f('C', '%s_COMP' % n, 'GND'), x, y - 8.0, 90, radius=3)
    P.near(f('R', '%s_FB' % n, 'GND'), x + 3.6, y - 8.0, 90, radius=3)
    for k in range(4):
        P.near(f('C', vout, 'GND', sheet=sheet), x + 13.0 + 5.0 * (k % 2), y - 8.4 - 3.6 * (k // 2), 0, radius=4)
    P.near(tvs, x + 24.0, y - 9.4, 90, radius=5)


def bucks(P):
    _buck(P, 'U6', 55.0, 56.0, 'buck12')
    _buck(P, 'U7', 104.0, 52.0, 'buck12')
    f = P.find
    P.near(f('R', '+12V', 'LED18_A'), 99.6, 60.4, 0, radius=3)
    P.near('LED18', 99.6, 62.4, 0, radius=3)
    P.near(f('R', '+12V_A', 'LED22_A'), 83.0, 54.0, 90, radius=3)
    P.near('LED22', 84.8, 54.0, 90, radius=3)
    P.near('TP2', 95.0, 62.0, radius=3)
    P.near('TP25', 83.0, 50.0, radius=3)


def logic_supply(P):
    f = P.find
    P.fix('D3', 153.0, 70.0, 180)
    P.near('F17', 159.4, 69.5, 0, radius=2)
    P.fix('U3', 167.0, 66.0, 0)
    P.near(f('C', 'VLOG', 'GND'), 163.6, 71.6, 90)
    P.near(f('C', 'VLOG', 'GND'), 166.4, 71.6, 90)
    P.near(f('C', 'VLOG', 'GND'), 161.6, 71.6, 90)
    P.near(f('R', 'VLOG', 'U3_EN'), 160.4, 65.4, 0)
    P.near(f('R', 'U3_EN', 'GND'), 160.4, 63.6, 0)
    P.near(f('R', 'U3_RON', 'GND'), 160.4, 61.8, 0)
    P.near(f('C', 'U3_BST', 'U3_SW'), 172.0, 67.4, 90, radius=2)
    P.fix('L1', 176.0, 67.0, 270)
    P.near(f('R', '5V_SYS', 'U3_FB'), 172.6, 63.2, 0)
    P.near(f('R', 'U3_FB', 'GND'), 172.6, 61.4, 0)
    P.near(f('R', 'U3_SW', 'U3_RA'), 176.4, 62.4, 90)
    P.near(f('C', 'U3_RA', '5V_SYS'), 178.4, 62.4, 90)
    P.near(f('C', 'U3_RA', 'U3_FB'), 172.6, 59.6, 0)
    P.near(f('C', '5V_SYS', 'GND'), 181.2, 67.0, 90)
    P.near(f('C', '5V_SYS', 'GND'), 184.2, 67.0, 90)
    P.near(f('R', 'U3_PGOOD', '5V_SYS'), 168.0, 60.4, 0)
    P.near('TP13', 166.0, 57.5)
    P.near('U4', 182.5, 61.0, 0)
    P.near(f('C', '5V_SYS', 'GND', sheet='logic_supply'), 186.0, 61.5, 90)
    P.near(f('C', '3V3_SYS', 'GND', sheet='logic_supply'), 182.5, 57.6, 0)
    P.near(f('R', '5V_SYS', 'LED19_A'), 188.0, 69.0, 0)
    P.near('LED19', 188.0, 71.0, 0)
    P.near(f('R', '3V3_SYS', 'LED20_A'), 188.0, 66.0, 0)
    P.near('LED20', 188.0, 64.0, 0)
    P.near('TP3', 157.5, 74.5)
    P.near('TP4', 180.5, 71.5)
    P.near('TP5', 187.5, 58.0)
    P.near('TP9', 156.5, 62.0)
