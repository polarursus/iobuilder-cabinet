"""Project files: library tables and the .kicad_pro with net classes and board rules."""

import json
import os

# name: (track mm, clearance mm, via dia, via drill, nets or patterns, description)
NETCLASSES = [
    ('PWR_IN', 0.5, 0.2, 1.0, 0.5, ['+24V_IN', '+24V_F', '+24V', 'GND_X01', '+12V_IN', '+12V_F', '+12V', 'GND_X02'],
     'input rails up to 13.3 A (24 V, every load at its maximum) and 10 A (12 V): carried by pours and the L4 split plane; tracks as stubs'),
    ('BR_8A', 2.5, 0.2, 1.0, 0.5, ['+24V_FAN3'],
     'T8A branch (booster, 6.1 A): 2.5 mm = 10 A at 20 C rise on 2 oz outer'),
    ('BR_5A', 1.5, 0.2, 1.0, 0.5, ['+24V_IEP_SW', '+24V_IEP', '+12V_UP', '+24V_HEAT_SW', '+24V_HEAT'],
     'T5A / T4A branches: 1.5 mm = 7.5 A at 20 C rise on 2 oz outer'),
    ('BR_3A', 1.0, 0.2, 1.0, 0.5, ['+12V_CAM1_SW', '+12V_CAM1', '+12V_CAM2_SW', '+12V_CAM2'],
     'T3.15A branches: 1.0 mm = 4.7 A at 20 C rise on 2 oz outer'),
    ('BR_2A', 0.6, 0.2, 0.8, 0.4, ['+24V_S1', '+24V_NET_SW', '+24V_NET', '+24V_SP_SW', '+24V_SP'],
     'T2A branches: 0.6 mm = 3 A at 20 C rise on 2 oz outer'),
    ('BR_1A', 0.4, 0.2, 0.6, 0.3, ['+24V_SENS_SW', '+24V_SENS', '+12V_FAN1', '+12V_FAN2', '+24V_QA1_SW', '+24V_QA1'],
     'T1A branches'),
    ('BR_05A', 0.3, 0.2, 0.6, 0.3, ['+24V_S2', '+24V_DI'],
     'T0.5A branches'),
    ('SUPPLY', 0.4, 0.2, 0.6, 0.3, ['VLOG_IN', 'VLOG', '5V_SYS', '3V3_SYS', '3V3_UP', '3V3_PRB', 'U3_SW', 'GND'],
     'logic supplies and ground stubs'),
    ('FIELD', 0.25, 0.2, 0.6, 0.3, ['DI?', 'DI?_S', 'DI?_I', 'KF5_RSTREQ_IN', 'KF5_RSTREQ_FGND', 'RSTREQ_S',
                                    'RSTREQ_I', 'KF5_PB_A', 'KF5_PB_B'],
     'field side of the isolated inputs and the photoMOS contacts: 2 mm to logic (custom rule)'),
]

# 3.3 V logic signals (for the 0.5 mm PELV rule and the 2 mm barrier rule)
LOGIC_PATTERNS = ['I2C_*', 'IN_*', 'DEN', 'DSEL?', 'U2?_IN?', 'U2?_DEN', 'U2?_DSEL*', 'IS_U2?*', 'DI?_L',
                  'FAN?_PWM_L', 'FAN?_PWM_N', 'FAN?_TACH_L', 'FAN_ALERT_N', 'U40_*', 'U30_*', 'U31_P*', 'REV?',
                  'KF5_RSTREQ_L', 'KF5_PB_DRV', 'K?_LED_?', 'BOARD_INT_N', 'EXP_*', 'RUN_LED*', 'HEARTBEAT', 'HB_IN',
                  'WD_*', 'MAINT', 'CNT_HOLD', 'U6?_*', 'QA1_CMD', 'HEAT_CMD', 'RST_*', 'MUX_*', 'PRB?_S??_M', 'PRB_EN_N', 'SHT_*',
                  'RS485_3_TXD', 'RS485_3_RXD', 'RS485_3_DE', 'NTC?_ADC', 'U4?_DECAP', 'U42_A*', 'U5_READY', 'UP_*',
                  'BR_SENSE_?', 'F13_OK', 'V24_SENSE', 'V12_SENSE', 'V12A_SENSE', 'S1_SENSE', 'LED*_A',
                  'LED21_K', 'LED23_K', 'U3_FB', 'U3_PGOOD', 'MCU_*', 'SWDIO', 'SWCLK_RECOVERY', 'FAN?_PWM_G', 'FAN?_PWM_GG',
                  'MODEM_OK_*', 'HEARTBEAT_M', 'VREF_2V5', 'NTC?']


