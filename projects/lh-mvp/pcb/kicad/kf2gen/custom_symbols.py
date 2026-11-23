"""Project symbols that the KiCad 9 libraries do not have.

Pin numbers checked against the datasheets: BTT6030-2ERA (Infineon Rev 1.00, table 2),
TCA6416A (SCPS194), TCA4307 (DGK, figure 4-1), TLA2528 (SBAS961A, RTE pin functions),
AQY212GS (Panasonic GU SOP4: 1 LED anode, 2 LED cathode, 3/4 output).
"""

import os

from .sexpr import Q, dump

G = 2.54


def _font():
    return ['effects', ['font', ['size', 1.27, 1.27]]]


def _prop(name, value, x, y, hide=False, justify=None):
    eff = _font()
    if justify:
        eff.append(['justify', justify])
    if hide:
        eff.append(['hide', 'yes'])
    return ['property', Q(name), Q(value), ['at', x, y, 0], eff]


def _pin(num, name, etype, x, y, angle, hide=False):
    p = ['pin', etype, 'line', ['at', x, y, angle], ['length', G]]
    if hide:
        p.append(['hide', 'yes'])
    p += [['name', Q(name), _font()], ['number', Q(str(num)), _font()]]
    return p


def box_symbol(name, ref, footprint, desc, left, right, top=(), bottom=(), width=None, datasheet=''):
    """left/right/top/bottom: lists of (number, name, etype) or None for a gap."""
    rows = max(len(left), len(right), 1)
    half_h = (rows + 1) * G / 2.0
    half_h = round(half_h / G + 0.49) * G
    if width is None:
        longest = max([len(p[1]) for p in list(left) + list(right) if p] + [4])
        width = max(4, int((longest * 1.1 * 2 + 4) / G + 1)) * G
        cols = max(len(top), len(bottom))
        width = max(width, (cols + 1) * G)
    half_w = round(width / 2 / G) * G
    items = []
    y0 = half_h - G
    for i, p in enumerate(left):
        if p:
            items.append(_pin(p[0], p[1], p[2], -half_w - G, y0 - i * G, 0))
    for i, p in enumerate(right):
        if p:
            items.append(_pin(p[0], p[1], p[2], half_w + G, y0 - i * G, 180))
    for seq, ypos, ang in ((top, half_h + G, 270), (bottom, -half_h - G, 90)):
        n = len(seq)
        for i, p in enumerate(seq):
            if p:
                x = (i - (n - 1) / 2.0) * G
                x = round(x / G) * G
                items.append(_pin(p[0], p[1], p[2], x, ypos, ang))
    body = ['symbol', Q(name + '_0_1'),
            ['rectangle', ['start', -half_w, half_h], ['end', half_w, -half_h],
             ['stroke', ['width', 0.254], ['type', 'default']], ['fill', ['type', 'background']]]]
    unit = ['symbol', Q(name + '_1_1')] + items
    return ['symbol', Q(name), ['pin_names', ['offset', 1.016]], ['exclude_from_sim', 'no'],
            ['in_bom', 'yes'], ['on_board', 'yes'],
            _prop('Reference', ref, -half_w, half_h + 1.27, justify='left'),
            _prop('Value', name, half_w, half_h + 1.27, justify='right'),
            _prop('Footprint', footprint, 0, -half_h - 5, hide=True),
            _prop('Datasheet', datasheet, 0, -half_h - 7.5, hide=True),
            _prop('Description', desc, 0, -half_h - 10, hide=True),
            body, unit]


def power_symbol(net, ground=False):
    """Global power symbol; net name = value = hidden pin name."""
    if ground:
        gfx = ['polyline', ['pts', ['xy', 0, 0], ['xy', 0, -1.27], ['xy', 1.27, -1.27], ['xy', 0, -2.54],
                            ['xy', -1.27, -1.27], ['xy', 0, -1.27]],
               ['stroke', ['width', 0], ['type', 'default']], ['fill', ['type', 'none']]]
        val_at = (0, -3.81)
        pin = _pin(1, net, 'power_in', 0, 0, 270, hide=True)
        pin[3] = ['length', 0]
    else:
        gfx = ['polyline', ['pts', ['xy', -0.762, 1.27], ['xy', 0, 2.54], ['xy', 0.762, 1.27]],
               ['stroke', ['width', 0], ['type', 'default']], ['fill', ['type', 'none']]]
        gfx2 = ['polyline', ['pts', ['xy', 0, 0], ['xy', 0, 2.54]],
                ['stroke', ['width', 0], ['type', 'default']], ['fill', ['type', 'none']]]
        val_at = (0, 3.556)
        pin = _pin(1, net, 'power_in', 0, 0, 90, hide=True)
        pin[3] = ['length', 0]
    body = ['symbol', Q(net + '_0_1'), gfx] + ([] if ground else [gfx2])
    unit = ['symbol', Q(net + '_1_1'), pin]
    return ['symbol', Q(net), ['power'], ['pin_numbers', ['hide', 'yes']], ['pin_names', ['offset', 0], ['hide', 'yes']],
            ['exclude_from_sim', 'no'], ['in_bom', 'yes'], ['on_board', 'yes'],
            _prop('Reference', '#PWR', 0, -6.35, hide=True),
            _prop('Value', net, val_at[0], val_at[1]),
            _prop('Footprint', '', 0, 0, hide=True),
            _prop('Datasheet', '', 0, 0, hide=True),
            _prop('Description', 'Power symbol of net ' + net, 0, 0, hide=True),
            body, unit]


