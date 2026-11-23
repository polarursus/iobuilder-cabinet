# Decision log: Digitize R MVP (DRAFT)

> **DRAFT: no entry in this log is approved unless its Source says accepted by the user.** The
> project is a first draft of 2026-11-22: every device is planned, nothing is chosen or ordered,
> and the enclosure is not sized. The rules every cabinet inherits are in the engine log,
> `DECISIONS.md` at the repository root; the LH PoC facts in `projects/lh-poc/DECISIONS.md` do not
> apply here unless this log repeats them.

## Contract facts

| Id | Fact | Where | Source |
|---|---|---|---|
| `contract-annex1-iobq23262` | The signed Annex 1 (IOBQ23262) names: IP65 design target, "active climate", power supplies, monitoring sensors, a sensor and switch suite (multi-point temperature, humidity, power switching), an Intel N PC and the protective glass. | signed Annex 1 | user |
| `contract-pre-contract-only` | Only the pre-contract proposal promised overvoltage protection, an electrical safety inspection, -20 to +45 C, the 5G modem and a thermoelectric climate unit with no refrigerant. These are not in the signed Annex 1. | pre-contract proposal | user |

## Decisions of 2026-11-22

| Id | Decision | Why | Where | Source |
|---|---|---|---|---|
| `mvp-scope-two-units` | Two units. Each has a separate rotary housing (a double-walled cylinder) and an outdoor electrical box, designed to last years outdoors. | MVP scope. | data.js | user |
| `mvp-design-targets` | Design targets: IP65 and -20 to +45 C ambient. | IP65 is in the signed Annex 1; -20 to +45 C only in the pre-contract proposal (contract-pre-contract-only). | project | user |
| `mvp-enclosure-own-double-walled` | The electrical box is a double-walled outdoor cabinet built by IO Builder (this reading is being confirmed with the user). Its size is derived from the content; until then it is "to be sized" and the project has no layout (project.js layout: false): no dimensions are invented. | No enclosure size or plate layout yet; invented geometry would produce lengths and order quantities. | project.js; cabinet.js | user |
| `mvp-pelv-only-on-pcb` | Only 24 V and 12 V PELV go on the control board (PCB). 230 V and PE stay on DIN rail with certified parts, and the safety chain stays wired. | Certification of the mains side; the safety chain must not depend on the board. | data.js -KF2 | user |
| `mvp-fixed-installation` | The supply enters through a cable gland onto incoming supply terminals (-XD1); it is a fixed installation, so there is no plug. A lockable main switch (-QB1, EN 60204-1 5.3) follows. | Outdoor unit installed for years. | data.js -XD0, -XD1, -QB1, -WD1 | user |
| `mvp-mains-protection` | 230 V on DIN rail: type 2 SPD 1+N (-FA1), RCCB type F (-FB1), MCBs for the drive, the 24 V supply, the 12 V supply, the climate unit, the heater and a spare (-FC1 to -FC6), a Modbus energy meter (-PG1, the power part of the sensor suite), a 24 V and a 12 V DIN-rail supply rated to start at -25 C (-TB1, -TB2). | User brief; the 12 V MCB and supply follow from the 12 V rail (mvp-12v-rail). | data.js | user |
| `mvp-drive-placeholder` | The servo drive -TA1 is a placeholder: StepperOnline A6-EC 400 W with STO as in lh-poc; size open. | The MVP axis is not sized yet. | data.js -TA1 | user |
| `mvp-control-board` | The industrial control board -KF2 is one device with its field connectors: per-branch fusing, switchable outputs for the camera, the 5G modem, the image processing computer and the fans (remote restart), fan outputs with tach feedback, inputs for the climate unit alarm, the box door signal and the water leak sensor, RS-485 sensor buses and M12 field connectors. | User brief. | data.js -KF2 | user |
| `mvp-board-is-pc-companion` | The control board is the carrier and companion board of the motion and cabinet control PC: the PC 40-pin header drives the switchable outputs and reads the inputs, with isolation and protection to the 24 V field side on the board. The safety chain does not go through GPIO. | The user wants the PC I/O header used. | data.js -KF1, -KF2, -WG17 | user |
| `mvp-gpio-off-realtime` | IO Builder accesses the GPIO header off the realtime threads. | GPIO access must not stall the fieldbus and motion cycles of the IO Builder server. | IO Builder integration | user |
| `mvp-safety-chain-wired` | Safety chain, wired: emergency stop -SF1, door switches on the box (-BG3) and on the rotary housing service door (-BG4) remove both STO channels of the drive directly; brake relay -KF3 with freewheeling diode -RA1 as in lh-poc. | User brief; the same scheme as lh-poc. To be confirmed by the risk assessment of the MVP. | data.js sheet 4 | user |
| `mvp-climate-unit` | Climate unit Seifert OC 5708-230V (-EC1) on the box, on its own MCB, with its alarm contact to the control board, a condensate drain, a flexible watertight hose that ventilates the camera tower, and the optional 400 W heater (-EB1). OPEN pending the F-gas check (mvp-open-climate-fgas). | User brief. | data.js -EC1, -EB1 | user |
| `mvp-12v-rail` | The 12 V rail stays: it feeds the motion and cabinet control PC (12 V DC input) and the camera, through the control board. | The UP Squared 7100 takes 12 V DC. | data.js -TB2, -KF2 | user |
| `mvp-motion-cabinet-pc` | The motion and cabinet control PC -KF1 is an UP Squared 7100, preferably the wide-temperature N97 SKU (-20 to 70 C; the standard N100 is only 0 to 60 C). It runs IO Builder as EtherCAT master and does motor control and cabinet control: climate, sensors, power switching over the 40-pin header and the control board. Facts from the shop page: 12 V DC input, 2x GbE (controller not stated), 2x RS-232/422/485 on a wafer, board 85.6 x 90 mm, fanless, 40-pin GPIO header (signals and logic level not stated: 3.3 V assumed until confirmed). | Roles confirmed by the user. | data.js -KF1 | user |
| `mvp-pc-alternative-set-aside` | Alternative considered and set aside: INTELLI TWL01 (N150), 0 to 50 C and only a 10-pin GPIO. | Temperature range and GPIO. | none | user |
| `mvp-image-processing-computer` | The image processing computer -KF5 is an ASRock Industrial iEP-6020E (NVIDIA Jetson Orin NX edge AI controller): camera images and computer vision. Datasheet facts: 12-36 V DC on a Phoenix connector with 80 V surge protection, so it runs straight from the 24 V rail; power draw not stated; DIN rail bracket, vertical; the 5G SKU measures 72 x 170 x 134 mm and weighs 1.7 kg; -25 to 50 C for the Orin NX, only with 0.5-0.8 m/s airflow; 2x GbE (I210AT), 1x RS-232, 1x RS-232/422/485, a DB15 with 4 DI / 4 DO and a DB15 with I2C/SPI/CAN. | Roles confirmed by the user. | data.js -KF5 | user |
| `mvp-airflow-across-image-computer` | Requirement: the box circulation must blow across the image processing computer at 0.5-0.8 m/s. | The Orin NX is rated -25 to 50 C only with that airflow. | box layout (to come) | user |
| `mvp-communication` | Communication: EtherCAT from the control PC to the drive; a small industrial Ethernet switch (-KF4) for the control PC, the image processing computer and the modem; a dual-SIM 5G modem with outdoor antennas (-TF1). | User brief. | data.js sheet 5 | user |
| `mvp-sensors` | Temperature and humidity sensors on RS-485 at five points: box interior (-BT1), climate unit outlet (-BT2), camera tower (-BT3), behind the protective window for the dew point (-BT4), outside ambient (-BT5); a water leak sensor (-BL1) on a board input. | User brief (sensor suite of Annex 1). | data.js | user |
| `mvp-rotary-housing` | Rotary housing: servo motor with brake and encoder, 2 inductive limit switches, the Sony camera (LH supplied) with its supply, the tower fan and the tower sensors. The 180 degree pan uses a cable loop, not a slip ring; the interconnect cables between the box and the housing are listed in data.js. | User brief. | data.js sheet 6 | user |
| `mvp-designations` | Designations follow IEC 81346-2:2019 and terminal markings EN 60445, as in lh-poc. Classes chosen for new kinds of device are to be checked: FA (SPD), PG (energy meter), EC and EB (climate unit, heater), TF (5G modem), BL (leak sensor). | Consistency with lh-poc. | data.js | Claude, to check |

