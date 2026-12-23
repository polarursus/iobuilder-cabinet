"""Project footprints that the KiCad 9 libraries do not have."""

import os

from .sexpr import Q, dump


def _font(size=1.0, thick=0.15):
    return ['effects', ['font', ['size', size, size], ['thickness', thick]]]


def _line(x1, y1, x2, y2, layer, width):
    return ['fp_line', ['start', x1, y1], ['end', x2, y2], ['stroke', ['width', width], ['type', 'solid']],
            ['layer', Q(layer)]]


def _rect(x1, y1, x2, y2, layer, width):
    return ['fp_rect', ['start', x1, y1], ['end', x2, y2], ['stroke', ['width', width], ['type', 'solid']],
            ['fill', 'no'], ['layer', Q(layer)]]


def sop4_gs():
    """Panasonic PhotoMOS GU SOP4 (AQY212GS), recommended mounting pad of the datasheet:
    pads 1.2 x 0.8 mm, 6.0 mm centre to centre across, 2.54 mm pitch. Body 4.4 x 4.3 mm, lead span 6.8 mm."""
    name = 'Panasonic_SOP-4_GS'
    items = [
        'footprint', Q(name), ['version', 20241229], ['generator', Q('kf2gen')], ['generator_version', Q('9.0')],
        ['layer', Q('F.Cu')],
        ['descr', Q('Panasonic PhotoMOS GU SOP4 (AQY21xGS), recommended mounting pad per the Panasonic datasheet')],
        ['tags', Q('Panasonic PhotoMOS SOP4 AQY212GS')],
        ['property', Q('Reference'), Q('REF**'), ['at', 0, -3.4, 0], ['layer', Q('F.SilkS')], _font()],
        ['property', Q('Value'), Q(name), ['at', 0, 3.4, 0], ['layer', Q('F.Fab')], _font()],
        ['property', Q('Datasheet'), Q(''), ['at', 0, 0, 0], ['layer', Q('F.Fab')], ['hide', 'yes'], _font()],
        ['property', Q('Description'), Q(''), ['at', 0, 0, 0], ['layer', Q('F.Fab')], ['hide', 'yes'], _font()],
        ['attr', 'smd'],
    ]
    bx, by = 2.2, 2.15
    items += [_line(-bx + 0.8, -by, bx, -by, 'F.Fab', 0.1), _line(bx, -by, bx, by, 'F.Fab', 0.1),
              _line(bx, by, -bx, by, 'F.Fab', 0.1), _line(-bx, by, -bx, -by + 0.8, 'F.Fab', 0.1),
              _line(-bx, -by + 0.8, -bx + 0.8, -by, 'F.Fab', 0.1)]
    sy = by + 0.11
    items += [_line(-bx, -sy, bx, -sy, 'F.SilkS', 0.12), _line(-bx, sy, bx, sy, 'F.SilkS', 0.12),
              _line(-bx, -sy, -3.6, -sy, 'F.SilkS', 0.12)]
    items.append(_rect(-3.85, -2.45, 3.85, 2.45, 'F.CrtYd', 0.05))
    for num, x, y in (('1', -3.0, -1.27), ('2', -3.0, 1.27), ('3', 3.0, 1.27), ('4', 3.0, -1.27)):
        items.append(['pad', Q(num), 'smd', 'roundrect', ['at', x, y], ['size', 1.2, 0.8],
                      ['layers', Q('F.Cu'), Q('F.Mask'), Q('F.Paste')], ['roundrect_rratio', 0.25]])
    items.append(['model', Q('${KICAD9_3DMODEL_DIR}/Package_SO.3dshapes/SOP-4_3.8x4.1mm_P2.54mm.step'),
                  ['offset', ['xyz', 0, 0, 0]], ['scale', ['xyz', 1, 1, 1]], ['rotate', ['xyz', 0, 0, 0]]])
    return name, items


def _head(name, descr, tags, ref_y, attr):
    return ['footprint', Q(name), ['version', 20241229], ['generator', Q('kf2gen')], ['generator_version', Q('9.0')],
            ['layer', Q('F.Cu')], ['descr', Q(descr)], ['tags', Q(tags)],
            ['property', Q('Reference'), Q('REF**'), ['at', 0, -ref_y, 0], ['layer', Q('F.SilkS')], _font()],
            ['property', Q('Value'), Q(name), ['at', 0, ref_y, 0], ['layer', Q('F.Fab')], _font()],
            ['property', Q('Datasheet'), Q(''), ['at', 0, 0, 0], ['layer', Q('F.Fab')], ['hide', 'yes'], _font()],
            ['property', Q('Description'), Q(''), ['at', 0, 0, 0], ['layer', Q('F.Fab')], ['hide', 'yes'], _font()],
            ['attr', attr]]


