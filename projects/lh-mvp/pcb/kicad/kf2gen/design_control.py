"""Sheets: link to the UP (40-pin, I2C buffer), I/O expanders, ADCs and sensors."""

from .model import Part
from .design_common import connector

J1_RENAME = {'TP7': 'UP_GPIO3_ADC', 'TP22': 'UP_GPIO21', 'TP32': 'UP_PWM0', 'TP33': 'UP_PWM1',
             'RUN_LED': 'HEARTBEAT'}


def up_link(d):
    d.begin_sheet('up_link', 'Link to -KF1 UP Squared 7100: 40-pin header, I2C buffer, reset, RUN LED', notes=[
        'J1 = UP CN8 pin for pin (80 mm 40-way IDC ribbon). 3V3_UP comes from the UP (pins 1, 17) and only',
        'feeds UP-side parts; the UP +5 V pins are not connected. Logic level 3.3 V assumed (UNVERIFIED).',
        'I2C1 runs through TCA4307 U5 (stuck-bus recovery) to the board bus at 100 kHz. Addresses:',
        'U30 0x20, U31 0x21, U41 0x10, U42 0x11, U40 0x4C, U44 mux 0x70; behind U44: probes and U43 at 0x44.',
        'GPIO12 (pin 31) held high for about 1 s resets U30/U31 to their power-up defaults',
        '(100k into 1M || 22 uF, Q14); short boot glitches are ignored.',
        'GPIO15 (pin 37) HEARTBEAT: toggled by the IO Builder server; feeds the hardware watchdog and the RUN LED.',
    ])
    d.group('40-pin header')
    nets = {}
    for p in d.spec['header_40pin']['pins']:
        net = p['board_net']
        net = J1_RENAME.get(net, net)
        nets[str(p['pin'])] = None if net == 'NC' else net
    connector(d, 'J1', nets=nets)
    d.C('1uF', '3V3_UP', 'GND', size='1206')
    d.C('100nF', '3V3_UP', 'GND')
    d.flag('3V3_UP')
    for tp, net in (('TP7', 'UP_GPIO3_ADC'), ('TP22', 'UP_GPIO21'), ('TP32', 'UP_PWM0'), ('TP33', 'UP_PWM1'),
                    ('TP8', '3V3_UP')):
        d.TP(tp, net)
    d.group('I2C buffer')
    d.add(Part('U5', 'kf2:TCA4307DGKR', 'TCA4307DGKR', 'Package_SO:VSSOP-8_3x3mm_P0.65mm',
               {'VCC': '3V3_SYS', 'GND': 'GND', 'EN': '3V3_SYS', 'READY': 'U5_READY', 'SDAIN': 'I2C_UP_SDA',
                'SCLIN': 'I2C_UP_SCL', 'SDAOUT': 'I2C_SDA', 'SCLOUT': 'I2C_SCL'}, d.sheet.key,
               lcsc='C880333', mpn='TCA4307DGKR', mfr='TI'))
    d.C('100nF', '3V3_SYS', 'GND')
    d.R('2.2k', 'I2C_UP_SDA', '3V3_UP')
    d.R('2.2k', 'I2C_UP_SCL', '3V3_UP')
    d.R('2.2k', 'I2C_SDA', '3V3_SYS')
    d.R('2.2k', 'I2C_SCL', '3V3_SYS')
    d.R('10k', 'U5_READY', '3V3_SYS')
    d.R('10k', 'BOARD_INT_N', '3V3_UP')
    d.TP('TP10', 'I2C_SDA')
    d.TP('TP11', 'I2C_SCL')
    d.TP('TP12', 'U5_READY')
    d.TP('TP20', 'BOARD_INT_N')
    d.group('RUN LED')
    d.R('1k', 'HEARTBEAT', 'RUN_LED_G')
    d.R('100k', 'RUN_LED_G', 'GND')
    d.NMOS('Q13', 'RUN_LED_G', 'LED21_K')
    d.R('330', '3V3_UP', 'LED21_A')
    d.LED('LED21', 'LED21_A', 'LED21_K', desc='RUN (UP heartbeat)')
    d.group('Expander reset request')
    d.R('100k', 'EXP_RST_REQ', 'EXP_RST_G')
    d.R('1M', 'EXP_RST_G', 'GND')
    d.C('22uF', 'EXP_RST_G', 'GND', size='0805')
    d.NMOS('Q14', 'EXP_RST_G', 'EXP_RESET_N')
    d.R('10k', 'EXP_RESET_N', '3V3_SYS')
    d.TP('TP21', 'EXP_RESET_N')


U30_PINS = [('P00', 'IN_IEP', 'down'), ('P01', 'IN_SP24', 'down'), ('P02', 'IN_NET', 'up'),
            ('P03', 'IN_SENS', 'up'), ('P04', 'IN_HEAT', 'down'), ('P05', 'IN_QA1', 'down'),
            ('P06', 'IN_CAM1', 'down'), ('P07', 'IN_CAM2', 'down'), ('P10', 'DEN', 'down'), ('P11', 'DSEL0', 'down'),
            ('P12', 'MUX_RESET_N', 'up'), ('P13', 'MAINT', 'down'), ('P14', 'WD_ARMED', None),
            ('P15', 'U30_P15', 'down'), ('P16', 'U30_P16', 'down'), ('P17', 'U30_P17', 'down')]

