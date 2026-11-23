"""Silkscreen: connector function labels and pin texts, fuse ratings, LED and test point labels,
the UP corners, the IO Builder logo with the board name, designation, revision and a serial
number field. silk_tidy.py puts the connector texts behind their headers and moves the other
labels clear of pads and outlines after routing. Text 1.0 mm high, 0.15 mm stroke (JLC minimum)."""

import pcbnew

import os

from .geom import to_k

MM = pcbnew.FromMM
SIZE = 1.0                  # mm, the small silk texts (JLC minimum 1.0 mm, 0.15 mm stroke)
LABEL, LABEL_THICK = 1.5, 0.3   # connector and fuse labels: bold, where to plug in must be obvious
PIN_SIZE = 1.2              # pin texts; silk_tidy falls back to 1.0 where 1.2 does not fit
ART = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'art')

# pin functions on the silk; other nets print their own name
PIN_FUNC = {'+24V_IN': '+24V', 'GND': '0V', '+12V_UP': '+12V', '+24V_S1': 'S1+', '+24V_S2': 'S2+',
            '+24V_IEP': '+24V', '+24V_SP': '+24V', '+24V_NET': '+24V', '+24V_SENS': '+24V', '+12V_CAM1': '+12V',
            '+12V_CAM2': '+12V', '+24V_DI': '+24V', '+24V_FAN1': '+24V', '+24V_FAN2': '+24V', '+24V_FAN3': '+24V',
            '+24V_HEAT': '+24V', '+24V_QA1': '+24V', '3V3_PRB': '3V3', 'PRB1_SDA': 'SDA', 'PRB1_SCL': 'SCL',
            'PRB2_SDA': 'SDA', 'PRB2_SCL': 'SCL', 'FAN1_TACH': 'TACH', 'FAN2_TACH': 'TACH', 'FAN3_TACH': 'TACH',
            'FAN1_PWM': 'PWM', 'FAN2_PWM': 'PWM', 'FAN3_PWM': 'PWM', 'RS485_3_A': 'A', 'RS485_3_B': 'B',
            'SHLD_3': 'SHLD', 'KF5_RSTREQ_IN': 'RQ+', 'KF5_RSTREQ_FGND': 'RQ-', 'KF5_PB_A': 'PB1', 'KF5_PB_B': 'PB2',
            'UP_RESET': 'RST', 'UP_PWRBTN': 'PWR', '+12V_IN': '+12V', 'CHASSIS_H5': 'SHLD', '+12V_FAN1': '+12V',
            '+12V_FAN2': '+12V', '+12V_FAN3': '+12V', 'MODEM_ALM': 'ALM'}
# text angle that reads from the edge a header faces, and the inboard direction (spec frame)
EDGE = {'bottom': (0, (0, 1)), 'top': (180, (0, -1)), 'left': (270, (1, 0)), 'right': (90, (-1, 0)),
        'inner': (0, (0, 1))}
ROLES = {}                  # text uuid -> (role, data) for silk_tidy: 'edge', 'pin', 'fixed'


def _role(t, role, **data):
    ROLES[t.m_Uuid.AsString()] = (role, data)

LED_LABEL = {'LED1': 'S1', 'LED2': 'S2', 'LED3': 'KF5', 'LED4': 'NET', 'LED5': 'SENS', 'LED6': 'FAN1',
             'LED7': 'FAN2', 'LED8': 'BOOST', 'LED9': 'HEAT', 'LED10': 'QA1', 'LED11': 'SP24', 'LED12': 'DI',
             'LED13': 'UP', 'LED14': 'CAM1', 'LED15': 'CAM2', 'LED17': '24V', 'LED18': '12V', 'LED19': '5V',
             'LED20': '3V3', 'LED21': 'RUN', 'LED23': 'ALARM'}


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
        t = text(board, '%s %s' % (cid, lab), x, y, LABEL, angle=angle, bold=True, thick=LABEL_THICK)
        if c.get('family') == 'FAN4':
            # fan headers inside the board: the label right beside the header (below or above it,
            # else upright in the gap at its left), so it cannot drift to another header
            from .geom import box_at
            t.SetText('%s %s' % (cid, lab.split(' -')[0]))
            b = box_at(design.by_ref[cid].footprint, x, y, r)
            cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
            spots = []
            for d in (1.1, 1.9, 2.7, 3.5):
                for j in (0.0, -2.0, 2.0, -4.0, 4.0):
                    spots += [(cx + j, b[1] - d, 0), (cx + j, b[3] + d + 2.0, 0)]
            for d in (0.9, 1.1, 1.4, 1.55, 1.62, 1.9):
                for j in (0.0, -0.8, -1.6, -2.4, -3.0, 0.8):
                    spots += [(b[0] - d, cy + j, 90), (b[2] + d, cy + j, 90)]
            # last resort: upright past the header's ESD array (X21: S/N block above, drivers below)
            for d in (6.0, 6.4, 7.0):
                for j in (-3.0, -4.0, -5.0):
                    spots.append((b[2] + d, cy + j, 90))
            _role(t, 'alts', spots=spots)
        else:
            _role(t, 'edge', ref=cid, normal=normal, short='%s %s' % (cid, lab.split(' -')[0]))
        if cid == 'J1':
            text(board, '1', x - 2.6, y, SIZE)
            continue
        for pin in c['pins']:
            t = text(board, pin.get('silk') or PIN_FUNC.get(pin['net'], pin['net']), x, y, PIN_SIZE, angle=angle,
                     thick=0.18)
            _role(t, 'pin', ref=cid, pin=str(pin['pin']), normal=normal)


