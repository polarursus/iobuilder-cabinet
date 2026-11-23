"""Sheet: hardware watchdog on the UP heartbeat, fail-safe gates and the periodic UP reset."""

from .model import Part

FP_123 = 'Package_SO:SSOP-8_2.95x2.8mm_P0.65mm'
FP_SOT353 = 'Package_TO_SOT_SMD:SOT-353_SC-70-5'


def _oneshot(d, ref, b, clr, q, rext, cext, cext_size, desc):
    d.add(Part(ref, 'kf2:74LVC1G123', 'SN74LVC1G123DCTR', FP_123,
               {'1': 'GND', '2': b, '3': clr, '4': 'GND', '5': q, '6': '%s_CX' % ref, '7': '%s_RC' % ref,
                '8': '3V3_SYS'}, d.sheet.key, lcsc='C123302', mpn='SN74LVC1G123DCTR', mfr='TI', desc=desc))
    d.C('100nF', '3V3_SYS', 'GND')
    d.R(rext, '3V3_SYS', '%s_RC' % ref, desc='R_ext (pin 7 to VCC)')
    d.C(cext, '%s_RC' % ref, '%s_CX' % ref, size=cext_size, desc='C_ext between Rext/Cext (+) and Cext')


def watchdog(d):
    d.begin_sheet('watchdog', 'Hardware watchdog: heartbeat, fail-safe gates, periodic UP reset', notes=[
        'No MCU. U60 74LVC1G123 retriggerable one-shot on the rising edges of GPIO15 HEARTBEAT (the IO Builder',
        'server toggles it). Q = WD_OK stays high while edges come at least every t_w = R x C = 220k x 22 uF',
        '(about 14 uF at 3.3 V bias): about 3 s, between about 2 and 4.5 s over tolerance. Power-up reset of the',
        '123 starts with Q low: the board comes up TRIPPED. HEARTBEAT has a 100k pull-down: no edges = trip.',
        'Tripped (WD_OK low, WD_TRIP high): -QA1 coil off (U61 AND), heater forced on (U64 OR), fan PWM forced',
        'to 100 % (Q21-Q23 on the fan sheet). Network, sensor supply, DI supply and every expander state stay.',
        'U62 74HC4060 counts while tripped (MR = WD_OK), RC oscillator 1/(2.2 x 47k x 100 nF) = about 97 Hz:',
        'Q14 rises after 8192 periods (about 85 s) and then every 16384 periods (about 170 s). Each rise fires',
        'U63 (220k x 1 uF, about 0.2 s), Q24 pulls UP_RESET (J4 to UP CN17) low. While WD_OK is high the counter',
        'and U63 are held cleared, so a running server never sees a reset.',
    ])
    d.group('Heartbeat watchdog')
    d.R('1k', 'HEARTBEAT', 'HB_IN')
    d.R('100k', 'HB_IN', 'GND', desc='no heartbeat = no edges')
    _oneshot(d, 'U60', 'HB_IN', '3V3_SYS', 'WD_OK', '220k', '22uF', '0805', 'heartbeat watchdog, t_w about 3 s')
    d.NMOS('Q20', 'WD_OK', 'WD_TRIP')
    d.R('10k', 'WD_TRIP', '3V3_SYS', desc='WD_TRIP = NOT WD_OK')
    d.R('1k', 'WD_OK', 'LED23_A')
    d.LED('LED23', 'LED23_A', 'GND', desc='WD OK')
    d.TP('TP26', 'WD_TRIP')
    d.TP('TP27', 'HB_IN')
    d.group('Fail-safe gates')
    d.add(Part('U61', '74xGxx:74LVC1G08', '74LVC1G08GW', FP_SOT353,
               {'1': 'IN_QA1', '2': 'WD_OK', '3': 'GND', '4': 'QA1_CMD', '5': '3V3_SYS'}, d.sheet.key,
               lcsc='C12512', mpn='74LVC1G08GW,125', mfr='Nexperia', desc='-QA1 coil = IN_QA1 AND WD_OK'))
    d.C('100nF', '3V3_SYS', 'GND')
    d.add(Part('U64', '74xGxx:74LVC1G32', '74LVC1G32GW', FP_SOT353,
               {'1': 'IN_HEAT', '2': 'WD_TRIP', '3': 'GND', '4': 'HEAT_CMD', '5': '3V3_SYS'}, d.sheet.key,
               lcsc='C12516', mpn='74LVC1G32GW,125', mfr='Nexperia', desc='heater = IN_HEAT OR WD_TRIP'))
    d.C('100nF', '3V3_SYS', 'GND')
    d.group('Periodic UP reset while tripped')
    d.add(Part('U62', 'kf2:74HC4060', '74HC4060D', 'Package_SO:SOIC-16_3.9x9.9mm_P1.27mm',
               {'16': '3V3_SYS', '8': 'GND', '12': 'WD_OK', '11': 'U62_RS', '10': 'U62_RT', '9': 'U62_CT',
                '3': 'RST_TICK', '7': None, '5': None, '4': None, '6': None, '14': None, '13': None, '15': None,
                '1': None, '2': None}, d.sheet.key, lcsc='C5649', mpn='74HC4060D,653', mfr='Nexperia',
               desc='14-stage counter; RC oscillator: R_S to pin 11, R_T to pin 10, C_T to pin 9'))
    d.C('100nF', '3V3_SYS', 'GND')
    d.R('100k', 'U62_RS', 'U62_OSC', desc='R_S = about 2 x R_T')
    d.R('47k', 'U62_RT', 'U62_OSC', desc='R_T')
    d.C('100nF', 'U62_CT', 'U62_OSC', desc='C_T')
    _oneshot(d, 'U63', 'RST_TICK', 'WD_TRIP', 'RST_PULSE', '220k', '1uF', '1206', 'UP reset pulse, about 0.2 s')
    d.R('100k', 'RST_PULSE', 'GND')
    d.NMOS('Q24', 'RST_PULSE', 'UP_RESET')
    d.TP('TP28', 'RST_TICK')
