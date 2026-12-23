"""Sheets: 24 V and 12 V inputs with EMC filter and reverse-polarity protection, and the logic supply."""

from .model import Part
from .design_common import connector, fuse

CMC = ('Filter:Choke_CommonMode_FerriteCore_1423', 'ACM12V-351-2PL-TL00', 'kf2:L_CommonModeChoke_TDK_ACM12V',
       'C24009256', 'TDK')


def _input(d, cid, raw, filt, rail, tvs, cmc, ic, fet, bulk, ychip, chassis):
    """Connector -> TVS -> common mode choke -> X and Y capacitors -> ideal diode -> bulk."""
    gnd_in = 'GND_' + cid
    c = d.spec_connector(cid)
    connector(d, cid, nets={p['pin']: gnd_in for p in c['pins'] if p['net'] == 'GND'})
    d.TVS(tvs[0], tvs[1], raw, gnd=gnd_in)
    lib, mpn, fp, lcsc, mfr = CMC
    d.add(Part(cmc, lib, mpn, fp, {'1': raw, '4': filt, '2': gnd_in, '3': 'GND'}, d.sheet.key, lcsc=lcsc,
               mpn=mpn, mfr=mfr, desc='common mode choke, 16 A, 350 ohm at 100 MHz'))
    d.flag(gnd_in)
    d.C('1uF', filt, 'GND', size='1206', desc='X capacitor')
    d.C('4.7nF 1kV', filt, chassis, size='1206', desc='Y capacitor', ref=ychip[0])
    d.C('4.7nF 1kV', 'GND', chassis, size='1206', desc='Y capacitor', ref=ychip[1])
    d.add(Part(ic, 'Power_Management:LM74700', 'LM74700QDBVRQ1', 'Package_TO_SOT_SMD:SOT-23-6',
               {'ANODE': filt, 'CATHODE': rail, 'GATE': ic + '_GATE', 'VCAP': ic + '_VCAP', 'EN': filt, 'GND': 'GND'},
               d.sheet.key, lcsc='C2941042', mpn='LM74700QDBVRQ1', mfr='TI'))
    d.C('100nF', ic + '_VCAP', filt, desc='charge pump capacitor VCAP to ANODE')
    d.add(Part(fet, 'kf2:NTMFS016N06CT1G', 'NTMFS5C628NLT1G', 'Package_SO:ONSemi_SO-8FL_488AA',
               {'S': filt, 'G': ic + '_GATE', 'D': rail}, d.sheet.key, lcsc='C145537', mpn='NTMFS5C628NLT1G',
               mfr='onsemi'))
    d.add(Part(bulk, 'Device:C_Polarized', '47uF 50V', 'Capacitor_SMD:CP_Elec_8x6.5', {'1': rail, '2': 'GND'},
               d.sheet.key, lcsc='C176689', mpn='VZH470M1HTR-0806L', mfr='Lelon'))
    d.C('10uF', rail, 'GND', size='1210')


def power_inputs(d):
    d.begin_sheet('power_in', 'Power inputs 24 V (X01) and 12 V (X02)', notes=[
        'X01 24 V from -TB1, X02 12 V from -TB2 (both PELV, current limited, no board input fuse).',
        'Each input: TVS across the terminals, TDK ACM12V-351 common mode choke (16 A), 1 uF X capacitor,',
        '4.7 nF 1 kV Y capacitors from each line to the plated mounting hole beside the stage (H7, H9: CHASSIS),',
        'LM74700-Q1 ideal diode with a 60 V N-MOSFET (reverse polarity), 47 uF + 10 uF bulk.',
        'One 0 V (M) for 24 V, 12 V and logic, earthed once off the board at -XD3; CHASSIS only RF-bonded.',
    ])
    d.group('24 V input')
    _input(d, 'X01', '+24V_IN', '+24V_F', '+24V', ('D1', 'SMCJ33CA'), 'L4', 'U1', 'Q1', 'C1', ('C3', 'C4'),
           'CHASSIS_H7')
    d.flag('+24V_IN')
    d.flag('+24V_F')
    d.flag('+24V')
    d.group('12 V input')
    _input(d, 'X02', '+12V_IN', '+12V_F', '+12V', ('D2', 'SMCJ15CA'), 'L5', 'U2', 'Q2', 'C5', ('C6', 'C7'),
           'CHASSIS_H9')
    d.flag('+12V_IN')
    d.flag('+12V_F')
    d.flag('+12V')
    d.group('Rail indicators and test points')
    d.R('10k', '+24V', 'LED17_A')
    d.LED('LED17', 'LED17_A', 'GND', desc='+24V rail')
    d.R('4.7k', '+12V', 'LED18_A')
    d.LED('LED18', 'LED18_A', 'GND', desc='+12V rail')
    d.TP('TP1', '+24V')
    d.TP('TP2', '+12V')
    d.TP('TP6', 'GND')
    d.flag('GND')


