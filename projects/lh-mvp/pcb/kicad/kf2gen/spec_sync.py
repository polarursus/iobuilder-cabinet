"""Writes the derived sections of a board spec (nets, circuit_blocks, the references and quantities of the parts
list) from the design, so the spec lists what the schematic really contains."""

import fnmatch
import json

from . import board
from .project import LOGIC_PATTERNS, NETCLASSES

BLOCK_PREFIXES = ('U', 'Q', 'K', 'L', 'D', 'F', 'SW', 'JP', 'NT')

RAILS = {
    'GND': 'single PELV 0 V (= M in data.js) of 24 V, 12 V and logic; earthed once off the board at -XD3',
    '+24V_IN': '24 V from -TB1 at X01, before the common mode choke L4',
    '+24V': '24 V after Q1: L4 plane; feeds the 24 V switches, fuse-only branches and the logic supply',
    '+12V_IN': '12 V from -TB2 at X02, before the common mode choke L5',
    '+12V': '12 V after Q2: L4 plane region; control PC, camera and spare 12 V (U24), PC fans (F06-F07)',
    'VLOG': 'logic supply input after D3 and F17',
    '5V_SYS': 'LM5163 output: LDO U4, CAN transceiver U56, RS-485 bias, fan ESD clamp rail',
    '3V3_SYS': 'XC6206 output: MCU, isolator logic side, pull-ups',
    '3V3_UP': '3.3 V from the UP (CN8 pins 1, 17): only the UP-alive sense',
    'VREF_2V5': 'MCU VREFBUF 2.5 V: ADC reference',
    'IN_UP': 'input of the control PC switch (U24 ch1): held high from +12V, pulled low by Q30 to cut the PC',
    'RST_REQ_L': 'restart request of the router (X19.2), low while its output is on',
    'HEARTBEAT': 'GPIO15 OS heartbeat from the UP (CN8 pin 37) to the MCU',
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


def _refs(refs):
    return ','.join(sorted(refs, key=lambda r: (_prefix(r), int(r[len(_prefix(r)):] or 0))))


def sync_parts(design, rows):
    """The parts list with the references and quantities of the design. A row keeps its price and stock; a row
    whose part left the design goes, a part without a row gets one without a price. Loose parts stay."""
    groups = {}
    for p in design.parts:
        if p.assembly != 'none':
            groups.setdefault(p.lcsc or p.mpn or p.value, []).append(p)
    fuse_of = lambda p: p.mpn.split('fuse ')[-1] if 'fuse ' in p.mpn else ''      # noqa: E731
    out, seen = [], set()
    for row in rows:
        if row['refs'].startswith('loose'):
            out.append(row)
            continue
        key = row.get('lcsc') or row.get('mpn') or row.get('value')
        parts = [p for p in groups.get(key, []) if fuse_of(p) == (row['mpn'].split('fuse ')[-1] if 'fuse ' in row['mpn'] else '')
                 and p.ref not in seen]
        if not parts:
            continue
        seen.update(p.ref for p in parts)
        out.append(dict(row, refs=_refs(p.ref for p in parts), qty_per_board=len(parts)))
    for key, parts in groups.items():
        left = [p for p in parts if p.ref not in seen]
        if left:
            p = left[0]
            out.append({'refs': _refs(q.ref for q in left), 'qty_per_board': len(left), 'mpn': p.mpn or p.value,
                        'value': p.value, 'footprint': p.footprint.split(':')[-1], 'lcsc': p.lcsc})
    return out


def parts_cost(rows):
    """Sum of the priced rows and the references without a price."""
    total = sum(r['qty_per_board'] * r['unit_price_usd_qty1'] for r in rows if r.get('unit_price_usd_qty1'))
    return round(total, 2), [r['refs'] for r in rows if not r.get('unit_price_usd_qty1')]


def sync(design, rails=RAILS, sections=None):
    path = board.SPEC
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
        if net in rails:
            entry['description'] = rails[net]
        elif net.startswith('CHASSIS_H'):
            entry['description'] = ('plated mounting hole %s on the mounting plate (CHASSIS, one net per hole: the plate '
                                    'joins them); RF bond to GND by 4.7 nF 1 kV' % net[8:])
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
    spec['parts'] = sync_parts(design, spec.get('parts', []))
    cost, unpriced = parts_cost(spec['parts'])
    spec['cost_summary'] = dict(spec.get('cost_summary', {}), board_parts_usd_qty1=cost, parts_without_price=unpriced)
    (sections or kf2_sections)(design, spec)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(spec, f, indent=1, ensure_ascii=True)
        f.write('\n')
    print('spec: %d nets, %d circuit blocks written to %s' % (len(nets), len(blocks), path))


def kf2_sections(design, spec):
    spec['mcu'] = _mcu_map(design)
    spec['header_40pin'] = _cn8_map(spec.get('header_40pin', {}))


def _mcu_map(design):
    from .design_mcu import MCU_REF, MCU_PINS, MCU_AF, PULL_UP, PULL_DOWN
    part = design.by_ref[MCU_REF]
    rows = []
    for num, net in sorted(part.resolved.items(), key=lambda kv: int(kv[0])):
        name = next((k for k, v in MCU_PINS.items() if v == net and k in MCU_AF), None)
        if net is None or name is None:
            continue
        default = ('pull-up 10k: ON / high while the MCU is in reset' if net in PULL_UP else
                   'pull-down: OFF / low while the MCU is in reset' if net in PULL_DOWN else '')
        port = {'PA9/UCPD1_DBCC1': 'PA9', 'PA10/UCPD1_DBCC2': 'PA10', 'PA9/PA11': 'PA11', 'PA10/PA12': 'PA12'}.get(name, name)
        rows.append({'pin': int(num), 'port': port, 'net': net, 'function': MCU_AF[name], 'reset_default': default})
    return {'part': 'STM32G0B1RET6 (LQFP-64, LCSC C2829307)', 'ref': MCU_REF,
            'clock': 'Y1 16 MHz crystal (HSE) for the CAN bit timing, HSI16 for the bootloader; USART2 115200 8N1 for the bootloader recovery, firmware free',
            'bootloader': {
                'decision': 'user 2026-11-23: our own bootloader on the MCU (MCUboot)',
                'flash': 'MCUboot in the first pages, write-protected by WRP1A; two image slots (A/B) with '
                         'trial boot and revert; only images signed with our key are booted or accepted',
                'option_bytes': 'nBOOT_SEL = 1 and nBOOT0 = 1 (always boot from main flash, the BOOT0 pin is '
                                'ignored); WRP1A over the MCUboot pages; RDP stays level 0 so SWD keeps working on '
                                'the bench; BOOT_LOCK not set',
                'first_programming': 'a blank part boots the ROM loader (empty check): SWD on J5 or USART2 from '
                                     'the UP, then MCUboot, the signed image and the option bytes',
                'recovery': 'the UP holds CN8 29 (GPIO11, MCU_RECOVERY_REQ) high and pulses CN8 31 (reset); '
                            'MCUboot reads PA14 in its input register at reset (pin left in SWCLK mode) and, '
                            'when it is held high for 50 ms of samples, serves serial recovery (SMP over USART2 '
                            'PA2/PA3, CN8 10/8) for signed images only; with no valid request within 10 s it boots '
                            'the current image',
                'default': 'PA14 10k to M (plus the SWCLK pull-down) and 100k to M on the UP side: normal boot '
                           'when the UP is off or leaves pin 29 floating',
                'swd': 'J5 drives SWCLK through the 10k and the 1k to the UP; a debugger overrides the UP line; '
                       'SWD clocking reads as a toggling level, never a 50 ms steady high'},
            'reset': 'PF2-NRST: 100 nF to M; the UP pulses it through 100 nF + Q27 (CN8 pin 31), never holds it',
            'adc_reference': 'VREFBUF 2.5 V on VREF+ (1 uF + 100 nF)',
            'pins': rows}


def _cn8_map(old):
    from .design_mcu import CN8, socket_pad
    use = {'3V3_UP': 'UP 3.3 V: UP-alive sense only (10k into PC2)', 'UP_TXD': 'UP UART TX -> 1k -> MCU USART2_RX PA3',
           'UP_RXD': 'UP UART RX <- 1k <- MCU USART2_TX PA2',
           'MCU_RECOVERY_REQ': 'UP GPIO11 -> 1k -> PA14 (SWCLK): held high at reset = bootloader recovery',
           'MCU_RST_REQ': 'UP GPIO12 rising edge -> 100 nF -> Q27 -> MCU NRST pulse (about 10 ms)',
           'HEARTBEAT': 'UP GPIO15 OS heartbeat -> 1k -> MCU PC3', 'GND': ''}
    sig = {p['pin']: p.get('up_signal', '') for p in old.get('pins', [])}
    pins = [{'pin': n, 'up_signal': sig.get(n, ''), 'socket_pad': socket_pad(n),
             'board_net': CN8.get(n, 'NC'), 'use': use.get(CN8.get(n), 'not connected')} for n in range(1, 41)]
    return {'connector': 'UP CN8 plugs straight into J1 (UP upside down); the socket footprint is the mirror of a header, so with J1 turned 180 deg socket pad k = UP pin k',
            'source': old.get('source', ''), 'logic_level': old.get('logic_level', ''), 'pins': pins}