## Open items

| Id | Open item | Where |
|---|---|---|
| `mvp-open-climate-fgas` | Climate unit OPEN pending an F-gas check: the Seifert OC 5708-230V datasheet gives R134a (GWP 1430). Vendor summaries of EU 2024/573 say new self-contained units up to 12 kW need GWP below 150 from 2027-01-01, or at most 750 on safety grounds. The pre-contract proposal promised a thermoelectric unit with no refrigerant. | -EC1 |
| `mvp-open-5g-modem` | 5G modem supplier open, may be LH; antennas and their mounting open. Option: the 5G SKU of the image processing computer (iEP-6020E-003, M.2 B-key 5G module) could replace the separate modem, but with ONE nano SIM, not the dual-SIM failover of the pre-contract proposal. | -TF1, -KF5 |
| `mvp-open-image-computer` | iEP-6020E SKU open; supplier open (IO Builder or LH); power draw not stated. | -KF5 |
| `mvp-open-ethercat-nic` | UP Squared 7100: the GbE controller is not stated; OPEN whether it is suitable for the IO Builder EtherCAT master. | -KF1 |
| `mvp-open-gpio-level` | UP Squared 7100 40-pin header: signals and logic level not stated; 3.3 V assumed until confirmed. | -KF1, -KF2 |
| `mvp-open-camera-count` | Camera count per unit open (Sony, LH supplied); camera model, supply and image interface follow from it. | -BR1, -TB3, -WG9 |
| `mvp-open-drive-size` | Servo drive and motor size open; -TA1 is a placeholder. | -TA1, -MA1 |
| `mvp-open-enclosure-size` | Enclosure size open: derived from the content of the box. Until then no layout, no lengths and no order quantities. | cabinet.js |
| `mvp-open-ratings` | MCB, fuse and conductor ratings open until the loads are known. | data.js |