PIN_IN, PIN_OUT, PIN_BI, PIN_PWR, PIN_PAS, PIN_OC, PIN_NC = (
    'input', 'output', 'bidirectional', 'power_in', 'passive', 'open_collector', 'no_connect')


def profet_dual(name):
    return box_symbol(
        name, 'U', 'Package_SO:Infineon_PG-TSDSO-14-22',
        'PROFET+ 24V smart high-side switch, dual channel, PG-TSDSO-14, exposed pad = VS. '
        'Pinout per the datasheet table 2: 1 GND, 2 IN0, 3 DEN, 4 IS, 5 DSEL, 6 IN1, 7/11 NC, 8-10 OUT1, 12-14 OUT0.',
        left=[(2, 'IN0', PIN_IN), (6, 'IN1', PIN_IN), None, (3, 'DEN', PIN_IN), (5, 'DSEL', PIN_IN), None,
              (4, 'IS', PIN_OUT), (7, 'NC', PIN_NC)],
        right=[(12, 'OUT0', PIN_PAS), (13, 'OUT0', PIN_PAS), (14, 'OUT0', PIN_PAS), None,
               (8, 'OUT1', PIN_PAS), (9, 'OUT1', PIN_PAS), (10, 'OUT1', PIN_PAS), (11, 'NC', PIN_NC)],
        top=[(15, 'VS', PIN_PWR)], bottom=[(1, 'GND', PIN_PWR)], width=15.24,
        datasheet='https://www.infineon.com/')


def tca6416a():
    return box_symbol(
        'TCA6416APWR', 'U', 'Package_SO:TSSOP-24_4.4x7.8mm_P0.65mm',
        'TI TCA6416A 16-bit I2C I/O expander with reset, dual supply, TSSOP-24',
        left=[(23, 'SDA', PIN_BI), (22, 'SCL', PIN_IN), (1, '~{INT}', PIN_OC), (3, '~{RESET}', PIN_IN),
              (21, 'ADDR', PIN_IN), None, None, None, None, None, None, None, None, None, None, None, None],
        right=[(4, 'P00', PIN_BI), (5, 'P01', PIN_BI), (6, 'P02', PIN_BI), (7, 'P03', PIN_BI),
               (8, 'P04', PIN_BI), (9, 'P05', PIN_BI), (10, 'P06', PIN_BI), (11, 'P07', PIN_BI), None,
               (13, 'P10', PIN_BI), (14, 'P11', PIN_BI), (15, 'P12', PIN_BI), (16, 'P13', PIN_BI),
               (17, 'P14', PIN_BI), (18, 'P15', PIN_BI), (19, 'P16', PIN_BI), (20, 'P17', PIN_BI)],
        top=[(2, 'VCCI', PIN_PWR), (24, 'VCCP', PIN_PWR)], bottom=[(12, 'GND', PIN_PWR)],
        width=15.24, datasheet='https://www.ti.com/lit/ds/symlink/tca6416a.pdf')


def tca4307():
    return box_symbol(
        'TCA4307DGKR', 'U', 'Package_SO:VSSOP-8_3x3mm_P0.65mm',
        'TI TCA4307 hot-swappable I2C buffer with stuck-bus recovery, VSSOP-8 (DGK pinout checked).',
        left=[(6, 'SDAIN', PIN_BI), (3, 'SCLIN', PIN_BI), None, (1, 'EN', PIN_IN)],
        right=[(7, 'SDAOUT', PIN_BI), (2, 'SCLOUT', PIN_BI), None, (5, 'READY', PIN_OC)],
        top=[(8, 'VCC', PIN_PWR)], bottom=[(4, 'GND', PIN_PWR)], width=22.86,
        datasheet='https://www.ti.com/lit/ds/symlink/tca4307.pdf')