STD_SYMBOL_LIBS = ['power', 'Device', 'Connector', 'Connector_Generic', 'Diode', 'Transistor_FET', 'Power_Management',
                   'Regulator_Switching', 'Regulator_Linear', 'Driver_Motor', 'Analog_ADC', 'Sensor_Humidity',
                   'Isolator', 'Interface_UART', 'Switch', 'Jumper', 'Mechanical', '74xGxx', 'Interface_Expansion',
                   'Power_Protection', 'Filter', 'MCU_ST_STM32G0']


def write_lib_tables(out_dir):
    rows = ['\t(lib (name "kf2")(type "KiCad")(uri "${KIPRJMOD}/lib/kf2.kicad_sym")(options "")'
            '(descr "IO Builder -KF2 project symbols"))']
    rows += ['\t(lib (name "%s")(type "KiCad")(uri "${KICAD9_SYMBOL_DIR}/%s.kicad_sym")(options "")(descr ""))' % (n, n)
             for n in STD_SYMBOL_LIBS]
    with open(os.path.join(out_dir, 'sym-lib-table'), 'w') as f:
        f.write('(sym_lib_table\n\t(version 7)\n' + '\n'.join(rows) + '\n)\n')
    with open(os.path.join(out_dir, 'fp-lib-table'), 'w') as f:
        f.write('(fp_lib_table\n\t(version 7)\n\t(lib (name "kf2")(type "KiCad")(uri "${KIPRJMOD}/lib/kf2.pretty")'
                '(options "")(descr "IO Builder -KF2 project footprints"))\n)\n')


def _netclass(name, track, clr, via_d, via_drill, desc, prio):
    return {
        'name': name, 'bus_width': 12, 'clearance': clr, 'diff_pair_gap': 0.25, 'diff_pair_via_gap': 0.25,
        'diff_pair_width': 0.2, 'line_style': 0, 'microvia_diameter': 0.3, 'microvia_drill': 0.1,
        'pcb_color': 'rgba(0, 0, 0, 0.000)', 'priority': prio, 'schematic_color': 'rgba(0, 0, 0, 0.000)',
        'track_width': track, 'via_diameter': via_d, 'via_drill': via_drill, 'wire_width': 6,
        'tuning_profile': '',
    }