## Check outputs

The schematic check of 2026-11-22 is recorded in `tools/golden/lh-mvp/` as a baseline for later
changes, not as an accepted result: no circuit page is drawn yet, so 114 conductor ends are
unplaced (wires 0/61, cable cores 0/29, bundle cables 0/24) and the set holds 8 generated pages.
The other checks need the enclosure layout and do not run for this project.

## Control board -KF2 draft of 2026-11-22

Files: `projects/lh-mvp/pcb/kf2-board.json` (outline, holes, stacked UP, every connector and pin, 40-pin
map, branches, parts with sourcing, sensors, power budget, cost, open points) and
`projects/lh-mvp/pcb/kf2-placement.svg` (top view, 1 unit = 1 mm). DRAFT: nothing is chosen or ordered;
the KiCad schematic and layout come later. data.js is not changed yet; `datajs_mapping` in the JSON
lists what the integration has to change.

### Facts used

| Id | Fact | Where | Source |
|---|---|---|---|
| `kf2-fact-up-header` | UP Squared 7100 CN8 40-pin HAT pinout as printed in the manual (2.3.7). Plain GPIO only on pins 7 (GPIO3_ADC), 22, 29, 31 and 37, plus PWM0/1 (32, 33) and TIME_SYNC0/1 (13, 15). Pins 1/17 (+3.3 V 2 A) and 2/4 (+5 V 2 A) are UP outputs. The logic level is not stated. | kf2-board.json header_40pin | UP Squared 7100 Manual 2nd Ed. |
| `kf2-fact-up-mechanics` | UP board 85.6 x 90 mm; holes dia 2.75 mm at (4.1, 3.5), (80.1, 3.5), (4.1, 37.5), (4.1, 86.5), (62.1, 86.5) mm from the DC-jack corner; heatsink 18.25 mm deep on the bottom side; top parts up to 27.78 mm; the 40-pin header is on the top side. | stack.up_board | manual 2.1 drawing, read at 300 dpi |
| `kf2-fact-up-io` | COM wafers CN24 and CN26 (CATCH 1204-700-10SMR; the manual gives RS-232 pin names only), front panel CN17 (reset, power button), DC jack CN20, fan CN19; 15-37 W typical; 0 to 60 C with 0.5 m/s airflow. | connectors J2-J4, X14 | UP manual |
| `kf2-fact-up-block-diagram` | The preliminary datasheet block diagram shows an Altera MAX V CPLD between the SoC and CN8, 2x Realtek RTL8111H for the GbE ports, and a Fintek F81804U-I with F81439AN transceivers on the COM wafers. The manual does not name the LAN controller. Input to `mvp-open-ethercat-nic`. | -KF1 | UP Squared 7100 datasheet, preliminary, 2024-07-29 |
| `kf2-fact-iep` | iEP-6020E: 12-36 V Phoenix-type input with 80 V surge protection; ASRock adapters 120 W 19 V (Basic SKU) and 330 W 24 V (PoE, 4PoE and 5G SKUs); the DB15 DPR connector has 4 DI, 4 DO and remote power button signals; the power draw is not stated. | X12, X36 | ASRock iEP-6020E e-catalog |
| `kf2-fact-climate-8708` | The user names the climate unit Seifert OC 8708YF with its own RS-485 Modbus. data.js still has OC 5708-230V. No OC 8708YF datasheet was found on 2026-11-22. | -EC1, X42 | user (via the coordinating agent) |

