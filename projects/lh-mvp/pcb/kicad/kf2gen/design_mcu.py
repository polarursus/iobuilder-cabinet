"""Sheets: the STM32G0B1 board controller, its link to the UP (J1 socket on CN8) and the analog inputs."""

from .model import Part
from .design_common import connector

MCU_REF = 'U10'
# pin -> net; the full map with functions and defaults goes to kf2-board.json "mcu" (spec_sync)
MCU_PINS = {
    'PA0': 'NTC1_ADC', 'PA1': 'NTC2_ADC', 'PA2': 'MCU_UART_TX', 'PA3': 'MCU_UART_RX', 'PA4': None,
    'PA5': None, 'PA6': None, 'PA7': None, 'PA8': 'FAN1_TACH_L', 'PA9/UCPD1_DBCC1': 'IN_IEP',
    'PA10/UCPD1_DBCC2': 'IN_SP24', 'PA9/PA11': 'LED21_K', 'PA10/PA12': 'LED23_K', 'PA13': 'SWDIO',
    'PA14': 'SWCLK_RECOVERY', 'PA15': 'F13_OK',
    'PB0': 'IS_U20_ADC', 'PB1': 'IS_U21_ADC', 'PB2': 'V12_SENSE', 'PB3': 'PRB2_SCL_M', 'PB4': 'PRB2_SDA_M',
    'PB5': 'MAINT', 'PB6': 'KF5_RSTREQ_L', 'PB7': 'MODEM_OK_DRV', 'PB8': 'SHT_SCL', 'PB9': 'SHT_SDA',
    'PB10': 'IS_U24_ADC', 'PB11': 'V24_SENSE', 'PB12': 'CAN_RXD', 'PB13': 'CAN_TXD', 'PB14': None,
    'PB15': 'IN_CAM1',
    'PC0': 'IN_CAM2', 'PC1': 'DSEL0', 'PC2': 'UP_3V3_SENSE', 'PC3': 'HEARTBEAT_M', 'PC4': 'BR_SENSE_A',
    'PC5': 'BR_SENSE_B', 'PC6': 'FAN1_PWM_G', 'PC7': 'FAN2_PWM_G', 'PC8': 'FAN3_PWM_G', 'PC9': 'FAN2_TACH_L',
    'PC10': 'FAN3_TACH_L', 'PC11': 'UP_PWRBTN_DRV', 'PC12': 'DEN', 'PC13': 'IN_NET', 'PC14': 'IN_SENS',
    'PC15': 'UP_RESET_DRV', 'PF0': 'OSC_IN', 'PF1': 'OSC_OUT', 'PF2': 'MCU_NRST',
    'PD0': 'DI1_L', 'PD1': 'DI2_L', 'PD2': 'RS485_3_DE', 'PD3': 'KF5_PB_DRV', 'PD4': 'DI3_L',
    'PD5': 'DI4_L', 'PD6': 'DI5_L', 'PD8': 'RS485_3_TXD', 'PD9': 'RS485_3_RXD',
    'VBAT': '3V3_SYS', 'VREF+': 'VREF_2V5', 'VDD': '3V3_SYS', 'VSS': 'GND',
}
# peripheral of each used pin, for the firmware pin map in the spec; the pins sit on the package side
# that faces their far end (left: the PROFET inputs and the UP lines, top: the inputs and the probes)
MCU_AF = {
    'PA0': 'ADC1_IN0', 'PA1': 'ADC1_IN1', 'PA2': 'USART2_TX (bootloader)', 'PA3': 'USART2_RX (bootloader)',
    'PA8': 'TIM1_CH1 input capture',
    'PA9/UCPD1_DBCC1': 'GPIO out', 'PA10/UCPD1_DBCC2': 'GPIO out', 'PA9/PA11': 'GPIO out (LED sink)',
    'PA10/PA12': 'GPIO out (LED sink)', 'PA13': 'SWDIO', 'PA14': 'SWCLK / recovery request in', 'PA15': 'GPIO in',
    'PB0': 'ADC1_IN8', 'PB1': 'ADC1_IN9', 'PB2': 'ADC1_IN10', 'PB3': 'I2C3_SCL', 'PB4': 'I2C3_SDA', 'PB5': 'GPIO in (maintenance switch)',
    'PB6': 'GPIO in (EXTI)', 'PB7': 'GPIO out', 'PB8': 'I2C1_SCL', 'PB9': 'I2C1_SDA', 'PB10': 'ADC1_IN11',
    'PB11': 'ADC1_IN15', 'PB12': 'FDCAN2_RX', 'PB13': 'FDCAN2_TX', 'PB15': 'GPIO out',
    'PC0': 'GPIO out', 'PC1': 'GPIO out', 'PC2': 'GPIO in (UP alive)', 'PC3': 'GPIO in (EXTI)', 'PC4': 'ADC1_IN17 (branch ladder A)',
    'PC5': 'ADC1_IN18 (branch ladder B)', 'PC6': 'TIM2_CH3 PWM 25 kHz (spare fan X20)', 'PC7': 'TIM2_CH4 PWM 25 kHz (spare fan X22)',
    'PC8': 'TIM3_CH3 PWM 2 kHz (booster X21)',
    'PC9': 'TIM1_CH2 input capture', 'PC10': 'TIM1_CH3 input capture', 'PC11': 'GPIO out', 'PC12': 'GPIO out',
    'PC13': 'GPIO out (low drive, input of U21 only)', 'PC14': 'GPIO out (low drive, input of U21 only)',
    'PC15': 'GPIO out (low drive, gate of Q24 only)', 'PF0': 'HSE_IN 16 MHz', 'PF1': 'HSE_OUT 16 MHz', 'PF2': 'NRST',
    'PD0': 'GPIO in', 'PD1': 'GPIO in', 'PD2': 'USART3_DE', 'PD3': 'GPIO out', 'PD4': 'GPIO in', 'PD5': 'GPIO in',
    'PD6': 'GPIO in', 'PD8': 'USART3_TX', 'PD9': 'USART3_RX',
}

