"""Circuit of the sensor board: bus and supply, controller, sensors, mechanical parts."""

from kf2gen.design_can import bus_tvs, transceiver
from kf2gen.design_common import connector
from kf2gen.design_power import logic_supply
from kf2gen.model import Design, Part
from kf2gen.symlib import pin_table

MCU_REF = 'U1'
MCU_PINS = {
    'PA0': 'NTC1_ADC', 'PA1': 'NTC2_ADC', 'PA2': 'NTC3_ADC', 'PA3': 'V24_SENSE',
    'PA13': 'SWDIO', 'PA14': 'SWCLK', 'PA15': 'LED1_K',
    'PB3': 'I2C_SCL_M', 'PB4': 'I2C_SDA_M', 'PB5': 'I2C_PWR_N', 'PB8': 'SHT_SCL', 'PB9': 'SHT_SDA',
    'PB12': 'CAN_RXD', 'PB13': 'CAN_TXD', 'PC6': 'ADDR1', 'PC7': 'ADDR2', 'PA10/UCPD1_DBCC2': 'ADDR4', 'PA9/UCPD1_DBCC1': 'ADDR8',
    'PB14': 'RATE1', 'PB11': 'RATE2',
    'PF0': 'OSC_IN', 'PF1': 'OSC_OUT', 'PF2': 'MCU_NRST',
    'VBAT': '3V3_SYS', 'VREF+': 'VREF_2V5', 'VDD': '3V3_SYS', 'VSS': 'GND',
}
MCU_AF = {
    'PA0': 'ADC1_IN0', 'PA1': 'ADC1_IN1', 'PA2': 'ADC1_IN2', 'PA3': 'ADC1_IN3 (24 V / 11)', 'PA13': 'SWDIO', 'PA14': 'SWCLK',
    'PA15': 'GPIO out (LED sink)', 'PB3': 'I2C3_SCL', 'PB4': 'I2C3_SDA', 'PB5': 'GPIO out, low = port supply on',
    'PB8': 'I2C1_SCL', 'PB9': 'I2C1_SDA', 'PB12': 'FDCAN2_RX', 'PB13': 'FDCAN2_TX', 'PC6': 'GPIO in, pull-up (address 1)',
    'PC7': 'GPIO in, pull-up (address 2)', 'PA10/UCPD1_DBCC2': 'GPIO in, pull-up (address 4)',
    'PA9/UCPD1_DBCC1': 'GPIO in, pull-up (address 8)', 'PB14': 'GPIO in, pull-up (bit rate)', 'PB11': 'GPIO in, pull-up (bit rate)', 'PF0': 'HSE_IN 16 MHz', 'PF1': 'HSE_OUT 16 MHz', 'PF2': 'NRST',
}
MCU_UNUSED = ('PA4', 'PA5', 'PA6', 'PA7', 'PA8', 'PA9/PA11', 'PA10/PA12', 'PB0', 'PB1',
              'PB2', 'PB6', 'PB7', 'PB10', 'PB15', 'PC13', 'PC14', 'PC15', 'PD0', 'PD1', 'PD2', 'PD3')


