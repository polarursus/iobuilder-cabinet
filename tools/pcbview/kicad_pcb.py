"""Reads what the board view needs from a .kicad_pcb file: the layer table, the board outline
(Edge.Cuts) and every footprint with its reference, value, side, position and the extent of its
pads, all in page millimetres (x right, y down), the frame of the SVG layer exports."""

import math
import re

TOKEN = re.compile(r'\(|\)|"(?:[^"\\]|\\.)*"|[^\s()"]+')


def parse(text):
    """S-expression tree: lists of strings (quoted strings unquoted)."""
    stack = [[]]
    for tok in TOKEN.findall(text):
        if tok == '(':
            stack.append([])
        elif tok == ')':
            node = stack.pop()
            stack[-1].append(node)
        elif tok.startswith('"'):
            stack[-1].append(tok[1:-1].replace('\\"', '"'))
        else:
            stack[-1].append(tok)
    return stack[0][0] if stack[0] else []


def children(node, name):
    return [c for c in node if isinstance(c, list) and c and c[0] == name]


def child(node, name):
    found = children(node, name)
    return found[0] if found else None


def num(v, default=0.0):
    try:
        return float(v)
    except (TypeError, ValueError):
        return default


def layer_table(tree):
    """[(name, type, user_name)] in file order."""
    out = []
    layers = child(tree, 'layers')
    for entry in (layers or [])[1:]:
        if isinstance(entry, list) and len(entry) >= 3:
            out.append((entry[1], entry[2], entry[3] if len(entry) > 3 and isinstance(entry[3], str) else ''))
    return out


def outline(tree):
    """Bounding box (x0, y0, x1, y1) of the board edge graphics, or None."""
    pts = []
    for node in tree[1:]:
        if not isinstance(node, list) or not node or not node[0].startswith('gr_'):
            continue
        layer = child(node, 'layer')
        if not layer or layer[1] != 'Edge.Cuts':
            continue
        for key in ('start', 'end', 'mid', 'center'):
            p = child(node, key)
            if p:
                pts.append((num(p[1]), num(p[2])))
        if node[0] == 'gr_circle':
            c = child(node, 'center')
            e = child(node, 'end')
            if c and e:
                r = math.hypot(num(e[1]) - num(c[1]), num(e[2]) - num(c[2]))
                pts += [(num(c[1]) - r, num(c[2]) - r), (num(c[1]) + r, num(c[2]) + r)]
        poly = child(node, 'pts')
        for xy in children(poly or [], 'xy'):
            pts.append((num(xy[1]), num(xy[2])))
    if not pts:
        return None
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    return (min(xs), min(ys), max(xs), max(ys))


def footprints(tree):
    """Footprints with reference, value, footprint name, side, position, rotation and pad box."""
    out = []
    for fp in children(tree, 'footprint'):
        at = child(fp, 'at') or ['at', 0, 0, 0]
        x, y, rot = num(at[1]), num(at[2]), num(at[3]) if len(at) > 3 else 0.0
        layer = child(fp, 'layer')
        props = {p[1]: p[2] for p in children(fp, 'property') if len(p) > 2}
        attr = child(fp, 'attr') or []
        # Pad extents in the footprint frame (a square of the larger pad side, so the pad's own
        # rotation does not matter), turned by the footprint angle (counter-clockwise on screen).
        a = math.radians(rot)
        corners = []
        for pad in children(fp, 'pad'):
            pat = child(pad, 'at')
            size = child(pad, 'size')
            if not pat or not size:
                continue
            px, py = num(pat[1]), num(pat[2])
            half = max(num(size[1]), num(size[2])) / 2
            for dx, dy in ((-half, -half), (half, -half), (half, half), (-half, half)):
                lx, ly = px + dx, py + dy
                corners.append((x + lx * math.cos(a) + ly * math.sin(a), y - lx * math.sin(a) + ly * math.cos(a)))
        box = None
        if corners:
            xs = [c[0] for c in corners]
            ys = [c[1] for c in corners]
            box = [round(min(xs), 3), round(min(ys), 3), round(max(xs), 3), round(max(ys), 3)]
        out.append({
            'ref': props.get('Reference', ''),
            'value': props.get('Value', ''),
            'footprint': fp[1] if len(fp) > 1 and isinstance(fp[1], str) else '',
            'side': 'B' if layer and layer[1].startswith('B.') else 'F',
            'x': round(x, 3), 'y': round(y, 3), 'rot': round(rot, 2),
            'box': box,
            'dnp': 'dnp' in attr,
            'bom': 'exclude_from_bom' not in attr
        })
    return out
