"""Silkscreen clean-up after routing: footprint outlines clipped inside the board edge; the
connector labels and pin texts put behind their headers (pin texts that do not fit are dropped);
the other labels and the designators moved clear of pads, outlines and each other; the branding
stays where silk.py drew it. All in the spec frame (mm, y up)."""

import pcbnew

from .geom import from_k, to_k, W, H

MM = pcbnew.FromMM
EDGE_GAP = 0.5         # silk stays this far inside the board outline
PAD_GAP = 0.1          # text to a solder mask opening
SILK_GAP = 0.08       # text to other silk


def _box(bb, grow=0.0):
    x0, y1 = from_k(pcbnew.VECTOR2I(bb.GetLeft(), bb.GetTop()))
    x1, y0 = from_k(pcbnew.VECTOR2I(bb.GetRight(), bb.GetBottom()))
    return (x0 - grow, y0 - grow, x1 + grow, y1 + grow)


def _tbox(t):
    """Box of a text's strokes (the KiCad text box adds the line spacing)."""
    return _box(t.GetEffectiveTextShape().BBox())


def _overlap(a, b):
    return a[0] < b[2] and a[2] > b[0] and a[1] < b[3] and a[3] > b[1]


def _clip(a, b, box):
    """Liang-Barsky: the part of segment a-b inside box, or None."""
    t0, t1 = 0.0, 1.0
    dx, dy = b[0] - a[0], b[1] - a[1]
    for p, q in ((-dx, a[0] - box[0]), (dx, box[2] - a[0]), (-dy, a[1] - box[1]), (dy, box[3] - a[1])):
        if p == 0:
            if q < 0:
                return None
            continue
        t = q / p
        if p < 0:
            t0 = max(t0, t)
        else:
            t1 = min(t1, t)
        if t0 > t1:
            return None
    return (a[0] + t0 * dx, a[1] + t0 * dy), (a[0] + t1 * dx, a[1] + t1 * dy)


def _seg_hits(a, b, half, box):
    grown = (box[0] - half, box[1] - half, box[2] + half, box[3] + half)
    return _clip(a, b, grown) is not None


def clip_to_board(board):
    """Footprint silk that reaches past the board edge (headers whose bodies overhang it) is cut
    back to EDGE_GAP inside; rectangles become four segments first."""
    inner = (EDGE_GAP, EDGE_GAP, W - EDGE_GAP, H - EDGE_GAP)
    cut = removed = 0
    for fp in board.GetFootprints():
        for g in list(fp.GraphicalItems()):
            if g.GetLayer() != pcbnew.F_SilkS or g.GetClass() != 'PCB_SHAPE':
                continue
            shape = g.GetShape()
            if shape == pcbnew.SHAPE_T_SEGMENT:
                ends = (from_k(g.GetStart()), from_k(g.GetEnd()))
                if all(inner[0] - 1e-4 <= x <= inner[2] + 1e-4 and inner[1] - 1e-4 <= y <= inner[3] + 1e-4
                       for x, y in ends):
                    continue
            else:
                b = _box(g.GetBoundingBox())
                if b[0] >= inner[0] and b[1] >= inner[1] and b[2] <= inner[2] and b[3] <= inner[3]:
                    continue
            if shape == pcbnew.SHAPE_T_RECT:
                x0, y0, x1, y1 = _box(g.GetBoundingBox(), -pcbnew.ToMM(g.GetWidth()) / 2)
                for a, c in (((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0))):
                    part = _clip(a, c, inner)
                    if part:
                        s = pcbnew.PCB_SHAPE(fp)
                        s.SetShape(pcbnew.SHAPE_T_SEGMENT)
                        s.SetLayer(pcbnew.F_SilkS)
                        s.SetWidth(g.GetWidth())
                        s.SetStart(to_k(*part[0]))
                        s.SetEnd(to_k(*part[1]))
                        fp.Add(s)
                fp.Remove(g)
                cut += 1
            elif shape == pcbnew.SHAPE_T_SEGMENT:
                part = _clip(from_k(g.GetStart()), from_k(g.GetEnd()), inner)
                if part is None:
                    fp.Remove(g)
                    removed += 1
                else:
                    g.SetStart(to_k(*part[0]))
                    g.SetEnd(to_k(*part[1]))
                    cut += 1
            else:
                fp.Remove(g)
                removed += 1
    return cut, removed


def drop_marks_on_pads(board):
    """Board-level silk lines (the UP corners) that would cross a solder mask opening."""
    pads = [_box(p.GetBoundingBox(), PAD_GAP) for fp in board.GetFootprints() for p in fp.Pads()]
    n = 0
    for d in list(board.GetDrawings()):
        if d.GetClass() == 'PCB_SHAPE' and d.GetLayer() == pcbnew.F_SilkS and d.GetShape() == pcbnew.SHAPE_T_SEGMENT:
            a, c = from_k(d.GetStart()), from_k(d.GetEnd())
            half = pcbnew.ToMM(d.GetWidth()) / 2
            if any(_seg_hits(a, c, half, o) for o in pads):
                board.Remove(d)
                n += 1
    return n