def acm12v():
    """TDK ACM12V common mode choke, 12.0 x 11.0 x 6.0 mm, recommended land pattern of the TDK datasheet:
    pads 3.3 x 2.5 mm, 7.4 mm gap between the pad columns (14.0 overall), rows 5.4 mm apart (7.9 overall).
    Pins 1 and 2 on the left, 4 and 3 on the right; windings 1-4 and 2-3."""
    name = 'L_CommonModeChoke_TDK_ACM12V'
    items = _head(name, 'TDK ACM12V common mode choke 12x11 mm, land pattern per the TDK datasheet',
                  'TDK ACM12V common mode choke', 7.2, 'smd')
    bx, by = 6.0, 5.5
    items.append(_rect(-bx, -by, bx, by, 'F.Fab', 0.1))
    items += [_line(-3.2, -by - 0.1, 3.2, -by - 0.1, 'F.SilkS', 0.12), _line(-3.2, by + 0.1, 3.2, by + 0.1, 'F.SilkS', 0.12),
              _line(-7.4, -4.2, -7.4, -1.2, 'F.SilkS', 0.12)]
    items.append(_rect(-7.3, -6.0, 7.3, 6.0, 'F.CrtYd', 0.05))
    for num, x, y in (('1', -5.35, -2.7), ('2', -5.35, 2.7), ('3', 5.35, 2.7), ('4', 5.35, -2.7)):
        items.append(['pad', Q(num), 'smd', 'roundrect', ['at', x, y], ['size', 3.3, 2.5],
                      ['layers', Q('F.Cu'), Q('F.Mask'), Q('F.Paste')], ['roundrect_rratio', 0.1]])
    return name, items


def act45b():
    """TDK ACT45B common mode choke for CAN, 4.5 x 3.2 x 2.8 mm (EIA 1812), layout recommendation of the TDK
    datasheet (April 2025): pad columns 3.2 mm apart inside and 5.9 mm outside, rows 1.6 mm inside and 3.4 mm
    outside, so pads 1.35 x 0.9 mm. Pins 1 and 2 on the left, 4 and 3 on the right; windings 1-4 and 2-3."""
    name = 'L_CommonModeChoke_TDK_ACT45B'
    items = _head(name, 'TDK ACT45B common mode choke 4.5x3.2 mm, land pattern per the TDK datasheet',
                  'TDK ACT45B common mode choke CAN', 3.0, 'smd')
    bx, by = 2.25, 1.6
    items.append(_rect(-bx, -by, bx, by, 'F.Fab', 0.1))
    items += [_line(-1.4, -by - 0.1, 1.4, -by - 0.1, 'F.SilkS', 0.12), _line(-1.4, by + 0.1, 1.4, by + 0.1, 'F.SilkS', 0.12),
              _line(-3.2, -1.7, -3.2, -0.8, 'F.SilkS', 0.12)]
    items.append(_rect(-3.2, -2.05, 3.2, 2.05, 'F.CrtYd', 0.05))
    for num, x, y in (('1', -2.275, -1.25), ('2', -2.275, 1.25), ('3', 2.275, 1.25), ('4', 2.275, -1.25)):
        items.append(['pad', Q(num), 'smd', 'roundrect', ['at', x, y], ['size', 1.35, 0.9],
                      ['layers', Q('F.Cu'), Q('F.Mask'), Q('F.Paste')], ['roundrect_rratio', 0.2]])
    return name, items


def fuse_646():
    """Littelfuse 646 fuse block for 5x20 mm fuses (64600001003), recommended hole pattern of the
    datasheet: two 1.5 mm holes 22.6 mm apart; body 26.6 x 9 mm, 14.5 mm high; the optional 3 mm
    screw hole in the middle is left out. Pad 1 at the origin."""
    name = 'Fuseholder_Cylinder-5x20mm_Littelfuse_646_Horizontal'
    items = _head(name, 'Littelfuse 646 fuse block for 5x20 mm fuses, hole pattern per the datasheet',
                  'fuse holder 5x20 Littelfuse 646', 6.0, 'through_hole')
    x0, x1, h = -2.0, 24.6, 4.5
    items.append(_rect(x0, -h, x1, h, 'F.Fab', 0.1))
    items.append(_rect(x0 - 0.12, -h - 0.12, x1 + 0.12, h + 0.12, 'F.SilkS', 0.12))
    items.append(_rect(x0 - 0.5, -h - 0.5, x1 + 0.5, h + 0.5, 'F.CrtYd', 0.05))
    for num, x in (('1', 0.0), ('2', 22.6)):
        items.append(['pad', Q(num), 'thru_hole', 'circle', ['at', x, 0], ['size', 2.8, 2.8], ['drill', 1.5],
                      ['layers', Q('*.Cu'), Q('*.Mask')]])
    return name, items


