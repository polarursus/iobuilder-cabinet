"""Sheets: PROFET+ smart high-side switches and the fused branch outputs."""

from .model import Part
from .design_common import branch, connector, fuse

# ic: (mpn, rail, [(control net, out net) per channel]); every switch is a dual BTT6030-2ERA
SWITCHES = {
    'U20': ('BTT6030-2ERA', '+24V', [('IN_SP24', '+24V_SP_SW'), ('IN_IEP', '+24V_IEP_SW')]),
    'U21': ('BTT6030-2ERA', '+24V', [('IN_SENS', '+24V_SENS_SW'), ('IN_NET', '+24V_NET_SW')]),
    'U22': ('BTT6030-2ERA', '+24V', [('IN_HEAT', '+24V_HEAT_SW'), ('IN_QA1', '+24V_QA1_SW')]),
    'U24': ('BTT6030-2ERA', '+12V', [('IN_CAM1', '+12V_CAM1_SW'), ('IN_CAM2', '+12V_CAM2_SW')]),
}
LCSC = {'BTT6030-2ERA': 'C534865'}


def profet(d, ic):
    mpn, rail, chans = SWITCHES[ic]
    d.group('%s %s' % (ic, mpn))
    pins = {'VS': rail, 'GND': '%s_GND' % ic, 'IS': 'IS_%s' % ic, 'DEN': '%s_DEN' % ic, 'DSEL': '%s_DSEL' % ic}
    for k, (src, out) in enumerate(chans):
        pins['IN%d' % k] = '%s_IN%d' % (ic, k)
        pins['OUT%d' % k] = out
    d.add(Part(ic, 'kf2:' + mpn, mpn, 'Package_SO:Infineon_PG-TSDSO-14-22', pins, d.sheet.key, lcsc=LCSC[mpn],
               mpn=mpn, mfr='Infineon'))
    d.C('100nF', rail, 'GND', desc='C_VS')
    d.R('47', '%s_GND' % ic, 'GND', desc='R_GND')
    d.flag('%s_GND' % ic)
    for k, (src, out) in enumerate(chans):
        d.R('10k', src, '%s_IN%d' % (ic, k), desc='R_IN')
    d.R('10k', 'DEN', '%s_DEN' % ic, desc='R_DEN')
    d.R('10k', 'DSEL0', '%s_DSEL' % ic, desc='R_DSEL')
    d.R('1.2k', 'IS_%s' % ic, 'GND', desc='R_IS')
    d.R('4.7k', 'IS_%s' % ic, 'IS_%s_ADC' % ic, desc='R_SENSE')
    d.C('10nF', 'IS_%s_ADC' % ic, 'GND', desc='C_SENSE (ADC hold capacitor)')
    for src, out in chans:
        d.C('10nF', out, 'GND', desc='C_OUT')


SW_NOTES = [
    'Infineon PROFET+ 24V BTT6030-2ERA (pinout checked against the datasheet, PG-TSDSO-14, tab = VS).',
    'Application circuit per the datasheet BOM: 10k in IN, DEN and DSEL; 1.2k R_IS; 4.7k R_SENSE; 10 nF at each',
    'output; 100 nF at VS. R_GND 47 ohm (datasheet example 27 ohm; the board has its own reverse-polarity',
    'stage, so the BAS21 of the reference circuit is not needed). 10 nF at the ADC input: let IS settle 1 ms.',
]


def switches_24(d):
    d.begin_sheet('sw24', '24 V switches: -KF5, dehumidifier, network, sensor supply', notes=SW_NOTES + [
        'Channels against the fuses: U20 ch0 = dehumidifier -EC2 (F11, X16), ch1 = -KF5 (F03); U21 ch0 = sensor supply (F05),',
        'ch1 = network: router -TF1 (X11.1/2) and a spare (X11.3/4) on one output (F04). MCU in reset or dead: the pulls',
        'set the defaults (network and sensor supply ON, -KF5 and dehumidifier OFF).',
    ])
    profet(d, 'U20')
    profet(d, 'U21')


