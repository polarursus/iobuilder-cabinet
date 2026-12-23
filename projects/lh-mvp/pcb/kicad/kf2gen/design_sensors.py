"""Sheet: T/RH of the box and the spare I2C port, each on its own MCU I2C."""

from .model import Part
from .design_common import connector


def sensors(d):
    d.begin_sheet('sensors', 'Board T/RH sensor U43 and the spare I2C port X47', notes=[
        'I2C1 (PB8/PB9): U43 SHT40-AD1F (0x44) in the top right corner on a slotted tongue (milled on three sides),',
        'away from the hot zone. I2C3 (PB3/PB4): X47, spare, up to about 4 m of cable.',
        'X47: 2.2k pull-ups to 3V3_PRB, 33 ohm series, SRV05-4 ESD at the connector; run the bus at 50-100 kHz',
        '(rise time about 0.4 us at 4 m).',
        '3V3_PRB is switched with the sensor supply (IN_SENS, Q25/Q26): the MCU can power-cycle a hung sensor.',
        'The sensors of the tower sit on the CAN boards (sheet CAN, X49).',
    ])
    d.group('Probe supply 3V3_PRB')
    d.NMOS('Q25', 'IN_SENS', 'PRB_EN_N')
    d.add(Part('Q26', 'Transistor_FET:AO3401A', 'AO3401A', 'Package_TO_SOT_SMD:SOT-23',
               {'G': 'PRB_EN_N', 'S': '3V3_SYS', 'D': '3V3_PRB'}, d.sheet.key, lcsc='C15127', mpn='AO3401A',
               mfr='AOS'))
    d.R('10k', '3V3_SYS', 'PRB_EN_N')
    d.C('1uF', '3V3_PRB', 'GND', size='1206')
    d.C('100nF', '3V3_PRB', 'GND')
    d.flag('3V3_PRB')
    d.TP('TP31', '3V3_PRB')
    d.group('Spare I2C port X47')
    for sig in ('SDA', 'SCL'):
        m = 'PRB2_%s_M' % sig
        d.R('2.2k', m, '3V3_PRB')
        d.R('33', m, 'PRB2_%s' % sig)
    connector(d, 'X47')
    d.ESD4('U45', ['PRB2_SDA', 'PRB2_SCL'], '3V3_PRB')
    d.group('U43 board T/RH')
    d.add(Part('U43', 'kf2:SHT4x', 'SHT40-AD1F-R2',
               'Sensor_Humidity:Sensirion_DFN-4_1.5x1.5mm_P0.8mm_SHT4x_NoCentralPad',
               {'VDD': '3V3_SYS', 'VSS': 'GND', 'SDA': 'SHT_SDA', 'SCL': 'SHT_SCL'}, d.sheet.key,
               lcsc='C7461846', mpn='SHT40-AD1F-R2', mfr='Sensirion'))
    d.C('100nF', '3V3_SYS', 'GND')
    d.R('10k', 'SHT_SDA', '3V3_SYS')
    d.R('10k', 'SHT_SCL', '3V3_SYS')
