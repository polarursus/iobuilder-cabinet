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


def tsdso24():
    """Infineon PG-TSDSO-24 with exposed pad (BTT6200-4ESA).

    Body 3.9 x 8.65 mm, pitch 0.65 mm, lands as the library PG-TSDSO-14-22 (x = +-2.85 mm,
    1.31 x 0.45 mm). Exposed pad land 2.65 x 6.5 mm. VERIFY against the Infineon package drawing.
    """
    name = 'Infineon_PG-TSDSO-24_EP'
    items = [
        'footprint', Q(name), ['version', 20241229], ['generator', Q('kf2gen')], ['generator_version', Q('9.0')],
        ['layer', Q('F.Cu')],
        ['descr', Q('Infineon PG-TSDSO-24 exposed pad (BTT6200-4ESA); land pattern derived from PG-TSDSO-14-22, '
                    'VERIFY against the package drawing')],
        ['tags', Q('Infineon TSDSO-24 PROFET')],
        ['property', Q('Reference'), Q('REF**'), ['at', 0, -5.6, 0], ['layer', Q('F.SilkS')], _font()],
        ['property', Q('Value'), Q(name), ['at', 0, 5.6, 0], ['layer', Q('F.Fab')], _font()],
        ['property', Q('Datasheet'), Q(''), ['at', 0, 0, 0], ['layer', Q('F.Fab')], ['hide', 'yes'], _font()],
        ['property', Q('Description'), Q(''), ['at', 0, 0, 0], ['layer', Q('F.Fab')], ['hide', 'yes'], _font()],
        ['attr', 'smd'],
    ]
    bx, by = 1.95, 4.325
    items += [_line(-bx + 1.0, -by, bx, -by, 'F.Fab', 0.1), _line(bx, -by, bx, by, 'F.Fab', 0.1),
              _line(bx, by, -bx, by, 'F.Fab', 0.1), _line(-bx, by, -bx, -by + 1.0, 'F.Fab', 0.1),
              _line(-bx, -by + 1.0, -bx + 1.0, -by, 'F.Fab', 0.1)]
    sy = by + 0.11
    items += [_line(-bx, -sy, bx, -sy, 'F.SilkS', 0.12), _line(-bx, sy, bx, sy, 'F.SilkS', 0.12),
              _line(-bx, -sy, -3.5, -sy, 'F.SilkS', 0.12)]
    items.append(_rect(-3.75, -4.6, 3.75, 4.6, 'F.CrtYd', 0.05))
    pitch = 0.65
    for i in range(12):
        y = -5.5 * pitch + i * pitch
        items.append(['pad', Q(str(i + 1)), 'smd', 'roundrect', ['at', -2.85, round(y, 4)], ['size', 1.31, 0.45],
                      ['layers', Q('F.Cu'), Q('F.Mask'), Q('F.Paste')], ['roundrect_rratio', 0.25]])
    for i in range(12):
        y = 5.5 * pitch - i * pitch
        items.append(['pad', Q(str(13 + i)), 'smd', 'roundrect', ['at', 2.85, round(y, 4)], ['size', 1.31, 0.45],
                      ['layers', Q('F.Cu'), Q('F.Mask'), Q('F.Paste')], ['roundrect_rratio', 0.25]])
    items.append(['pad', Q('25'), 'smd', 'rect', ['at', 0, 0], ['size', 2.65, 6.5],
                  ['layers', Q('F.Cu'), Q('F.Mask')], ['zone_connect', 2]])
    for y in (-2.15, 0, 2.15):
        items.append(['pad', Q(''), 'smd', 'rect', ['at', 0, y], ['size', 2.25, 1.75], ['layers', Q('F.Paste')]])
    items.append(['model', Q('${KICAD9_3DMODEL_DIR}/Package_SO.3dshapes/SSOP-24_3.9x8.7mm_P0.635mm.step'),
                  ['offset', ['xyz', 0, 0, 0]], ['scale', ['xyz', 1, 1, 1]], ['rotate', ['xyz', 0, 0, 0]]])
    return name, items


def build_library(pretty_dir):
    os.makedirs(pretty_dir, exist_ok=True)
    for fn in (tsdso24,):
        name, tree = fn()
        with open(os.path.join(pretty_dir, name + '.kicad_mod'), 'w', encoding='utf-8') as f:
            f.write(dump(tree) + '\n')
