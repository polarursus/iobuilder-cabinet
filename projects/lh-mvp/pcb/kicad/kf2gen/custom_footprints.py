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


def build_library(pretty_dir):
    os.makedirs(pretty_dir, exist_ok=True)
    for fn in (sop4_gs,):
        name, tree = fn()
        with open(os.path.join(pretty_dir, name + '.kicad_mod'), 'w', encoding='utf-8') as f:
            f.write(dump(tree) + '\n')
