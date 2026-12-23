"""Builds the board file: outline, stack-up, footprints with nets, planes and keep-outs."""

import os

import pcbnew

from . import board as project_board
from . import geom, schematic, silk
from .geom import to_k
from .pcb_place import place

MM = pcbnew.FromMM
EXCLUDE = pcbnew.FP_EXCLUDE_FROM_BOM | pcbnew.FP_EXCLUDE_FROM_POS_FILES

from .planes import ISLAND_3V3, ISLAND_3V3_B, PLANE_12V, PLANE_24V  # noqa: E402


STACKUP = """		(stackup
			(layer "F.SilkS" (type "Top Silk Screen"))
			(layer "F.Paste" (type "Top Solder Paste"))
			(layer "F.Mask" (type "Top Solder Mask") (thickness 0.01))
			(layer "F.Cu" (type "copper") (thickness 0.07))
			(layer "dielectric 1" (type "prepreg") (thickness 0.2) (material "FR4") (epsilon_r 4.4) (loss_tangent 0.02))
			(layer "In1.Cu" (type "copper") (thickness 0.035))
			(layer "dielectric 2" (type "core") (thickness 0.25) (material "FR4") (epsilon_r 4.6) (loss_tangent 0.02))
			(layer "In2.Cu" (type "copper") (thickness 0.035))
			(layer "dielectric 3" (type "prepreg") (thickness 0.42) (material "FR4") (epsilon_r 4.4) (loss_tangent 0.02))
			(layer "In3.Cu" (type "copper") (thickness 0.035))
			(layer "dielectric 4" (type "core") (thickness 0.25) (material "FR4") (epsilon_r 4.6) (loss_tangent 0.02))
			(layer "In4.Cu" (type "copper") (thickness 0.035))
			(layer "dielectric 5" (type "prepreg") (thickness 0.2) (material "FR4") (epsilon_r 4.4) (loss_tangent 0.02))
			(layer "B.Cu" (type "copper") (thickness 0.07))
			(layer "B.Mask" (type "Bottom Solder Mask") (thickness 0.01))
			(layer "B.Paste" (type "Bottom Solder Paste"))
			(layer "B.SilkS" (type "Bottom Silk Screen"))
			(copper_finish "ENIG")
			(dielectric_constraints no)
		)
"""


def write_stackup(path, stackup=STACKUP):
    """The layer stack (not reachable through the Python API); the default is the six layers of -KF2, outer 2 oz,
    inner 1 oz, 1.6 mm."""
    text = open(path, encoding='utf-8').read()
    if '(stackup' in text:
        return
    i = text.index('(setup')
    j = text.index('\n', i) + 1
    text = text[:j] + stackup + text[j:]
    with open(path, 'w', encoding='utf-8') as f:
        f.write(text)


def _edge(board, kind, *pts):
    s = pcbnew.PCB_SHAPE(board)
    if kind == 'seg':
        s.SetShape(pcbnew.SHAPE_T_SEGMENT)
        s.SetStart(to_k(*pts[0]))
        s.SetEnd(to_k(*pts[1]))
    else:
        s.SetShape(pcbnew.SHAPE_T_ARC)
        s.SetArcGeometry(to_k(*pts[0]), to_k(*pts[1]), to_k(*pts[2]))
    s.SetLayer(pcbnew.Edge_Cuts)
    s.SetWidth(MM(0.1))
    board.Add(s)


def _outline(board):
    """The rectilinear board outline from the spec with rounded corners, and its cut-outs."""
    for item in geom.filleted(geom.OUTLINE, geom.vertex_radii(geom.OUTLINE)):
        _edge(board, item[0], *item[1:])
    for cut in geom.CUTOUTS:
        for item in geom.filleted(cut, geom.vertex_radii(cut, outer=False)):
            _edge(board, item[0], *item[1:])
    for a, b, width in geom.SLOTS:
        _slot(board, a, b, width)


