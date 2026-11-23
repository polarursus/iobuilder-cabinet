"""Sheets: power inputs with reverse-polarity protection, and the logic supply."""

from .model import Part
from .design_common import connector


def power_inputs(d):
    d.begin_sheet('power_in', 'Power inputs 24 V and 12 V', notes=[
        'X01 24 V from -TB1 and X02 12 V from -TB2 (PELV). One 0 V (M) for 24 V, 12 V and logic,',
        'earthed once off the board at -XD3.',
        'Reverse polarity: LM74700-Q1 ideal diode controller with a 60 V N-MOSFET, source on the input side.',
        'TVS: SMCJ33CA (24 V), SMBJ15CA (12 V) across each input before the MOSFET.',
    ])
    for v, x, tvs, cbulk, cc in (('24', 'X01', 'D1', 'C1', 'C2'), ('12', 'X02', 'D2', 'C3', 'C4')):
        u, q = ('U1', 'Q1') if v == '24' else ('U2', 'Q2')
        nin, nout = '+%sV_IN' % v, '+%sV' % v
        d.group('%s V input' % v)
        connector(d, x)
        d.TVS(tvs, 'SMCJ33CA' if v == '24' else 'SMBJ15CA', nin)
        d.C('1uF', nin, 'GND', size='1206')
        d.add(Part(u, 'Power_Management:LM74700', 'LM74700QDBVRQ1', 'Package_TO_SOT_SMD:SOT-23-6',
                   {'ANODE': nin, 'CATHODE': nout, 'GATE': '%s_GATE' % q, 'VCAP': '%s_VCAP' % u,
                    'EN': nin, 'GND': 'GND'}, d.sheet.key, lcsc='C2941042', mpn='LM74700QDBVRQ1', mfr='TI'))
        d.C('100nF', '%s_VCAP' % u, nin, desc='charge pump capacitor VCAP to ANODE')
        d.add(Part(q, 'kf2:NTMFS016N06CT1G', 'NTMFS5C628NLT1G', 'Package_SO:ONSemi_SO-8FL_488AA',
                   {'S': nin, 'G': '%s_GATE' % q, 'D': nout}, d.sheet.key, lcsc='C145537',
                   mpn='NTMFS5C628NLT1G', mfr='onsemi'))
        d.add(Part(cbulk, 'Device:C_Polarized', '47uF 50V', 'Capacitor_SMD:CP_Elec_8x6.5', {'1': nout, '2': 'GND'},
                   d.sheet.key, lcsc='C176689', mpn='VZH470M1HTR-0806L', mfr='Lelon'))
        d.C('10uF', nout, 'GND', size='1210', ref=cc)
        d.flag(nin)
        d.flag(nout)
    d.group('Rail indicators and test points')
    d.R('10k', '+24V', 'LED17_A')
    d.LED('LED17', 'LED17_A', 'GND', desc='+24V rail')
    d.R('4.7k', '+12V', 'LED18_A')
    d.LED('LED18', 'LED18_A', 'GND', desc='+12V rail')
    d.TP('TP1', '+24V')
    d.TP('TP2', '+12V')
    d.TP('TP6', 'GND')
    d.flag('GND')