def switches_safe(d):
    d.begin_sheet('sw24safe', '24 V switches with fail-safe defaults: window heater, servo contactor -QA1', notes=SW_NOTES + [
        'U22 ch0 = window-frame PTC heater (F09 T4A, X17): IN_HEAT pulled up, so the heater is ON while the MCU is in',
        'reset or dead; self-regulating PTC 15-20 W with a bimetal in the field; cold inrush up to about 8 A, so T4A.',
        'U22 ch1 = -QA1 coil (PTC F10, X18): Finder 22.74, 24 V AC/DC coil about 2.6 W (0.11 A); IN_QA1 pulled down,',
        'so the coil is OFF while the MCU is in reset or dead. The coil has its own varistor; the output clamp',
        '(VS - 70 V, EAS 85 mJ) covers it anyway.',
    ])
    profet(d, 'U22')


def switches_12(d):
    d.begin_sheet('sw12', '12 V switch: cameras', notes=SW_NOTES + [
        'U24 on +12V from X02 (-TB2): ch0 = camera 1 (F14, X10), ch1 = camera 2 / spare 12 V (F15, X13).',
        'Both default OFF.',
    ])
    profet(d, 'U24')


# branch -> (fuse ref, input net, output net, TVS)
OUTPUTS = [
    ('B01', 'F01', '+24V', '+24V_S1', 'D10'),
    ('B02', 'F02', '+24V', '+24V_S2', 'D11'),
    ('B03', 'F03', '+24V_IEP_SW', '+24V_IEP', 'D12'),
    ('B04', 'F04', '+24V_NET_SW', '+24V_NET', 'D13'),
    ('B05', 'F05', '+24V_SENS_SW', '+24V_SENS', 'D14'),
    ('B06', 'F06', '+12V', '+12V_FAN1', 'D15'),
    ('B07', 'F07', '+12V', '+12V_FAN2', 'D16'),
    ('B08', 'F08', '+24V', '+24V_FAN3', 'D17'),
    ('B09', 'F09', '+24V_HEAT_SW', '+24V_HEAT', 'D18'),
    ('B10', 'F10', '+24V_QA1_SW', '+24V_QA1', 'D19'),
    ('B11', 'F11', '+24V_SP_SW', '+24V_SP', 'D20'),
    ('B12', 'F12', '+24V', '+24V_DI', 'D21'),
    ('B13', 'F13', '+12V', '+12V_UP', 'D30'),
    ('B14', 'F14', '+12V_CAM1_SW', '+12V_CAM1', 'D31'),
    ('B15', 'F15', '+12V_CAM2_SW', '+12V_CAM2', 'D32'),
]


def outputs(d):
    d.begin_sheet('outputs', 'Branch fuses, status LEDs and power outputs', notes=[
        'Every outgoing branch: switch channel (where switched), then a resettable polymer PTC (Littelfuse',
        '1812L050/30 30 V, Bourns MF-SM150/33 33 V) or, for B03, B08, B09, B11, B13, B14 and B15, a 5x20 mm time-lag',
        'glass fuse (Littelfuse 218) in a Littelfuse 646 block with the 648 clear cover (5 A at most with it), F08 in a',
        'Schurter 0031.8201 (10 A); no one-shot SMD fuses.',
        'TVS at the connector (SMBJ33CA on 24 V, SMBJ15CA on 12 V), green LED after the fuse (lit = powered).',
        'MCU senses: BR_SENSE_A/B ladders, F13_OK, the switch current senses and the fan tachs (kf2-board.json).',
        'Fuse only (not switched): S1 safety chain and brake, S2 limit switches and drive DO, fans 1-3,',
        'DI supply, UP 12 V. Fans 1-2 (spare PC fan headers) and the UP run on +12V; fan 3, the booster on X21,',
        'on +24V through F08 T8A (up to 6.1 A).',
        'Fan, sensor and input connectors that these branches feed are on their own sheets.',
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
    for cid in ('X03', 'X10', 'X11', 'X12', 'X13', 'X14', 'X16', 'X17', 'X18'):
        connector(d, cid)
