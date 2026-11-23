"""Sheets: fans, RS-485 buses, digital inputs, -KF5 cross-link, mechanical parts."""

from .model import Part
from .design_common import connector

OPT = 'optional (-KF5 cross-link)'


def fans(d):
    d.begin_sheet('fans', 'Fan control: EMC2305, 4-wire fans X20, X22, X21', notes=[
        'Fans are always powered (fuse only, F06-F08); speed and stop by PWM. Use fans that stop at 0 % PWM.',
        'PWM path is non-inverting: EMC2305 PWMx (10k pull-up) -> Q17-Q19 -> Q10-Q12 open drain (60 V) -> 100 ohm.',
        'EMC2305 drive 0 % holds the fan PWM pin low; 100 % releases it and the fan runs at full speed.',
        'ADDR_SEL 22k pull-up: address 0x4C and the CLK strap sets the default drive; CLK 22k pull-up = 100 %.',
        'The EMC2305 watchdog also drives 100 % if the UP does not talk within 4 s after power-up.',
        'Watchdog tripped: Q21-Q23 pull FANx_PWM_N low, Q10-Q12 release, every fan runs at 100 % in hardware.',
        'No 3V3: the pull-ups are unpowered, Q10-Q12 stay off, the fans run at full speed.',
        'Tach: 1k series, 10k pull-up to 3V3_SYS, BAT54S clamp.',
    ])
    d.group('U40 fan controller')
    d.add(Part('U40', 'Driver_Motor:EMC2305-x-AP', 'EMC2305-1-AP-TR', 'Package_DFN_QFN:QFN-16-1EP_4x4mm_P0.65mm_EP2.1x2.1mm',
               {'VDD': '3V3_SYS', 'GND': 'GND', 'SMDATA': 'I2C_SDA', 'SMCLK': 'I2C_SCL', '~{ALERT}': 'FAN_ALERT_N',
                'ADDR_SEL': 'U40_ADDR', 'CLK': 'U40_CLK', 'PWM1': 'FAN1_PWM_L', 'PWM2': 'FAN2_PWM_L',
                'PWM3': 'FAN3_PWM_L', 'TACH1': 'FAN1_TACH_L', 'TACH2': 'FAN2_TACH_L', 'TACH3': 'FAN3_TACH_L',
                'PWM4': None, 'PWM5': None, 'TACH4': 'U40_TACH4', 'TACH5': 'U40_TACH5'}, d.sheet.key,
               lcsc='C621415', mpn='EMC2305-1-AP-TR', mfr='Microchip'))
    d.C('100nF', '3V3_SYS', 'GND')
    d.C('1uF', '3V3_SYS', 'GND', size='1206')
    d.R('22k', 'U40_ADDR', '3V3_SYS', desc='ADDR_SEL: 0x4C, CLK pin = default drive')
    d.R('22k', 'U40_CLK', '3V3_SYS', desc='CLK strap: default drive 100 %')
    d.R('10k', 'U40_TACH4', '3V3_SYS')
    d.R('10k', 'U40_TACH5', '3V3_SYS')
    d.R('10k', 'FAN_ALERT_N', '3V3_SYS')
    for k, (x, qa, qb, qc, dc) in enumerate((('X20', 'Q17', 'Q10', 'Q21', 'D50'), ('X22', 'Q18', 'Q11', 'Q22', 'D51'),
                                            ('X21', 'Q19', 'Q12', 'Q23', 'D52')), start=1):
        d.group('Fan %d' % k)
        d.R('10k', 'FAN%d_PWM_L' % k, '3V3_SYS')
        d.NMOS(qa, 'FAN%d_PWM_L' % k, 'FAN%d_PWM_N' % k)
        d.R('10k', 'FAN%d_PWM_N' % k, '3V3_SYS')
        d.NMOS(qc, 'WD_TRIP', 'FAN%d_PWM_N' % k)
        d.NMOS(qb, 'FAN%d_PWM_N' % k, 'FAN%d_PWM_D' % k)
        d.R('100', 'FAN%d_PWM_D' % k, 'FAN%d_PWM' % k)
        d.R('1k', 'FAN%d_TACH' % k, 'FAN%d_TACH_L' % k)
        d.R('10k', 'FAN%d_TACH_L' % k, '3V3_SYS')
        d.add(Part(dc, 'Diode:BAT54S', 'BAT54S', 'Package_TO_SOT_SMD:SOT-23',
                   {'A': 'GND', 'K': '3V3_SYS', 'COM': 'FAN%d_TACH_L' % k}, d.sheet.key, lcsc='C47546',
                   mpn='BAT54S,215', mfr='Nexperia'))
        connector(d, x)