def _slot(board, a, b, width):
    """A milled slot from a to b (centre line of the bit) as a closed stadium outline on Edge.Cuts."""
    import math
    (x1, y1), (x2, y2) = a, b
    dx, dy = x2 - x1, y2 - y1
    ln = math.hypot(dx, dy)
    nx, ny = -dy / ln * width / 2, dx / ln * width / 2
    ux, uy = dx / ln * width / 2, dy / ln * width / 2
    for (sa, sb) in (((x1 + nx, y1 + ny), (x2 + nx, y2 + ny)), ((x2 - nx, y2 - ny), (x1 - nx, y1 - ny))):
        s = pcbnew.PCB_SHAPE(board)
        s.SetShape(pcbnew.SHAPE_T_SEGMENT)
        s.SetStart(to_k(*sa))
        s.SetEnd(to_k(*sb))
        s.SetLayer(pcbnew.Edge_Cuts)
        s.SetWidth(MM(0.1))
        board.Add(s)
    for (px, py), sgn in (((x2, y2), 1), ((x1, y1), -1)):
        s = pcbnew.PCB_SHAPE(board)
        s.SetShape(pcbnew.SHAPE_T_ARC)
        s.SetArcGeometry(to_k(px + nx * sgn, py + ny * sgn), to_k(px + ux * sgn, py + uy * sgn),
                         to_k(px - nx * sgn, py - ny * sgn))
        s.SetLayer(pcbnew.Edge_Cuts)
        s.SetWidth(MM(0.1))
        board.Add(s)


def zone(board, net, layer, pts, priority=0, clearance=0.3, min_width=0.25, thermal=True, name=''):
    z = pcbnew.ZONE(board)
    z.SetLayer(layer)
    if net is not None:
        z.SetNet(net)
    ol = z.Outline()
    ol.NewOutline()
    for x, y in pts:
        v = to_k(x, y)
        ol.Append(v.x, v.y)
    z.SetAssignedPriority(priority)
    z.SetLocalClearance(MM(clearance))
    z.SetMinThickness(MM(min_width))
    z.SetPadConnection(pcbnew.ZONE_CONNECTION_THERMAL if thermal else pcbnew.ZONE_CONNECTION_FULL)
    z.SetThermalReliefGap(MM(0.4))
    z.SetThermalReliefSpokeWidth(MM(0.5))
    z.SetIslandRemovalMode(pcbnew.ISLAND_REMOVAL_MODE_AREA)
    z.SetMinIslandArea(int(MM(3.0) * MM(3.0)))
    if name:
        z.SetZoneName(name)
    board.Add(z)
    return z


def keepout_circle(board, x, y, dia, name):
    import math
    z = pcbnew.ZONE(board)
    z.SetIsRuleArea(True)
    z.SetLayerSet(pcbnew.LSET.AllCuMask())
    z.SetDoNotAllowTracks(True)
    z.SetDoNotAllowVias(True)
    z.SetDoNotAllowCopperPour(True)
    z.SetDoNotAllowPads(False)
    z.SetDoNotAllowFootprints(False)
    z.SetZoneName(name)
    ol = z.Outline()
    ol.NewOutline()
    for i in range(32):
        a = 2 * math.pi * i / 32
        v = to_k(x + dia / 2 * math.cos(a), y + dia / 2 * math.sin(a))
        ol.Append(v.x, v.y)
    board.Add(z)


def keepout_rect(board, x0, y0, x1, y1, name):
    z = pcbnew.ZONE(board)
    z.SetIsRuleArea(True)
    z.SetLayerSet(pcbnew.LSET.AllCuMask())
    z.SetDoNotAllowTracks(True)
    z.SetDoNotAllowVias(True)
    z.SetDoNotAllowCopperPour(True)
    z.SetDoNotAllowPads(False)
    z.SetDoNotAllowFootprints(False)
    z.SetZoneName(name)
    ol = z.Outline()
    ol.NewOutline()
    for x, y in rect(x0, y0, x1, y1):
        v = to_k(x, y)
        ol.Append(v.x, v.y)
    board.Add(z)


BOARD_W = (0.5, 0.5, geom.W - 0.5, geom.H - 0.5)