def _fuse_spots(f, label):
    """Label spots around a fuse holder body (spec rect): beside its long sides first, then past
    the end away from its header (the end at the header is the header label's room), each at
    four distances; silk_tidy takes the first free one."""
    r = f['rect']
    x0, y0, x1, y1 = r['x'], r['y'], r['x'] + r['w'], r['y'] + r['h']
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    half = len(label) * LABEL * 0.36 + 0.3
    out = f['out']
    side, ends = [], []
    for d in (1.2, 2.0, 2.8, 3.6):
        if r['h'] > r['w']:                         # vertical holder: upright labels beside it
            for sx in (x0 - d, x1 + d):
                for oy in (0.0, -(cy - y0 - half), cy - y0 - half):
                    side.append((sx, cy + oy, 90))
            ends.append((cx, y1 + d, 0) if out == 'down' else (cx, y0 - d, 0))
        else:                                       # horizontal holder: level labels above or below
            for sy in (y0 - d, y1 + d):
                for ox in (0.0, -(cx - x0 - half), cx - x0 - half):
                    side.append((cx + ox, sy, 0))
            ends.append((x0 - d, cy, 90) if out == 'right' else (x1 + d, cy, 90))
    return side + ends


def fuses(board, design, P):
    from .design_switches import OUTPUTS
    holders = {f['ref']: f for f in design.spec['fuse_holders_placed']}
    ptcs = {f['ref']: f for f in design.spec['ptcs_placed']}
    for bid, fref, nin, nout, tvs in OUTPUTS:
        part = design.by_ref[fref]
        x, y, r = P.pos[fref]
        label = '%s %s' % (fref, part.value)
        kw = dict(bold=True, thick=LABEL_THICK)
        if fref in ptcs:
            spots = _fuse_spots(ptcs[fref], label)
            sx, sy, ang = spots[0]
            t = text(board, label, sx, sy, LABEL, angle=ang, **kw)
            _role(t, 'alts', spots=spots)
            continue
        f = holders[fref]
        side = f.get('side')
        dx = 6.6 if isinstance(side, (int, float)) and side < 0 else -6.6
        if r == 270:
            t = text(board, label, x + dx, y - 11.3, LABEL, angle=90, **kw)
        elif r == 90:
            t = text(board, label, x + dx, y + 11.3, LABEL, angle=90, **kw)
        elif r == 0:
            t = text(board, label, x + 11.3, y - 6.6, LABEL, **kw)
        else:
            t = text(board, label, x - 11.3, y - 6.6, LABEL, **kw)
        _role(t, 'alts', spots=_fuse_spots(f, label))


def leds(board, design, P):
    for ref, lab in LED_LABEL.items():
        x, y, r = P.pos[ref]
        if r in (90, 270):
            text(board, lab, x + 1.6, y, SIZE, just='left')
        else:
            text(board, lab, x, y + 1.6, SIZE)


TP_SHORT = {'+24V': '24V', '+12V': '12V', '5V_SYS': '5V', '3V3_SYS': '3V3', '3V3_UP': '3V3UP',
            'U3_PGOOD': 'PGOOD', 'UP_PWRBTN': 'PWRBTN', '3V3_PRB': '3V3P', 'UP_TXD': 'TXD', 'UP_RXD': 'RXD',
            'HEARTBEAT': 'HB', 'MCU_NRST': 'NRST'}


