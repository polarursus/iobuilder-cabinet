"""Writes the hierarchical schematic: a root sheet with one sub-sheet per function block.

Every pin gets a 2.54 mm wire stub ending in a power symbol (rail nets), a local label (nets
used on one sheet) or a global label (nets that cross sheets). Unused pins get a no-connect flag.
"""

import math
import os
import uuid

from . import symlib
from .sexpr import Q, dump

G = 2.54
PROJECT = 'kf2'
NS = uuid.UUID('6f1d2b8e-9a43-4c71-8d55-0a6b1c2e3f40')
POWER_SYM = {'GND': 'power:GND', '+24V': 'power:+24V', '+12V': 'power:+12V', 'AGND': 'kf2:AGND',
             '3V3_SYS': 'kf2:3V3_SYS', '5V_SYS': 'kf2:5V_SYS', '3V3_UP': 'kf2:3V3_UP', 'VLOG': 'kf2:VLOG',
             '3V3_PRB': 'kf2:3V3_PRB'}
GROUNDS = ('GND', 'AGND')
TITLE = 'IO Builder Digitize R MVP control board -KF2'
DOC = 'IOB-DR-MVP-KF2'
REV = '0.2 draft'
DATE = '2026-11-23'
PAPER = {'A3': (420.0, 297.0), 'A2': (594.0, 420.0)}


def uid(*parts):
    return str(uuid.uuid5(NS, '/'.join(str(p) for p in parts)))


def snap(v):
    return round(v / G) * G


def _font(size=1.27, justify=None, hide=False, bold=False):
    f = ['font', ['size', size, size]]
    if bold:
        f.append(['bold', 'yes'])
    e = ['effects', f]
    if justify:
        e.append(['justify'] + justify.split())
    if hide:
        e.append(['hide', 'yes'])
    return e


def _rot(dx, dy, ang):
    """Screen offset of a lib vector (dx, dy) (lib y up) for symbol rotation ang (CCW on screen)."""
    x, y = dx, -dy
    a = math.radians(ang)
    c, s = round(math.cos(a)), round(math.sin(a))
    return (x * c + y * s, -x * s + y * c)


def _dir(angle_deg):
    """Screen unit vector of a lib direction angle (0 right, 90 up)."""
    return _rot(round(math.cos(math.radians(angle_deg))), round(math.sin(math.radians(angle_deg))), 0)


def title_block(sheet_title, comment2=''):
    return ['title_block', ['title', Q(TITLE)], ['date', Q(DATE)], ['rev', Q(REV)], ['company', Q('IO Builder')],
            ['comment', 1, Q(DOC + ' - ' + sheet_title)], ['comment', 2, Q(comment2)],
            ['comment', 3, Q('DRAFT for review: not released for production')]]


def text_width(s, size=1.27):
    return len(s) * size * 0.85