def _no_copper():
    """Rectangles 0.5 mm beyond the notch and the cut-outs: the bounding boxes of their axis-aligned parts."""
    out = []
    o = geom.OUTLINE
    xs = sorted({p[0] for p in o if 0.0 < p[0] < geom.W})
    if xs:                                      # the left-edge notch: one rectangle per step
        for x in xs:
            ys = [p[1] for p in o if p[0] == x]
            out.append((0.0, min(ys) - 0.5, x + 0.5, max(ys) + 0.5))
    for c in geom.CUTOUTS:
        out.append((min(p[0] for p in c) - 0.5, min(p[1] for p in c) - 0.5,
                    max(p[0] for p in c) + 0.5, max(p[1] for p in c) + 0.5))
    return out


NO_COPPER = _no_copper()

# KiCad 9 ships no 3D model for these footprints: a body of about the same size stands in (renders, STEP)
MODEL_STAND_IN = {
    'Inductor_SMD:L_Bourns_SRP1245A': '${KICAD9_3DMODEL_DIR}/Inductor_SMD.3dshapes/L_Bourns_SRR1260.step',
    'kf2:Fuseholder_Cylinder-5x20mm_Littelfuse_646_Horizontal':
        '${KICAD9_3DMODEL_DIR}/Fuse.3dshapes/Fuseholder_Cylinder-5x20mm_Schurter_0031_8201_Horizontal_Open.step',
    'kf2:L_CommonModeChoke_TDK_ACM12V': '${KICAD9_3DMODEL_DIR}/Inductor_SMD.3dshapes/L_CommonModeChoke_Bourns_SRF1260.step',
    'Fuse:Fuse_1812_4532Metric': '${KICAD9_3DMODEL_DIR}/Resistor_SMD.3dshapes/R_1812_4532Metric.step',
    'Fuse:Fuse_Bourns_MF-SM_9.5x6.71mm': '${KICAD9_3DMODEL_DIR}/Diode_SMD.3dshapes/D_SMC.step',
}


def stand_in_models(board):
    """The stand-in bodies on an existing board (footprints placed before a stand-in was listed)."""
    n = 0
    for fp in board.GetFootprints():
        fpid = '%s:%s' % (fp.GetFPID().GetLibNickname(), fp.GetFPID().GetLibItemName())
        if fpid in MODEL_STAND_IN and (not len(fp.Models()) or
                                       fp.Models()[0].m_Filename != MODEL_STAND_IN[fpid]):
            _stand_in_model(fp, fpid)
            n += 1
    return n


def _stand_in_model(fp, fpid):
    path = MODEL_STAND_IN.get(fpid)
    if not path:
        return
    m = pcbnew.FP_3DMODEL()
    m.m_Filename = path
    models = fp.Models()
    models.clear()
    models.push_back(m)


def rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def sync_meta(board, design, here):
    """Footprint library ids and the 'unconnected-(...)' nets KiCad gives unconnected pins."""
    import tempfile
    from .checks import schematic_netlist
    sch = schematic_netlist(os.path.join(here, project_board.NAME + '.kicad_sch'),
                            os.path.join(tempfile.mkdtemp(), 'board.net'))
    parts = {p.ref: p for p in design.parts}
    nets = {}
    for fp in board.GetFootprints():
        part = parts.get(fp.GetReference())
        if part is None:
            continue
        lib, name = part.footprint.split(':', 1)
        fp.SetFPID(pcbnew.LIB_ID(lib, name))
        for pad in fp.Pads():
            num = pad.GetNumber()
            want = sch.get((part.ref, num))
            if num and want and want.startswith('unconnected-') and not pad.GetNetname():
                ni = nets.get(want) or board.FindNet(want)
                if ni is None:
                    ni = pcbnew.NETINFO_ITEM(board, want)
                    board.Add(ni)
                nets[want] = ni
                pad.SetNet(ni)


