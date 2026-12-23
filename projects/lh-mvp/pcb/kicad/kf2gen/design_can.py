"""Sheet: CAN bus to the sensor boards (X49)."""

from .model import Part
from .design_common import connector


def transceiver(d, ref, choke):
    """TJA1051T/3 on CAN_TXD and CAN_RXD, common mode choke toward CAN_H and CAN_L."""
    d.group('Transceiver')
    d.add(Part(ref, 'Interface_CAN_LIN:TJA1051T-3', 'TJA1051T/3', 'Package_SO:SOIC-8_3.9x4.9mm_P1.27mm',
               {'TXD': 'CAN_TXD', 'RXD': 'CAN_RXD', 'VCC': '5V_SYS', 'VIO': '3V3_SYS', 'GND': 'GND', 'S': 'GND',
                'CANH': 'CAN_H_U', 'CANL': 'CAN_L_U'}, d.sheet.key, lcsc='C38695', mpn='TJA1051T/3/1J', mfr='NXP'))
    d.C('100nF', '5V_SYS', 'GND', desc='VCC')
    d.C('4.7uF', '5V_SYS', 'GND', size='0805', desc='VCC bulk for the dominant bits')
    d.C('100nF', '3V3_SYS', 'GND', desc='VIO')
    d.add(Part(choke, 'Filter:Choke_CommonMode_FerriteCore_1423', 'ACT45B-510-2P', 'kf2:L_CommonModeChoke_TDK_ACT45B',
               {'1': 'CAN_H_U', '4': 'CAN_H', '2': 'CAN_L_U', '3': 'CAN_L'}, d.sheet.key, lcsc='C76584',
               mpn='ACT45B-510-2P-TL003', mfr='TDK', desc='common mode choke 51 uH, 200 mA, 50 V'))


def bus_tvs(d, ref):
    d.add(Part(ref, 'Power_Protection:NUP2105L', 'NUP2105L', 'Package_TO_SOT_SMD:SOT-23',
               {'1': 'CAN_L', '2': 'CAN_H', '3': 'GND'}, d.sheet.key, lcsc='C2976509', mpn='NUP2105LT1G', mfr='DOWO'))


def can(d):
    d.begin_sheet('can', 'CAN bus to the sensor boards in the box and the tower (X49)', notes=[
        'MCU FDCAN2 (PB12 RX, PB13 TX), classic CAN at 125 or 250 kbit/s -> U56 TJA1051T/3 -> L6 -> X49. The board is one',
        'end of the bus: X49 -> -KF8 (box) -> -KF6 (tower body) -> -KF7 (head), which terminates the other end. One',
        'shielded cable with a data pair and a supply pair carries it.',
        'U56: VCC 5V_SYS, VIO 3V3_SYS, S to M (normal mode). CANH and CANL stand +-58 V DC, so a bus core touching the',
        '24 V core of the same cable does no harm. TXD pulls up inside: the bus stays free while the MCU is in reset.',
        'Split termination 60 + 60 ohm (two 120 ohm 1206 in parallel each) with 4.7 nF from the middle to M.',
        'L6 TDK ACT45B 51 uH common mode choke, D41 NUP2105L (24 V stand-off) at the connector.',
        'X49.1 +24V_SENS: the switched sensor supply (PTC F05 0.5 A), so the MCU can power-cycle the sensor boards.',
        'Shield X49.5 to the plated hole H3 (CHASSIS), 4.7 nF 1 kV from it to M.',
    ])
    transceiver(d, 'U56', 'L6')
    d.group('Termination')
    for line in ('CAN_H', 'CAN_L'):
        for _ in range(2):
            d.R('120', line, 'CAN_SPLIT', size='1206', desc='split termination, two in parallel')
    d.C('4.7nF 1kV', 'CAN_SPLIT', 'GND', size='1206', desc='split termination')
    d.group('Connector and TVS')
    connector(d, 'X49', nets={5: 'CHASSIS_H3'})
    bus_tvs(d, 'D41')
    d.C('4.7nF 1kV', 'CHASSIS_H3', 'GND', size='1206', desc='shield')
