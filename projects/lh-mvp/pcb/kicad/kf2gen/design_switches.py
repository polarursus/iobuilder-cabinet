"""Sheets: PROFET+ smart high-side switches and the fused branch outputs."""

from .model import Part
from .design_common import branch, connector, fuse

# (ic, mpn, rail, [(expander net, out net) per channel], dsel nets)
SWITCHES = {
    'U20': ('BTT6030-2ERA', '+24V', [('IN_SP24', '+24V_SP_SW'), ('IN_IEP', '+24V_IEP_SW')], ['DSEL0']),
    'U21': ('BTT6050-2ERA', '+24V', [('IN_ETH', '+24V_ETH_SW'), ('IN_MODEM', '+24V_MODEM_SW')], ['DSEL0']),
    'U22': ('BTT6200-4ESA', '+24V', [('IN_FAN1', '+24V_FAN1_SW'), ('IN_FAN2', '+24V_FAN2_SW'),
                                     ('IN_FAN3', '+24V_FAN3_SW'), ('IN_BUS1', '+24V_BUS1_SW')],
            ['DSEL0', 'DSEL1']),
    'U23': ('BTT6200-4ESA', '+24V', [('IN_BUS2', '+24V_BUS2_SW'), ('IN_BUS3', '+24V_BUS3_SW'),
                                     ('IN_DIS', '+24V_DI_SW'), (None, None)], ['DSEL0', 'DSEL1']),
    'U24': ('BTT6030-2ERA', '+12V', [('IN_CAM2', '+12V_CAM2_SW'), ('IN_CAM1', '+12V_CAM1_SW')], ['DSEL0']),
}
LCSC = {'BTT6030-2ERA': 'C534865', 'BTT6050-2ERA': 'C3232306', 'BTT6200-4ESA': 'C534876'}


def profet(d, ic):
    mpn, rail, chans, dsels = SWITCHES[ic]
    d.group('%s %s' % (ic, mpn))
    pins = {'VS': rail, 'GND': '%s_GND' % ic, 'IS': 'IS_%s' % ic, 'DEN': '%s_DEN' % ic}
    if len(dsels) == 1:
        pins['DSEL'] = '%s_DSEL' % ic
    else:
        pins['DSEL0'] = '%s_DSEL0' % ic
        pins['DSEL1'] = '%s_DSEL1' % ic
    for k, (src, out) in enumerate(chans):
        pins['IN%d' % k] = '%s_IN%d' % (ic, k)
        pins['OUT%d' % k] = out
    d.add(Part(ic, 'kf2:' + mpn, mpn, 'Package_SO:Infineon_PG-TSDSO-14-22' if '-2' in mpn
               else 'kf2:Infineon_PG-TSDSO-24_EP', pins, d.sheet.key, lcsc=LCSC[mpn], mpn=mpn, mfr='Infineon'))
    d.C('100nF', rail, 'GND', desc='VS decoupling')
    d.R('47', '%s_GND' % ic, 'GND', desc='R_GND')
    d.flag('%s_GND' % ic)
    for k, (src, out) in enumerate(chans):
        d.R('4.7k', src or 'GND', '%s_IN%d' % (ic, k), desc='R_IN')
    d.R('4.7k', 'DEN', '%s_DEN' % ic, desc='R_DEN')
    if len(dsels) == 1:
        d.R('4.7k', 'DSEL0', '%s_DSEL' % ic, desc='R_DSEL')
    else:
        d.R('4.7k', 'DSEL0', '%s_DSEL0' % ic, desc='R_DSEL')
        d.R('4.7k', 'DSEL1', '%s_DSEL1' % ic, desc='R_DSEL')
    d.R('1.2k', 'IS_%s' % ic, 'GND', desc='R_IS')
    d.R('4.7k', 'IS_%s' % ic, 'IS_%s_ADC' % ic, desc='R_SENSE')
    d.C('10nF', 'IS_%s_ADC' % ic, 'GND', desc='C_SENSE')
    for src, out in chans:
        if out:
            d.C('10nF', out, 'GND', desc='C_OUT')


