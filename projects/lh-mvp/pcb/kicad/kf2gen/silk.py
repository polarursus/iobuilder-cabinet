"""Silkscreen: connector names and pin functions, fuse ratings, LED and test point labels,
the UP corners, board name, revision and the IO Builder logo text. silk_tidy.py moves them clear
of pads and outlines after routing."""

import pcbnew

from .geom import to_k

MM = pcbnew.FromMM

PIN_SHORT = {'+24V_IN': '+24V', 'GND': '0V', '+12V_UP': '+12V', '+24V_S1': 'S1+', '+24V_S2': 'S2+',
             '+24V_IEP': '+24V', '+24V_SP': '+24V', '+24V_NET': '+24V', '+24V_SENS': '+24V', '+12V_CAM1': '+12V',
             '+12V_CAM2': '+12V', '+24V_DI': '+24V', '+24V_FAN1': '+24V', '+24V_FAN2': '+24V', '+24V_FAN3': '+24V',
             '+24V_HEAT': 'HEAT+', '+24V_QA1': 'QA1+', '3V3_PRB': '3V3', 'PRB1_SDA': 'SDA', 'PRB1_SCL': 'SCL',
             'PRB2_SDA': 'SDA', 'PRB2_SCL': 'SCL'}

LED_LABEL = {'LED1': 'S1', 'LED2': 'S2', 'LED3': 'KF5', 'LED4': 'NET', 'LED5': 'SENS', 'LED6': 'FAN1',
             'LED7': 'FAN2', 'LED8': 'TWR', 'LED9': 'HEAT', 'LED10': 'QA1', 'LED11': 'SP24', 'LED12': 'DI',
             'LED13': 'UP', 'LED14': 'CAM1', 'LED15': 'CAM2', 'LED17': '24V', 'LED18': '12V', 'LED19': '5V',
             'LED20': '3V3', 'LED21': 'RUN', 'LED22': '12VA', 'LED23': 'WD OK'}


def text(board, s, x, y, size=1.0, angle=0, layer=pcbnew.F_SilkS, bold=False, just='center', thick=None):
    t = pcbnew.PCB_TEXT(board)
    t.SetText(s)
    t.SetPosition(to_k(x, y))
    t.SetLayer(layer)
    t.SetTextSize(pcbnew.VECTOR2I(MM(size), MM(size)))
    t.SetTextThickness(MM(thick or max(0.15, size * 0.15)))
    t.SetTextAngleDegrees(angle)
    t.SetBold(bold)
    if just == 'left':
        t.SetHorizJustify(pcbnew.GR_TEXT_H_ALIGN_LEFT)
    elif just == 'right':
        t.SetHorizJustify(pcbnew.GR_TEXT_H_ALIGN_RIGHT)
    if layer == pcbnew.B_SilkS:
        t.SetMirrored(True)
    board.Add(t)
    return t


def line(board, a, b, layer=pcbnew.F_SilkS, width=0.15):
    s = pcbnew.PCB_SHAPE(board)
    s.SetShape(pcbnew.SHAPE_T_SEGMENT)
    s.SetStart(to_k(*a))
    s.SetEnd(to_k(*b))
    s.SetLayer(layer)
    s.SetWidth(MM(width))
    board.Add(s)


def _pin_text(c):
    parts = []
    for p in c['pins']:
        net = p['net']
        parts.append('%d %s' % (p['pin'], PIN_SHORT.get(net, net.replace('RS485_', '').replace('_', ''))))
    return '  '.join(parts)


def connectors(board, design, P):
    from .pcb_place import DEPTH
    for c in design.spec['connectors']:
        cid = c['id']
        x, y, r = P.pos[cid]
        if cid == 'J1':
            text(board, 'J1 UP CN8', x + 1.27, y + 7.4, 1.0)
            text(board, '1', x - 2.6, y, 1.0)
            continue
        if cid == 'J4':
            text(board, 'J4 UP CN17: 1 RST 2 0V 3 PWR', x + 2.5, y + 4.3, 0.8)
            continue
        n, p = c['poles'], c['pitch_mm']
        span = (n - 1) * p
        name = '%s %s' % (cid, c['short_label'])
        pins = _pin_text(c)
        back = 1.2 if c['family'] == 'MC-GF' else 2.0
        if r == 0:                       # bottom edge: text behind the header
            cx = x + span / 2
            text(board, name + ':  ' + pins, cx, y + back + 1.0, 0.8)
        elif r == 180:
            cx = x - span / 2
            if cid == 'J4':
                text(board, name, cx, y + DEPTH[c['family']] + 1.6, 1.0)
                text(board, pins, cx, y + DEPTH[c['family']] + 3.2, 0.8)
            else:
                text(board, name, cx, y - back - 1.0, 0.9)
                text(board, pins, cx, y - back - 2.3, 0.8)
        elif r == 90:
            cy = y + span / 2
            text(board, name + ':  ' + pins, x - back - 0.9, cy, 0.8, angle=90)
        else:
            cy = y - span / 2
            text(board, name + ':  ' + pins, x + back + 0.9, cy, 0.8, angle=90)


def fuses(board, design, P):
    from .design_switches import OUTPUTS
    for bid, fref, nin, nout, tvs in OUTPUTS:
        part = design.by_ref[fref]
        x, y, r = P.pos[fref]
        label = '%s %s 5x20' % (fref, part.value)
        if r == 270:
            text(board, label, x - 6.1, y - 11.25, 1.0, angle=90)
        elif r == 90:
            text(board, label, x - 6.1, y + 11.25, 1.0, angle=90)
        elif r == 0:
            text(board, label, x + 11.25, y - 6.1, 1.0)
        else:
            text(board, label, x - 11.25, y - 6.1, 1.0)


