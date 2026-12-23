"""Builds sb1.kicad_pcb: four layers, GND plane on L2, 3V3_SYS on L3, silk."""

import os

import pcbnew

from kf2gen import board as project_board
from kf2gen import schematic, silk, silk_tidy
from kf2gen.pcb_build import BOARD_W, edge_keepouts, populate, rect, save, zone

from .place import place

STACKUP = """		(stackup
			(layer "F.SilkS" (type "Top Silk Screen"))
			(layer "F.Paste" (type "Top Solder Paste"))
			(layer "F.Mask" (type "Top Solder Mask") (thickness 0.01))
			(layer "F.Cu" (type "copper") (thickness 0.035))
			(layer "dielectric 1" (type "prepreg") (thickness 0.2104) (material "FR4") (epsilon_r 4.4) (loss_tangent 0.02))
			(layer "In1.Cu" (type "copper") (thickness 0.0152))
			(layer "dielectric 2" (type "core") (thickness 1.065) (material "FR4") (epsilon_r 4.6) (loss_tangent 0.02))
			(layer "In2.Cu" (type "copper") (thickness 0.0152))
			(layer "dielectric 3" (type "prepreg") (thickness 0.2104) (material "FR4") (epsilon_r 4.4) (loss_tangent 0.02))
			(layer "B.Cu" (type "copper") (thickness 0.035))
			(layer "B.Mask" (type "Bottom Solder Mask") (thickness 0.01))
			(layer "B.Paste" (type "Bottom Solder Paste"))
			(layer "B.SilkS" (type "Bottom Silk Screen"))
			(copper_finish "ENIG")
			(dielectric_constraints no)
		)
"""
FAB_NOTES = [
    'FAB: JLCPCB, 4 layers, 90 x 56 x 1.6 mm, FR-4 TG155 (UL 94 V-0), outer 1 oz, inner 0.5 oz, ENIG, green mask.',
    'Stack-up L1 signals, L2 GND, L3 3V3, L4 signals and GND. Milled slots 1.0 mm on three sides of U5.',
    'Conformal coating after test: keep out U5, the connectors, SW1, SW2, J5, TPs and the mounting holes.',
]
PIN_TEXT = {'+24V': '24V', 'CHASSIS_H1': 'SH', 'CAN_L': 'L', 'CAN_H': 'H', '3V3_EXT': '3V3', 'I2C_SDA': 'SDA', 'I2C_SCL': 'SCL',
            'NTC1': 'T1', 'NTC2': 'T2', 'NTC3': 'T3'}
LED_LABEL = {'LED1': 'RUN', 'LED19': '5V', 'LED20': '3V3'}
def _silk(board, design, P):
    silk.PIN_FUNC.update(PIN_TEXT)
    silk.connectors(board, design, P)
    silk.test_points(board, design, P)
    for ref, label in LED_LABEL.items():
        x, y, _ = P.pos[ref]
        silk.text(board, label, x + 1.8, y, 1.0, just='left')
    x, y, _ = P.pos['SW1']
    silk.text(board, '1-2 BIT RATE', x, y - 4.4, 1.0)
    silk.text(board, '3-4 TERM', x, y - 6.0, 1.0)
    x, y, _ = P.pos['SW2']
    silk.text(board, 'ADDRESS 1-F', x, y + 6.5, 1.0)
    rows = ['IO Builder CAN sensor board SB1', '%s Rev %s  %s' % (schematic.DOC, schematic.REV.split()[0], schematic.DATE),
            'SW2: address 1-F, 0 = not set', 'SW1 1-2: OFF OFF 125k, ON OFF 250k,', 'OFF ON 500k, ON ON 1M',
            'SW1 3-4 ON: last board on the cable', 'PLACE ____________', 'S/N ____________']
    for k, row in enumerate(rows):
        silk.text(board, row, 45.0, 38.0 - 2.4 * k, 1.4, layer=pcbnew.B_SilkS)
    for k, note in enumerate(FAB_NOTES):
        silk.text(board, note, 0.0, -6.0 - 2.2 * k, 1.2, layer=pcbnew.Cmts_User, just='left')


def build(design, out_dir):
    path = os.path.join(out_dir, project_board.NAME + '.kicad_pcb')
    P = place(design)
    board, nets = populate(design, P, path, 4)
    zone(board, nets['GND'], pcbnew.In1_Cu, rect(*BOARD_W), name='GND plane L2')
    zone(board, nets['3V3_SYS'], pcbnew.In2_Cu, rect(*BOARD_W), name='3V3_SYS plane L3')
    zone(board, nets['GND'], pcbnew.B_Cu, rect(*BOARD_W), name='GND pour L4')
    edge_keepouts(board)
    _silk(board, design, P)
    silk_tidy.tidy(board)
    save(board, design, path, out_dir, STACKUP)
    return P
