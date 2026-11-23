"""Small helpers for scripted copper: tracks, vias and pad lookups in the spec frame."""

import pcbnew

from .geom import from_k, to_k

MM = pcbnew.FromMM
LAYER = {'F': pcbnew.F_Cu, 'B': pcbnew.B_Cu, 'In1': pcbnew.In1_Cu, 'In2': pcbnew.In2_Cu,
         'In3': pcbnew.In3_Cu, 'In4': pcbnew.In4_Cu}


class Copper:
    def __init__(self, board):
        self.b = board
        self.fps = {fp.GetReference(): fp for fp in board.GetFootprints()}

    def net(self, name):
        n = self.b.FindNet(name)
        if n is None:
            raise KeyError(name)
        return n

    def pad(self, ref, num, index=0):
        pads = [p for p in self.fps[ref].Pads() if p.GetNumber() == str(num)]
        return from_k(pads[index].GetPosition())

    def pads(self, ref, num):
        return [from_k(p.GetPosition()) for p in self.fps[ref].Pads() if p.GetNumber() == str(num)]

    def pad_obj(self, ref, num):
        return [p for p in self.fps[ref].Pads() if p.GetNumber() == str(num)][0]

    def track(self, net, pts, width, layer='F'):
        net = self.net(net) if isinstance(net, str) else net
        for a, b in zip(pts, pts[1:]):
            if a == b:
                continue
            t = pcbnew.PCB_TRACK(self.b)
            t.SetStart(to_k(*a))
            t.SetEnd(to_k(*b))
            t.SetWidth(MM(width))
            t.SetLayer(LAYER[layer])
            t.SetNet(net)
            t.SetLocked(True)
            self.b.Add(t)

    def via(self, net, x, y, dia=0.6, drill=0.3):
        net = self.net(net) if isinstance(net, str) else net
        v = pcbnew.PCB_VIA(self.b)
        v.SetPosition(to_k(x, y))
        v.SetWidth(MM(dia))
        v.SetDrill(MM(drill))
        v.SetViaType(pcbnew.VIATYPE_THROUGH)
        v.SetLayerPair(pcbnew.F_Cu, pcbnew.B_Cu)
        v.SetNet(net)
        v.SetLocked(True)
        self.b.Add(v)
        return v

    def pos(self, ref):
        return from_k(self.fps[ref].GetPosition())

    def rot(self, ref):
        return self.fps[ref].GetOrientationDegrees()
