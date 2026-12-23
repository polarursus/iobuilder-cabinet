"""Placement of the power parts: the 24 V and 12 V input filters, the PROFET switches and the logic
supply. Spec frame (origin bottom-left, y up, mm)."""

from .pcb_place import pin_xy

# input stage geometry relative to the connector centre (bottom edge, pin row at y 10):
# TVS across the pins, the common mode choke turned 90 (inputs down, filtered side up: pin 4 the
# line top left, pin 3 the 0 V top right), the X capacitor across its outputs, the ideal diode
# MOSFET above with its sources down and the drain tab up; pcb_route.input_stage pours the nodes
TVS_Y, CMC_Y, XCAP_Y, FET_Y = 17.4, 29.0, 38.6, 44.4
FET_DX, CTRL_DX = -3.0, 2.8


def input_stage(P, cid, tvs, cmc, ic, fet, bulk, ychips, side, rail):
    """side: -1 when the CHASSIS hole of the Y capacitors lies left of the stage, +1 right."""
    f = P.find
    x1, _ = pin_xy(P, cid, 1)
    xn, _ = pin_xy(P, cid, P.d.spec_connector(cid)['poles'])
    cx = (x1 + xn) / 2.0
    part = P.d.by_ref[cmc]
    filt, raw = part.resolved['4'], part.resolved['1']
    P.fix(tvs, cx, TVS_Y, 0)
    P.fix(cmc, cx, CMC_Y, 90)
    P.fix(f('C', filt, 'GND', sheet='power_in', placed=False), cx, XCAP_Y, 0)
    P.fix(fet, cx + FET_DX, FET_Y, 90)
    P.fix(ic, cx + CTRL_DX, FET_Y + 0.2, 0)
    P.near(f('C', ic + '_VCAP', filt), cx + CTRL_DX, FET_Y + 3.4, 0, radius=2)
    # Y capacitors beside the choke outputs, CHASSIS pad toward the hole
    rot = 0 if side > 0 else 180
    P.fix(ychips[0], cx + side * 9.0, 31.6, rot)
    P.fix(ychips[1], cx + side * 9.0, 35.0, rot)
    P.near(bulk, cx + 10.5, 46.5, 0, radius=3)
    P.near(f('C', rail, 'GND', sheet='power_in'), cx - 9.5, 45.0, 90, radius=3)
    return raw


def inputs(P):
    input_stage(P, 'X01', 'D1', 'L4', 'U1', 'Q1', 'C1', ('C3', 'C4'), -1, '+24V')
    input_stage(P, 'X02', 'D2', 'L5', 'U2', 'Q2', 'C5', ('C6', 'C7'), -1, '+12V')
    f = P.find
    # rail LEDs and test points beside their inputs
    P.near(f('R', '+24V', 'LED17_A'), 16.0, 52.0, 90, radius=4)
    P.near('LED17', 18.0, 52.0, 90, radius=4)
    P.near('TP1', 22.0, 52.5, radius=4)
    P.near('TP6', 25.0, 52.5, radius=4)
    P.near(f('R', '+12V', 'LED18_A'), 222.0, 44.0, 90, radius=4)
    P.near('LED18', 224.0, 44.0, 90, radius=4)
    P.near('TP2', 226.5, 47.0, radius=4)


def switches(P):
    from .pcb_place import profet_down, profet_right
    profet_down(P, 'U20', 92.5, 46.0)
    profet_down(P, 'U21', 138.5, 46.0)
    profet_right(P, 'U24', 222.0, 67.0)
    # the divider that holds the control PC on and the transistor that cuts it, left of the U24 resistors
    f = P.find
    P.near(f('R', '+12V', 'IN_UP'), 206.0, 62.6, 0, radius=4)
    P.near(f('R', 'IN_UP', 'GND'), 206.0, 60.8, 0, radius=4)
    P.near('Q30', 202.0, 62.0, 0, radius=4)


def logic_supply(P):
    f = P.find
    x0, y0 = 116.0, 66.0           # U3 centre
    P.fix('U3', x0, y0, 0)
    P.near('D3', x0 - 15.2, y0 + 4.0, 180, radius=3)
    P.near('F17', x0 - 8.0, y0 + 3.2, 0, radius=3)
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