### Decisions

| Id | Decision | Why | Where | Source |
|---|---|---|---|---|
| `kf2-scope-pelv` | The board carries 24 V and 12 V PELV distribution and control only. 230 V, PE and the safety chain stay wired; the safety chain is fed through board fuses F01/F02 only, with no electronics in that path. | Certification of the mains side; the safety chain must not depend on the board (`mvp-pelv-only-on-pcb`). | X03 | user |
| `kf2-up-stacked-ribbon` | The UP sits on 5 x M2.5 x 25 mm standoffs on the board, turned 90 deg clockwise so its I/O edge is on the board's left edge. CN8 links to J1 with an 80 mm 40-way IDC ribbon. | The UP header is on its top side and the heatsink on the bottom, so a direct header mate would point the RJ45, USB and DC jack into the carrier. | stack.up_board, J1 | Claude, to check |
| `kf2-board-size` | 270 x 180 x 1.6 mm, 10 x M4 holes (NPTH 4.3) on 10 mm standoffs to the mounting plate. | The edge length needed for 27 locking headers with power and signal edges apart, plus the UP corner. | board | Claude, to check |
| `kf2-edge-grouping` | Power inputs on the left edge, power outputs on the bottom edge, signals on the top and right edges; J1-J4 to the UP inside the board. | Brief: power on one side, signals on the other. | kf2-placement.svg | user rule, layout by Claude |
| `kf2-connector-families` | Phoenix MSTB 2,5/..-GF-5,08 headers (2 and 4 pos) with MSTB 2,5/..-STF plugs for power; MC 1,5/..-GF-3,81 headers (3, 4 and 5 pos) with MC 1,5/..-STF plugs for signals and the UP links; a 2x20 box header for J1. | Screw-flange locking, VDE and cULus approved, two families and five pole counts. | connectors | user rule, parts by Claude |
| `kf2-single-zero` | 12 V and 24 V share one 0 V (M) on the board, earthed once off the board at -XD3 (data.js wire 39). | The UP ground, the RS-485 commons and the camera path join them anyway; isolating the outputs would be bypassed. | nets M | Claude, to check |
| `kf2-io-expanders` | The switch inputs and the field inputs go through two TCA6416A I2C expanders behind a TCA4307 buffer, not one GPIO per output. | CN8 has few plain GPIOs; the expanders hold their outputs through UP reboots and appear in Linux as gpiochips (gpio-pca953x). | U30, U31, U5 | Claude; the coordinating agent asked for SPI or I2C I/O |
| `kf2-reset-meaning` | "Default at reset" means board power-up, or GPIO12 held high for at least 1 s; a UP reboot leaves the outputs as they are. | A UP software restart must not cut -KF5 or the camera. Deviation from "default OFF at reset" if that meant the UP reset. | expanders, header pin 31 | Claude, to confirm |
| `kf2-default-on-set` | The 5G modem, the Ethernet switch, the three RS-485 supplies and the field-input supply come up ON (pull-up), and stay switchable; -KF5, the cameras, the fans and the spare come up OFF. | Remote access and monitoring must not depend on the UP booting. Deviation from "outputs default OFF". | branches | Claude, to confirm |
| `kf2-up-supply-fixed` | The UP 12 V (X14) has fuse F13 T5A and no switch; nothing the UP drives can cut it. | Brief. | B13 | user |
| `kf2-switch-family` | Infineon PROFET+ 24V: BTT6030-2ERA for -KF5 and the spare 24 V and for both camera outputs (12 V), BTT6050-2ERA for the modem and the Ethernet switch, two BTT6200-4ESA for the fans and the RS-485 and input supplies. Their IS current sense goes to a TLA2528 ADC. | Named in the brief, 3.3 V logic inputs, stocked at LCSC, one family for 12 V and 24 V, per-branch current diagnosis. BTT6030-2ERB had no stock. | U20-U24, U41 | Claude, to check |
| `kf2-fuse-per-branch` | One 5x20 time-lag fuse per outgoing branch, on the output side of its switch channel: Schurter SPT ceramic in Schurter OGN holders with cover; black covers on the 3.15 A and 5 A positions. | Multi-channel switches share their supply pin; SPT is the only family seen with a published DC rating; OGN is the only holder seen with UL + VDE at -40 C; the black cover keeps the holder's power rating. | F01-F16 | Claude, to check |
| `kf2-split-safety-feed` | X03 carries two feeds: S1 T2A (STO channels and brake) and S2 T0.5A (limit switches and drive DO). | The drive I/O cores are 0.14 mm2 and the limit switch cores 0.25 mm2. data.js -XD3 needs a second feed. | X03, -XD3 | Claude, to confirm |
| `kf2-fans-emc2305` | Three 4-wire fan outputs (X20 and X22 in the box, X21 for the tower) on an EMC2305 I2C fan controller; CN8 PWM0/PWM1 stay spare. | RPM measurement and closed loop in hardware without edge counting on the UP; its watchdog drives the fans to full speed if the UP stops talking. Deviation from the suggested PWM0/PWM1. | U40, X20-X22 | Claude, to check |
| `kf2-inputs-iso121x` | Field inputs X30-X34 (climate alarm, door aux, water leak, two spares) through TI ISO1212/ISO1211 (IEC 61131-2 type 1/3, isolated) into the input expander. | Brief: type 1/3 into isolated 3.3 V. | U50-U52 | user rule, parts by Claude |
| `kf2-rs485-segments` | Bus 1 on UP CN24: cabinet probes C3-C2-C1 and the outside probe A1, with the board in the middle (X40, X44). Bus 2 on UP CN26: tower probes T5-T1-T2-T3 (X41). Bus 3 on the CN8 UART with RTS and a THVD1450: -PG1, then -EC1 (X42). Each bus has a DIP for 120 ohm termination, bias and shield, an SM712 at each connector and a fused, switchable 24 V supply. | The user's sensor plan; a damaged tower cable cannot take down the cabinet bus; the third-party devices keep their own serial settings. | X40-X44, SW1-SW3 | user plan, layout by Claude |
| `kf2-ntc` | T4 (window glass) and A2 (sun-exposed surface, optional) are 10k NTCs on an ADS1115, through X45. | A thin NTC has less thermal mass than a probe and needs no bus device. | U42, X45 | Claude, to check |
| `kf2-onboard-sht40` | C4 is an SHT40-AD1F (filter membrane) on the board, away from the switches, with milled slots around it. | The user's sensor plan; the membrane survives conformal coating. | U43 | user plan, part by Claude |
| `kf2-cross-link` | Optional X36 and J4: a -KF5 DO can reset the UP through a photoMOS on CN17, and the UP can pulse the -KF5 remote power button before cutting X12. | The UP cannot switch its own supply; the Jetson should shut down cleanly before its power is cut. | X36, J4, K1-K3 | Claude, to confirm |
| `kf2-logic-supply` | The board logic is fed from 24 V and 12 V through a diode OR, then LM5164 to 5 V and XC6206 to 3.3 V. Nothing back-feeds the UP 3.3 V and 5 V pins. | The board keeps holding outputs and reading inputs if one supply fails. | U3, U4, D3, D4 | Claude, to check |
| `kf2-fab-jlc` | JLC, 4 layers, 1.6 mm, 2 oz outer copper, 1 oz inner (2 oz inner if JLC offers it with that stackup), FR-4 TG155 V-0, ENIG; track/space 0.2/0.2 mm outer and 0.15/0.15 mm inner; conformal coating with keep-outs at the connectors, fuses, DIP switches, SHT40 and J1. | JLC assembly was asked for; JLC recommends at least 8 mil with 2 oz outer copper. | fabrication | user rule, values by Claude |
| `kf2-sourcing-split` | SMT parts come from JLC/LCSC (Basic where one fits; most ICs are Extended). Certified parts (headers, plugs, fuse holders, fuses, M12) come from Mouser or Farnell and are soldered by IO Builder. | The user's sourcing rule; the electrical inspection relies on the certifications. | parts | user |
| `kf2-m12-wall` | Field devices outside the box connect through M12 A-coded front-mount wall feedthroughs wired to the board plugs: 4-pin for the cameras, the tower fan and the NTCs, 5-pin for the RS-485 buses (Phoenix SACC-E-M12FS series). | Brief. | wall_feedthroughs | user rule, parts by Claude |
| `kf2-supply-sizing` | Recommended: -TB1 24 V at least 10 A and -TB2 12 V at least 8 A, each with enough short-circuit current to open a 5 A branch fuse. | Estimated peak 155 W on 24 V and 67 W on 12 V; a fuse behind a failed-short switch must still open. | -TB1, -TB2 | Claude, to confirm |
| `kf2-sensor-probes` | Eight RS-485 Modbus RTU T/RH probes (C1-C3, T1-T3, T5, A1) with M12, IP65 or better, -40 to +85 C and SHT4x-class accuracy; A1 in a passive multi-plate radiation shield on the shaded side; T4 and A2 as thin 10k NTCs; C4 on the board; C5 from the OC 8708YF Modbus. The probe product is not chosen yet. | The user's sensor plan; the product lookup was stopped to deliver the board first. | sensors, sensor_parts | user plan |

