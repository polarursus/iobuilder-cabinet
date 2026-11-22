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
| `mvp-image-processing-computer` | The image processing computer -KF5 is an ASRock Industrial iEP-6020E (NVIDIA Jetson Orin NX edge AI controller): camera images and computer vision. Datasheet facts: 12-36 V DC on a Phoenix connector with 80 V surge protection, so it runs straight from the 24 V rail; power draw not stated; DIN rail bracket, vertical; the 5G SKU measures 72 x 170 x 134 mm and weighs 1.7 kg; -25 to 50 C for the Orin NX, only with 0.5-0.8 m/s airflow; 2x GbE (I210AT), 1x RS-232, 1x RS-232/422/485, a DB15 with 4 DI / 4 DO and a DB15 with I2C/SPI/CAN. It replaces the TREK-50N of the first brief. | Roles confirmed by the user. | data.js -KF5 | user |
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
