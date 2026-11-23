"""Silkscreen: connector names and pin functions, fuse ratings, LED and test point labels,
the UP outline, board name, revision and the IO Builder logo text."""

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
            text(board, 'J1  UP CN8 40-pin', 104.0, 154.2, 1.0)
            text(board, '1', 98.3, 146.7, 1.0)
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


def test_points(board, design, P):
    for p in design.parts:
        if p.ref.startswith('TP'):
            x, y, r = P.pos[p.ref]
            net = p.resolved['1']
            text(board, '%s %s' % (p.ref, net), x, y - 1.9, 0.8)


def switches(board, P):
    notes = {'SW3': 'BUS3 set 1110'}
    for sw, note in notes.items():
        x, y, r = P.pos[sw]
        text(board, note, x - 5.2, y, 0.8, angle=90)
        text(board, '1 TERM 2 B+ 3 A- 4 SHLD', x + 5.2, y, 0.8, angle=90)


def up_outline(board, design):
    o = design.spec['stack']['up_board']['outline_on_board']
    x0, y0, x1, y1 = o['x'], o['y'], o['x'] + o['w'], o['y'] + o['h']
    for a, b in (((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0))):
        line(board, a, b)
    text(board, '-KF1 UP Squared 7100 sits above this area', (x0 + x1) / 2, (y0 + y1) / 2 + 2.5, 1.5)
    text(board, 'on 5 x M2.5 x 25 mm standoffs; parts here max 3 mm high', (x0 + x1) / 2, (y0 + y1) / 2 - 0.5, 1.0)
    text(board, 'UP I/O edge (DC jack, USB, HDMI/DP, 2x GbE) faces left', (x0 + x1) / 2, (y0 + y1) / 2 - 2.5, 1.0)


def logo(board):
    text(board, 'IO Builder', 121.5, 86.0, 4.0, bold=True, thick=0.7)
    text(board, 'Digitize R MVP  -KF2 control board', 124.0, 81.2, 1.4)
    text(board, 'IOB-DR-MVP-KF2  rev 0.2 draft  2026-11-23', 124.0, 78.7, 1.1)
    text(board, 'PELV 24 V only (12 V made on board)', 124.0, 76.5, 0.9)
    text(board, 'IO Builder  IOB-DR-MVP-KF2  rev 0.2', 135.0, 90.0, 2.0, layer=pcbnew.B_SilkS)


FAB_NOTES = [
    'FAB: JLCPCB, 6 layers, 1.6 mm, FR-4 TG155 (UL 94 V-0), outer 2 oz, inner 1 oz, ENIG, green mask, white silk.',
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
