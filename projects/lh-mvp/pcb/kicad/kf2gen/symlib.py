"""Symbol libraries: load KiCad symbols, flatten derived ones, read pin geometry."""

import copy
import functools
import os

from .sexpr import Q, parse, find, find_all

STD_SYMBOL_DIR = '/usr/share/kicad/symbols'
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOCAL_LIBS = {'kf2': os.path.join(HERE, 'lib', 'kf2.kicad_sym')}


@functools.lru_cache(None)
def _load_lib(nick):
    path = LOCAL_LIBS.get(nick) or os.path.join(STD_SYMBOL_DIR, nick + '.kicad_sym')
    tree = parse(open(path, encoding='utf-8').read())
    return {s[1]: s for s in find_all(tree, 'symbol')}


def _rename_units(node, old, new):
    for x in node:
        if isinstance(x, list) and x and x[0] == 'symbol' and isinstance(x[1], str):
            if x[1].startswith(old + '_'):
                x[1] = Q(new + x[1][len(old):])


def flat_symbol(lib_id):
    """Return a flattened copy of a library symbol named lib_id ("Lib:Name")."""
    nick, name = lib_id.split(':', 1)
    lib = _load_lib(nick)
    sym = copy.deepcopy(lib[name])
    ext = find(sym, 'extends')
    if ext is None:
        return sym
    parent = flat_symbol(nick + ':' + ext[1])
    parent_name = parent[1].split(':')[-1]
    child_props = {p[1]: p for p in find_all(sym, 'property')}
    out = [x for x in parent if not (isinstance(x, list) and x and x[0] == 'property')]
    out[1] = Q(name)
    _rename_units(out, parent_name, name)
    parent_props = [p for p in find_all(parent, 'property')]
    props = []
    for p in parent_props:
        props.append(child_props.pop(p[1], p))
    props.extend(child_props.values())
    # properties go right after the head atoms (and flags like pin_names / exclude_from_sim)
    head_len = 2
    while head_len < len(out) and isinstance(out[head_len], list) and out[head_len][0] in (
            'power', 'pin_numbers', 'pin_names', 'exclude_from_sim', 'in_bom', 'on_board'):
        head_len += 1
    return out[:head_len] + props + out[head_len:]


class Pin:
    __slots__ = ('number', 'name', 'etype', 'x', 'y', 'angle', 'length', 'unit', 'hidden')

    def __init__(self, **kw):
        for k, v in kw.items():
            setattr(self, k, v)


def _unit_of(subname):
    # "Name_U_S": U = unit number (0 = common to all units)
    parts = subname.rsplit('_', 2)
    return int(parts[-2])


def pins(sym):
    out = []
    for sub in find_all(sym, 'symbol'):
        unit = _unit_of(sub[1])
        for p in find_all(sub, 'pin'):
            at = find(p, 'at')
            out.append(Pin(number=str(find(p, 'number')[1]), name=str(find(p, 'name')[1]), etype=p[1],
                           x=float(at[1]), y=float(at[2]), angle=int(float(at[3])),
                           length=float(find(p, 'length')[1]), unit=unit,
                           hidden='hide' in p or (find(p, 'hide') is not None and find(p, 'hide')[1] == 'yes')))
    return out


def body_bbox(sym):
    """Bounding box of the drawn body and the pins, in library coordinates (y up)."""
    xs, ys = [], []

    def add(x, y):
        xs.append(float(x))
        ys.append(float(y))

    for sub in find_all(sym, 'symbol'):
        for g in sub:
            if not isinstance(g, list):
                continue
            if g[0] == 'rectangle':
                add(*find(g, 'start')[1:3])
                add(*find(g, 'end')[1:3])
            elif g[0] == 'polyline':
                for xy in find_all(find(g, 'pts'), 'xy'):
                    add(xy[1], xy[2])
            elif g[0] == 'circle':
                c = find(g, 'center')
                r = float(find(g, 'radius')[1])
                add(float(c[1]) - r, float(c[2]) - r)
                add(float(c[1]) + r, float(c[2]) + r)
            elif g[0] == 'arc':
                for k in ('start', 'mid', 'end'):
                    v = find(g, k)
                    add(v[1], v[2])
    for p in pins(sym):
        add(p.x, p.y)
    if not xs:
        return (-1.27, -1.27, 1.27, 1.27)
    return (min(xs), min(ys), max(xs), max(ys))


def is_power_symbol(sym):
    return find(sym, 'power') is not None


@functools.lru_cache(None)
def pin_table(lib_id):
    return pins(flat_symbol(lib_id))