# reset defaults of the MCU outputs: the pins are inputs while the MCU is in reset, unprogrammed or dead
PULL_UP = ('IN_NET', 'IN_SENS')
PULL_DOWN = ('IN_IEP', 'IN_SP24', 'IN_CAM1', 'IN_CAM2', 'DEN', 'DSEL0', 'FAN1_PWM_G', 'FAN2_PWM_G',
             'FAN3_PWM_G', 'KF5_PB_DRV', 'UP_RESET_DRV', 'UP_PWRBTN_DRV', 'MODEM_OK_DRV', 'MAINT')

# branch voltage ladders: ADC node -> branch outputs on 100k and 220k
BRANCH_LADDERS = {'BR_SENSE_A': ('+24V_SENS', '+24V_DI'),
                  'BR_SENSE_B': ('+24V_SP', '+24V_NET')}
# clamp diode at the ADC input of each PROFET current sense
IS_CLAMPS = {'U20': 'D60', 'U21': 'D61', 'U24': 'D63'}

# UP CN8 pin -> board net (UP side of the series resistors)
CN8 = {1: '3V3_UP', 17: '3V3_UP', 8: 'UP_TXD', 10: 'UP_RXD', 29: 'MCU_RECOVERY_REQ', 31: 'MCU_RST_REQ',
       37: 'HEARTBEAT', 6: 'GND', 9: 'GND', 14: 'GND', 20: 'GND', 25: 'GND', 30: 'GND', 34: 'GND', 39: 'GND'}


def socket_pad(up_pin):
    """The UP sits upside down on J1. KiCad's socket footprint is the mirror of a header (pad 2 at -2.54 mm),
    which is exactly that flip: with J1 turned 180 deg, socket pad k mates UP pin k."""
    return up_pin