def rs485(d):
    d.begin_sheet('rs485', 'RS-485 bus 3: energy meter -PG1, climate unit -EC1', notes=[
        'The probe buses 1 and 2 of rev 0.1 are gone (T/RH probes are on I2C now). Bus 3 stays: UP UART on the',
        '40-pin header -> U55 THVD1450 -> X42 -> -PG1 -> -EC1 (board at one end).',
        'Modbus names: A = D0 (-), B = D1 (+). Bias pulls B up (560 ohm to 5V_SYS) and A down (560 ohm to M).',
        'U55 THVD1450 uses TI names (A non-inverting), so U55 A goes to bus B (D1+) and U55 B to bus A (D0-).',
        'DIP SW3: 1 = 120 ohm termination, 2 = bias up, 3 = bias down, 4 = shield direct to M. Default 1110.',
        'Shield: 4.7 nF 1 kV || 1M to M. SM712 at X42, 10 ohm 1206 in A and B toward the transceiver.',
        'X42 pin 1 carries the switched sensor supply +24V_SENS (F05 T1A; -PG1 and -EC1 are mains powered).',
    ])
    k = 3
    d.group('Bus 3')
    a, b = 'RS485_3_A', 'RS485_3_B'
    d.R('10', 'RS485_3_AU', a, size='1206')
    d.R('10', 'RS485_3_BU', b, size='1206')
    d.add(Part('SW3', 'Switch:SW_DIP_x04', 'DSHP04TSGET', 'Button_Switch_SMD:SW_DIP_SPSTx04_Slide_KingTek_DSHP04TS_W7.62mm_P1.27mm',
               {'1': a, '8': 'TERM_3', '2': b, '7': 'BIAS3_UP', '3': a, '6': 'BIAS3_DN',
                '4': 'SHLD_3', '5': 'GND'}, d.sheet.key, lcsc='C40736', mpn='DSHP04TSGET', mfr='KINGTEK'))
    d.R('120', 'TERM_3', b, size='1206')
    d.R('560', 'BIAS3_UP', '5V_SYS')
    d.R('560', 'BIAS3_DN', 'GND')
    d.C('4.7nF 1kV', 'SHLD_3', 'GND', size='1206')
    d.R('1M', 'SHLD_3', 'GND')
    d.add(Part('U55', 'kf2:THVD1450DR', 'THVD1450DR', 'Package_SO:SOIC-8_3.9x4.9mm_P1.27mm',
               {'VCC': '3V3_UP', 'GND': 'GND', 'DI': 'RS485_3_TXD', 'RO': 'RS485_3_RXD', 'DE': 'RS485_3_DE',
                '~{RE}': 'RS485_3_DE', 'A': 'RS485_3_BU', 'B': 'RS485_3_AU'}, d.sheet.key,
               lcsc='C2671361', mpn='THVD1450DR', mfr='TI'))
    d.C('100nF', '3V3_UP', 'GND')
    d.R('10k', 'RS485_3_DE', 'GND')
    d.R('10k', 'RS485_3_RXD', '3V3_UP')
    d.group('Connector and TVS')
    connector(d, 'X42')
    d.add(Part('D40', 'Diode:SM712_SOT23', 'SM712', 'Package_TO_SOT_SMD:SOT-23',
               {'A1': a, 'A2': b, 'common': 'GND'}, d.sheet.key, lcsc='C12067', mpn='SM712.TCT', mfr='Semtech'))


def _iso_channel(d, din, tvs, fit=''):
    d.TVS(tvs, 'SMBJ33CA', din, fit=fit)
    d.R('1k', din, din + '_S', size='1206', desc='R_THR', fit=fit)
    d.R('560', din + '_S', din + '_I', desc='R_SENSE', fit=fit)