class _Field:
    """Pads, silk outlines and placed texts that a text must keep clear of."""

    def __init__(self, board):
        self.pads = [_box(p.GetBoundingBox(), PAD_GAP) for fp in board.GetFootprints() for p in fp.Pads()]
        self.segs, self.boxes = [], []
        shapes = [g for fp in board.GetFootprints() for g in fp.GraphicalItems()]
        shapes += [d for d in board.GetDrawings() if d.GetClass() == 'PCB_SHAPE']
        for g in shapes:
            if g.GetLayer() != pcbnew.F_SilkS or g.GetClass() != 'PCB_SHAPE':
                continue
            half = pcbnew.ToMM(g.GetWidth()) / 2 + SILK_GAP
            if g.GetShape() == pcbnew.SHAPE_T_SEGMENT:
                self.segs.append((from_k(g.GetStart()), from_k(g.GetEnd()), half))
            else:
                self.boxes.append(_box(g.GetBoundingBox(), SILK_GAP))
        for d in board.GetDrawings():          # milled slots inside the outline
            if d.GetLayer() == pcbnew.Edge_Cuts:
                b = _box(d.GetBoundingBox(), EDGE_GAP)
                if b[0] > EDGE_GAP and b[1] > EDGE_GAP and b[2] < W - EDGE_GAP and b[3] < H - EDGE_GAP:
                    self.boxes.append(b)
        from .pcb_build import NO_COPPER       # the notch and the cut-outs
        for x0, y0, x1, y1 in NO_COPPER:
            g = EDGE_GAP - 0.5
            self.boxes.append((x0 - g, y0 - g, x1 + g, y1 + g))
        self.texts = []
        self.inner = (EDGE_GAP, EDGE_GAP, W - EDGE_GAP, H - EDGE_GAP)
        # part bodies: silk under a part is hidden after assembly (courtyard less its margin)
        self.courts = []
        for fp in board.GetFootprints():
            fp.BuildCourtyardCaches()
            cy = fp.GetCourtyard(pcbnew.F_CrtYd)
            if cy.OutlineCount():
                self.courts.append((fp.GetReference(), _box(cy.BBox(), -0.25)))

    def near(self, region):
        """The obstacles that touch region, for testing many spots around one text."""
        sub = _Field.__new__(_Field)
        sub.inner = self.inner
        sub.pads = [o for o in self.pads if _overlap(o, region)]
        sub.boxes = [o for o in self.boxes if _overlap(o, region)]
        sub.texts = [o for o in self.texts if _overlap(o, region)]
        sub.segs = [sg for sg in self.segs if _seg_hits(sg[0], sg[1], sg[2], region)]
        sub.courts = [c for c in self.courts if _overlap(c[1], region)]
        return sub

    def free(self, b, own=None):
        if b[0] < self.inner[0] or b[1] < self.inner[1] or b[2] > self.inner[2] or b[3] > self.inner[3]:
            return False
        if any(_overlap(b, o) for o in self.pads) or any(_overlap(b, o) for o in self.boxes):
            return False
        if any(_overlap(b, (o[0] - SILK_GAP, o[1] - SILK_GAP, o[2] + SILK_GAP, o[3] + SILK_GAP)) for o in self.texts):
            return False
        if any(_overlap(b, c) for r, c in self.courts if r != own):
            return False
        return not any(_seg_hits(a, c, half, b) for a, c, half in self.segs)


def _try(t, field, spots, reach=12.0, own=None, keep=True):
    """Moves t to the first free spot (x, y, angle), clear of part bodies when it can be, else
    clear of the silk and pads only. With no free spot it stays where it is (keep) or is left
    out of the field for the caller to drop."""
    x0, y0 = from_k(t.GetPosition())
    a0 = t.GetTextAngleDegrees()
    b0 = _tbox(t)
    grow = reach + max(b0[2] - b0[0], b0[3] - b0[1])
    xs = [sp[0] for sp in spots] + [b0[0], b0[2]]
    ys = [sp[1] for sp in spots] + [b0[1], b0[3]]
    local = field.near((min(xs) - grow, min(ys) - grow, max(xs) + grow, max(ys) + grow))
    bodies = local.courts
    for strict in (True, False):
        local.courts = bodies if strict else []
        for x, y, a in spots:
            t.SetTextAngleDegrees(a)
            t.SetPosition(to_k(x, y))
            b = _tbox(t)
            if local.free(b, own):
                field.texts.append(b)
                return True
    t.SetTextAngleDegrees(a0)
    t.SetPosition(to_k(x0, y0))
    if keep:
        field.texts.append(b0)
    return False