U31_PINS = [('P00', 'DI1_L'), ('P01', 'DI2_L'), ('P02', 'DI3_L'), ('P03', 'DI4_L'), ('P04', 'DI5_L'),
            ('P05', 'FAN_ALERT_N'), ('P06', 'WD_OK'), ('P07', 'F02_OK'), ('P10', 'F13_OK'),
            ('P11', 'KF5_RSTREQ_L'), ('P12', 'REV0'), ('P13', 'REV1'), ('P14', 'REV2'), ('P15', 'KF5_PB_DRV'),
            ('P16', 'F12_OK'), ('P17', 'RST_DIS')]


def expanders(d):
    d.begin_sheet('expanders', 'I/O expanders U30 (outputs, 0x20) and U31 (inputs, 0x21)', notes=[
        'TCA6416A pins are inputs after power-up or RESET, so the 10k pull resistors set the board-reset state:',
        'ON (pull-up): network (modem + Ethernet switch), sensor supply; probe mux out of reset.',
        'OFF (pull-down): -KF5 (iEP), spare 24 V, window heater, -QA1 coil, cameras; DEN and DSEL low.',
        'The expanders hold their state while the watchdog trips and while the UP reboots; board power-up or',
        'GPIO12 held about 1 s restores the defaults. Heater and -QA1 pass the watchdog gates after U30.',
        'U31: DI1 climate alarm, DI2 door, DI3 leak, DI4 -QA1 mirror contact, DI5 spare (1 = contact closed =',
        'normal; a broken wire reads as the alarm state). WD_OK on P06, RST_DIS (SW4-1) on P17. Fuse senses',
        'F02, F12, F13. U30 P13 reads SW4-2 (MAINT), P14 the watchdog arming latch (WD_ARMED).',
        'U31 board revision straps REV2..0 = 001 (rev 0.2).',
    ])
    d.group('U30 outputs')
    pins = {'VCCI': '3V3_SYS', 'VCCP': '3V3_SYS', 'GND': 'GND', 'SDA': 'I2C_SDA', 'SCL': 'I2C_SCL',
            'ADDR': 'GND', '~{RESET}': 'EXP_RESET_N', '~{INT}': 'U30_INT'}
    pins.update({p: n for p, n, _ in U30_PINS})
    d.add(Part('U30', 'kf2:TCA6416APWR', 'TCA6416APWR', 'Package_SO:TSSOP-24_4.4x7.8mm_P0.65mm', pins,
               d.sheet.key, lcsc='C130203', mpn='TCA6416APWR', mfr='TI'))
    d.C('100nF', '3V3_SYS', 'GND')
    d.C('100nF', '3V3_SYS', 'GND')
    d.R('10k', 'U30_INT', '3V3_SYS')
    d.TP('TP14', 'U30_INT')
    d.group('U30 default pulls')
    for p, n, way in U30_PINS:
        if way:
            d.R('10k', n, '3V3_SYS' if way == 'up' else 'GND')
    d.group('U31 inputs')
    pins = {'VCCI': '3V3_SYS', 'VCCP': '3V3_SYS', 'GND': 'GND', 'SDA': 'I2C_SDA', 'SCL': 'I2C_SCL',
            'ADDR': '3V3_SYS', '~{RESET}': 'EXP_RESET_N', '~{INT}': 'BOARD_INT_N'}
    pins.update({p: n for p, n in U31_PINS})
    d.add(Part('U31', 'kf2:TCA6416APWR', 'TCA6416APWR', 'Package_SO:TSSOP-24_4.4x7.8mm_P0.65mm', pins,
               d.sheet.key, lcsc='C130203', mpn='TCA6416APWR', mfr='TI'))
    d.C('100nF', '3V3_SYS', 'GND')
    d.C('100nF', '3V3_SYS', 'GND')
    d.group('U31 straps, spares and fuse senses')
    d.R('10k', 'REV0', '3V3_SYS')
    for n in ('REV1', 'REV2'):
        d.R('10k', n, 'GND')
    d.R('100k', 'KF5_PB_DRV', 'GND')
    d.R('100k', '+24V_S2', 'F02_OK', desc='F02 sense')
    d.R('12k', 'F02_OK', 'GND')
    d.R('100k', '+24V_DI', 'F12_OK', desc='F12 sense')
    d.R('12k', 'F12_OK', 'GND')
    d.R('33k', '+12V_UP', 'F13_OK', desc='F13 sense')
    d.R('10k', 'F13_OK', 'GND')
    d.TP('TP15', 'WD_ARMED')
    d.TP('TP16', 'RST_DIS')
    d.TP('TP17', 'WD_OK')


