"""Sheets: fans, RS-485 buses, digital inputs, -KF5 cross-link, mechanical parts."""

from .model import Part
from .design_common import connector

OPT = 'optional (-KF5 cross-link)'


def fans(d):
    d.begin_sheet('fans', 'Spare 12 V PC fans X20, X22; booster fan X21 (24 V)', notes=[
        'X20/X22: spare 12 V PWM PC fan headers (Molex 47053: 1 GND, 2 +12 V, 3 tach, 4 PWM; PTC F06/F07); Intel 4-wire',
        'PWM: open drain with 4.7k to 5V_SYS on the fan side.',
        'X21: the booster -GQ1, ebm-papst 4114 N/2H8PU on +24V (up to 147.5 W, 6.1 A) through F08 T8A, a Degson',
        '15EDGRM 4-pole header (1 GND, 2 +24 V, 3 tach, 4 PWM). Its PWM input is open collector, 1-20 kHz, pulled up',
        'to 5 V by 10k inside the fan: no board pull-up; full speed when the line breaks. Its 470 uF goes across its',
        'leads at the fan. Booster PWM: PC8 TIM3_CH3 at 2 kHz (the frequency of the maker\'s curves); the spare PC',
        'fans: PC6/PC7 TIM2_CH3/CH4 at 25 kHz, a timer of their own.',
        'MCU -> 10k -> 2N7002 -> 47 ohm -> fan PWM: the 10k slows the edges to about 0.1 us (EMC). 100k to M on the',
        'MCU side, so a dead or reset MCU releases the line and every fan runs at 100 %. MCU high = PWM low: the',
        'firmware inverts the duty. Tach: 1k series, 10k pull-up to 3V3_SYS, BAT54S clamp, TIM1 CH1-3 input capture;',
        'the booster gives 3 pulses per revolution, PC fans 2. SRV05-4 at the headers.',
    ])
    for k, (x, q, dc) in enumerate((('X20', 'Q10', 'D50'), ('X22', 'Q11', 'D51'), ('X21', 'Q12', 'D52')), start=1):
        d.group('Fan %d' % k)
        d.R('10k', 'FAN%d_PWM_G' % k, 'FAN%d_PWM_GG' % k, desc='gate series, slows the edges')
        d.NMOS(q, 'FAN%d_PWM_GG' % k, 'FAN%d_PWM_D' % k)
        d.R('47', 'FAN%d_PWM_D' % k, 'FAN%d_PWM' % k, desc='edge damping')
        if x != 'X21':
            d.R('4.7k', 'FAN%d_PWM' % k, '5V_SYS', desc='PWM pull-up')
        d.R('1k', 'FAN%d_TACH' % k, 'FAN%d_TACH_L' % k)
        d.R('10k', 'FAN%d_TACH_L' % k, '3V3_SYS')
        d.add(Part(dc, 'Diode:BAT54S', 'BAT54S', 'Package_TO_SOT_SMD:SOT-23',
                   {'A': 'GND', 'K': '3V3_SYS', 'COM': 'FAN%d_TACH_L' % k}, d.sheet.key, lcsc='C47546',
                   mpn='BAT54S,215', mfr='Nexperia'))
        connector(d, x)
    d.group('Fan ESD')
    d.ESD4('U48', ['FAN1_TACH', 'FAN1_PWM', 'FAN2_TACH', 'FAN2_PWM'], '5V_SYS')
    d.ESD4('U49', ['FAN3_TACH', 'FAN3_PWM'], '5V_SYS')