def switches_24a(d):
    d.begin_sheet('sw24a', '24 V switches: -KF5, spare, modem, Ethernet switch', notes=[
        'Infineon PROFET+ 24V. Application circuit: 4.7k in IN, DEN and DSEL; 47 ohm R_GND; 1.2k R_IS;',
        '4.7k + 10 nF to the ADC; 10 nF at each output; 100 nF at VS.',
        'Board-reset defaults come from the pull resistors at the expander U30 (sheet I/O expanders).',
        'Channels swapped against the spec for the layout (outputs face their fuses): U20 ch0 = spare 24 V,',
        'ch1 = -KF5; U21 ch0 = Ethernet switch, ch1 = modem. DSEL selects the IS channel accordingly.',
    ])
    profet(d, 'U20')
    profet(d, 'U21')


def switches_24b(d):
    d.begin_sheet('sw24b', '24 V switches: fans, RS-485 and input supplies', notes=[
        'U22: fan 1, fan 2, tower fan, bus 1 supply. U23: bus 2, bus 3, DI supply; channel 3 is a reserve',
        '(IN held low, OUT open). Fans come up ON at board power-up (draft decision).',
        'BTT6200-4ESA pin numbers and the PG-TSDSO-24 land pattern are to be verified against the datasheet.',
    ])
    profet(d, 'U22')
    profet(d, 'U23')


def switches_12(d):
    d.begin_sheet('sw12', '12 V switch: cameras', notes=[
        'U24 BTT6030-2ERA on +12V: camera 1 (X10) and camera 2 / spare 12 V (X13). Both default OFF.',
        'Channels swapped against the spec for the layout: ch0 = camera 2, ch1 = camera 1.',
    ])
    profet(d, 'U24')


# branch -> (fuse ref, input net, output net, LED, TVS, connector or None)
OUTPUTS = [
    ('B01', 'F01', '+24V', '+24V_S1', 'D10'),
    ('B02', 'F02', '+24V', '+24V_S2', 'D11'),
    ('B03', 'F03', '+24V_IEP_SW', '+24V_IEP', 'D12'),
    ('B04', 'F04', '+24V_MODEM_SW', '+24V_MODEM', 'D13'),
    ('B05', 'F05', '+24V_ETH_SW', '+24V_ETH', 'D14'),
    ('B06', 'F06', '+24V_FAN1_SW', '+24V_FAN1', 'D15'),
    ('B07', 'F07', '+24V_FAN2_SW', '+24V_FAN2', 'D16'),
    ('B08', 'F08', '+24V_FAN3_SW', '+24V_FAN3', 'D17'),
    ('B09', 'F09', '+24V_BUS1_SW', '+24V_BUS1', 'D18'),
    ('B10', 'F10', '+24V_BUS2_SW', '+24V_BUS2', 'D19'),
    ('B11', 'F11', '+24V_SP_SW', '+24V_SP', 'D20'),
    ('B12', 'F12', '+24V_DI_SW', '+24V_DI', 'D21'),
    ('B13', 'F13', '+12V', '+12V_UP', 'D30'),
    ('B14', 'F14', '+12V_CAM1_SW', '+12V_CAM1', 'D31'),
    ('B15', 'F15', '+12V_CAM2_SW', '+12V_CAM2', 'D32'),
    ('B16', 'F16', '+24V_BUS3_SW', '+24V_BUS3', 'D22'),
]


def outputs(d):
    d.begin_sheet('outputs', 'Branch fuses, status LEDs and power outputs', notes=[
        'Every outgoing branch: switch channel (where switched), 5x20 mm time-lag fuse in a Schurter OGN holder,',
        'TVS at the connector (SMBJ33CA on 24 V, SMBJ15CA on 12 V), green LED after the fuse (lit = powered).',
        'Black covers on F03, F13, F14 and F15; transparent on the others.',
        'Fan, bus and input connectors that these branches feed are on their own sheets.',
    ])
    for bid, fref, nin, nout, tvs in OUTPUTS:
        b = branch(d, bid)
        d.group('%s %s %s to %s' % (bid, fref, b['fuse']['rating'], b['connector']))
        fuse(d, fref, b['fuse']['rating'], nin, nout)
        is12 = nout.startswith('+12V')
        d.TVS(tvs, 'SMBJ15CA' if is12 else 'SMBJ33CA', nout)
        led = 'LED%d' % int(bid[1:])
        d.R('4.7k' if is12 else '10k', nout, led + '_A')
        d.LED(led, led + '_A', 'GND', desc='%s %s' % (bid, nout))
    d.group('Power output connectors')
    for cid in ('X03', 'X10', 'X11', 'X12', 'X13', 'X14', 'X15', 'X16'):
        connector(d, cid)