def tla2528():
    return box_symbol(
        'TLA2528IRTER', 'U', 'Package_DFN_QFN:WQFN-16-1EP_3x3mm_P0.5mm_EP1.68x1.68mm',
        'TI TLA2528 8-channel 12-bit I2C ADC/GPIO, WQFN-16 (RTE). Pinout per SBAS961A; ADDR: resistor from '
        'DECAP (R1) or to GND (R2), open = 0x10; NC must stay open; thermal pad to GND.',
        left=[(15, 'AIN0', PIN_IN), (16, 'AIN1', PIN_IN), (1, 'AIN2', PIN_IN), (2, 'AIN3', PIN_IN),
              (3, 'AIN4', PIN_IN), (4, 'AIN5', PIN_IN), (5, 'AIN6', PIN_IN), (6, 'AIN7', PIN_IN)],
        right=[(14, 'SDA', PIN_BI), (13, 'SCL', PIN_IN), (11, 'ADDR', PIN_IN), None, (8, 'DECAP', PIN_PAS),
               (12, 'NC', PIN_NC)],
        top=[(7, 'AVDD', PIN_PWR), (10, 'DVDD', PIN_PWR)], bottom=[(9, 'GND', PIN_PWR), (17, 'EP', PIN_PAS)],
        width=15.24, datasheet='https://www.ti.com/lit/ds/symlink/tla2528.pdf')


def lvc1g123():
    return box_symbol(
        '74LVC1G123', 'U', 'Package_SO:SSOP-8_2.95x2.8mm_P0.65mm',
        'TI SN74LVC1G123 retriggerable monostable, single unit with supply pins (DCT/DCU pinout: 1 ~A, 2 B, '
        '3 ~CLR, 4 GND, 5 Q, 6 Cext, 7 Rext/Cext, 8 VCC). t_w = R x C; R from Rext/Cext to VCC, C between pins 7 and 6.',
        left=[(2, 'B', PIN_IN), (1, '~{A}', PIN_IN), (3, '~{CLR}', PIN_IN)],
        right=[(5, 'Q', PIN_OUT), (7, 'Rext/Cext', PIN_PAS), (6, 'Cext', PIN_PAS)],
        top=[(8, 'VCC', PIN_PWR)], bottom=[(4, 'GND', PIN_PWR)], width=27.94,
        datasheet='https://www.ti.com/lit/ds/symlink/sn74lvc1g123.pdf')


def lvc1g74():
    return box_symbol(
        '74LVC1G74', 'U', 'Package_SO:VSSOP-8_2.3x2mm_P0.5mm',
        'TI SN74LVC1G74 D flip-flop with clear and preset, single unit with supply pins (DCT/DCU pinout: '
        '1 CLK, 2 D, 3 ~Q, 4 GND, 5 Q, 6 ~CLR, 7 ~PRE, 8 VCC).',
        left=[(2, 'D', PIN_IN), (1, 'CLK', PIN_IN), (7, '~{PRE}', PIN_IN), (6, '~{CLR}', PIN_IN)],
        right=[(5, 'Q', PIN_OUT), None, (3, '~{Q}', PIN_OUT)],
        top=[(8, 'VCC', PIN_PWR)], bottom=[(4, 'GND', PIN_PWR)], width=15.24,
        datasheet='https://www.ti.com/lit/ds/symlink/sn74lvc1g74.pdf')


def aqy212gs():
    return box_symbol(
        'AQY212GS', 'K', 'kf2:Panasonic_SOP-4_GS',
        'Panasonic PhotoMOS AQY212GS, 60 V 1 A, SOP4 (GS). Pinout 1 LED+, 2 LED-, 3/4 output.',
        left=[(1, 'LED+', PIN_PAS), None, (2, 'LED-', PIN_PAS)],
        right=[(4, 'OUT', PIN_PAS), None, (3, 'OUT', PIN_PAS)], width=10.16,
        datasheet='https://industrial.panasonic.com/')


POWER_NETS = ['3V3_SYS', '5V_SYS', '3V3_UP', 'VLOG', '3V3_PRB']
GROUND_NETS = ['AGND']


# KiCad library symbols whose descriptions carry non-ASCII signs: kept here as ASCII copies
STD_COPIES = ('Transistor_FET:NTMFS016N06CT1G', 'Sensor_Humidity:SHT4x', 'Interface_UART:THVD1450DR',
              '74xx:74HC4060')


def build_library(path):
    from .schematic import ascii_text
    from .symlib import flat_symbol
    syms = [profet_dual('BTT6030-2ERA'), tca6416a(), tca4307(), tla2528(), lvc1g123(), lvc1g74(), aqy212gs()]
    syms += [flat_symbol(lib_id) for lib_id in STD_COPIES]
    syms += [power_symbol(n) for n in POWER_NETS]
    syms += [power_symbol(n, ground=True) for n in GROUND_NETS]
    tree = ['kicad_symbol_lib', ['version', 20241209], ['generator', Q('kf2gen')],
            ['generator_version', Q('9.0')]] + syms
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(ascii_text(dump(tree)) + '\n')
