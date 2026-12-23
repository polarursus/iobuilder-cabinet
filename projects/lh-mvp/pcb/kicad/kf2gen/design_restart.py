"""Sheets of the remote restart: the UP reset and power button at J4, the relays that open the coil circuits
of the drive and climate unit contactors (X18) and the two signals to the router (X19)."""

from .model import Part
from .design_common import connector

# relay -> (contactor it opens, MCU net, gate transistor, free-wheel diode, contact TVS, LED, X18 pins)
RELAYS = (('K1', 'drive contactor -QA1', 'DRIVE_OFF_DRV', 'Q31', 'D64', 'D66', 'LED24', (1, 2)),
          ('K2', 'climate unit contactor -QA2', 'CLIMATE_OFF_DRV', 'Q32', 'D65', 'D67', 'LED25', (3, 4)))


def up_reset(d):
    d.begin_sheet('up_reset', 'J4: reset and power button of the UP', notes=[
        'J4 goes to UP CN17: the MCU pulls UP_RESET (Q24) and UP_PWRBTN (Q28) low, both open drain, both off while the',
        'MCU is in reset or dead. The first step of a restart of the control PC; the second one is the 12 V cut (U24 ch1).',
    ])
    d.group('J4 to UP CN17')
    connector(d, 'J4', nets={'3': 'UP_PWRBTN'})
    d.NMOS('Q24', 'UP_RESET_DRV', 'UP_RESET')
    d.NMOS('Q28', 'UP_PWRBTN_DRV', 'UP_PWRBTN')
    d.ESD4('U54', ['UP_RESET', 'UP_PWRBTN'], '3V3_SYS')
    d.TP('TP24', 'UP_PWRBTN')


def relays(d):
    d.begin_sheet('restart', 'Remote restart: relays in the coil circuits of the drive and climate unit contactors (X18)', notes=[
        'The NC contact of K1 (K2) sits in series with the 24 V coil of the contactor -QA1 (-QA2). The MCU energises the',
        'relay to take the supply off the drive (the climate unit) for a restart; relay off, MCU in reset or board dead:',
        'the contactor stays in. Not a safety function: the emergency stop works on the STO inputs of the drive only.',
        'Songle SRD-24VDC-SL-C: coil 24 V about 15 mA from +24V_DI (F12), 1N4148W across it; the contact switches one',
        'contactor coil (2.2 W, 92 mA at 24 V DC), SMBJ33CA across it. The LED is lit while the supply is cut.',
        'Pinout of the SRD series: 1 common, 2 and 5 coil, 3 NO, 4 NC.',
    ])
    for ref, what, drv, q, dfw, tvs, led, (pc, pn) in RELAYS:
        d.group('%s: %s' % (ref, what))
        com, nc, low = ref + '_COM', ref + '_NC', ref + '_COIL'
        d.add(Part(ref, 'Relay:SANYOU_SRD_Form_C', 'SRD-24VDC-SL-C', 'Relay_THT:Relay_SPDT_SANYOU_SRD_Series_Form_C',
                   {'1': com, '2': '+24V_DI', '5': low, '3': None, '4': nc}, d.sheet.key, lcsc='C15840',
                   mpn='SRD-24VDC-SL-C', mfr='Songle', assembly='tht', desc='opens the coil circuit of the ' + what))
        d.NMOS(q, drv, low)
        d.add(Part(dfw, 'Diode:1N4148W', '1N4148W', 'Diode_SMD:D_SOD-123', {'K': '+24V_DI', 'A': low}, d.sheet.key,
                   lcsc='C81598', mpn='1N4148W', mfr='JSCJ', desc='free-wheel diode'))
        d.R('10k', '+24V_DI', led + '_A', size='1206')
        d.LED(led, led + '_A', low, desc='lit while the supply is cut')
        d.TVS(tvs, 'SMBJ33CA', com, gnd=nc)
    d.group('Connector')
    connector(d, 'X18')


def router(d):
    d.begin_sheet('router', 'Router signals X19: alarm output, restart request input', notes=[
        'X19.1: open-drain 2N7002 (60 V) to the digital input of the router -TF1: closed = OK. The gate pull-down opens it',
        'while the MCU is in reset or dead, so the router reports an alarm then. The RUTC50 input reads a voltage (low',
        '0-6 V, high from 8 V): 10k pull-up from the router supply +24V_NET (F04), so open reads high.',
        'X19.2: the open-collector output of the router (30 V, 0.3 A) pulls it to M: restart request, for the case that the',
        'control PC hangs and the board cannot be reached through it. 47k pull-up to 3V3_SYS, 4.7k + 100 nF, BAT54S clamp,',
        'SMBJ33CA. The firmware acts on a pulse and its length, never on a level: short = restart the control PC, long =',
        'restart every device in turn. Both signals refer to the ground of the router supply cable.',
    ])
    d.group('Alarm output')
    d.R('100', 'MODEM_OK_DRV', 'MODEM_OK_G')
    d.R('10k', '+24V_NET', 'MODEM_ALM', size='1206', desc='alarm pull-up')
    d.NMOS('Q29', 'MODEM_OK_G', 'MODEM_ALM')
    d.TVS('D29', 'SMBJ33CA', 'MODEM_ALM')
    d.group('Restart request input')
    d.TVS('D28', 'SMBJ33CA', 'ROUTER_REQ')
    d.R('4.7k', 'ROUTER_REQ', 'RST_REQ_L')
    d.R('47k', 'RST_REQ_L', '3V3_SYS')
    d.C('100nF', 'RST_REQ_L', 'GND')
    d.add(Part('D53', 'Diode:BAT54S', 'BAT54S', 'Package_TO_SOT_SMD:SOT-23',
               {'A': 'GND', 'K': '3V3_SYS', 'COM': 'RST_REQ_L'}, d.sheet.key, lcsc='C47546',
               mpn='BAT54S,215', mfr='Nexperia'))
    d.group('Connector')
    connector(d, 'X19')
