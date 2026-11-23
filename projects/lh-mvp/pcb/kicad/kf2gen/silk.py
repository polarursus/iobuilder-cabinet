"""Silkscreen: connector function labels and pin texts, fuse ratings, LED and test point labels,
the UP corners, the IO Builder wordmark with the board name, designation, revision and a serial
number field. silk_tidy.py puts the connector texts behind their headers and moves the other
labels clear of pads and outlines after routing. Text 1.0 mm high, 0.15 mm stroke (JLC minimum)."""

import pcbnew

import os

from .geom import to_k

MM = pcbnew.FromMM
SIZE = 1.0                  # mm, every silk text
ART = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'art')

# pin functions on the silk; other nets print their own name
PIN_FUNC = {'+24V_IN': '+24V', 'GND': '0V', '+12V_UP': '+12V', '+24V_S1': 'S1+', '+24V_S2': 'S2+',
            '+24V_IEP': '+24V', '+24V_SP': '+24V', '+24V_NET': '+24V', '+24V_SENS': '+24V', '+12V_CAM1': '+12V',
            '+12V_CAM2': '+12V', '+24V_DI': '+24V', '+24V_FAN1': '+24V', '+24V_FAN2': '+24V', '+24V_FAN3': '+24V',
            '+24V_HEAT': '+24V', '+24V_QA1': '+24V', '3V3_PRB': '3V3', 'PRB1_SDA': 'SDA', 'PRB1_SCL': 'SCL',
            'PRB2_SDA': 'SDA', 'PRB2_SCL': 'SCL', 'FAN1_TACH': 'TACH', 'FAN2_TACH': 'TACH', 'FAN3_TACH': 'TACH',
            'FAN1_PWM': 'PWM', 'FAN2_PWM': 'PWM', 'FAN3_PWM': 'PWM', 'RS485_3_A': 'A', 'RS485_3_B': 'B',
            'SHLD_3': 'SHLD', 'KF5_RSTREQ_IN': 'RQ+', 'KF5_RSTREQ_FGND': 'RQ-', 'KF5_PB_A': 'PB1', 'KF5_PB_B': 'PB2',
            'UP_RESET': 'RST', 'UP_PWRBTN': 'PWR'}
# text angle that reads from the edge a header faces, and the inboard direction (spec frame)
EDGE = {'bottom': (0, (0, 1)), 'top': (180, (0, -1)), 'left': (270, (1, 0)), 'right': (90, (-1, 0)),
        'inner': (0, (0, 1))}
ROLES = {}                  # text uuid -> (role, data) for silk_tidy: 'edge', 'pin', 'fixed'


def _role(t, role, **data):
    ROLES[t.m_Uuid.AsString()] = (role, data)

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


def connectors(board, design, P):
    """Per header: 'Xnn FUNCTION -DEVICE' (names as in the cabinet data.js) and one function text
    per pin, all reading from the edge the header faces; silk_tidy places them behind the header
    and drops pin texts that do not fit. Pin 1 carries the footprint's triangle."""
    for c in design.spec['connectors']:
        cid = c['id']
        x, y, r = P.pos[cid]
        angle, normal = EDGE[c.get('edge', 'inner')]
        lab = c.get('silk_label') or c['short_label']
        t = text(board, '%s %s' % (cid, lab), x, y, SIZE, angle=angle)
        _role(t, 'edge', ref=cid, normal=normal, short='%s %s' % (cid, lab.split(' -')[0]))
        if cid == 'J1':
            text(board, '1', x - 2.6, y, SIZE)
            continue
        for pin in c['pins']:
            t = text(board, PIN_FUNC.get(pin['net'], pin['net']), x, y, SIZE, angle=angle)
            _role(t, 'pin', ref=cid, pin=str(pin['pin']), normal=normal)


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
            text(board, lab, x + 1.6, y, SIZE, just='left')
        else:
            text(board, lab, x, y + 1.6, SIZE)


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
            text(board, p.ref, x, y + 1.9, SIZE)
            text(board, TP_SHORT.get(net, net), x, y - 1.9, SIZE)


def switches(board, P):
    notes = {'SW3': ('BUS3 set 1110', '1 TERM 2 B+ 3 A- 4 SHLD'), 'SW4': ('ON 1: no UP reset', '2: MAINT flag')}
    for sw, (a, b) in notes.items():
        x, y, r = P.pos[sw]
        text(board, a, x, y - 4.0, SIZE)
        text(board, b, x, y - 5.4, SIZE)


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


# top branding in the free strip between the 12 V LED row and the fan control (x 153.5-229.5,
# y 92.5-99.25 after placement): round mark, wordmark, then three text lines and the S/N field
BRAND_X, BRAND_Y = 154.2, 92.75
BRAND_H = 6.3               # wordmark height: its tagline strokes come out at 0.15 mm


def branding(board):
    from . import svg_silk
    from .schematic import DOC, DATE, REV
    x, y = BRAND_X, BRAND_Y
    mark = svg_silk.svg_shapes(os.path.join(ART, 'iobuilder-mark.svg'))
    x1 = svg_silk.place(board, mark, x, y + 0.15, BRAND_H - 0.3)[2]
    word = svg_silk.svg_shapes(os.path.join(ART, 'iobuilder-logo.svg'))
    x2 = svg_silk.place(board, word, x1 + 1.0, y, BRAND_H, grow=0.01)[2]
    tx = x2 + 1.9
    rows = ['Digitize R MVP -KF2 control board', '%s Rev %s %s' % (DOC, REV.split()[0], DATE)]
    for k, row in enumerate(rows):
        _role(text(board, row, tx, y + 5.1 - 1.9 * k, SIZE, just='left'), 'fixed')
    _role(text(board, '24 V PELV', tx, y + 1.25, SIZE, just='left'), 'fixed')
    _role(text(board, 'S/N', tx + 9.6, y + 1.25, SIZE, just='left'), 'fixed')
    bx = tx + 13.6
    for a, b in (((bx, y + 0.25), (229.0, y + 0.25)), ((229.0, y + 0.25), (229.0, y + 2.25)),
                 ((229.0, y + 2.25), (bx, y + 2.25)), ((bx, y + 2.25), (bx, y + 0.25))):
        line(board, a, b)


def logo(board):
    branding(board)
    # bottom: designation only, in the free field right of J1
    text(board, 'IOB-DR-MVP-KF2  rev 0.2  IO Builder', 158.0, 95.0, 1.5, layer=pcbnew.B_SilkS)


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