def _silk_box(fp):
    """Box of a footprint's top silk (a header's body outline)."""
    bs = [_box(g.GetBoundingBox()) for g in fp.GraphicalItems() if g.GetLayer() == pcbnew.F_SilkS]
    return (min(b[0] for b in bs), min(b[1] for b in bs), max(b[2] for b in bs), max(b[3] for b in bs))


def _behind(body, normal, d, j=0.0, at=None):
    """Point d mm behind the inboard side of a header body, j mm along it (or level with at)."""
    nx, ny = normal
    if ny:
        x = at[0] if at else (body[0] + body[2]) / 2 + j
        return (x, (body[3] if ny > 0 else body[1]) + ny * d)
    y = at[1] if at else (body[1] + body[3]) / 2 + j
    return ((body[2] if nx > 0 else body[0]) + nx * d, y)


def _label_behind(t, body, n, depth=30.0):
    """Spots behind a header for its label, nearest first; the label stays within the header's
    own span along the edge (1 mm over at most), so it cannot be read as the neighbour's."""
    a = t.GetTextAngleDegrees()
    b = _tbox(t)
    size = (b[2] - b[0]) if n[1] else (b[3] - b[1])
    length = (body[2] - body[0]) if n[1] else (body[3] - body[1])
    reach = max(0, int((length - size) / 2 + 1.0))
    cands = []
    for k in range(int(depth / 0.5)):
        d = 0.75 + 0.5 * k
        for j in range(-reach, reach + 1):
            cands.append((d + 0.5 * abs(j), _behind(body, n, d, j) + (a,)))
    return [sp for _, sp in sorted(cands)]


def _place_label(t, data, body, field):
    """The full label close behind the header, else the short one (without the device), then
    both further in, the number and first word last. True when one fits."""
    full = t.GetText()
    first = ' '.join(full.split()[:2])
    for label, depth in ((full, 8.0), (data['short'], 8.0), (full, 36.0), (data['short'], 36.0),
                         (first, 8.0), (first, 36.0)):
        t.SetText(label)
        if _try(t, field, _label_behind(t, body, data['normal'], depth), reach=2.0, keep=False):
            return True
    t.SetText(full)
    return False


def place_connectors(board, field, roles):
    """Pin texts in one of two staggered rows right behind their pins, then the header label
    behind them, nearest free spot first. Pin texts without room are dropped, and all of a
    header's pin texts when its label finds no room otherwise."""
    fps = {fp.GetReference(): fp for fp in board.GetFootprints()}
    by_ref = {}
    for t in board.GetDrawings():
        role = roles.get(t.m_Uuid.AsString()) if t.GetClass() == 'PCB_TEXT' else None
        if role and role[0] in ('edge', 'pin'):
            by_ref.setdefault(role[1]['ref'], []).append((role, t))
    pins = dropped = stuck = 0
    for ref, items in sorted(by_ref.items()):
        fp = fps[ref]
        body = _silk_box(fp)
        placed = []
        for (kind, data), t in items:
            if kind != 'pin':
                continue
            a = t.GetTextAngleDegrees()
            pad = [p for p in fp.Pads() if p.GetNumber() == data['pin']][0]
            at = from_k(pad.GetPosition())
            ok = False
            for size, rows in ((1.2, (0.85, 2.45)), (1.0, (0.75, 2.15))):    # as large as fits
                t.SetTextSize(pcbnew.VECTOR2I(MM(size), MM(size)))
                t.SetTextThickness(MM(max(0.15, size * 0.15)))
                spots = [_behind(body, data['normal'], d, at=at) + (a,) for d in rows]
                if _try(t, field, spots, keep=False):
                    ok = True
                    break
            if ok:
                placed.append((t, field.texts[-1]))
                pins += 1
            else:
                board.Remove(t)
                dropped += 1
        for (kind, data), t in items:
            if kind != 'edge':
                continue
            if _place_label(t, data, body, field):
                continue
            for pt, pb in placed:
                board.Remove(pt)
                field.texts.remove(pb)
            pins -= len(placed)
            dropped += len(placed)
            placed = []
            if _place_label(t, data, body, field):
                continue
            t.SetPosition(to_k(*_behind(body, data['normal'], 0.75)))
            field.texts.append(_tbox(t))
            stuck += 1
    return pins, dropped, stuck