def test_points(board, design, P):
    """The designator above the test point and a short net name below: test points sit 3 mm apart."""
    for p in design.parts:
        if p.ref.startswith('TP'):
            x, y, r = P.pos[p.ref]
            net = p.resolved['1']
            text(board, p.ref, x, y + 1.9, SIZE)
            text(board, TP_SHORT.get(net, net), x, y - 1.9, SIZE)


def switches(board, P):
    notes = {'SW3': ('BUS3 set 1110', '1 TERM 2 B+ 3 A-'), 'SW4': ('1 ON: MAINT', 'no UP reset')}
    for sw, (a, b) in notes.items():
        x, y, r = P.pos[sw]
        text(board, a, x, y - 4.0, SIZE)
        text(board, b, x, y - 5.4, SIZE)


def up_outline(board, design):
    """UP corners on the board side away from the notch on the silkscreen (a full outline would cross
    the parts below the UP); the whole outline and its note on the fab layer."""
    o = design.spec['stack']['up_board']['outline_on_board']
    x0, y0, x1, y1 = o['x'], o['y'], o['x'] + o['w'], o['y'] + o['h']
    for a, b in (((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0))):
        line(board, a, b, layer=pcbnew.F_Fab, width=0.1)
    leg = 4.0
    for cx, cy, dy in ((x1, y0, 1), (x1, y1, -1)):
        line(board, (cx - leg, cy), (cx, cy))
        line(board, (cx, cy), (cx, cy + dy * leg))
    text(board, '-KF1 UP Squared 7100 upside down above this outline on 4 x M2.5 x 11 mm standoffs; '
         'parts below max 2.6 mm', (x0 + x1) / 2, y0 + 1.5, 1.0, layer=pcbnew.F_Fab)


# top branding in the free strip between the 12 V LED row and the fan control (x 153.5-229.5,
# y 92.0-99.5 after placement): the IO Builder header logo traced from the manual's PNG, then the
# text block with the S/N field. 50 mm keeps the thinnest silk bridge of the mark at 0.15 mm and
# its smallest dot at about 0.19 mm.
LOGO = 'iobuilder-header.png'
BRAND_X, BRAND_Y = 150.0, 112.0
BRAND_BOX = (BRAND_X - 0.4, BRAND_Y - 0.3, BRAND_X + 74.6, BRAND_Y + 8.0)
LOGO_X, LOGO_Y, LOGO_W = BRAND_X, BRAND_Y, 50.0
TEXT_X = BRAND_X + 52.2


def branding(board):
    from . import bitmap_silk
    from .schematic import DOC, DATE, REV
    mask = bitmap_silk.silk_mask(os.path.join(ART, LOGO))
    bitmap_silk.place(board, mask, LOGO_X, LOGO_Y, LOGO_W)
    rows = ['Digitize R MVP -KF2', 'control board', '%s Rev %s' % (DOC, REV.split()[0]),
            '%s  24 V PELV' % DATE, 'S/N']
    for k, row in enumerate(rows):
        _role(text(board, row, TEXT_X, BRAND_Y + 6.86 - 1.45 * k, SIZE, just='left'), 'fixed')
    bx0, by0, bx1, by1 = TEXT_X + 4.0, BRAND_Y + 0.41, TEXT_X + 22.0, BRAND_Y + 1.81
    for p, q in (((bx0, by0), (bx1, by0)), ((bx1, by0), (bx1, by1)), ((bx1, by1), (bx0, by1)),
                 ((bx0, by1), (bx0, by0))):
        line(board, p, q)


def logo(board):
    branding(board)
    # bottom: designation only, in the free field right of J1
    text(board, 'IOB-DR-MVP-KF2  rev 0.3  IO Builder', 160.0, 112.0, 1.5, layer=pcbnew.B_SilkS)


FAB_NOTES = [
    'FAB: JLCPCB, 6 layers, 270 x 152 x 1.6 mm, FR-4 TG155 (UL 94 V-0), outer 2 oz, inner 1 oz, ENIG, green mask.',
    'Stack-up L1 signals, L2 GND, L3 signals, L4 +24V/+12V/3V3 split, L5 GND, L6 signals. Min track/space 0.2/0.2 mm.',
    'Routed outline: stepped notch on the left edge, M.2 window, slots around U43; inner radius 1 mm. No via-in-pad.',
    'Conformal coating after test: keep out connectors, fuses, SW3, SW4, J5, U43, J1, TPs and the mounting holes.',
    'Assembly: SMT on top only (JLC); THT connectors, fuse holders and J1 by JLC THT or by hand.',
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