class SheetWriter:
    def __init__(self, design, sheet, root_uuid, sheet_uuid, global_nets, counters):
        self.d = design
        self.sheet = sheet
        self.root_uuid = root_uuid
        self.sheet_uuid = sheet_uuid
        self.global_nets = global_nets
        self.counters = counters
        self.items = []
        self.lib_ids = set()
        self.path = '/%s/%s' % (root_uuid, sheet_uuid)

    # primitives ---------------------------------------------------------------
    def wire(self, x1, y1, x2, y2):
        self.items.append(['wire', ['pts', ['xy', x1, y1], ['xy', x2, y2]], ['stroke', ['width', 0], ['type', 'default']],
                           ['uuid', Q(uid(self.sheet.key, 'w', x1, y1, x2, y2))]])

    def label(self, net, x, y, out):
        ang = {(-1, 0): 180, (1, 0): 0, (0, -1): 90, (0, 1): 270}[out]
        just = 'left bottom' if ang in (0, 90) else 'right bottom'
        key = uid(self.sheet.key, 'l', net, x, y)
        if net in self.global_nets:
            gj = 'left' if ang in (0, 90) else 'right'
            self.items.append(['global_label', Q(net), ['shape', 'passive'], ['at', x, y, ang], ['fields_autoplaced', 'yes'],
                               _font(justify=gj), ['uuid', Q(key)],
                               ['property', Q('Intersheetrefs'), Q('${INTERSHEET_REFS}'), ['at', x, y, 0],
                                _font(justify=gj, hide=True)]])
        else:
            self.items.append(['label', Q(net), ['at', x, y, ang], _font(justify=just), ['uuid', Q(key)]])

    def text(self, s, x, y, size=1.27, bold=False):
        self.items.append(['text', Q(s), ['exclude_from_sim', 'no'], ['at', x, y, 0], _font(size, 'left bottom', bold=bold),
                           ['uuid', Q(uid(self.sheet.key, 't', s, x, y))]])

    def symbol(self, lib_id, ref, value, x, y, ang, pins, props=(), in_bom=True, on_board=True, dnp=False,
               ref_at=None, val_at=None, hide_ref=False, hide_val=False):
        self.lib_ids.add(lib_id)
        ref_at = ref_at or (x, y - 5, 0, 'left bottom')
        val_at = val_at or (x, y + 5, 0, 'left top')
        node = ['symbol', ['lib_id', Q(lib_id)], ['at', x, y, ang], ['unit', 1], ['exclude_from_sim', 'no'],
                ['in_bom', 'yes' if in_bom else 'no'], ['on_board', 'yes' if on_board else 'no'],
                ['dnp', 'yes' if dnp else 'no'], ['uuid', Q(uid(self.sheet.key, 'sym', ref))],
                ['property', Q('Reference'), Q(ref), ['at', ref_at[0], ref_at[1], ref_at[2]],
                 _font(justify=ref_at[3], hide=hide_ref)],
                ['property', Q('Value'), Q(value), ['at', val_at[0], val_at[1], val_at[2]],
                 _font(justify=val_at[3], hide=hide_val)]]
        for k, v in props:
            node.append(['property', Q(k), Q(v), ['at', x, y, 0], _font(hide=True)])
        for num in pins:
            node.append(['pin', Q(num), ['uuid', Q(uid(self.sheet.key, 'pin', ref, num))]])
        node.append(['instances', ['project', Q(PROJECT), ['path', Q(self.path), ['reference', Q(ref)], ['unit', 1]]]])
        self.items.append(node)

    def power(self, net, x, y, out):
        lib_id = POWER_SYM[net]
        if net in GROUNDS:
            ang = {(0, 1): 0, (0, -1): 180, (1, 0): 90, (-1, 0): 270}[out]
        else:
            ang = {(0, -1): 0, (0, 1): 180, (-1, 0): 90, (1, 0): 270}[out]
        self.counters['pwr'] += 1
        ref = '#PWR%04d' % self.counters['pwr']
        if out[1] != 0:
            vx, vy = _rot(0, -3.81 if net in GROUNDS else 3.81, ang)
            val_at = (x + vx, y + vy, 0, None)
        else:
            d = 3.0 + text_width(net) / 2 if net in GROUNDS else 3.2 + text_width(net) / 2
            val_at = (x + out[0] * d, y, ang, None)
        self.symbol(lib_id, ref, net, x, y, ang, ['1'], in_bom=False, on_board=False,
                    ref_at=(x, y, 0, 'left bottom'), val_at=val_at, hide_ref=True)

    # parts -------------------------------------------------------------------
    def part_geometry(self, part):
        sym = symlib.flat_symbol(part.lib_id)
        pins = symlib.pins(sym)
        bb = symlib.body_bbox(sym)
        return sym, pins, bb

    def choose_rotation(self, part, pins):
        """Two-pin parts are drawn horizontally with a rail or ground pin on the right."""
        if len(pins) != 2:
            return 0
        a, b = sorted(pins, key=lambda p: p.number)
        na, nb = part.resolved.get(a.number), part.resolved.get(b.number)
        a_rail = na in POWER_SYM
        b_rail = nb in POWER_SYM
        want_a_left = not (a_rail and not b_rail)
        if part.lib_id == 'Device:LED':
            want_a_left = False  # pin 1 = K: anode on the left, cathode on the right
        for ang in (0, 90, 180, 270):
            ax, ay = _rot(a.x, a.y, ang)
            bx, by = _rot(b.x, b.y, ang)
            if abs(ay - by) < 0.01 and ((ax < bx) == want_a_left):
                return ang
        return 0

    def is_two_pin(self, part):
        return len(self.part_geometry(part)[1]) == 2

    def text_boxes(self, part, ang):
        """Reference and value anchors and their screen boxes, relative to the symbol origin."""
        sym, pins, bb = self.part_geometry(part)
        x0, y0 = _rot(bb[0], bb[3], ang)
        x1, y1 = _rot(bb[2], bb[1], ang)
        left, right = min(x0, x1), max(x0, x1)
        top, bottom = min(y0, y1), max(y0, y1)
        if len(pins) <= 2 and part.lib_id != 'Connector:TestPoint':
            if len(pins) == 2:
                # horizontal two-pin part: body between the pin ends
                left, right = -2.0, 2.0
                top, bottom = min(top, -1.3), max(bottom, 1.3)
            ref_at = (0, top - 1.4, 0, None)
            val_at = (0, bottom + 1.4, 0, None)
            wr, wv = text_width(part.ref), text_width(part.value)
            boxes = [(-wr / 2, top - 2.2, wr / 2, top), (-wv / 2, bottom, wv / 2, bottom + 2.2)]
        elif right - left < 6:
            ref_at = (right + 0.8, -0.6, 0, 'left bottom')
            val_at = (right + 0.8, 0.6, 0, 'left top')
            w = max(text_width(part.ref), text_width(part.value))
            boxes = [(right, -2.2, right + 0.8 + w, 2.2)]
        else:
            ref_at = (left, top - 0.8, 0, 'left bottom')
            val_at = (left, bottom + 0.8, 0, 'left top')
            boxes = [(left, top - 2.6, left + text_width(part.ref), top),
                     (left, bottom, left + text_width(part.value), bottom + 2.6)]
        return ref_at, val_at, boxes

    def extent(self, part):
        """Screen bounding box (relative to the symbol origin) including stubs, labels and texts."""
        sym, pins, bb = self.part_geometry(part)
        ang = self.choose_rotation(part, pins)
        xs, ys = [], []
        for cx, cy in ((bb[0], bb[1]), (bb[2], bb[3])):
            sx, sy = _rot(cx, cy, ang)
            xs.append(sx)
            ys.append(sy)
        for p in pins:
            px, py = _rot(p.x, p.y, ang)
            ox, oy = _rot(round(math.cos(math.radians(p.angle + 180))), round(math.sin(math.radians(p.angle + 180))), ang)
            net = part.resolved.get(p.number)
            ln = G
            if net and net not in POWER_SYM:
                ln += text_width(net) + (3.5 if net in self.global_nets else 1.0)
                xs.append(px + ox * ln)
                ys.append(py + oy * ln)
                if oy == 0:
                    ys += [py - 1.6, py + 1.0]
                else:
                    xs += [px - 1.6, px + 1.0]
            elif net:
                w = text_width(net)
                ex, ey = px + ox * G, py + oy * G
                if oy == 0:
                    xs.append(ex + ox * (3.5 + w))
                    ys += [ey - 1.6, ey + 1.6]
                else:
                    xs += [ex - w / 2 - 1, ex + w / 2 + 1]
                    ys.append(ey + oy * 5.5)
            else:
                xs.append(px + ox)
                ys.append(py + oy)
        for bx0, by0, bx1, by1 in self.text_boxes(part, ang)[2]:
            xs += [bx0, bx1]
            ys += [by0, by1]
        return min(xs), min(ys), max(xs), max(ys), ang

    def place_part(self, part, x, y, ang):
        sym, pins, bb = self.part_geometry(part)
        done = {}
        for p in pins:
            if p.hidden and p.etype == 'power_in' and not any(q is not p and not q.hidden and (q.x, q.y) == (p.x, p.y) for q in pins):
                raise ValueError('%s: hidden pin %s' % (part.ref, p.number))
            px, py = _rot(p.x, p.y, ang)
            cx, cy = round(x + px, 4), round(y + py, 4)
            net = part.resolved.get(p.number)
            key = (cx, cy)
            if key in done:
                if done[key] != net:
                    raise ValueError('%s: stacked pins with different nets' % part.ref)
                continue
            done[key] = net
            if net is None:
                if p.etype != 'no_connect':
                    self.items.append(['no_connect', ['at', cx, cy], ['uuid', Q(uid(self.sheet.key, 'nc', part.ref, p.number))]])
                continue
            ox, oy = _rot(round(math.cos(math.radians(p.angle + 180))), round(math.sin(math.radians(p.angle + 180))), ang)
            ex, ey = round(cx + ox * G, 4), round(cy + oy * G, 4)
            self.wire(cx, cy, ex, ey)
            if net in POWER_SYM:
                self.power(net, ex, ey, (ox, oy))
            else:
                self.label(net, ex, ey, (ox, oy))
        ref_at, val_at, _ = self.text_boxes(part, ang)
        fa = ang if ang in (90, 270) else 0
        ref_at = (x + ref_at[0], y + ref_at[1], fa, ref_at[3])
        val_at = (x + val_at[0], y + val_at[1], fa, val_at[3])
        props = [('Footprint', part.footprint), ('Datasheet', '')] + part.fields()
        if part.desc:
            props.append(('Description', part.desc))
        hide_val = part.lib_id == 'Connector:TestPoint'
        self.symbol(part.lib_id, part.ref, part.value, x, y, ang, [p.number for p in pins], props,
                    in_bom=part.assembly != 'none', on_board=True, ref_at=ref_at, val_at=val_at, hide_val=hide_val)

    def place_flag(self, net, x, y):
        self.counters['flg'] += 1
        ref = '#FLG%03d' % self.counters['flg']
        self.symbol('power:PWR_FLAG', ref, 'PWR_FLAG', x, y, 0, ['1'], in_bom=False, on_board=False,
                    ref_at=(x, y - 5, 0, 'left bottom'), val_at=(x, y - 5.5, 0, 'left bottom'), hide_ref=True)
        self.wire(x, y, x, y + G)
        if net in POWER_SYM:
            self.power(net, x, y + G, (0, 1))
        else:
            self.label(net, x, y + G, (0, 1))

    # layout ------------------------------------------------------------------
    def layout(self):
        paper = 'A3'
        for attempt in ('A3', 'A2'):
            paper = attempt
            ok, placements = self._pack(*PAPER[paper])
            if ok:
                break
        return paper, placements

    def _group_layout(self, refs, limit):
        """Blocks (multi-pin parts) in a row, two-pin parts as horizontal rows in columns beside them."""
        blocks, twos = [], []
        for ref in refs:
            part = self.d.by_ref[ref]
            ext = self.extent(part)
            (twos if self.is_two_pin(part) else blocks).append((part, ext))
        out = []
        gx, gy, line_h, gw = 0.0, 0.0, 0.0, 0.0
        for part, (l, t, r, b, ang) in blocks:
            w, h = r - l + 5.08, b - t + 3
            if gx + w > limit and gx > 0:
                gx, gy, line_h = 0.0, gy + line_h, 0.0
            out.append((part, gx - l, gy - t, ang))
            gx += w
            gw = max(gw, gx)
            line_h = max(line_h, h)
        blocks_h = gy + line_h
        if twos:
            max_h = max(max(blocks_h, 45.0), 60.0)
            cols, col, ch = [], [], 0.0
            for item in twos:
                l, t, r, b, a = item[1]
                h = snap(b - t + 1.5)
                if col and ch + h > max_h:
                    cols.append(col)
                    col, ch = [], 0.0
                col.append((item, ch))
                ch += h
            cols.append(col)
            col_h = max(sum(snap(it[1][3] - it[1][1] + 1.5) for it, _ in c) for c in cols)
            cx = gx if blocks_h <= col_h + 10 else 0.0
            cy0 = 0.0 if cx > 0 else blocks_h
            for col in cols:
                cw = max(r - l for (_, (l, t, r, b, a)), _ in col) + 5.08
                if cx + cw > limit and cx > 0:
                    cx, cy0 = 0.0, max(cy0 + col_h, blocks_h)
                for (part, (l, t, r, b, ang)), yoff in col:
                    out.append((part, cx - l, cy0 + yoff - t, ang))
                cx += cw
                gw = max(gw, cx)
                blocks_h = max(blocks_h, cy0 + col_h + 2)
        return out, gw, blocks_h + 6

    def _pack(self, pw, ph):
        margin = 15.24
        x_max = pw - margin
        y_max = ph - 42.0
        notes_h = 4.0 + 3.2 * len(self.sheet.notes)
        cx, cy = margin, margin + notes_h + 8
        row_h = 0
        placements = []
        for caption, refs in self.sheet.groups:
            sub, gw, gh = self._group_layout(refs, x_max - margin)
            gw = max(gw, text_width(caption, 1.6) + 2)
            if cx + gw > x_max and cx > margin + 1:
                cx = margin
                cy += row_h + 6
                row_h = 0
            for part, ox, oy, ang in sub:
                placements.append((part, snap(cx + ox), snap(cy + 6 + oy), ang))
            placements.append(('caption', caption, cx, cy + 2.5))
            cx += gw + 10
            row_h = max(row_h, gh + 6)
        flags_y = cy + row_h + 4
        ok = flags_y + 16 < y_max
        placements.append(('flags', flags_y))
        return ok, placements

    def build(self):
        paper, placements = self.layout()
        pw, ph = PAPER[paper]
        self.text(self.sheet.title, 15.24, 20.32, size=2.5, bold=True)
        for i, line in enumerate(self.sheet.notes):
            self.text(line, 15.24, 25.4 + i * 3.2)
        flags_y = None
        for pl in placements:
            if pl[0] == 'caption':
                if pl[1]:
                    self.text(pl[1], pl[2], pl[3], size=1.6, bold=True)
            elif pl[0] == 'flags':
                flags_y = pl[1]
            else:
                part, x, y, ang = pl
                self.place_part(part, x, y, ang)
        flags = [n for k, n in self.d.flags if k == self.sheet.key]
        if flags:
            fy = snap(flags_y + 6)
            self.text('Power flags (ERC: these nets are fed from connectors or through passive parts)', 15.24, fy - 7)
            for i, net in enumerate(flags):
                self.place_flag(net, snap(22 + i * 30), fy)
        return paper

    def lib_symbols(self):
        out = ['lib_symbols']
        for lib_id in sorted(self.lib_ids):
            sym = symlib.flat_symbol(lib_id)
            sym = [sym[0], Q(lib_id)] + sym[2:]
            out.append(sym)
        return out