def populate(design, P, path, copper_layers):
    """A new board at path with the outline, the nets and every footprint of the placement P: (board, nets)."""
    if os.path.exists(path):
        os.remove(path)
    board = pcbnew.NewBoard(path)
    board.SetCopperLayerCount(copper_layers)
    ds = board.GetDesignSettings()
    ds.SetBoardThickness(MM(1.6))
    ds.SetAuxOrigin(to_k(0, 0))
    ds.SetGridOrigin(to_k(0, 0))
    tb = board.GetTitleBlock()
    tb.SetTitle(schematic.TITLE)
    tb.SetRevision(schematic.REV)
    tb.SetDate(schematic.DATE)
    tb.SetCompany('IO Builder')
    tb.SetComment(0, schematic.DOC)
    tb.SetComment(1, 'DRAFT for review: not released for production')
    _outline(board)

    nets = {}
    for net in sorted({n for p in design.parts for n in p.resolved.values() if n}):
        ni = pcbnew.NETINFO_ITEM(board, net)
        board.Add(ni)
        nets[net] = ni

    sheet_of = {s.key: s for s in design.sheets}
    for part in design.parts:
        fp = geom.load_footprint(part.footprint)
        _stand_in_model(fp, part.footprint)
        fp.SetParent(board)
        fp.SetReference(part.ref)
        fp.SetValue(part.value)
        x, y, r = P.pos[part.ref]
        fp.SetPosition(to_k(x, y))
        fp.SetOrientationDegrees(r)
        sh = sheet_of[part.sheet]
        fp.SetPath(pcbnew.KIID_PATH('/%s/%s' % (schematic.uid('sheet', sh.key), schematic.uid(sh.key, 'sym', part.ref))))
        fp.SetSheetname('%d %s' % (sh.number, sh.title[:44]))
        fp.SetSheetfile('%s.kicad_sch' % sh.key)
        for k, v in part.fields():
            fp.SetField(k, v)
            fld = fp.GetFieldByName(k)
            fld.SetVisible(False)
            fld.SetLayer(pcbnew.F_Fab)
        if part.assembly == 'none':
            fp.SetAttributes(fp.GetAttributes() | EXCLUDE)
        for pad in fp.Pads():
            num = pad.GetNumber()
            if not num:
                continue
            net = part.resolved.get(num)
            if net:
                pad.SetNet(nets[net])
        board.Add(fp)
    return board, nets


def edge_keepouts(board):
    """No copper in the notches, cut-outs and slots beyond the edge clearance (the router reads these)."""
    for k, (x0, y0, x1, y1) in enumerate(NO_COPPER):
        keepout_rect(board, x0, y0, x1, y1, 'keepout outline %d' % (k + 1))
    for (x0, y0), (x1, y1), width in geom.SLOTS:
        g = width / 2 + 0.6
        keepout_rect(board, min(x0, x1) - g, min(y0, y1) - g, max(x0, x1) + g, max(y0, y1) + g, 'keepout slot')


def save(board, design, path, out_dir, stackup=STACKUP):
    sync_meta(board, design, out_dir)
    board.Save(path)
    write_stackup(path, stackup)
    print('pcb: %d footprints, %d nets saved to %s' % (len(design.parts), len(design.nets()), path))


def build(design, out_dir):
    path = os.path.join(out_dir, project_board.NAME + '.kicad_pcb')
    P = place(design)
    board, nets = populate(design, P, path, 6)
    # planes: L2 and L5 GND, L4 power split (+24V, the +12V band, two 3V3_SYS islands)
    zone(board, nets['GND'], pcbnew.In1_Cu, rect(*BOARD_W), priority=0, name='GND plane L2')
    zone(board, nets['GND'], pcbnew.In4_Cu, rect(*BOARD_W), priority=0, name='GND plane L5')
    zone(board, nets['+24V'], pcbnew.In3_Cu, PLANE_24V, priority=0, clearance=0.5, name='+24V plane')
    zone(board, nets['+12V'], pcbnew.In3_Cu, PLANE_12V, priority=1, clearance=0.5, name='+12V band')
    zone(board, nets['3V3_SYS'], pcbnew.In3_Cu, rect(*ISLAND_3V3), priority=2, clearance=0.5, name='3V3_SYS MCU')
    zone(board, nets['3V3_SYS'], pcbnew.In3_Cu, rect(*ISLAND_3V3_B), priority=2, clearance=0.5, name='3V3_SYS inputs')
    edge_keepouts(board)
    silk.add(board, design, P)
    save(board, design, path, out_dir)
    return P
