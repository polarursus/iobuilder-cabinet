"""Sheets: link to the UP (40-pin, I2C buffer), I/O expanders, ADCs and sensors."""

from .model import Part
from .design_common import connector

J1_RENAME = {'TP7': 'UP_GPIO3_ADC', 'TP22': 'UP_GPIO21', 'TP32': 'UP_PWM0', 'TP33': 'UP_PWM1'}


def up_link(d):
    d.begin_sheet('up_link', 'Link to -KF1 UP Squared 7100: 40-pin header, I2C buffer, reset, RUN LED', notes=[
        'J1 = UP CN8 pin for pin (80 mm 40-way IDC ribbon). 3V3_UP comes from the UP (pins 1, 17) and only',
        'feeds UP-side parts; the UP +5 V pins are not connected. Logic level 3.3 V assumed (UNVERIFIED).',
        'I2C1 runs through TCA4307 U5 (stuck-bus recovery) to the board bus at 100 kHz. Addresses:',
        'U30 0x20, U31 0x21, U41 0x10, U43 0x44, U42 0x48, U40 0x4D (ADDR_SEL strap, check table).',
        'GPIO12 (pin 31) held high for about 1 s resets U30/U31 to their power-up defaults',
        '(100k into 1M || 22 uF, Q14); short boot glitches are ignored.',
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
    d.R('1k', 'RUN_LED', 'RUN_LED_G')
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


U30_PINS = [('P00', 'IN_IEP', 'down'), ('P01', 'IN_SP24', 'down'), ('P02', 'IN_MODEM', 'up'),
            ('P03', 'IN_ETH', 'up'), ('P04', 'IN_FAN1', 'up'), ('P05', 'IN_FAN2', 'up'), ('P06', 'IN_FAN3', 'up'),
            ('P07', 'IN_BUS1', 'up'), ('P10', 'IN_BUS2', 'up'), ('P11', 'IN_BUS3', 'up'), ('P12', 'IN_DIS', 'up'),
            ('P13', 'IN_CAM1', 'down'), ('P14', 'IN_CAM2', 'down'), ('P15', 'DEN', 'down'),
            ('P16', 'DSEL0', 'down'), ('P17', 'DSEL1', 'down')]

U31_PINS = [('P00', 'DI1_L'), ('P01', 'DI2_L'), ('P02', 'DI3_L'), ('P03', 'DI4_L'), ('P04', 'DI5_L'),
            ('P05', 'FAN_ALERT_N'), ('P06', 'U31_P06'), ('P07', 'F02_OK'), ('P10', 'F13_OK'),
            ('P11', 'KF5_RSTREQ_L'), ('P12', 'REV0'), ('P13', 'REV1'), ('P14', 'REV2'), ('P15', 'KF5_PB_DRV'),
            ('P16', 'U31_P16'), ('P17', 'U31_P17')]


def expanders(d):
    d.begin_sheet('expanders', 'I/O expanders U30 (outputs, 0x20) and U31 (inputs, 0x21)', notes=[
        'TCA6416A pins are inputs after power-up or RESET, so the 10k pull resistors set the board-reset state:',
        'ON (pull-up): modem, Ethernet switch, fans 1-3, bus 1-3 supplies, DI supply.',
        'OFF (pull-down): -KF5 (iEP), spare 24 V, cameras; DEN and DSEL low.',
        'A UP reboot leaves the outputs as they are; board power-up or GPIO12 held about 1 s restores the defaults.',
        'U31 board revision straps REV2..0 = 000 (rev 0.1).',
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
    for n in ('REV0', 'REV1', 'REV2', 'U31_P06', 'U31_P16', 'U31_P17'):
        d.R('10k', n, 'GND')
    d.R('100k', 'KF5_PB_DRV', 'GND')
    d.R('100k', '+24V_S2', 'F02_OK', desc='F02 sense')
    d.R('12k', 'F02_OK', 'GND')
    d.R('33k', '+12V_UP', 'F13_OK', desc='F13 sense')
    d.R('10k', 'F13_OK', 'GND')
    d.TP('TP15', 'U31_P06')
    d.TP('TP16', 'U31_P16')
    d.TP('TP17', 'U31_P17')


def monitoring(d):
    d.begin_sheet('monitoring', 'Monitoring: rail and current ADC, NTC ADC, board T/RH', notes=[
        'U41 TLA2528 (0x10, ADDR to GND): AIN0 +24V 1/11, AIN1 +12V 1/5.7, AIN2-6 PROFET IS of U20-U24, AIN7 +24V_S1.',
        'U41 PIN NUMBERS ARE A PLACEHOLDER (no datasheet at hand): verify before ordering.',
        'U42 ADS1115 (0x48): NTC1 T4 window glass, NTC2 A2 surface (optional); ratiometric to 3V3_SYS',
        'with 10k 0.1 % references. AGND joins GND at the net tie NT1 next to U42.',
        'U43 SHT40-AD1F (0x44, C4): milled slots on three sides, keep out of the conformal coating.',
    ])
    d.group('U41 rails and current sense')
    pins = {'AVDD': '3V3_SYS', 'DVDD': '3V3_SYS', 'GND': 'GND', 'EP': 'GND', 'DECAP': 'U41_DECAP',
            'SDA': 'I2C_SDA', 'SCL': 'I2C_SCL', 'ADDR': 'GND', 'AIN0': 'V24_SENSE', 'AIN1': 'V12_SENSE',
            'AIN2': 'IS_U20_ADC', 'AIN3': 'IS_U21_ADC', 'AIN4': 'IS_U22_ADC', 'AIN5': 'IS_U23_ADC',
            'AIN6': 'IS_U24_ADC', 'AIN7': 'S1_SENSE'}
    d.add(Part('U41', 'kf2:TLA2528IRTER', 'TLA2528IRTER', 'Package_DFN_QFN:WQFN-16-1EP_3x3mm_P0.5mm_EP1.68x1.68mm',
               pins, d.sheet.key, lcsc='C2866175', mpn='TLA2528IRTER', mfr='TI'))
    d.C('100nF', '3V3_SYS', 'GND')
    d.C('1uF', 'U41_DECAP', 'GND', size='1206')
    d.group('Rail dividers')
    d.R('100k', '+24V', 'V24_SENSE')
    d.R('10k', 'V24_SENSE', 'GND')
    d.C('100nF', 'V24_SENSE', 'GND')
    d.R('47k', '+12V', 'V12_SENSE')
    d.R('10k', 'V12_SENSE', 'GND')
    d.C('100nF', 'V12_SENSE', 'GND')
    d.R('100k', '+24V_S1', 'S1_SENSE')
    d.R('10k', 'S1_SENSE', 'GND')
    d.C('100nF', 'S1_SENSE', 'GND')
    d.group('U42 NTC inputs')
    d.add(Part('U42', 'Analog_ADC:ADS1115IDGS', 'ADS1115IDGSR', 'Package_SO:VSSOP-10_3x3mm_P0.5mm',
               {'VDD': '3V3_SYS', 'GND': 'AGND', 'ADDR': 'AGND', 'ALERT/RDY': None, 'SDA': 'I2C_SDA',
                'SCL': 'I2C_SCL', 'AIN0': 'NTC1_ADC', 'AIN1': 'NTC2_ADC', 'AIN2': 'ADS_AIN2', 'AIN3': 'ADS_AIN3'},
               d.sheet.key, lcsc='C37593', mpn='ADS1115IDGSR', mfr='TI'))
    d.C('100nF', '3V3_SYS', 'AGND')
    d.add(Part('NT1', 'Device:NetTie_2', 'NetTie', 'NetTie:NetTie-2_SMD_Pad0.5mm', {'1': 'AGND', '2': 'GND'},
               d.sheet.key, assembly='none'))
    d.flag('AGND')
    d.TP('TP18', 'ADS_AIN2')
    d.TP('TP19', 'ADS_AIN3')
    for k, dref in ((1, 'D53'), (2, 'D54')):
        d.group('NTC%d' % k)
        d.R('10k 0.1%', '3V3_SYS', 'NTC%d' % k, desc='NTC reference')
        d.R('1k', 'NTC%d' % k, 'NTC%d_ADC' % k)
        d.C('100nF', 'NTC%d_ADC' % k, 'AGND')
        d.add(Part(dref, 'Diode:BAT54S', 'BAT54S', 'Package_TO_SOT_SMD:SOT-23',
                   {'A': 'AGND', 'K': '3V3_SYS', 'COM': 'NTC%d_ADC' % k}, d.sheet.key, lcsc='C47546',
                   mpn='BAT54S,215', mfr='Nexperia'))
    connector(d, 'X45')
    d.group('U43 board T/RH')
    d.add(Part('U43', 'kf2:SHT4x', 'SHT40-AD1F-R2',
               'Sensor_Humidity:Sensirion_DFN-4_1.5x1.5mm_P0.8mm_SHT4x_NoCentralPad',
               {'VDD': '3V3_SYS', 'VSS': 'GND', 'SDA': 'I2C_SDA', 'SCL': 'I2C_SCL'}, d.sheet.key,
               lcsc='C7461846', mpn='SHT40-AD1F-R2', mfr='Sensirion'))
    d.C('100nF', '3V3_SYS', 'GND')