def inputs(d):
    d.begin_sheet('inputs', 'Digital inputs DI1-DI5 (IEC 61131-2 type 1/3)', notes=[
        'TI ISO1212/ISO1211: field input -> R_THR 1k -> SENSE, R_SENSE 560 ohm SENSE -> IN (current limit',
        'about 2.3 mA). Field ground FGND = M. Keep 2 mm between field-side and logic-side copper.',
        'SUB pins are left open. X30-X34 pin 1 carries +24V_DI (F12, fuse only) for the contacts.',
        'Fail-safe wiring, closed = normal: DI1 climate unit alarm contact (closed in normal operation),',
        'DI2 door contact(s) NC in series, DI3 water leak NC (dry = closed), DI4 -QA1 NC mirror contact',
        '(closed = contactor released), DI5 spare. A broken wire or a blown F12 reads as the alarm state;',
        'F12_OK on U31 tells the two apart.',
    ])
    d.group('U50 DI1 DI2')
    d.add(Part('U50', 'Isolator:ISO1212', 'ISO1212DBQR', 'Package_SO:SSOP-16_3.9x4.9mm_P0.635mm',
               {'VCC1': '3V3_SYS', 'GND1': 'GND', 'EN': '3V3_SYS', 'OUT1': 'DI1_L', 'OUT2': 'DI2_L',
                'IN1': 'DI1_I', 'SENSE1': 'DI1_S', 'IN2': 'DI2_I', 'SENSE2': 'DI2_S', 'FGND1': 'GND', 'FGND2': 'GND',
                'SUB1': None, 'SUB2': None}, d.sheet.key, lcsc='C2859667', mpn='ISO1212DBQR', mfr='TI'))
    d.C('100nF', '3V3_SYS', 'GND')
    _iso_channel(d, 'DI1', 'D23')
    _iso_channel(d, 'DI2', 'D24')
    d.group('U51 DI3 DI4')
    d.add(Part('U51', 'Isolator:ISO1212', 'ISO1212DBQR', 'Package_SO:SSOP-16_3.9x4.9mm_P0.635mm',
               {'VCC1': '3V3_SYS', 'GND1': 'GND', 'EN': '3V3_SYS', 'OUT1': 'DI3_L', 'OUT2': 'DI4_L',
                'IN1': 'DI3_I', 'SENSE1': 'DI3_S', 'IN2': 'DI4_I', 'SENSE2': 'DI4_S', 'FGND1': 'GND', 'FGND2': 'GND',
                'SUB1': None, 'SUB2': None}, d.sheet.key, lcsc='C2859667', mpn='ISO1212DBQR', mfr='TI'))
    d.C('100nF', '3V3_SYS', 'GND')
    _iso_channel(d, 'DI3', 'D25')
    _iso_channel(d, 'DI4', 'D26')
    d.group('U52 DI5')
    d.add(Part('U52', 'Isolator:ISO1211', 'ISO1211DR', 'Package_SO:SOIC-8_3.9x4.9mm_P1.27mm',
               {'VCC1': '3V3_SYS', 'GND1': 'GND', 'EN': '3V3_SYS', 'OUT': 'DI5_L', 'IN': 'DI5_I',
                'SENSE': 'DI5_S', 'FGND': 'GND', 'SUB': None}, d.sheet.key, lcsc='C2674102', mpn='ISO1211DR', mfr='TI'))
    d.C('100nF', '3V3_SYS', 'GND')
    _iso_channel(d, 'DI5', 'D27')
    d.group('Input connectors')
    for cid in ('X30', 'X31', 'X32', 'X33', 'X34'):
        connector(d, cid)