# Degson pluggable headers with screw flange, made from the KiCad Phoenix footprints of the same
# pitch (identical pin positions and pads); only the drill follows the Degson PCB layout (square pins
# 1.0 mm on 5.08, 0.8 mm on 3.81), and on 5.08 the body sits 0.5 mm further out (pins 10.5 mm behind
# the mating face instead of 10.0), so the header front stands 0.5 mm beyond the board edge
KICAD_FP = '/usr/share/kicad/footprints'
DEGSON = {
    5.08: ('Degson_2EDGRM-5.08_1x%02d_P5.08mm_Horizontal',
           'Connector_Phoenix_MSTB.pretty/PhoenixContact_MSTB_2,5_%d-GF-5,08_1x%02d_P5.08mm_Horizontal_ThreadedFlange',
           '1.4', '1.7', 0.5, 0.4, (2, 4)),
    3.81: ('Degson_15EDGRM-3.81_1x%02d_P3.81mm_Horizontal',
           'Connector_Phoenix_MC.pretty/PhoenixContact_MC_1,5_%d-GF-3.81_1x%02d_P3.81mm_Horizontal_ThreadedFlange',
           '1.2', '1.4', 0.0, 0.0, (2, 3, 4, 5, 6)),
}


def _degson(pitch, n):
    import re
    name_t, src_t, d_old, d_new, front, back, _ = DEGSON[pitch]
    name = name_t % n
    text = open(os.path.join(KICAD_FP, src_t % (n, n) + '.kicad_mod'), encoding='utf-8').read()
    old_name = re.search(r'\(footprint "([^"]+)"', text).group(1)
    head, sep, model = text.partition('\n\t(model ')
    text = head.replace(old_name, name) + sep + model
    if front:
        # the Phoenix body stands in for the Degson one; its mating face moves out with the pins' depth
        text = re.sub(r'(\(model [^\n]*\n\t\t\(offset\n\t\t\t)\(xyz 0 0 0\)', r'\1(xyz 0 %s 0)' % -front, text)
    text = re.sub(r'\(descr "[^"]*"\)', '(descr "Degson %s, %d poles, pitch %.2f mm, right angle, screw flange; '
                  'pads of the Phoenix footprint, drill per the Degson PCB layout")'
                  % ('2EDGRM' if pitch == 5.08 else '15EDGRM', n, pitch), text)
    text = text.replace('(drill %s)' % d_old, '(drill %s)' % d_new)
    if front or back:
        def shift(m, rear):
            y = float(m.group(3))
            y = y + front if y > 5.0 else (y + rear if y < -1.0 else y)
            return '(%s %s %s)' % (m.group(1), m.group(2), ('%.4f' % y).rstrip('0').rstrip('.'))
        out = []
        for block in re.split(r'(?=\n\t\(fp_)', text):
            if re.match(r'\n\t\(fp_(line|rect|poly)', block) and re.search(r'"F\.(Fab|SilkS|CrtYd)"', block):
                # the rear silk line stays behind the pads (their mask openings reach y = -1.85)
                rear = 0.0 if '"F.SilkS"' in block else back
                block = re.sub(r'\((start|end|xy) ([-\d.]+) ([-\d.]+)\)', lambda m: shift(m, rear), block)
            out.append(block)
        text = ''.join(out)
    return name, text


def build_library(pretty_dir):
    os.makedirs(pretty_dir, exist_ok=True)
    for fn in (sop4_gs, acm12v, act45b, fuse_646):
        name, tree = fn()
        with open(os.path.join(pretty_dir, name + '.kicad_mod'), 'w', encoding='utf-8') as f:
            f.write(dump(tree) + '\n')
    for pitch, spec in DEGSON.items():
        for n in spec[6]:
            name, text = _degson(pitch, n)
            with open(os.path.join(pretty_dir, name + '.kicad_mod'), 'w', encoding='utf-8') as f:
                f.write(text)