### Open items

| Id | Open item | Where |
|---|---|---|
| `kf2-open-reset-meaning` | Should a UP reboot leave the outputs as they are (draft), or switch them all to their defaults? | expanders |
| `kf2-open-default-on` | Which branches come up ON before the UP boots: draft = modem, Ethernet switch, RS-485 and input supplies. Should the fans come up ON too? | branches |
| `kf2-open-cross-link` | Fit the -KF5 cross-link (UP reset by -KF5; clean -KF5 shutdown by the UP)? The electrical type of the -KF5 DPR DO and power button pins is not stated. | X36, J4 |
| `kf2-open-iep-power` | -KF5 power draw is an estimate (30 W typical, 65 W peak). A PoE SKU feeding cameras would need X12 for about 125 W. Which SKU, and is the 5G modem separate? | X12, X11 |
| `kf2-open-xd3-feed` | -XD3 gets a second feed (S2 T0.5A) for the limit switches and the drive DO; data.js to update. | X03, -XD3 |
| `kf2-open-board-size` | Does 270 x 180 mm fit the plate? A second row of vertical headers could bring it to about 230 x 160 mm, but the vertical MC header (MCV) is flagged discontinued at Farnell. | board |
| `kf2-open-fuse-type` | 5x20 ceramic SPT (DC rated) in OGN holders, or ATO/mini blade fuses (32 V DC, cheaper, easier to swap)? | F01-F16 |
| `kf2-open-oc8708` | Confirm the Seifert OC 8708YF: Modbus terminal, address, baud rate and parity, the refrigerant, and whether its alarm contact on X30 is still wanted. | -EC1 |
| `kf2-open-up-checks` | UP: 40-pin logic level (3.3 V assumed), CN24/CN26 pin mapping in RS-485 mode (pin 1 D-, pin 2 D+ assumed) and wafer pitch, GPIO12 state during boot, and the temperature range of the N97 SKU (manual 0-60 C). | -KF1 |
| `kf2-open-camera` | Is a second camera output (X13) needed? The camera is fed at 12 V through paralleled M12 cores; the alternative is 24 V to the tower and conversion there. | X10, X13 |
| `kf2-open-probes` | Choose the T/RH probe (price against accuracy), the radiation shield, the NTC sensors and the M12 T-splitters, terminators and cables; all unpriced. Is A2 fitted? | sensors |
| `kf2-open-prices` | Distributor prices and stock are search-snippet values; several Farnell plug pages flag "no longer stocked"; SPT prices for 0.5, 3.15 and 5 A and current M12 feedthrough prices were not seen. Re-check before ordering. | parts |