def _label_spots(t):
    """Near the original place: across the reading direction first, then along it; short labels
    (test points, LEDs) may also turn upright."""
    x, y = from_k(t.GetPosition())
    a = t.GetTextAngleDegrees()
    across = [0.0] + [k * 0.5 * sgn for k in range(1, 17) for sgn in (1, -1)]
    along = [0.0] + [k * 1.0 * sgn for k in range(1, 7) for sgn in (1, -1)]
    spots = []
    for d in along:
        for e in across:
            spots.append((abs(e) + 0.7 * abs(d), (x + d, y + e, a) if a % 180 == 0 else (x + e, y + d, a)))
    if len(t.GetText()) <= 18 and a % 180 == 0:
        for e in (0.0, 1.0, -1.0, 2.0, -2.0):
            for d in (2.5, -2.5, 3.5, -3.5):
                spots.append((1.5 + abs(e) + abs(d), (x + e, y + d, 90)))
    return [s for _, s in sorted(spots, key=lambda s: s[0])]


def place_labels(board, field, roles, alts=False):
    """The other board labels on the top silk, in the order they were written; alts=True places only
    the labels with their own spot list (fuse ratings), before the header labels take the room."""
    moved = stuck = 0
    for t in [d for d in board.GetDrawings() if d.GetClass() == 'PCB_TEXT' and d.GetLayer() == pcbnew.F_SilkS]:
        role = roles.get(t.m_Uuid.AsString())
        if (role and role[0] != 'alts') or (role is not None) != alts:
            continue
        before = from_k(t.GetPosition())
        spots = [tuple(sp) for sp in role[1]['spots']] if role else []
        if not _try(t, field, _label_spots(t)[:1] + spots + _label_spots(t)[1:]):
            stuck += 1
        elif from_k(t.GetPosition()) != before:
            moved += 1
    return moved, stuck


def place_designators(board, field):
    """Designators beside their part where they clear everything; otherwise on the fab layer.
    Connectors, holes, fuse holders and test points carry their names in the board labels."""
    placed = hidden = 0
    for fp in sorted(board.GetFootprints(), key=lambda f: f.GetReference()):
        ref = fp.GetReference()
        f = fp.Reference()
        if ref.startswith(('X', 'J', 'H', 'FID')) or (ref.startswith('F') and ref != 'F17'):
            f.SetVisible(False)
            continue
        if ref.startswith('TP'):
            f.SetLayer(pcbnew.F_Fab)         # the board label carries it
            continue
        f.SetLayer(pcbnew.F_SilkS)
        size = 1.0
        f.SetTextSize(pcbnew.VECTOR2I(MM(size), MM(size)))
        f.SetTextThickness(MM(0.15))
        f.SetTextAngleDegrees(0)
        f.SetKeepUpright(True)
        fp.BuildCourtyardCaches()
        cy = fp.GetCourtyard(pcbnew.F_CrtYd)
        cb = _box(cy.BBox()) if cy.OutlineCount() else _box(fp.GetBoundingBox(False))
        cx, cyy = (cb[0] + cb[2]) / 2, (cb[1] + cb[3]) / 2
        w = len(ref) * size * 0.72 + 0.2
        h = size + 0.2
        spots = []
        for k in (0.0, 0.6, 1.2):
            spots += [(cx, cb[3] + h / 2 + 0.1 + k, 0), (cx, cb[1] - h / 2 - 0.1 - k, 0),
                      (cb[2] + w / 2 + 0.15 + k, cyy, 0), (cb[0] - w / 2 - 0.15 - k, cyy, 0)]
        spots += [(cb[2] + h / 2 + 0.15, cyy, 90), (cb[0] - h / 2 - 0.15, cyy, 90)]
        if _try(f, field, spots, own=ref):
            placed += 1
        else:
            field.texts.pop()
            f.SetLayer(pcbnew.F_Fab)
            hidden += 1
    return placed, hidden


def tidy(board):
    from .silk import ROLES
    cut, removed = clip_to_board(board)
    removed += drop_marks_on_pads(board)
    field = _Field(board)
    for t in board.GetDrawings():
        role = ROLES.get(t.m_Uuid.AsString()) if t.GetClass() == 'PCB_TEXT' else None
        if role and role[0] == 'fixed':
            field.texts.append(_tbox(t))
    moved_f, stuck_f = place_labels(board, field, ROLES, alts=True)
    pins, dropped, stuck_c = place_connectors(board, field, ROLES)
    moved, stuck = place_labels(board, field, ROLES)
    moved, stuck = moved + moved_f, stuck + stuck_f
    placed, hidden = place_designators(board, field)
    print('silk: %d outline pieces cut at the edge, %d removed; %d pin texts placed, %d dropped (no room), '
          '%d header labels without a free spot; %d labels moved, %d without a free spot; '
          '%d designators placed, %d on the fab layer (no room)'
          % (cut, removed, pins, dropped, stuck_c, moved, stuck, placed, hidden))
