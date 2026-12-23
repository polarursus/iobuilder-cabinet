"""Net classes, design rules and derived spec sections of the sensor board."""

from .design import MCU_AF, MCU_PINS, MCU_REF

# name: (track mm, clearance mm, via dia, via drill, nets or patterns, description)
NETCLASSES = [
    ('PWR_IN', 1.0, 0.2, 0.8, 0.4, ['+24V'], '24 V of the bus cable from X1 to X2: 0.5 A at most, fused at the source'),
    ('SUPPLY', 0.4, 0.2, 0.6, 0.3, ['VLOG', '5V_SYS', '3V3_SYS', '3V3_EXT', 'U3_SW', 'GND'], 'logic supplies and ground stubs'),
]
LOGIC_PATTERNS = ['CAN_TXD', 'CAN_RXD', 'OSC_*', 'MCU_*', 'SWDIO', 'SWCLK', 'SHT_*', 'I2C_*', 'NTC?', 'NTC?_ADC', 'ADDR?', 'RATE?',
                  'V24_SENSE', 'VREF_2V5', 'LED*_A', 'LED*_K', 'U3_FB', 'U3_PGOOD']
DRU = """(version 1)
# PELV board
(rule "24 V to 3.3 V logic"
  (constraint clearance (min 0.5mm))
  (condition "A.NetClass == 'LOGIC' && B.NetClass == 'PWR_IN'"))
(rule "CHASSIS (shield) to everything else"
  (constraint clearance (min 1.0mm))
  (condition "A.NetName == 'CHASSIS_H*' && A.NetName != B.NetName"))
"""
RAILS = {
    'GND': 'single PELV 0 V of the bus cable and the logic',
    '+24V': '24 V of the bus cable, joined through from X1 to X2',
    'VLOG': 'supply input after the reverse polarity diode D3',
    '5V_SYS': 'LM5163 output: CAN transceiver, LDO U4',
    '3V3_SYS': 'XC6206 output: controller, SHT40',
    '3V3_EXT': '3.3 V of the I2C port X4, switched by Q1, off after reset',
    'VREF_2V5': 'VREFBUF 2.5 V of the controller: ADC reference and NTC divider supply',
    'CHASSIS_H1': 'shield of the bus cable, joined through; plated hole H1, 4.7 nF 1 kV to GND',
}


def spec_sections(design, spec):
    part = design.by_ref[MCU_REF]
    pin_of = {net: num for num, net in part.resolved.items() if net}
    spec['mcu'] = {'part': 'STM32G0B1CBT6 (LQFP-48, LCSC C2847904)', 'ref': MCU_REF,
                   'clock': '16 MHz crystal (HSE) for the CAN bit timing',
                   'bootloader': 'MCUboot, two image slots, signed images; updates over CAN from the control board, SWD on J5 for the first one',
                   'pins': [{'pin': int(pin_of[MCU_PINS[k]]), 'port': k.split('/')[0], 'net': MCU_PINS[k], 'function': MCU_AF[k]} for k in MCU_AF]}