## Control board -KF2 KiCad draft rev 0.1 (2026-11-22)

Sources: `projects/lh-mvp/pcb/kicad/` (`generate.py` builds the schematic, the board and the
outputs from `pcb/kf2-board.json`; `kf2gen/` holds the modules, `lib/` the project symbols and
footprints). Outputs (PDF, renders, STEP, JLC set) are written to
`~/Documents/LH/Engineering/MVP/PCB/` and are not versioned. DRAFT for review: nothing is ordered.

### Decisions

| Id | Decision | Why | Where | Source |
|---|---|---|---|---|
| `kf2-k-draft-answers` | Outputs keep their state through a UP reboot; the fans join the default-on set (U30 pull-ups) and run at full speed until the UP takes over; the -KF5 cross-link footprints are fitted and marked optional in the BOM; 5x20 fuses in OGN holders and the second camera output stay. | Answers given to the open points for this draft. | U30, fans, crosslink sheet | coordinating agent, draft |
| `kf2-k-fan-pwm` | The fan PWM stage is non-inverting (Q17-Q19 in front of the Q10-Q12 open drains). | With one inverting stage the EMC2305 power-up watchdog (all drives to 100 %) would stop the fans until the UP configures the polarity. | fans sheet | Claude, to check |
| `kf2-k-u55-polarity` | U55 A (TI: non-inverting) goes to bus line B (D1+) and U55 B to bus line A (D0-). | The spec wired U55 A to Modbus A (D0-), which inverts bus 3. | rs485 sheet | Claude, to check |
| `kf2-k-iso121x` | ISO121x inputs: field input, R_THR 1k to SENSE, R_SENSE 560 ohm from SENSE to IN, FGND to M. | The spec listed "SENSE: R_SENSE to FGND"; the TI network puts R_SENSE between SENSE and IN. Verify with the datasheet. | inputs, crosslink sheets | Claude, to check |
| `kf2-k-channel-swap` | U20 ch0 = spare 24 V / ch1 = -KF5, U21 ch0 = Ethernet switch / ch1 = modem, U24 ch0 = camera 2 / ch1 = camera 1. | Each output then faces its own fuse; only the DSEL to IS mapping changes in software. | sw24a, sw12 sheets | Claude, to check |
| `kf2-k-connector-depth` | Connector pin rows sit 10.0 mm (MSTB) and 8.0 mm (MC) behind the board edge, as in the KiCad Phoenix footprints; J2-J4 move 1.3-1.95 mm right; on the left, top and J2-J4 headers pin 1 is at the end the rotation gives. | The spec pin offsets (7.8 / 6.0 mm) and its pin order on those edges do not match the parts; the J courtyards overlapped. | connectors | Claude, to check |
| `kf2-k-u55-place` | U55 sits next to J1 instead of next to X42. | Short UART and 3V3_UP; all three buses then run as A/B pairs to the right edge. | layout | Claude, to check |
| `kf2-k-exp-reset` | GPIO12 reset filter 100k into 1M and 22 uF (about 0.6-2 s over the 2N7002 threshold spread). | The spec 47k/470k/10 uF acts after 0.2-0.5 s, short of the intended 1 s. | up_link sheet | Claude, to check |
| `kf2-k-planes` | L2 solid GND; L3 split: +12V in the lower left (12 V input, F13-F15, U24), a 3V3_SYS island under the logic and fan control, +24V elsewhere; L1/L4 GND pours with stitching vias. | Spec stack-up; the split keeps both rails as planes, and the island takes the 73-pin 3.3 V net off the signal layers, which the router could not otherwise complete. | board | Claude, to check |
| `kf2-k-routing` | Power copper is scripted (input stage, PROFET pads and outputs, wide branches, a via beside every plane-net SMD pad), and so are the planar fans from the PROFET logic pins to their resistor rows; every logic pin of the fine-pitch ICs (U5, U30, U31, U40-U42, U50, U51) is fanned out to its own via (staggered columns, splayed at 0.5 mm pitch); an A* grid router in `kf2gen/gridroute.py` (L1 horizontal, L4 vertical) routes the branch and supply nets at class width and the plane-net pins that sit off their plane (3V3_SYS outside the island, +12V/+24V across the split) first, then the long logic nets, then the rest with rip-up; tracks that break a rule are removed and routed again. | Freerouting 2.5 left 120-200 connections open and broke the PELV and barrier clearances; without the fanout, nets routed first walled in the remaining expander and ADC pins. | kicad/kf2gen | Claude, to check |
| `kf2-k-escape-room` | Parts moved off the IC pin rows to leave a fan-out band: PROFET resistor rows 8.8 mm (quad) and 7.5 mm (dual) from the IC centre, expander pulls 8.0/11.4 mm, U5 board-side pulls and the U40 strap resistors 1.2 mm further out, D54 off the U42 pin row, K1 and D28 2.1 mm apart (photoMOS rule); the ISO1212 R_SENSE turned so its IN pad faces the IC. | Without the band the routed nets walled in the pins left for later; the rest of the placement follows kf2-placement.svg. | layout | Claude, to check |
| `kf2-k-rules` | Net classes by branch fuse (track width for 1.5 x the fuse rating at 20 C rise on 2 oz outer copper); custom DRC rules: 0.5 mm from 24/12 V power copper to 3.3 V logic, 2 mm from field-side input nets and the K1 contacts to logic. | Spec fabrication.clearances. | kf2.kicad_pro, kf2.kicad_dru | Claude, to check |

### Open items

| Id | Open item | Where |
|---|---|---|
| `kf2-k-verify-symbols` | Symbols drawn without the datasheet: BTT6030/6050-2ERA (PG-TSDSO-14 PROFET pattern), BTT6200-4ESA and its PG-TSDSO-24 land pattern, TCA6416A, TCA4307, AQY212GS; TLA2528 pin numbers are a placeholder. Verify every one before ordering. | lib/kf2.kicad_sym, lib/kf2.pretty |
| `kf2-k-verify-values` | LM5164 ripple injection and FB values, PROFET R_GND/R_IS, EMC2305 ADDR_SEL strap, LCSC numbers of the passives (taken from the JLC basic list without a lookup). | schematic |
