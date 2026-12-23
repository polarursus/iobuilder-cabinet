"""Footprints only the sensor board uses."""

from kf2gen.custom_footprints import _head, _line, _rect
from kf2gen.sexpr import Q


def sungmun_sdr():
    """Sungmun rotary DIP switch 10 x 10 mm, through hole with 3 + 3 pins (SDR-16, TDR-16 and the other covers), hole
    pattern of the maker's catalogue: six 1.0 mm holes, columns 7.62 mm and rows 2.54 mm apart, pins 0.54 x 0.2 mm;
    top view with the chamfered corner at the top left: 1, C, 4 down the left side, 8, C, 2 down the right side."""
    name = 'SW_Rotary_Sungmun_SDR_10x10mm_THT'
    items = _head(name, 'Sungmun rotary DIP switch 10x10 mm, 3+3 pins, hole pattern per the Sungmun catalogue',
                  'rotary coded switch hexadecimal BCD Sungmun SDR TDR', 6.4, 'through_hole')
    b, s, c = 5.0, 5.12, 1.2
    for layer, w, e in (('F.Fab', 0.1, b), ('F.SilkS', 0.12, s)):
        items += [_line(-e + c, -e, e, -e, layer, w), _line(e, -e, e, e, layer, w), _line(e, e, -e, e, layer, w),
                  _line(-e, e, -e, -e + c, layer, w), _line(-e, -e + c, -e + c, -e, layer, w)]
    items.append(_rect(-b - 0.25, -b - 0.25, b + 0.25, b + 0.25, 'F.CrtYd', 0.05))
    for num, x, y in (('1', -3.81, -2.54), ('C', -3.81, 0), ('4', -3.81, 2.54),
                      ('8', 3.81, -2.54), ('C', 3.81, 0), ('2', 3.81, 2.54)):
        items.append(['pad', Q(num), 'thru_hole', 'circle', ['at', x, y], ['size', 1.7, 1.7], ['drill', 1.0],
                      ['layers', Q('*.Cu'), Q('*.Mask')]])
    return name, items