ASCII_SUBST = {'\u00b0': ' deg', '\u00b1': '+/-', '\u03a9': 'Ohm', '\u00b5': 'u', '\u03bc': 'u', '\u2013': '-',
               '\u03a6': 'PHI',
               '\u2014': '-', '\u2019': "'"}


def ascii_text(text):
    """Library symbol descriptions copied into the sheets in plain ASCII (repository rule)."""
    for k, v in ASCII_SUBST.items():
        text = text.replace(k, v)
    return text.encode('ascii', 'replace').decode('ascii')


def write(design, out_dir, root_name='kf2'):
    root_uuid = uid('root')
    counters = {'pwr': 0, 'flg': 0}
    sheet_of_net = {}
    for p in design.parts:
        for net in p.resolved.values():
            if net:
                sheet_of_net.setdefault(net, set()).add(p.sheet)
    for sk, net in design.flags:
        sheet_of_net.setdefault(net, set()).add(sk)
    # every label is global: the netlist then names each net exactly as the board does (no sheet path)
    global_nets = set(sheet_of_net)
    sheet_entries = []
    for sh in design.sheets:
        su = uid('sheet', sh.key)
        w = SheetWriter(design, sh, root_uuid, su, global_nets, counters)
        paper = w.build()
        tree = ['kicad_sch', ['version', 20250114], ['generator', Q('eeschema')], ['generator_version', Q('9.0')],
                ['uuid', Q(uid('file', sh.key))], ['paper', Q(paper)], title_block(sh.title),
                w.lib_symbols()] + w.items + [['embedded_fonts', 'no']]
        fn = '%s.kicad_sch' % sh.key
        with open(os.path.join(out_dir, fn), 'w', encoding='utf-8') as f:
            f.write(ascii_text(dump(tree)) + '\n')
        sheet_entries.append((sh, su, fn))
    _write_root(design, out_dir, root_name, root_uuid, sheet_entries)
    return global_nets