def mcu(d):
    d.begin_sheet('mcu', 'Board controller STM32G0B1RET6', notes=[
        'STM32G0B1RET6 (LQFP-64) replaces the I2C expanders, both TLA2528, the TCA9546A mux, the TCA4307 and the',
        'watchdog chain of rev 0.2. Firmware from the pin map in kf2-board.json "mcu".',
        'Own bootloader (MCUboot) in write-protected flash: signed images, A/B trial boot, serial recovery on',
        'USART2 PA2/PA3 (CN8 pins 10/8). Option bytes nBOOT_SEL = 1, nBOOT0 = 1: always main flash, BOOT0 ignored;',
        'a blank part still boots the ROM loader (empty check) for the first programming. CN8 29 is the recovery',
        'request: through 1k to PA14 (SWCLK), 10k down = normal boot; MCUboot reads PA14 at reset. SWD stays usable.',
        'NRST (PF2-NRST): only a pulse from the UP through 100 nF into Q27, so a stuck UP GPIO cannot hold the',
        'MCU in reset. VREFBUF 2.5 V on VREF+ feeds the NTC dividers (ratiometric) and is the ADC reference.',
        'Reset defaults by pull resistors: network and sensor supply ON, camera, spare 12 V, -KF5 and dehumidifier OFF,',
        'fans 100 % (PWM released), modem alarm open (= alarm). The PC (UP) is never switched.',
        'Y1 16 MHz on PF0/PF1 clocks the CAN bit timing: HSI16 (+-1 %) is too close to the CAN tolerance.',
    ])
    d.group('MCU')
    pins = dict(MCU_PINS)
    d.add(Part(MCU_REF, 'MCU_ST_STM32G0:STM32G0B1R_B-C-E_Tx', 'STM32G0B1RET6', 'Package_QFP:LQFP-64_10x10mm_P0.5mm',
               pins, d.sheet.key, lcsc='C2829307', mpn='STM32G0B1RET6', mfr='STMicroelectronics'))
    d.C('4.7uF', '3V3_SYS', 'GND', size='0805', desc='VDD bulk')
    d.C('100nF', '3V3_SYS', 'GND', desc='VDD/VDDA')
    d.C('100nF', '3V3_SYS', 'GND', desc='VBAT')
    d.C('1uF', 'VREF_2V5', 'GND', size='1206', desc='VREFBUF output')
    d.C('100nF', 'VREF_2V5', 'GND', desc='VREFBUF output')
    d.flag('VREF_2V5')
    d.group('Crystal for the CAN bit timing')
    d.add(Part('Y1', 'Device:Crystal_GND24', '16MHz', 'Crystal:Crystal_SMD_3225-4Pin_3.2x2.5mm',
               {'1': 'OSC_IN', '3': 'OSC_OUT', '2': 'GND', '4': 'GND'}, d.sheet.key, lcsc='C13738', mpn='X322516MLB4SI',
               mfr='YXC', desc='16 MHz, 9 pF, ESR 50 ohm'))
    d.C('10pF', 'OSC_IN', 'GND', ref='C708', desc='crystal load')
    d.C('10pF', 'OSC_OUT', 'GND', ref='C709', desc='crystal load')
    d.group('Reset and boot')
    d.C('100nF', 'MCU_NRST', 'GND', desc='NRST filter')
    d.C('100nF', 'MCU_RST_REQ', 'MCU_RST_G', desc='UP reset pulse: AC coupled, about 10 ms')
    d.R('100k', 'MCU_RST_G', 'GND')
    d.NMOS('Q27', 'MCU_RST_G', 'MCU_NRST')
    d.R('1k', 'MCU_RECOVERY_REQ', 'SWCLK_RECOVERY', desc='UP recovery request; an SWD probe overrides it')
    d.R('10k', 'SWCLK_RECOVERY', 'GND', desc='normal boot by default')
    d.add(Part('J5', 'Connector:Conn_ARM_JTAG_SWD_10', 'SWD', 'Connector_PinHeader_1.27mm:PinHeader_2x05_P1.27mm_Vertical_SMD',
               {'VTref': '3V3_SYS', 'SWDIO/TMS': 'SWDIO', 'SWCLK/TCK': 'SWCLK_RECOVERY', 'SWO/TDO': None,
                'NC/TDI': None, '~{RESET}': 'MCU_NRST', 'GND': 'GND', 'GNDDetect': 'GND', 'KEY': None},
               d.sheet.key, lcsc='C59983', mpn='1.27-2*5PLTM', desc='SWD, Cortex 10-pin'))
    d.TP('TP14', 'MCU_NRST')
    d.group('Reset defaults')
    for net in PULL_UP:
        d.R('10k', net, '3V3_SYS', desc='MCU reset default ON')
    for net in PULL_DOWN:
        d.R('100k' if net.endswith(('_G', '_DRV')) else '10k', net, 'GND', desc='MCU reset default OFF')
    d.group('Status LEDs and maintenance switch')
    d.R('330', '3V3_SYS', 'LED21_A')
    d.LED('LED21', 'LED21_A', 'LED21_K', desc='RUN (MCU)')
    d.R('330', '3V3_SYS', 'LED23_A')
    d.LED('LED23', 'LED23_A', 'LED23_K', desc='ALARM (MCU)')
    d.add(Part('SW4', 'Switch:SW_DIP_x02', 'DSHP02TSGET', 'Button_Switch_SMD:SW_DIP_SPSTx02_Slide_KingTek_DSHP02TS_W7.62mm_P1.27mm',
               {'1': '3V3_SYS', '4': 'MAINT', '2': None, '3': None}, d.sheet.key, lcsc='C40735', mpn='DSHP02TSGET',
               mfr='KINGTEK', desc='1 = maintenance: no periodic UP reset'))