def write_project(out_dir, name='kf2', sheets=()):
    classes = [_netclass('Default', 0.2, 0.2, 0.6, 0.3, '', 2147483647)]
    patterns = []
    for i, (cname, track, clr, vd, vdr, nets, desc) in enumerate(NETCLASSES):
        classes.append(_netclass(cname, track, clr, vd, vdr, desc, i))
        patterns += [{'netclass': cname, 'pattern': n} for n in nets]
    classes.append(_netclass('LOGIC', 0.2, 0.2, 0.6, 0.3, '', len(NETCLASSES)))
    patterns += [{'netclass': 'LOGIC', 'pattern': n} for n in LOGIC_PATTERNS]
    pro = {
        'board': {
            'design_settings': {
                'defaults': {'board_outline_line_width': 0.1, 'copper_line_width': 0.2, 'copper_text_size_h': 1.5,
                             'copper_text_size_v': 1.5, 'copper_text_thickness': 0.3, 'other_line_width': 0.15,
                             'silk_line_width': 0.15, 'silk_text_size_h': 1.0, 'silk_text_size_v': 1.0,
                             'silk_text_thickness': 0.15},
                'rules': {'min_clearance': 0.2, 'min_track_width': 0.2, 'min_via_annular_width': 0.15,
                          'min_via_diameter': 0.6, 'min_through_hole_diameter': 0.3, 'min_hole_to_hole': 0.25,
                          'min_hole_clearance': 0.3, 'min_copper_edge_clearance': 0.5, 'min_silk_clearance': 0.0,
                          'min_text_height': 0.8, 'min_text_thickness': 0.12, 'solder_mask_to_copper_clearance': 0.0,
                          'min_microvia_diameter': 0.2, 'min_microvia_drill': 0.1, 'min_resolved_spokes': 2,
                          'use_height_for_length_calcs': True},
                'rule_severities': {'silk_overlap': 'warning', 'silk_over_copper': 'warning',
                                    'silk_edge_clearance': 'warning', 'lib_footprint_issues': 'ignore',
                                    'lib_footprint_mismatch': 'ignore', 'footprint_type_mismatch': 'ignore',
                                    'text_height': 'warning', 'text_thickness': 'warning',
                                    'courtyards_overlap': 'error', 'missing_courtyard': 'ignore'},
                'track_widths': [0.0, 0.2, 0.25, 0.3, 0.4, 0.6, 1.0, 1.5, 2.0, 3.0],
                'via_dimensions': [{'diameter': 0.0, 'drill': 0.0}, {'diameter': 0.6, 'drill': 0.3},
                                   {'diameter': 0.8, 'drill': 0.4}, {'diameter': 1.0, 'drill': 0.5}],
                'zones_allow_external_fillets': False,
            },
        },
        'meta': {'filename': name + '.kicad_pro', 'version': 3},
        'net_settings': {'classes': classes, 'meta': {'version': 4}, 'net_colors': None,
                         'netclass_assignments': None, 'netclass_patterns': patterns},
        'pcbnew': {'page_layout_descr_file': ''},
        'schematic': {'drawing': {'default_line_thickness': 6.0, 'default_text_size': 50.0, 'intersheets_ref_show': True,
                                  'intersheets_ref_short': True, 'intersheets_ref_prefix': '', 'intersheets_ref_suffix': ''},
                      'erc_exclusions': [], 'meta': {'version': 1}},
        'sheets': [[u, n] for u, n in sheets],
        'text_variables': {},
    }
    with open(os.path.join(out_dir, name + '.kicad_pro'), 'w') as f:
        json.dump(pro, f, indent=2)
        f.write('\n')


DRU = """(version 1)
# PELV board, spec kf2-board.json fabrication.clearances
(rule "PELV: 24 V / 12 V power copper to 3.3 V logic"
  (constraint clearance (min 0.5mm))
  (condition "A.NetClass == 'LOGIC' && (B.NetClass == 'PWR_IN' || B.NetClass == 'BR_8A' || B.NetClass == 'BR_5A' || B.NetClass == 'BR_3A' || B.NetClass == 'BR_2A' || B.NetClass == 'BR_1A' || B.NetClass == 'BR_05A')"))
(rule "Isolated inputs: field side to logic side"
  (constraint clearance (min 2.0mm))
  (condition "A.NetClass == 'FIELD' && B.NetClass == 'LOGIC'"))
(rule "PhotoMOS K1 contacts to everything else"
  (constraint clearance (min 2.0mm))
  (condition "(A.NetName == 'KF5_PB_A' || A.NetName == 'KF5_PB_B') && A.NetName != B.NetName && !(A.memberOfFootprint('K1') && B.memberOfFootprint('K1')) && !(A.memberOfFootprint('X36') && B.memberOfFootprint('X36'))"))
(rule "CHASSIS (mounting holes, shields, Y capacitors) to everything else"
  (constraint clearance (min 1.0mm))
  (condition "A.NetName == 'CHASSIS_H*' && A.NetName != B.NetName"))
"""


def write_rules(out_dir, name='kf2'):
    with open(os.path.join(out_dir, name + '.kicad_dru'), 'w') as f:
        f.write(DRU)
