"""Sheet: the two 12 V bucks made on the board from +24V (UP rail and camera rail)."""

from .model import Part

# (ic, fuse, diode, inductor, crowbar TVS, output net, prefix of the local nets, load)
BUCKS = [
    ('U6', 'F18', 'D5', 'L2', 'D33', '+12V_A', 'U6', '-KF1 UP Squared 7100 via F13 (X14)'),
    ('U7', 'F19', 'D6', 'L3', 'D34', '+12V', 'U7', 'cameras via U24 (X10, X13)'),
]


def buck(d, ic, fref, dref, lref, tvs, vout, n, load):
    d.group('%s 12 V for %s' % (ic, load))
    vin = '%s_VIN' % n
    d.add(Part(fref, 'Device:Fuse', '5A', 'Fuse:Fuse_1206_3216Metric', {'1': '+24V', '2': vin}, d.sheet.key,
               lcsc='C57525', mpn='0466005.NRHF', mfr='Littelfuse',
               desc='input fuse: opens when the high-side switch fails short and the TVS clamps the output'))
    d.C('10uF', vin, 'GND', size='1210')
    d.C('10uF', vin, 'GND', size='1210')
    d.C('100nF', vin, 'GND')
    d.add(Part(ic, 'Regulator_Switching:TPS54560BDDA', 'TPS54560BDDAR',
               'Package_SO:Texas_R-PDSO-G8_EP2.95x4.9mm_Mask2.4x3.1mm_ThermalVias',
               {'VIN': vin, 'EN': '%s_EN' % n, 'RT/CLK': '%s_RT' % n, 'FB': '%s_FB' % n, 'COMP': '%s_COMP' % n,
                'BOOT': '%s_BOOT' % n, 'SW': '%s_SW' % n, 'GND': 'GND'}, d.sheet.key,
               lcsc='C1850354', mpn='TPS54560BDDAR', mfr='TI'))
    d.R('470k', vin, '%s_EN' % n, desc='UVLO: start about 17.7 V')
    d.R('33k', '%s_EN' % n, 'GND', desc='UVLO: stop about 15.7 V')
    d.R('220k', '%s_RT' % n, 'GND', desc='f_sw = 92471 x 220^-0.991 = about 440 kHz')
    d.C('100nF', '%s_BOOT' % n, '%s_SW' % n, desc='bootstrap')
    d.add(Part(dref, 'Device:D_Schottky', 'B560C', 'Diode_SMD:D_SMC', {'1': '%s_SW' % n, '2': 'GND'}, d.sheet.key,
               lcsc='C85100', mpn='B560C-13-F', mfr='Diodes Inc'))
    d.add(Part(lref, 'Device:L', '10uH', 'Inductor_SMD:L_Bourns_SRP1245A', {'1': '%s_SW' % n, '2': vout},
               d.sheet.key, lcsc='C840531', mpn='SRP1265A-100M', mfr='Bourns',
               desc='10 uH, 10 A Irms, 15.5 A Isat, 13.5 x 12.5 x 6.5 mm (land pattern as SRP1245A)'))
    for _ in range(4):
        d.C('10uF', vout, 'GND', size='1210')
    d.R('47k', vout, '%s_FB' % n, desc='0.8 V x (1 + 47k/3.3k) = 12.19 V')
    d.R('3.3k', '%s_FB' % n, 'GND')
    d.R('10k', '%s_COMP' % n, '%s_CZ' % n, desc='R_COMP')
    d.C('10nF', '%s_CZ' % n, 'GND', desc='C_COMP')
    d.C('100pF', '%s_COMP' % n, 'GND', desc='C_HF')
    d.TVS(tvs, 'SMBJ15CA', vout)
    d.flag(vout)
    d.flag(vin)


def bucks(d):
    d.begin_sheet('buck12', '12 V supplies from 24 V: UP rail and camera rail', notes=[
        'Two TPS54560B (60 V, 5 A, current mode, about 440 kHz) with B560C catch diodes and 10 uH SRP1265A.',
        'U6 feeds only the UP (+12V_A, F13 T5A, X14; UP up to about 3.1 A). U7 feeds the cameras (+12V,',
        'U24, F14/F15; about 1.25 A each). A camera fault cannot pull the UP supply down.',
        'UVLO 470k/33k: start about 17.7 V, stop about 15.7 V. Output 0.8 V x (1 + 47k/3.3k) = 12.19 V.',
        'Compensation 10k + 10 nF, 100 pF: crossover about 23 kHz with 4 x 10 uF 50 V X7R (about 7 uF each at 12 V).',
        'Fail-short of the high-side switch: SMBJ15CA on the output conducts and the 5 A SMD fuse opens.',
    ])
    for row in BUCKS:
        buck(d, *row)
    d.group('Rail indicators and test points')
    d.R('4.7k', '+12V', 'LED18_A')
    d.LED('LED18', 'LED18_A', 'GND', desc='+12V camera rail')
    d.R('4.7k', '+12V_A', 'LED22_A')
    d.LED('LED22', 'LED22_A', 'GND', desc='+12V_A UP rail')
    d.TP('TP2', '+12V')
    d.TP('TP25', '+12V_A')