def bus(d):
    d.begin_sheet('bus', 'Bus cable: 24 V and CAN, through from X1 to X2', notes=[
        'X1 comes from the control board or from the sensor board before, X2 goes to the next one; X1 and X2 have the same pins.',
        'U6 TJA1051T/3 on FDCAN2 (PB12 RX, PB13 TX), common mode choke L6, NUP2105L for both connectors: the bus cores',
        'stand +-58 V DC, so a touch with the 24 V core of the cable does no harm.',
        'SW2 rotary switch, real code, 0 = every contact open: address 1 to F (15), 0 = not set, the board stays off the bus.',
        'SW1 poles 1 and 2: bit rate, OFF OFF 125, ON OFF 250, OFF ON 500, ON ON 1000 kbit/s. Address and rate are read at',
        'power-up; the contacts pull to GND, pull-ups inside the controller. SW1 poles 3 and 4 (both ON on the last board',
        'of the cable): split termination 60 + 60 ohm, two 120 ohm 1206 in parallel each, 4.7 nF from the middle to GND.',
        'D1 across the 24 V, D3 (sheet logic supply) against reverse polarity. Shield joined through, to the plated hole H1.',
    ])
    d.group('Connectors')
    connector(d, 'X1')
    connector(d, 'X2')
    d.group('24 V and shield')
    d.TVS('D1', 'SMBJ33CA', '+24V')
    d.C('10uF', '+24V', 'GND', size='1210')
    d.C('4.7nF 1kV', 'CHASSIS_H1', 'GND', size='1206', desc='shield')
    d.flag('+24V')
    d.flag('GND')
    transceiver(d, 'U6', 'L6')
    bus_tvs(d, 'D2')
    d.group('Address')
    d.add(Part('SW2', 'Switch:SW_Coded_SH-7050', 'SDR-16', 'kf2:SW_Rotary_Sungmun_SDR_10x10mm_THT',
               {'C': 'GND', '1': 'ADDR1', '2': 'ADDR2', '4': 'ADDR4', '8': 'ADDR8'}, d.sheet.key, lcsc='C5139406',
               mpn='SDR-16', mfr='SUNGMUN', assembly='tht', desc='CAN address 1 to F, 16 positions, real code, IP67'))
    d.group('Bit rate and termination')
    d.add(Part('SW1', 'Switch:SW_DIP_x04', 'DSHP04TSGET', 'Button_Switch_SMD:SW_DIP_SPSTx04_Slide_KingTek_DSHP04TS_W7.62mm_P1.27mm',
               {'1': 'GND', '8': 'RATE1', '2': 'GND', '7': 'RATE2', '3': 'CAN_H', '6': 'CAN_TH', '4': 'CAN_L', '5': 'CAN_TL'},
               d.sheet.key, lcsc='C40736', mpn='DSHP04TSGET', mfr='KINGTEK', desc='1-2 bit rate, 3-4 termination'))
    for line in ('CAN_TH', 'CAN_TL'):
        for _ in range(2):
            d.R('120', line, 'CAN_SPLIT', size='1206', desc='split termination, two in parallel')
    d.C('4.7nF 1kV', 'CAN_SPLIT', 'GND', size='1206', desc='split termination')


def controller(d):
    d.begin_sheet('mcu', 'Controller STM32G0B1CBT6', notes=[
        'MCUboot boot loader, signed images, updates over CAN; J5 (SWD) for the first one.',
        'VREFBUF 2.5 V on VREF+ feeds the NTC dividers (ratiometric) and is the ADC reference.',
        'PB5 high or floating: the supply of the sensor port X4 is off. LED1: running (blinks in normal operation).',
    ])
    d.group('Controller')
    pins = dict(MCU_PINS)
    pins.update({k: None for k in MCU_UNUSED})
    d.add(Part(MCU_REF, 'MCU_ST_STM32G0:STM32G0B1C_B-C-E_Tx', 'STM32G0B1CBT6', 'Package_QFP:LQFP-48_7x7mm_P0.5mm', pins, d.sheet.key,
               lcsc='C2847904', mpn='STM32G0B1CBT6', mfr='STMicroelectronics'))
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
    d.C('10pF', 'OSC_IN', 'GND', desc='crystal load')
    d.C('10pF', 'OSC_OUT', 'GND', desc='crystal load')
    d.group('Reset and programming')
    d.C('100nF', 'MCU_NRST', 'GND', desc='NRST filter')
    d.R('10k', 'SWCLK', 'GND', desc='normal boot by default')
    d.add(Part('J5', 'Connector:Conn_ARM_JTAG_SWD_10', 'SWD', 'Connector_PinHeader_1.27mm:PinHeader_2x05_P1.27mm_Vertical_SMD',
               {'VTref': '3V3_SYS', 'SWDIO/TMS': 'SWDIO', 'SWCLK/TCK': 'SWCLK', 'SWO/TDO': None, 'NC/TDI': None,
                '~{RESET}': 'MCU_NRST', 'GND': 'GND', 'GNDDetect': 'GND', 'KEY': None},
               d.sheet.key, lcsc='C59983', mpn='1.27-2*5PLTM', desc='SWD, Cortex 10-pin'))
    d.group('LED and supply voltage')
    d.R('330', '3V3_SYS', 'LED1_A')
    d.LED('LED1', 'LED1_A', 'LED1_K', desc='RUN')
    d.R('100k', '+24V', 'V24_SENSE', desc='24 V / 11')
    d.R('10k', 'V24_SENSE', 'GND')
    d.C('100nF', 'V24_SENSE', 'GND')