def crosslink(d):
    d.begin_sheet('crosslink', 'Cross-link to -KF5 (optional) and J4 to the UP reset header', notes=[
        'J4 (always fitted) goes to UP CN17: UP_RESET is pulled low by the watchdog (Q24) or, optionally, by K2.',
        'X36: a -KF5 DO (sinking or dry contact, fed from +24V_DI) asks for a UP reset: U53 -> Q15 -> PhotoMOS K2',
        'shorts UP CN17 RESET to M (J4). U31 P11 logs the request.',
        'UP -> -KF5: U31 P15 -> Q16 -> PhotoMOS K1, a potential-free 60 V contact across the -KF5 remote power',
        'button (X36.4/X36.5). JP1 (closed) ties the U53 field ground to M; open it for a floating -KF5 output.',
        'Keep 2 mm around the K1 contacts and across the U53 barrier. All parts here are DNP-optional in the BOM.',
    ])
    d.group('-KF5 reset request')
    connector(d, 'X36', fit=OPT)
    d.TVS('D28', 'SMBJ33CA', 'KF5_RSTREQ_IN', gnd='KF5_RSTREQ_FGND', fit=OPT)
    d.R('1k', 'KF5_RSTREQ_IN', 'RSTREQ_S', size='1206', desc='R_THR', fit=OPT)
    d.R('560', 'RSTREQ_S', 'RSTREQ_I', desc='R_SENSE', fit=OPT)
    d.add(Part('U53', 'Isolator:ISO1211', 'ISO1211DR', 'Package_SO:SOIC-8_3.9x4.9mm_P1.27mm',
               {'VCC1': '3V3_SYS', 'GND1': 'GND', 'EN': '3V3_SYS', 'OUT': 'KF5_RSTREQ_L', 'IN': 'RSTREQ_I',
                'SENSE': 'RSTREQ_S', 'FGND': 'KF5_RSTREQ_FGND', 'SUB': None}, d.sheet.key, lcsc='C2674102',
               mpn='ISO1211DR', mfr='TI', fit=OPT))
    d.C('100nF', '3V3_SYS', 'GND', fit=OPT)
    d.add(Part('JP1', 'Jumper:SolderJumper_2_Bridged', 'closed', 'Jumper:SolderJumper-2_P1.3mm_Bridged_RoundedPad1.0x1.5mm',
               {'1': 'KF5_RSTREQ_FGND', '2': 'GND'}, d.sheet.key, assembly='none'))
    d.flag('KF5_RSTREQ_FGND')
    d.R('100k', 'KF5_RSTREQ_L', 'GND', fit=OPT)
    d.NMOS('Q15', 'KF5_RSTREQ_L', 'K2_LED_K', fit=OPT)
    d.R('330', '3V3_SYS', 'K2_LED_A', fit=OPT)
    d.add(Part('K2', 'kf2:AQY212GS', 'AQY212GS', 'kf2:Panasonic_SOP-4_GS',
               {'1': 'K2_LED_A', '2': 'K2_LED_K', '3': 'GND', '4': 'UP_RESET'}, d.sheet.key, lcsc='C719745',
               mpn='AQY212GS', mfr='Panasonic', fit=OPT))
    connector(d, 'J4', nets={'3': 'UP_PWRBTN'})
    d.TP('TP24', 'UP_PWRBTN')
    d.group('-KF5 power button')
    d.NMOS('Q16', 'KF5_PB_DRV', 'K1_LED_K', fit=OPT)
    d.R('330', '3V3_SYS', 'K1_LED_A', fit=OPT)
    d.add(Part('K1', 'kf2:AQY212GS', 'AQY212GS', 'kf2:Panasonic_SOP-4_GS',
               {'1': 'K1_LED_A', '2': 'K1_LED_K', '3': 'KF5_PB_B', '4': 'KF5_PB_A'}, d.sheet.key, lcsc='C719745',
               mpn='AQY212GS', mfr='Panasonic', fit=OPT))


def mechanical(d):
    d.begin_sheet('mechanical', 'Mechanical: mounting holes, UP standoffs, fiducials', notes=[
        'H1-H10: NPTH 4.3 mm for M4 x 10 mm standoffs to the mounting plate, 10 mm copper keep-out.',
        'H11-H15: plated 2.7 mm for the M2.5 x 25 mm standoffs of the stacked UP (to M).',
    ])
    d.group('Board holes')
    for h in d.spec['board']['mounting_holes']:
        d.add(Part(h['id'], 'Mechanical:MountingHole', 'M4', 'MountingHole:MountingHole_4.3mm_M4', {},
                   d.sheet.key, assembly='none'))
    d.group('UP standoffs')
    for i, s in enumerate(d.spec['stack']['up_board']['standoffs']):
        d.add(Part('H%d' % (11 + i), 'Mechanical:MountingHole_Pad', 'M2.5', 'MountingHole:MountingHole_2.7mm_M2.5_Pad_Via',
                   {'1': 'GND'}, d.sheet.key, assembly='none'))
    d.group('Fiducials')
    for i in range(3):
        d.add(Part('FID%d' % (i + 1), 'Mechanical:Fiducial', 'Fiducial', 'Fiducial:Fiducial_1mm_Mask2mm', {},
                   d.sheet.key, assembly='none'))