def logic_supply(d, fused=True):
    d.begin_sheet('logic_supply', 'Logic supply 5 V and 3.3 V', notes=[
        'Series Schottky from +24V (hold-up of the VLOG capacitors on supply dips)%s,' % (
            ', resettable PTC 1812L050/30' if fused else ''),
        'LM5163 buck (100 V, 0.5 A; pin-compatible with the LM5164 of rev 0.2, which JLC no longer stocks) to',
        '5 V (about 417 kHz, R_ON 30k), XC6206 LDO to 3.3 V for the MCU and the logic. Nothing back-feeds the UP.',
        'EN/UVLO 100k/20k: on above about 9 V. Output 1.2 V x (1 + 33k/10k) = 5.16 V.',
        'Ripple injection (type 3): 100k + 3.3 nF (C_A) across L1, 1 nF to FB.',
    ])
    d.group('Series diode and fuse' if fused else 'Series diode')
    d.add(Part('D3', 'Diode:SS210', 'SS210', 'Diode_SMD:D_SMA', {'A': '+24V', 'K': 'VLOG_IN' if fused else 'VLOG'}, d.sheet.key,
               lcsc='C14996', mpn='SS210', mfr='MDD'))
    if fused:
        fuse(d, 'F17', 'PTC 0.5A', 'VLOG_IN', 'VLOG')
    d.flag('VLOG')
    d.group('Buck 5 V')
    d.C('1uF', 'VLOG', 'GND', size='1206')
    d.C('1uF', 'VLOG', 'GND', size='1206')
    d.C('100nF', 'VLOG', 'GND')
    d.add(Part('U3', 'Regulator_Switching:LM5164DDA', 'LM5163DDAR',
               'Package_SO:HSOP-8-1EP_3.9x4.9mm_P1.27mm_EP2.41x3.1mm',
               {'VIN': 'VLOG', 'EN/UVLO': 'U3_EN', 'RON': 'U3_RON', 'FB': 'U3_FB', 'PGOOD': 'U3_PGOOD',
                'BST': 'U3_BST', 'SW': 'U3_SW', 'GND': 'GND', 'EP': 'GND'}, d.sheet.key,
               lcsc='C2873264', mpn='LM5163DDAR', mfr='TI'))
    d.R('100k', 'VLOG', 'U3_EN')
    d.R('20k', 'U3_EN', 'GND')
    d.R('30k', 'U3_RON', 'GND')
    d.C('2.2nF', 'U3_BST', 'U3_SW', desc='bootstrap')
    d.add(Part('L1', 'Device:L', '47uH', 'Inductor_SMD:L_Changjiang_FNR5040S', {'1': 'U3_SW', '2': '5V_SYS'},
               d.sheet.key, lcsc='C167974', mpn='FNR5040S470MT', mfr='cjiang'))
    d.R('33k', '5V_SYS', 'U3_FB')
    d.R('10k', 'U3_FB', 'GND')
    d.R('100k', 'U3_SW', 'U3_RA', desc='ripple injection')
    d.C('3.3nF', 'U3_RA', '5V_SYS', desc='ripple injection C_A')
    d.C('1nF', 'U3_RA', 'U3_FB', desc='ripple injection C_B')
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