def sensors(d):
    d.begin_sheet('sensors', 'Sensors: SHT40, three NTC inputs, I2C port', notes=[
        'U5 SHT40-AD1B (I2C1, address 0x44) on a tongue milled free on three sides, away from the 5 V stage.',
        'NTC 10k (B3435) from VREF_2V5 through 10k 0.1 %; 1k + 100 nF + BAT54S per input, SRV05-4 at the connector.',
        'X4: I2C3 with 2.2k pull-ups to 3V3_EXT, 33 ohm in series, SRV05-4 at the connector, 50-100 kHz: any 3.3 V I2C sensor,',
        'for example the pressure sensors Sensirion SDP810-125Pa (0x25) and SDP811-500Pa (0x26), both on one port. 3V3_EXT is switched by Q1 and off',
        'after reset: a short on the cable resets the controller, which then leaves the port off and reports it.',
    ])
    d.group('Temperature and humidity')
    d.add(Part('U5', 'kf2:SHT4x', 'SHT40-AD1B-R2', 'Sensor_Humidity:Sensirion_DFN-4_1.5x1.5mm_P0.8mm_SHT4x_NoCentralPad',
               {'VDD': '3V3_SYS', 'VSS': 'GND', 'SDA': 'SHT_SDA', 'SCL': 'SHT_SCL'}, d.sheet.key, lcsc='C2909890',
               mpn='SHT40-AD1B-R2', mfr='Sensirion'))
    d.C('100nF', '3V3_SYS', 'GND', desc='SHT40')
    d.R('10k', 'SHT_SDA', '3V3_SYS')
    d.R('10k', 'SHT_SCL', '3V3_SYS')
    for k in (1, 2, 3):
        d.group('NTC%d' % k)
        d.R('10k 0.1%', 'VREF_2V5', 'NTC%d' % k)
        d.R('1k', 'NTC%d' % k, 'NTC%d_ADC' % k)
        d.C('100nF', 'NTC%d_ADC' % k, 'GND')
        d.add(Part('D%d' % (3 + k), 'Diode:BAT54S', 'BAT54S', 'Package_TO_SOT_SMD:SOT-23',
                   {'A': 'GND', 'K': '3V3_SYS', 'COM': 'NTC%d_ADC' % k}, d.sheet.key, lcsc='C47546', mpn='BAT54S,215',
                   mfr='Nexperia'))
    d.group('NTC connector')
    connector(d, 'X3')
    d.ESD4('U7', ['NTC1', 'NTC2', 'NTC3'], '3V3_SYS')
    d.group('I2C port')
    d.add(Part('Q1', 'Transistor_FET:AO3401A', 'AO3401A', 'Package_TO_SOT_SMD:SOT-23',
               {'G': 'I2C_PWR_N', 'S': '3V3_SYS', 'D': '3V3_EXT'}, d.sheet.key, lcsc='C15127', mpn='AO3401A', mfr='AOS'))
    d.R('100k', 'I2C_PWR_N', '3V3_SYS', desc='port supply off by default')
    d.C('100nF', '3V3_EXT', 'GND')
    d.flag('3V3_EXT')
    for sig in ('SDA', 'SCL'):
        d.R('2.2k', 'I2C_%s_M' % sig, '3V3_EXT')
        d.R('33', 'I2C_%s_M' % sig, 'I2C_%s' % sig)
    connector(d, 'X4')
    d.ESD4('U8', ['I2C_SDA', 'I2C_SCL'], '3V3_EXT')


def mechanical(d):
    d.begin_sheet('mechanical', 'Mechanical: mounting holes, fiducials', notes=[
        'M3 holes. H1 is plated and carries the shield of the bus cable to the metal behind the board; the others are bare.',
    ])
    d.group('Holes')
    d.add(Part('H1', 'Mechanical:MountingHole_Pad', 'M3', 'MountingHole:MountingHole_3.2mm_M3_Pad_Via', {'1': 'CHASSIS_H1'},
               d.sheet.key, assembly='none'))
    for k in (2, 3, 4):
        d.add(Part('H%d' % k, 'Mechanical:MountingHole', 'M3', 'MountingHole:MountingHole_3.2mm_M3', {}, d.sheet.key, assembly='none'))
    d.group('Fiducials')
    for k in (1, 2, 3):
        d.add(Part('FID%d' % k, 'Mechanical:Fiducial', 'Fiducial', 'Fiducial:Fiducial_1mm_Mask2mm', {}, d.sheet.key, assembly='none'))


def build():
    d = Design()
    bus(d)
    logic_supply(d, fused=False)
    controller(d)
    sensors(d)
    mechanical(d)
    d.resolve(pin_table)
    return d