ROOT_NOTES = [
    'Board 270 x 180 x 1.6 mm, 4 layers (L1 2 oz signals and pours, L2 GND plane, L3 +24V/+12V planes, L4 2 oz),',
    'FR-4 TG155, ENIG, JLCPCB. PELV 24 V and 12 V distribution and control only: no 230 V and no PE on the board.',
    'The -KF1 UP Squared 7100 sits above the board on 5 x M2.5 x 25 mm standoffs; J1 links to its CN8 with an 80 mm ribbon.',
    'Draft decisions used: outputs keep their state through a UP reboot; at board power-up the modem, Ethernet switch,',
    'bus supplies, input supply and the fans come up ON; optional -KF5 cross-link footprints fitted (DNP-optional);',
    '5x20 fuses in Schurter OGN holders; second camera / spare 12 V output kept.',
    'Source: projects/lh-mvp/pcb/kf2-board.json; this schematic is generated by projects/lh-mvp/pcb/kicad/generate.py.',
    'VERIFY before ordering: custom symbols BTT6030/6050-2ERA, BTT6200-4ESA (and its TSDSO-24 land pattern),',
    'TCA6416A, TCA4307, TLA2528 (pin numbers are a placeholder), AQY212GS.',
]


def _write_root(design, out_dir, root_name, root_uuid, entries):
    items = []
    x0, y0 = 25.4, 76.2
    w, h = 76.2, 17.78
    for i, (sh, su, fn) in enumerate(entries):
        col, row = i % 4, i // 4
        x, y = x0 + col * (w + 22.86), y0 + row * (h + 17.78)
        items.append(['sheet', ['at', x, y], ['size', w, h], ['exclude_from_sim', 'no'], ['in_bom', 'yes'],
                      ['on_board', 'yes'], ['dnp', 'no'], ['fields_autoplaced', 'yes'],
                      ['stroke', ['width', 0.1524], ['type', 'solid']], ['fill', ['color', 0, 0, 0, 0.0]],
                      ['uuid', Q(su)],
                      ['property', Q('Sheetname'), Q('%d %s' % (sh.number, sh.title[:44])), ['at', x, y - 0.7, 0],
                       _font(justify='left bottom')],
                      ['property', Q('Sheetfile'), Q(fn), ['at', x, y + h + 0.6, 0], _font(justify='left top')],
                      ['instances', ['project', Q(PROJECT), ['path', Q('/' + root_uuid), ['page', Q(str(i + 2))]]]]])
        main = [p.ref for p in design.parts if p.sheet == sh.key and p.ref[0] in 'UXJKQS' and not p.ref.startswith('SW0')]
        lines, cur = [], ''
        for r in main:
            if len(cur) + len(r) > 44:
                lines.append(cur)
                cur = ''
            cur = (cur + ' ' + r).strip()
        lines.append(cur)
        for k, ln in enumerate(lines[:4]):
            items.append(['text', Q(ln), ['exclude_from_sim', 'no'], ['at', x + 2.0, y + 4.5 + k * 3.2, 0],
                          _font(1.27, 'left bottom'), ['uuid', Q(uid('root', 'box', sh.key, k))]])
    items.append(['text', Q(TITLE), ['exclude_from_sim', 'no'], ['at', 25.4, 25.4, 0], _font(3.0, 'left bottom', bold=True),
                  ['uuid', Q(uid('root', 'title'))]])
    for i, line in enumerate(ROOT_NOTES):
        items.append(['text', Q(line), ['exclude_from_sim', 'no'], ['at', 25.4, 33.02 + i * 3.6, 0],
                      _font(1.5, 'left bottom'), ['uuid', Q(uid('root', 'note', i))]])
    tree = ['kicad_sch', ['version', 20250114], ['generator', Q('eeschema')], ['generator_version', Q('9.0')],
            ['uuid', Q(root_uuid)], ['paper', Q('A3')], title_block('overview'), ['lib_symbols']] + items + [
        ['sheet_instances', ['path', Q('/'), ['page', Q('1')]]], ['embedded_fonts', 'no']]
    with open(os.path.join(out_dir, root_name + '.kicad_sch'), 'w', encoding='utf-8') as f:
        f.write(ascii_text(dump(tree)) + '\n')