def up_link(d):
    d.begin_sheet('up_link', 'Link to -KF1 UP Squared TWL: J1 socket on CN8, UART, reset and recovery requests', notes=[
        'The UP is mounted upside down; CN8 plugs straight into the J1 socket. The socket footprint is the mirror',
        'of a header, so with J1 turned 180 deg pad k mates UP pin k (pin 1 = 3V3_UP). 3V3_UP only feeds the UP sense.',
        'UART at 3.3 V: 1k series both ways (no back-feed while one side is off), 100k idle pull-up on the MCU RX.',
        'CN8 pin 31 (GPIO12) pulses the MCU reset, pin 29 (GPIO11) requests bootloader recovery, pin 37 (GPIO15) is',
        'the OS heartbeat.',
    ])
    d.group('J1 socket')
    pads = {str(socket_pad(p)): n for p, n in CN8.items()}
    for k in range(1, 41):
        pads.setdefault(str(k), None)
    connector(d, 'J1', nets=pads)
    d.group('Signals to the MCU')
    d.R('1k', 'UP_TXD', 'MCU_UART_RX')
    d.R('100k', 'MCU_UART_RX', '3V3_SYS')
    d.R('1k', 'MCU_UART_TX', 'UP_RXD')
    d.R('1k', 'HEARTBEAT', 'HEARTBEAT_M')
    d.R('100k', 'HEARTBEAT_M', 'GND')
    d.R('10k', '3V3_UP', 'UP_3V3_SENSE', desc='UP alive')
    d.R('100k', 'UP_3V3_SENSE', 'GND')
    d.R('100k', 'MCU_RST_REQ', 'GND')
    d.R('100k', 'MCU_RECOVERY_REQ', 'GND')
    d.C('100nF', '3V3_UP', 'GND')
    d.flag('3V3_UP')
    d.TP('TP8', '3V3_UP')
    d.TP('TP10', 'UP_TXD')
    d.TP('TP11', 'UP_RXD')
    d.TP('TP12', 'HEARTBEAT')


def analog(d):
    d.begin_sheet('analog', 'Analog inputs: rails, PROFET current sense, NTC1-NTC2, branch senses', notes=[
        'ADC reference VREFBUF 2.5 V. Rails: +24V 100k/10k (full scale 27.5 V), +12V 47k/10k (14.3 V).',
        'PROFET IS: 1.2k R_IS, 4.7k + 10 nF on the switch sheets, BAT54S clamp at the MCU pin.',
        'NTC 10k (B3435) from VREF_2V5 through 10k 0.1 %: ratiometric. 1k + 100 nF + BAT54S per input, SRV05-4 at the',
        'connector. NTC1 box hot zone, NTC2 climate unit outlet (X45). The tower sensors sit on the CAN boards (X49).',
        'Branch ladders (ADC, read ratiometric to V24_SENSE): A = B05 100k, B12 220k; B = B11 100k, B04 220k;',
        '4.7k + 10 nF to M. Both on: 1.54 V at 24 V, 100k alone 1.06 V, 220k alone 0.48 V.',
        'A tripped PTC leaves at most about 2 V on its branch: under a fifth of a step. F13_OK stays digital.',
    ])
    d.group('Rail dividers')
    for top, mid, r in (('+24V', 'V24_SENSE', '100k'), ('+12V', 'V12_SENSE', '47k')):
        d.R(r, top, mid)
        d.R('10k', mid, 'GND')
        d.C('100nF', mid, 'GND')
    d.group('Current sense clamps')
    for ic, clamp in IS_CLAMPS.items():
        d.add(Part(clamp, 'Diode:BAT54S', 'BAT54S', 'Package_TO_SOT_SMD:SOT-23',
                   {'A': 'GND', 'K': '3V3_SYS', 'COM': 'IS_%s_ADC' % ic}, d.sheet.key, lcsc='C47546',
                   mpn='BAT54S,215', mfr='Nexperia'))
    d.group('Branch senses')
    for node, nets in BRANCH_LADDERS.items():
        for (net, r) in zip(nets, ('100k', '220k')):
            d.R(r, net, node, desc='%s ladder' % node)
        d.R('4.7k', node, 'GND')
        d.C('10nF', node, 'GND')
    d.R('33k', '+12V_UP', 'F13_OK', desc='F13 sense')
    d.R('10k', 'F13_OK', 'GND')
    for k in (1, 2):
        d.group('NTC%d' % k)
        d.R('10k 0.1%', 'VREF_2V5', 'NTC%d' % k, desc='NTC reference')
        d.R('1k', 'NTC%d' % k, 'NTC%d_ADC' % k)
        d.C('100nF', 'NTC%d_ADC' % k, 'GND')
        d.add(Part('D%d' % (52 + k), 'Diode:BAT54S', 'BAT54S', 'Package_TO_SOT_SMD:SOT-23',
                   {'A': 'GND', 'K': '3V3_SYS', 'COM': 'NTC%d_ADC' % k}, d.sheet.key, lcsc='C47546',
                   mpn='BAT54S,215', mfr='Nexperia'))
    d.group('NTC connector and ESD')
    connector(d, 'X45')
    d.ESD4('U46', ['NTC1', 'NTC2'], '3V3_SYS')