def rs485(d):
    d.begin_sheet('rs485', 'RS-485 bus 3: energy meter -PG1, climate unit -EC1', notes=[
        'Bus 3: MCU USART3 (PD8 TX, PD9 RX, PD2 DE) -> U55 THVD1450 -> X42 -> -PG1 -> -EC1 (board at one end).',
        'Modbus names: A = D0 (-), B = D1 (+). Bias pulls B up (560 ohm to 5V_SYS) and A down (560 ohm to M).',
        'U55 THVD1450 uses TI names (A non-inverting), so U55 A goes to bus B (D1+) and U55 B to bus A (D0-).',
        'DIP SW3: 1 = 120 ohm termination, 2 = bias up, 3 = bias down, 4 unused. Default 1110.',
        'Shield X42.5 to the plated hole H5 (CHASSIS), 4.7 nF 1 kV || 1M from it to M. SM712 at X42, 10 ohm 1206 in A and B.',
        'X42 pin 1 carries the switched sensor supply +24V_SENS (PTC F05, shared with the CAN connector X49);',
        '-PG1 and -EC1 are mains powered and leave it open.',
    ])
    k = 3
    d.group('Bus 3')
    a, b = 'RS485_3_A', 'RS485_3_B'
    d.R('10', 'RS485_3_AU', a, size='1206')
    d.R('10', 'RS485_3_BU', b, size='1206')
    d.add(Part('SW3', 'Switch:SW_DIP_x04', 'DSHP04TSGET', 'Button_Switch_SMD:SW_DIP_SPSTx04_Slide_KingTek_DSHP04TS_W7.62mm_P1.27mm',
               {'1': a, '8': 'TERM_3', '2': b, '7': 'BIAS3_UP', '3': a, '6': 'BIAS3_DN',
                '4': None, '5': None}, d.sheet.key, lcsc='C40736', mpn='DSHP04TSGET', mfr='KINGTEK'))
    d.R('120', 'TERM_3', b, size='1206')
    d.R('560', 'BIAS3_UP', '5V_SYS')
    d.R('560', 'BIAS3_DN', 'GND')
    d.C('4.7nF 1kV', 'CHASSIS_H5', 'GND', size='1206')
    d.R('1M', 'CHASSIS_H5', 'GND', size='1206')
    d.add(Part('U55', 'kf2:THVD1450DR', 'THVD1450DR', 'Package_SO:SOIC-8_3.9x4.9mm_P1.27mm',
               {'VCC': '3V3_SYS', 'GND': 'GND', 'DI': 'RS485_3_TXD', 'RO': 'RS485_3_RXD', 'DE': 'RS485_3_DE',
                '~{RE}': 'RS485_3_DE', 'A': 'RS485_3_BU', 'B': 'RS485_3_AU'}, d.sheet.key,
               lcsc='C2671361', mpn='THVD1450DR', mfr='TI'))
    d.C('100nF', '3V3_SYS', 'GND')
    d.R('10k', 'RS485_3_RXD', '3V3_SYS')
    d.group('Connector and TVS')
    connector(d, 'X42', nets={5: 'CHASSIS_H5'})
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
        'Status inputs, no safety function depends on them. Closed = normal: DI1 climate unit alarm contact (closed in normal operation),',
        'DI2 door contact(s) NC in series, DI3 water leak NC (dry = closed), DI4 -QA1 NC mirror contact',
        '(closed = contactor released; shown on the PC only), DI5 spare. A broken wire or a blown F12 reads as the',
        'alarm state; BR_SENSE_A (+24V_DI on the 220k) tells the two apart. The isolator outputs go straight to MCU inputs.',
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
        'J4 (always fitted) goes to UP CN17: the MCU pulls UP_RESET (Q24) and UP_PWRBTN (Q28) low; K2 optionally.',
        'X36: a -KF5 DO (sinking or dry contact, fed from +24V_DI) asks for a UP reset: U53 -> Q15 -> PhotoMOS K2',
        'shorts UP CN17 RESET to M (J4); the MCU (PB6) logs the request.',
        'UP -> -KF5: MCU PD3 -> Q16 -> PhotoMOS K1, a potential-free 60 V contact across the -KF5 remote power',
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
    d.NMOS('Q24', 'UP_RESET_DRV', 'UP_RESET')
    d.NMOS('Q28', 'UP_PWRBTN_DRV', 'UP_PWRBTN')
    d.ESD4('U54', ['UP_RESET', 'UP_PWRBTN'], '3V3_SYS')
    d.TP('TP24', 'UP_PWRBTN')
    d.group('-KF5 power button')
    d.NMOS('Q16', 'KF5_PB_DRV', 'K1_LED_K', fit=OPT)
    d.R('330', '3V3_SYS', 'K1_LED_A', fit=OPT)
    d.add(Part('K1', 'kf2:AQY212GS', 'AQY212GS', 'kf2:Panasonic_SOP-4_GS',
               {'1': 'K1_LED_A', '2': 'K1_LED_K', '3': 'KF5_PB_B', '4': 'KF5_PB_A'}, d.sheet.key, lcsc='C719745',
               mpn='AQY212GS', mfr='Panasonic', fit=OPT))


def modem_alarm(d):
    d.begin_sheet('modem', 'Modem alarm output X19', notes=[
        'Open-drain 2N7002 (60 V) to the -TF1 5G modem digital input: closed = OK. The gate pull-down opens the',
        'contact while the MCU is in reset or dead, so the modem reports an alarm then. SMBJ33CA at X19.',
        'The RUTC50 DI reads a voltage (low 0-6 V, high from 8 V): 10k pull-up from the router supply +24V_NET',
        '(F04) so open reads high (about 12 V or more for any DI impedance of 10k or more, 58 mW in the closed',
        'OK state). The DI references the router supply ground at its socket, so X19.2 stays unwired.',
    ])
    d.group('Modem alarm')
    d.R('100', 'MODEM_OK_DRV', 'MODEM_OK_G')
    d.R('10k', '+24V_NET', 'MODEM_ALM', size='1206', desc='alarm pull-up')
    d.NMOS('Q29', 'MODEM_OK_G', 'MODEM_ALM')
    d.TVS('D29', 'SMBJ33CA', 'MODEM_ALM')
    connector(d, 'X19')


def mechanical(d):
    d.begin_sheet('mechanical', 'Mechanical: mounting holes to CHASSIS, UP standoffs, fiducials', notes=[
        'H1-H9: plated 4.3 mm for the M4 x 20 mm standoffs to the mounting plate (CHASSIS), each with a 4.7 nF 1 kV',
        'cap to M next to it (RF bond; M stays earthed once at -XD3). Each hole is its own net CHASSIS_Hn: the plate',
        'joins them. H11-H14: plated M2.5 for the 11 mm standoffs of the upside-down UP (to M).',
    ])
    d.group('Board holes and RF bond')
    for k, h in enumerate(d.spec['board']['mounting_holes']):
        d.add(Part(h['id'], 'Mechanical:MountingHole_Pad', 'M4', 'MountingHole:MountingHole_4.3mm_M4_Pad_Via',
                   {'1': 'CHASSIS_' + h['id']}, d.sheet.key, assembly='none'))
        d.C('4.7nF 1kV', 'CHASSIS_' + h['id'], 'GND', size='1206', ref='C%d' % (1601 + k), desc='RF bond at ' + h['id'])
    d.group('UP standoffs')
    for i, s in enumerate(d.spec['stack']['up_board']['standoffs']):
        d.add(Part('H%d' % (11 + i), 'Mechanical:MountingHole_Pad', 'M2.5', 'MountingHole:MountingHole_2.7mm_M2.5_ISO7380_Pad',
                   {'1': 'GND'}, d.sheet.key, assembly='none'))
    d.group('Fiducials')
    for i in range(3):
        d.add(Part('FID%d' % (i + 1), 'Mechanical:Fiducial', 'Fiducial', 'Fiducial:Fiducial_1mm_Mask2mm', {},
                   d.sheet.key, assembly='none'))