def logic_supply(d):
    d.begin_sheet('logic_supply', 'Logic supply 5 V and 3.3 V', notes=[
        'Diode OR of +24V and +12V after the reverse-polarity stages, 1 A SMD fuse, LM5164 buck to 5 V',
        '(about 417 kHz, R_ON 30k), XC6206 LDO to 3.3 V. Nothing back-feeds the UP 3.3 V or 5 V pins.',
        'EN/UVLO 100k/20k: on above about 9 V. Output 1.2 V x (1 + 33k/10k) = 5.16 V.',
        'Ripple injection (type 3): 100k + 2.2 nF across L1, 1 nF to FB.',
    ])
    d.group('OR and fuse')
    d.add(Part('D3', 'Diode:SS210', 'SS210', 'Diode_SMD:D_SMA', {'A': '+24V', 'K': 'VLOG_IN'}, d.sheet.key,
               lcsc='C14996', mpn='SS210', mfr='MDD'))
    d.add(Part('D4', 'Diode:SS210', 'SS210', 'Diode_SMD:D_SMA', {'A': '+12V', 'K': 'VLOG_IN'}, d.sheet.key,
               lcsc='C14996', mpn='SS210', mfr='MDD'))
    d.add(Part('F17', 'Device:Fuse', '1A', 'Fuse:Fuse_1206_3216Metric', {'1': 'VLOG_IN', '2': 'VLOG'}, d.sheet.key,
               lcsc='C151135', mpn='0466001.NRHF', mfr='Littelfuse'))
    d.flag('VLOG')
    d.group('Buck 5 V')
    d.C('1uF', 'VLOG', 'GND', size='1206')
    d.C('1uF', 'VLOG', 'GND', size='1206')
    d.C('100nF', 'VLOG', 'GND')
    d.add(Part('U3', 'Regulator_Switching:LM5164DDA', 'LM5164DDAR',
               'Package_SO:HSOP-8-1EP_3.9x4.9mm_P1.27mm_EP2.41x3.1mm',
               {'VIN': 'VLOG', 'EN/UVLO': 'U3_EN', 'RON': 'U3_RON', 'FB': 'U3_FB', 'PGOOD': 'U3_PGOOD',
                'BST': 'U3_BST', 'SW': 'U3_SW', 'GND': 'GND', 'EP': 'GND'}, d.sheet.key,
               lcsc='C477928', mpn='LM5164DDAR', mfr='TI'))
    d.R('100k', 'VLOG', 'U3_EN')
    d.R('20k', 'U3_EN', 'GND')
    d.R('30k', 'U3_RON', 'GND')
    d.C('2.2nF', 'U3_BST', 'U3_SW', desc='bootstrap')
    d.add(Part('L1', 'Device:L', '47uH', 'Inductor_SMD:L_Changjiang_FNR5040S', {'1': 'U3_SW', '2': '5V_SYS'},
               d.sheet.key, lcsc='C167974', mpn='FNR5040S470MT', mfr='cjiang'))
    d.R('33k', '5V_SYS', 'U3_FB')
    d.R('10k', 'U3_FB', 'GND')
    d.R('100k', 'U3_SW', 'U3_RA', desc='ripple injection')
    d.C('2.2nF', 'U3_RA', '5V_SYS', desc='ripple injection')
    d.C('1nF', 'U3_RA', 'U3_FB', desc='ripple injection')
    d.C('10uF', '5V_SYS', 'GND', size='1210')
    d.C('10uF', '5V_SYS', 'GND', size='1210')
    d.R('10k', 'U3_PGOOD', '5V_SYS')
    d.TP('TP13', 'U3_PGOOD')
    d.flag('5V_SYS')
    d.group('LDO 3.3 V')
    d.add(Part('U4', 'Regulator_Linear:XC6206PxxxMR', 'XC6206P332MR-G', 'Package_TO_SOT_SMD:SOT-23-3',
               {'VI': '5V_SYS', 'VO': '3V3_SYS', 'GND': 'GND'}, d.sheet.key, lcsc='C5446',
               mpn='XC6206P332MR-G', mfr='Torex'))
    d.C('1uF', '5V_SYS', 'GND', size='1206')
    d.C('1uF', '3V3_SYS', 'GND', size='1206')
    d.group('Indicators and test points')
    d.R('1k', '5V_SYS', 'LED19_A')
    d.LED('LED19', 'LED19_A', 'GND', desc='5V_SYS')
    d.R('330', '3V3_SYS', 'LED20_A')
    d.LED('LED20', 'LED20_A', 'GND', desc='3V3_SYS')
    d.TP('TP3', 'VLOG')
    d.TP('TP4', '5V_SYS')
    d.TP('TP5', '3V3_SYS')
    d.TP('TP9', 'GND')