def monitoring(d):
    d.begin_sheet('monitoring', 'Monitoring: rail and current ADC U41, NTC ADC U42', notes=[
        'TLA2528 pinout checked against the datasheet (SBAS961A): AIN2-7 = pins 1-6, AVDD 7, DECAP 8, GND 9,',
        'DVDD 10, ADDR 11, NC 12 (leave open), SCL 13, SDA 14, AIN0 15, AIN1 16. AVDD is the reference.',
        'U41 0x10 (ADDR open): AIN0 +24V 1/11, AIN1 +12V cameras 1/5.7, AIN2 +12V_A UP 1/5.7,',
        'AIN3-6 PROFET IS of U20, U21, U22, U24, AIN7 +24V_S1 (F01 sense) 1/11.',
        'U42 0x11 (11k ADDR to GND): NTC1-NTC6 (AIN6/7 spare, open), ratiometric to AVDD = 3V3_SYS, 10k 0.1 % refs;',
        '1k + 100 nF + BAT54S clamp per input. NTC1 box hot zone, NTC2 climate unit outlet (X45); NTC3 motor/gearbox,',
        'NTC4 camera, NTC5 inner window glass, NTC6 optional sun-exposed surface (X48 to the tower).',
    ])
    d.group('U41 rails and current sense')
    pins = {'AVDD': '3V3_SYS', 'DVDD': '3V3_SYS', 'GND': 'GND', 'EP': 'GND', 'DECAP': 'U41_DECAP',
            'SDA': 'I2C_SDA', 'SCL': 'I2C_SCL', 'ADDR': None, 'AIN0': 'V24_SENSE', 'AIN1': 'V12_SENSE',
            'AIN2': 'V12A_SENSE', 'AIN3': 'IS_U20_ADC', 'AIN4': 'IS_U21_ADC', 'AIN5': 'IS_U22_ADC',
            'AIN6': 'IS_U24_ADC', 'AIN7': 'S1_SENSE'}
    d.add(Part('U41', 'kf2:TLA2528IRTER', 'TLA2528IRTER', 'Package_DFN_QFN:WQFN-16-1EP_3x3mm_P0.5mm_EP1.68x1.68mm',
               pins, d.sheet.key, lcsc='C2866175', mpn='TLA2528IRTER', mfr='TI'))
    d.C('1uF', '3V3_SYS', 'GND', size='1206', desc='AVDD')
    d.C('100nF', '3V3_SYS', 'GND', desc='DVDD')
    d.C('1uF', 'U41_DECAP', 'GND', size='1206')
    d.group('Rail dividers')
    for top, mid, r in (('+24V', 'V24_SENSE', '100k'), ('+12V', 'V12_SENSE', '47k'), ('+12V_A', 'V12A_SENSE', '47k'),
                        ('+24V_S1', 'S1_SENSE', '100k')):
        d.R(r, top, mid)
        d.R('10k', mid, 'GND')
        d.C('100nF', mid, 'GND')
    d.group('U42 NTC inputs')
    pins = {'AVDD': '3V3_SYS', 'DVDD': '3V3_SYS', 'GND': 'GND', 'EP': 'GND', 'DECAP': 'U42_DECAP',
            'SDA': 'I2C_SDA', 'SCL': 'I2C_SCL', 'ADDR': 'U42_ADDR', 'AIN6': None, 'AIN7': None}
    pins.update({'AIN%d' % (k - 1): 'NTC%d_ADC' % k for k in range(1, 7)})
    d.add(Part('U42', 'kf2:TLA2528IRTER', 'TLA2528IRTER', 'Package_DFN_QFN:WQFN-16-1EP_3x3mm_P0.5mm_EP1.68x1.68mm',
               pins, d.sheet.key, lcsc='C2866175', mpn='TLA2528IRTER', mfr='TI'))
    d.C('1uF', '3V3_SYS', 'GND', size='1206', desc='AVDD')
    d.C('100nF', '3V3_SYS', 'GND', desc='DVDD')
    d.C('1uF', 'U42_DECAP', 'GND', size='1206')
    d.R('11k', 'U42_ADDR', 'GND', desc='I2C address 0x11')
    for k in range(1, 7):
        d.group('NTC%d' % k)
        d.R('10k 0.1%', '3V3_SYS', 'NTC%d' % k, desc='NTC reference')
        d.R('1k', 'NTC%d' % k, 'NTC%d_ADC' % k)
        d.C('100nF', 'NTC%d_ADC' % k, 'GND')
        d.add(Part('D%d' % (52 + k), 'Diode:BAT54S', 'BAT54S', 'Package_TO_SOT_SMD:SOT-23',
                   {'A': 'GND', 'K': '3V3_SYS', 'COM': 'NTC%d_ADC' % k}, d.sheet.key, lcsc='C47546',
                   mpn='BAT54S,215', mfr='Nexperia'))
    d.group('NTC connectors')
    connector(d, 'X45')
    connector(d, 'X48')
