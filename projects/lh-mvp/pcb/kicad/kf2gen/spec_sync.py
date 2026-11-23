"""Writes the derived sections of kf2-board.json (nets, circuit_blocks) from the design, so the spec
lists what the schematic really contains."""

import fnmatch
import json

from .model import SPEC_PATH
from .project import LOGIC_PATTERNS, NETCLASSES

BLOCK_PREFIXES = ('U', 'Q', 'K', 'L', 'D', 'F', 'SW', 'JP', 'NT')

RAILS = {
    'GND': 'single PELV 0 V (= M in data.js) of 24 V, 12 V and logic; earthed once off the board at -XD3',
    '+24V_IN': '24 V from -TB1 at X01, before the reverse-polarity MOSFET Q1',
    '+24V': '24 V after Q1: L4 plane; feeds the 24 V switches, fuse-only branches, both bucks and the logic supply',
    '+12V': 'camera rail from buck U7: VS of U24 (L4 plane region)',
    '+12V_A': 'UP rail from buck U6: F13 to X14 only (L4 plane region)',
    'VLOG': 'logic supply input after D3 and F17',
    '5V_SYS': 'LM5164 output: LDO U4, RS-485 bias',
    '3V3_SYS': 'XC6206 output: expanders, ADCs, fan controller, watchdog, mux, isolator logic side',
    '3V3_UP': '3.3 V from the UP (J1 pins 1, 17): UP-side of U5, U55',
    '3V3_PRB': 'probe supply, switched with the sensor supply (Q26)',
    'HEARTBEAT': 'GPIO15 heartbeat from the UP (J1 pin 37)',
    'WD_OK': 'watchdog state, high = heartbeat present (U60 Q)',
    'WD_TRIP': 'inverted WD_OK (Q20): forces heater on, fans 100 %, enables the UP reset counter',
}


def net_class(net):
    for name, _t, _c, _vd, _vdr, pats, _desc in NETCLASSES:
        if any(fnmatch.fnmatchcase(net, p) for p in pats):
            return name
    if any(fnmatch.fnmatchcase(net, p) for p in LOGIC_PATTERNS):
        return 'LOGIC'
    return 'Default'


def _prefix(ref):
    i = 0
    while i < len(ref) and ref[i].isalpha():
        i += 1
    return ref[:i]


def sync(design, path=SPEC_PATH):
    spec = json.load(open(path, encoding='utf-8'))
    caption = {ref: cap for sh in design.sheets for cap, refs in sh.groups for ref in refs}
    sheet_title = {s.key: s.title for s in design.sheets}
    nets = []
    for net, nodes in sorted(design.nets().items()):
        sheets = sorted({design.by_ref[r].sheet for r, _ in nodes})
        conn = ['%s.%s' % (r, n) for r, n in nodes]
        entry = {'net': net, 'class': net_class(net), 'pins': len(nodes),
                 'sheets': [sheet_title[s] for s in sheets],
                 'connects': conn if len(conn) <= 12 else conn[:12] + ['... %d more' % (len(conn) - 12)]}
        if net in RAILS:
            entry['description'] = RAILS[net]
        nets.append(entry)
    blocks = []
    for p in design.parts:
        if _prefix(p.ref) not in BLOCK_PREFIXES or p.assembly == 'none' and _prefix(p.ref) != 'JP':
            continue
        blocks.append({'ref': p.ref, 'mpn': p.mpn or p.value, 'lcsc': p.lcsc, 'footprint': p.footprint,
                       'sheet': sheet_title[p.sheet], 'function': p.desc or caption.get(p.ref, ''),
                       'fit': p.fit or 'standard',
                       'pins': [{'pin': k, 'net': v} for k, v in sorted(p.resolved.items(),
                                                                       key=lambda kv: (len(kv[0]), kv[0])) if v]})
    spec['nets'] = nets
    spec['circuit_blocks'] = blocks
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(spec, f, indent=1, ensure_ascii=True)
        f.write('\n')
    print('spec: %d nets, %d circuit blocks written to %s' % (len(nets), len(blocks), path))
