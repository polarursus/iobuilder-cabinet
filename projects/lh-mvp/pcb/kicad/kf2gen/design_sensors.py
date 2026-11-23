"""Sheet: T/RH sensors, each on its own MCU I2C: two external SHT45 probes and the board SHT40."""

from .model import Part
from .design_common import connector

PROBES = [('X46', 1, 'SD0', 'SC0', 'tower / motor space, air behind the window'),
          ('X47', 2, 'SD1', 'SC1', 'outside ambient, in a radiation shield')]


def sensors(d):
    d.begin_sheet('sensors', 'T/RH sensors: probes X46/X47 and the board SHT40 U43, each on its own MCU I2C', notes=[
        'All three sensors are SHT4x at 0x44, so each has its own MCU I2C: I2C1 (PB8/PB9) board U43,',
        'I2C2 (PB13/PB14) probe 1 X46 (tower), I2C3 (PC0/PC1) probe 2 X47 (outside).',
        'Probes: SHT45-AD1F (filter membrane) at 1-4 m. Probe channel: 2.2k pull-ups to 3V3_PRB, 33 ohm series,',
        'SRV05-4 ESD at the connectors; run the bus at 50-100 kHz (rise time about 0.4 us at 4 m).',
        '3V3_PRB is switched with the sensor supply (IN_SENS, Q25/Q26): the MCU can power-cycle a hung probe.',
        'U43 SHT40-AD1F at the bottom edge on a slotted tongue (milled on three sides), away from the hot zone.',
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
    for cid, k, sd, sc, where in PROBES:
        d.group('Probe %d (%s)' % (k, where))
        for sig in ('SDA', 'SCL'):
            m = 'PRB%d_%s_M' % (k, sig)
            d.R('2.2k', m, '3V3_PRB')
            d.R('33', m, 'PRB%d_%s' % (k, sig))
        connector(d, cid)
    d.group('Probe ESD')
    d.add(Part('U45', 'Power_Protection:SRV05-4', 'SRV05-4', 'Package_TO_SOT_SMD:SOT-23-6',
               {'IO1': 'PRB1_SDA', 'IO2': 'PRB1_SCL', 'IO3': 'PRB2_SDA', 'IO4': 'PRB2_SCL', 'VP': '3V3_PRB',
                'VN': 'GND'}, d.sheet.key, lcsc='C85364', mpn='SRV05-4'))
    d.group('U43 board T/RH')
    d.add(Part('U43', 'kf2:SHT4x', 'SHT40-AD1F-R2',
               'Sensor_Humidity:Sensirion_DFN-4_1.5x1.5mm_P0.8mm_SHT4x_NoCentralPad',
               {'VDD': '3V3_SYS', 'VSS': 'GND', 'SDA': 'SHT_SDA', 'SCL': 'SHT_SCL'}, d.sheet.key,
               lcsc='C7461846', mpn='SHT40-AD1F-R2', mfr='Sensirion'))
    d.C('100nF', '3V3_SYS', 'GND')
    d.R('10k', 'SHT_SDA', '3V3_SYS')
    d.R('10k', 'SHT_SCL', '3V3_SYS')