def leds(board, design, P):
    for ref, lab in LED_LABEL.items():
        x, y, r = P.pos[ref]
        if r in (90, 270):
            text(board, lab, x + 1.6, y, 0.8, just='left')
        else:
            text(board, lab, x, y + 1.5, 0.8)


TP_SHORT = {'+24V': '24V', '+12V': '12V', '5V_SYS': '5V', '3V3_SYS': '3V3', 'UP_GPIO3_ADC': 'ADC3',
            '3V3_UP': '3V3UP', 'I2C_SDA': 'SDA', 'I2C_SCL': 'SCL', 'U5_READY': 'RDY', 'U3_PGOOD': 'PGOOD',
            'U30_INT': 'INT30', 'WD_ARMED': 'ARM', 'RST_DIS': 'RDIS', 'WD_OK': 'WDOK', 'BOARD_INT_N': 'INT',
            'EXP_RESET_N': 'XRST', 'UP_GPIO21': 'IO21', 'UP_PWRBTN': 'PWRBTN', '+12V_A': '12VA',
            'WD_TRIP': 'TRIP', 'HB_IN': 'HB', 'RST_TICK': 'TICK', 'MUX_SD3': 'SD3', 'MUX_SC3': 'SC3',
            '3V3_PRB': '3V3P', 'UP_PWM0': 'PWM0', 'UP_PWM1': 'PWM1'}


def test_points(board, design, P):
    """The designator above the test point and a short net name below: test points sit 3 mm apart."""
    for p in design.parts:
        if p.ref.startswith('TP'):
            x, y, r = P.pos[p.ref]
            net = p.resolved['1']
            text(board, p.ref, x, y + 1.8, 0.8)
            text(board, TP_SHORT.get(net, net), x, y - 1.8, 0.8)


def switches(board, P):
    notes = {'SW3': ('BUS3 set 1110', '1 TERM 2 B+ 3 A- 4 SHLD'), 'SW4': ('ON 1: no UP reset', '2: MAINT flag')}
    for sw, (a, b) in notes.items():
        x, y, r = P.pos[sw]
        text(board, a, x, y - 4.0, 0.8)
        text(board, b, x, y - 5.2, 0.8)


def up_outline(board, design):
    """UP corners on the silkscreen (a full outline would cross the parts below the UP); the whole
    outline and its note on the fab layer."""
    o = design.spec['stack']['up_board']['outline_on_board']
    x0, y0, x1, y1 = o['x'], o['y'], o['x'] + o['w'], o['y'] + o['h']
    for a, b in (((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0))):
        line(board, a, b, layer=pcbnew.F_Fab, width=0.1)
    leg = 4.0
    for cx, cy, dx, dy in ((x0, y0, 1, 1), (x1, y0, -1, 1), (x1, y1, -1, -1), (x0, y1, 1, -1)):
        line(board, (cx + dx * leg, cy), (cx, cy))
        line(board, (cx, cy), (cx, cy + dy * leg))
    text(board, '-KF1 UP Squared 7100 above this outline on 5 x M2.5 x 25 mm standoffs; parts below max 3 mm',
         (x0 + x1) / 2, y0 + 1.5, 1.0, layer=pcbnew.F_Fab)


def logo(board):
    text(board, 'IO Builder  -KF2  rev 0.2', 25.0, 9.0, 1.2, bold=True, thick=0.2)
    # bottom: in the free field right of J1, above the U7 thermal pad
    text(board, 'IO Builder', 158.0, 100.0, 5.0, bold=True, thick=0.8, layer=pcbnew.B_SilkS)
    text(board, 'Digitize R MVP  -KF2 control board', 158.0, 92.0, 2.0, layer=pcbnew.B_SilkS)
    text(board, 'IOB-DR-MVP-KF2  rev 0.2 draft  2026-11-23  PELV 24 V', 158.0, 88.0, 1.5, layer=pcbnew.B_SilkS)


FAB_NOTES = [
    'FAB: JLCPCB, 6 layers, 240 x 152 x 1.6 mm, FR-4 TG155 (UL 94 V-0), outer 2 oz, inner 1 oz, ENIG, green mask.',
    'Stack-up L1 signals, L2 GND, L3 signals, L4 +24V/+12V/3V3 split, L5 GND, L6 signals. Min track/space 0.2/0.2 mm.',
    'Via-in-pad only in the U6/U7 exposed pads (TPS54560B DDA): JLC epoxy filled and capped (plugged), else tented.',
    'Milled slots around U43 (SHT40). Conformal coating after test: keep out connectors, fuses, SW3, U43, J1, TPs.',
    'Assembly: SMT on top only (JLC); THT connectors, fuse holders and J1 by hand or JLC THT.',
]


def fab_notes(board):
    for i, line in enumerate(FAB_NOTES):
        text(board, line, 0.0, -6.0 - i * 2.2, 1.2, layer=pcbnew.Cmts_User, just='left')


def add(board, design, P):
    fab_notes(board)
    connectors(board, design, P)
    fuses(board, design, P)
    leds(board, design, P)
    test_points(board, design, P)
    switches(board, P)
    up_outline(board, design)
    logo(board)
