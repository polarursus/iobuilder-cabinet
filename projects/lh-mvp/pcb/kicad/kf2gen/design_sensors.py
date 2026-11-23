"""Sheet: T/RH sensors on I2C behind the TCA9546A mux: two external SHT45 probes and the board SHT40."""

from .model import Part
from .design_common import connector

PROBES = [('X46', 1, 'SD0', 'SC0', 'tower / motor space, air behind the window'),
          ('X47', 2, 'SD1', 'SC1', 'outside ambient, in a radiation shield')]


def sensors(d):
    d.begin_sheet('sensors', 'T/RH sensors: I2C mux U44, probes X46/X47, board SHT40 U43', notes=[
        'All three sensors are SHT4x at 0x44, so U44 TCA9546A (0x70) gives each its own channel:',
        'ch0 probe 1 (X46), ch1 probe 2 (X47), ch2 board U43, ch3 spare. MUX_RESET_N from U30 P12.',
        'Probes: SHT45-AD1F (filter membrane) at 1-4 m through M12. Probe channel: 2.2k pull-ups to 3V3_PRB,',
        '33 ohm series, SRV05-4 ESD at the connectors; run the bus at 50-100 kHz (rise time about 0.4 us at 4 m).',
        '3V3_PRB is switched with the sensor supply (IN_SENS, Q25/Q26): the UP can power-cycle a hung probe.',
        'Pull-ups to 3V3_PRB, so an unpowered probe is never fed through its I2C pins.',
        'U43 SHT40-AD1F at the bottom edge on a slotted tongue (milled on three sides), away from the hot zone:',
        'box T/RH and dew point. Keep U43 and the probes out of the conformal coating.',
    ])
    d.group('U44 I2C mux')
    d.add(Part('U44', 'Interface_Expansion:TCA9546APW', 'TCA9546APWR', 'Package_SO:TSSOP-16_4.4x5mm_P0.65mm',
               {'VCC': '3V3_SYS', 'GND': 'GND', 'SDA': 'I2C_SDA', 'SCL': 'I2C_SCL', '~{RESET}': 'MUX_RESET_N',
                'A0': 'GND', 'A1': 'GND', 'A2': 'GND', 'SD0': 'PRB1_SDA_M', 'SC0': 'PRB1_SCL_M',
                'SD1': 'PRB2_SDA_M', 'SC1': 'PRB2_SCL_M', 'SD2': 'SHT_SDA', 'SC2': 'SHT_SCL',
                'SD3': 'MUX_SD3', 'SC3': 'MUX_SC3'}, d.sheet.key, lcsc='C201653', mpn='TCA9546APWR', mfr='TI'))
    d.C('100nF', '3V3_SYS', 'GND')
    for net in ('MUX_SD3', 'MUX_SC3'):
        d.R('10k', net, '3V3_SYS')
    d.TP('TP29', 'MUX_SD3')
    d.TP('TP30', 'MUX_SC3')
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
