"""Sheets: PROFET+ smart high-side switches and the fused branch outputs."""

from .model import Part
from .design_common import branch, connector, fuse

# ic: (mpn, rail, [(control net, out net) per channel]); every switch is a dual BTT6030-2ERA
SWITCHES = {
    'U20': ('BTT6030-2ERA', '+24V', [('IN_SP24', '+24V_SP_SW'), ('IN_IEP', '+24V_IEP_SW')]),
    'U21': ('BTT6030-2ERA', '+24V', [('IN_SENS', '+24V_SENS_SW'), ('IN_NET', '+24V_NET_SW')]),
    'U24': ('BTT6030-2ERA', '+12V', [('IN_CAM', '+12V_CAM_SW'), ('IN_UP', '+12V_UP_SW')]),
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
        'set the defaults (network, sensor supply and -KF5 ON, dehumidifier OFF). Switching a channel off and on again is',
        'the restart of the device behind it; -KF5 starts by itself when its supply returns (Auto power on switch: Enable).',
    ])
    profet(d, 'U20')
    profet(d, 'U21')


def switches_12(d):
    d.begin_sheet('sw12', '12 V switch: camera with the spare 12 V output, control PC', notes=SW_NOTES + [
        'U24 on +12V from X02 (-TB2): ch0 = camera (F14, X10) and the spare 12 V output (F15, X13), default ON;',
        'ch1 = control PC -KF1 (F13, X14), so that a hung PC can be cut from its supply and started again.',
        'IN_UP is held high by a divider from +12V itself (10k / 4.7k, 3.8 V at 12 V), not by the MCU or 3V3_SYS: the PC',
        'stays on with the MCU in reset, unprogrammed or dead. Only Q30, driven by the MCU, pulls it low.',
        'The PC starts by itself when the supply returns: UP jumper JP1 in the AT position.',
    ])
    profet(d, 'U24')
    d.group('Cut of the control PC supply')
    d.R('10k', '+12V', 'IN_UP', desc='holds the PC on')
    d.R('4.7k', 'IN_UP', 'GND')
    d.NMOS('Q30', 'UP_OFF_DRV', 'IN_UP')


# branch -> (fuse ref, input net, output net, TVS)
OUTPUTS = [
    ('B03', 'F03', '+24V_IEP_SW', '+24V_IEP', 'D12'),
    ('B04', 'F04', '+24V_NET_SW', '+24V_NET', 'D13'),
    ('B05', 'F05', '+24V_SENS_SW', '+24V_SENS', 'D14'),
    ('B06', 'F06', '+12V', '+12V_FAN1', 'D15'),
    ('B07', 'F07', '+12V', '+12V_FAN2', 'D16'),
    ('B08', 'F08', '+24V', '+24V_FAN3', 'D17'),
    ('B11', 'F11', '+24V_SP_SW', '+24V_SP', 'D20'),
    ('B12', 'F12', '+24V', '+24V_DI', 'D21'),
    ('B13', 'F13', '+12V_UP_SW', '+12V_UP', 'D30'),
    ('B14', 'F14', '+12V_CAM_SW', '+12V_CAM', 'D31'),
    ('B15', 'F15', '+12V_CAM_SW', '+12V_SPARE', 'D32'),
]


def outputs(d):
    d.begin_sheet('outputs', 'Branch fuses, status LEDs and power outputs', notes=[
        'Every outgoing branch: switch channel (where switched), then a resettable polymer PTC (Littelfuse',
        '1812L050/30 30 V, Bourns MF-SM150/33 33 V) or, for B03, B08, B11, B13, B14 and B15, a 5x20 mm time-lag',
        'glass fuse (Littelfuse 218) in a Littelfuse 646 block with the 648 clear cover (5 A at most with it), F08 in a',
        'Schurter 0031.8201 (10 A); no one-shot SMD fuses.',
        'TVS at the connector (SMBJ33CA on 24 V, SMBJ15CA on 12 V), green LED after the fuse (lit = powered).',
        'MCU senses: BR_SENSE_A/B ladders, F13_OK, the switch current senses and the fan tachs (kf2-board.json).',
        'Fuse only (not switched): fans 1-3 and the DI supply. No safety function on this board: the emergency stop works on',
        'the STO inputs of the drive, fed from -TB1 in the cabinet. The two PC fan headers run on +12V, the booster (fan 3,',
        'X21) on +24V through F08 T8A (up to 6.1 A).',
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
    for cid in ('X10', 'X11', 'X12', 'X13', 'X14', 'X16'):
        connector(d, cid)
