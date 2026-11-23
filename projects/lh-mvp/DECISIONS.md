# Decision log: Digitize R MVP (DRAFT)

> **DRAFT: no entry in this log is approved unless its Source says accepted by the user.** The
> project is a first draft of 2026-11-22: every device is planned, nothing is chosen or ordered.
> Since 2026-11-23 the parts are placed in a working-assumption enclosure (placement layout, no
> conductor routes). The rules every cabinet inherits are in the engine log,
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
| `mvp-enclosure-own-double-walled` | The electrical box is a double-walled outdoor cabinet built by IO Builder (this reading is being confirmed with the user). Its size is derived from the content; until then it is "to be sized" and the project has no layout (project.js layout: false): no dimensions are invented. | No enclosure size or plate layout yet; invented geometry would produce lengths and order quantities. | project.js; cabinet.js | user; superseded on 2026-11-23 for the layout by `cab-enclosure-s3d` |
| `mvp-pelv-only-on-pcb` | Only 24 V and 12 V PELV go on the control board (PCB). 230 V and PE stay on DIN rail with certified parts, and the safety chain stays wired. | Certification of the mains side; the safety chain must not depend on the board. | data.js -KF2 | user |
| `mvp-fixed-installation` | The supply enters through a cable gland onto incoming supply terminals (-XD1); it is a fixed installation, so there is no plug. A lockable main switch (-QB1, EN 60204-1 5.3) follows. | Outdoor unit installed for years. | data.js -XD0, -XD1, -QB1, -WD1 | user |
| `mvp-mains-protection` | 230 V on DIN rail: type 2 SPD 1+N (-FA1), RCCB type F (-FB1), MCBs for the drive, the 24 V supply, the 12 V supply, the climate unit, the heater and a spare (-FC1 to -FC6), a Modbus energy meter (-PG1, the power part of the sensor suite), a 24 V and a 12 V DIN-rail supply rated to start at -25 C (-TB1, -TB2). | User brief; the 12 V MCB and supply follow from the 12 V rail (mvp-12v-rail). | data.js | user; -TB2 dropped on 2026-11-23 (`cab-tb2-dropped`) |
| `mvp-drive-placeholder` | The servo drive -TA1 is a placeholder: StepperOnline A6-EC 400 W with STO as in lh-poc; size open. | The MVP axis is not sized yet. | data.js -TA1 | user |
| `mvp-control-board` | The industrial control board -KF2 is one device with its field connectors: per-branch fusing, switchable outputs for the camera, the 5G modem, the image processing computer and the fans (remote restart), fan outputs with tach feedback, inputs for the climate unit alarm, the box door signal and the water leak sensor, RS-485 sensor buses and M12 field connectors. | User brief. | data.js -KF2 | user |
| `mvp-board-is-pc-companion` | The control board is the carrier and companion board of the motion and cabinet control PC: the PC 40-pin header drives the switchable outputs and reads the inputs, with isolation and protection to the 24 V field side on the board. The safety chain does not go through GPIO. | The user wants the PC I/O header used. | data.js -KF1, -KF2, -WG17 | user |
| `mvp-gpio-off-realtime` | IO Builder accesses the GPIO header off the realtime threads. | GPIO access must not stall the fieldbus and motion cycles of the IO Builder server. | IO Builder integration | user |
| `mvp-safety-chain-wired` | Safety chain, wired: emergency stop -SF1, door switches on the box (-BG3) and on the rotary housing service door (-BG4) remove both STO channels of the drive directly; brake relay -KF3 with freewheeling diode -RA1 as in lh-poc. | User brief; the same scheme as lh-poc. To be confirmed by the risk assessment of the MVP. | data.js sheet 4 | user |
| `mvp-climate-unit` | Climate unit Seifert OC 5708-230V (-EC1) on the box, on its own MCB, with its alarm contact to the control board, a condensate drain, a flexible watertight hose that ventilates the camera tower, and the optional 400 W heater (-EB1). OPEN pending the F-gas check (mvp-open-climate-fgas). | User brief. | data.js -EC1, -EB1 | user; unit replaced on 2026-11-23 by `cab-climate-oc8708` |
| `mvp-12v-rail` | The 12 V rail stays: it feeds the motion and cabinet control PC (12 V DC input) and the camera, through the control board. | The UP Squared 7100 takes 12 V DC. | data.js -TB2, -KF2 | user; since 2026-11-23 the 12 V is made on -KF2 (`cab-tb2-dropped`) |
| `mvp-motion-cabinet-pc` | The motion and cabinet control PC -KF1 is an UP Squared 7100, preferably the wide-temperature N97 SKU (-20 to 70 C; the standard N100 is only 0 to 60 C). It runs IO Builder as EtherCAT master and does motor control and cabinet control: climate, sensors, power switching over the 40-pin header and the control board. Facts from the shop page: 12 V DC input, 2x GbE (controller not stated), 2x RS-232/422/485 on a wafer, board 85.6 x 90 mm, fanless, 40-pin GPIO header (signals and logic level not stated: 3.3 V assumed until confirmed). | Roles confirmed by the user. | data.js -KF1 | user |
| `mvp-pc-alternative-set-aside` | Alternative considered and set aside: INTELLI TWL01 (N150), 0 to 50 C and only a 10-pin GPIO. | Temperature range and GPIO. | none | user |
| `mvp-image-processing-computer` | The image processing computer -KF5 is an ASRock Industrial iEP-6020E (NVIDIA Jetson Orin NX edge AI controller): camera images and computer vision. Datasheet facts: 12-36 V DC on a Phoenix connector with 80 V surge protection, so it runs straight from the 24 V rail; power draw not stated; DIN rail bracket, vertical; the 5G SKU measures 72 x 170 x 134 mm and weighs 1.7 kg; -25 to 50 C for the Orin NX, only with 0.5-0.8 m/s airflow; 2x GbE (I210AT), 1x RS-232, 1x RS-232/422/485, a DB15 with 4 DI / 4 DO and a DB15 with I2C/SPI/CAN. | Roles confirmed by the user. | data.js -KF5 | user |
| `mvp-airflow-across-image-computer` | Requirement: the box circulation must blow across the image processing computer at 0.5-0.8 m/s. | The Orin NX is rated -25 to 50 C only with that airflow. | box layout (to come) | user |
| `mvp-communication` | Communication: EtherCAT from the control PC to the drive; a small industrial Ethernet switch (-KF4) for the control PC, the image processing computer and the modem; a dual-SIM 5G modem with outdoor antennas (-TF1). | User brief. | data.js sheet 5 | user |
| `mvp-sensors` | Temperature and humidity sensors on RS-485 at five points: box interior (-BT1), climate unit outlet (-BT2), camera tower (-BT3), behind the protective window for the dew point (-BT4), outside ambient (-BT5); a water leak sensor (-BL1) on a board input. | User brief (sensor suite of Annex 1). | data.js | user; box points changed on 2026-11-23 (`cab-temperature-points`) |
| `mvp-rotary-housing` | Rotary housing: servo motor with brake and encoder, 2 inductive limit switches, the Sony camera (LH supplied) with its supply, the tower fan and the tower sensors. The 180 degree pan uses a cable loop, not a slip ring; the interconnect cables between the box and the housing are listed in data.js. | User brief. | data.js sheet 6 | user |
| `mvp-designations` | Designations follow IEC 81346-2:2019 and terminal markings EN 60445, as in lh-poc. Classes chosen for new kinds of device are to be checked: FA (SPD), PG (energy meter), EC and EB (climate unit, heater), TF (5G modem), BL (leak sensor). | Consistency with lh-poc. | data.js | Claude, to check |

## Open items

| Id | Open item | Where |
|---|---|---|
| `mvp-open-climate-fgas` | (2026-11-23: the working assumption OC 8708YF uses R1234yf, `cab-climate-oc8708`.) Climate unit OPEN pending an F-gas check: the Seifert OC 5708-230V datasheet gives R134a (GWP 1430). Vendor summaries of EU 2024/573 say new self-contained units up to 12 kW need GWP below 150 from 2027-01-01, or at most 750 on safety grounds. The pre-contract proposal promised a thermoelectric unit with no refrigerant. | -EC1 |
| `mvp-open-5g-modem` | 5G modem supplier open, may be LH; antennas and their mounting open. Option: the 5G SKU of the image processing computer (iEP-6020E-003, M.2 B-key 5G module) could replace the separate modem, but with ONE nano SIM, not the dual-SIM failover of the pre-contract proposal. | -TF1, -KF5 |
| `mvp-open-image-computer` | iEP-6020E SKU open; supplier open (IO Builder or LH); power draw not stated. | -KF5 |
| `mvp-open-ethercat-nic` | UP Squared 7100: the GbE controller is not stated; OPEN whether it is suitable for the IO Builder EtherCAT master. | -KF1 |
| `mvp-open-gpio-level` | UP Squared 7100 40-pin header: signals and logic level not stated; 3.3 V assumed until confirmed. | -KF1, -KF2 |
| `mvp-open-camera-count` | Camera count per unit open (Sony, LH supplied); camera model, supply and image interface follow from it. | -BR1, -TB3, -WG9 |
| `mvp-open-drive-size` | Servo drive and motor size open; -TA1 is a placeholder. | -TA1, -MA1 |
| `mvp-open-enclosure-size` | Enclosure size open: derived from the content of the box. Until then no layout, no lengths and no order quantities. (2026-11-23: working assumption `cab-enclosure-s3d`; parts placed, still no lengths or order quantities.) | cabinet.js |
| `mvp-open-ratings` | MCB, fuse and conductor ratings open until the loads are known. | data.js |

## Cabinet placement of 2026-11-23

Files: `projects/lh-mvp/cabinet.js` (layout), `projects/lh-mvp/parts.js` (library parts),
`project.js` (`layout: 'placement'`). Renders: `~/Documents/LH/Engineering/MVP/Cabinet/`
(not versioned). DRAFT: the enclosure and most parts are working assumptions; nothing is ordered.
The page shows the 3D view and the dimensioning; no conductor is routed, so it shows no lengths,
no thermal model and no purchasing quantities (rule 10).

### Facts used

| Id | Fact | Where | Source |
|---|---|---|---|
| `cab-fact-s3d` | Spacial S3D wall enclosures (600 x 600 x 400 sibling NSYS3D6640): single-piece steel body, gutter-shaped front rail of double sheet thickness, plain door reversible to 120 deg, 3-point lock with a 3 mm double bar, one bottom cable gland plate for 600 mm width, IP66, IK10, RAL 7035; overall depth with the door 409 mm for the 400 mm body. The "P" suffix of NSYS3D12640P (with mounting plate) is not confirmed: se.com refuses automated reads. | cabinet.js enclosure | Schneider datasheet NSYS3D6640 (2024-11-27, supplyhouse.com copy) |
| `cab-fact-nsymm126` | NSYMM126: plain plate 1150 x 550 x 1.8 mm, galvanised, 12 mm folded edges, screwed on the backstuds (M8), 180 kg; in the S3D the plate is B-50 x A-50, centred. The plate offset from the back wall is not stated. | cabinet.js plate | Schneider datasheet NSYMM126 (2024-11-27); S3D catalogue p. 75 (2015) |
| `cab-fact-s3d-cutouts` | S3D "areas without cut-outs": the side panels are flat over C-23 mm of the depth (377 mm at 400 deep); 4 backstuds M8 x 25 near the back corners (23 / 38 mm from the edges); earthing studs M6 x 17.5 on both side walls 90-120 mm from the top, 50 mm from the front. | cabinet.js walls | S3D catalogue p. 75 (UE15MK03, 2015) |
| `cab-fact-lugs` | NSYAEFPFSC: set of 4 steel rear lugs for S3D, 74 x 42 mm, 12 mm off the wall, M8 / M6, 250 kg, sealing gaskets included. | cabinet.js outside | Schneider datasheet NSYAEFPFSC (2024-11-27) |
| `cab-fact-oc8708` | Seifert OC 8708 (230 V order number 87080...): 780/830 W at L35L35, 600/700 W at L35L50, 400 W heater option, R1234yf, rotary piston, -40 to 60 C, set 20-50 C, system air flow 280/300 m3/h, unimpeded 550/670 m3/h, wall mounted, 585 x 305 x 305 mm (H x W x D), 27 kg, IP56 / Type 12, 3, 3R, 4X, fuse 15 A (T), 4-pole power, 5-pole signal and 3-pole RS-485 Modbus connectors. The datasheet has no outline drawing: no cut-out and no air opening positions. | -EC1 | Seifert OC 87XX datasheet (07/2026), `~/Documents/LH/Engineering/MVP/OC 87XX DataSheet.pdf` |
| `cab-fact-xdr240` | Mean Well XDR-240: 240 W DIN-rail supply, 40 x 125.2 x 116 mm (W x H x D), -40 to +85 C with derating, Modbus interface. The clip position is not read; taken as on the XDR-120E. | -TB1 | Mean Well XDR-240 datasheet |
| `cab-fact-finder-22` | Finder 22.74: 4-pole modular contactor, 32 A AC-1, 8.5 A AC-7b per pole at 400 V, 35 x 85 x 64.4 mm (60.4 mm housing + 4 mm clip), AC/DC coil 24 V; contact code 1717 = 3 NO + 1 NC as mirror contact to EN 60947-4-1 (variant 7, only on 22.44/22.64/22.72/22.74). | -QA1 | Finder 22 series datasheet (VII-2026) |

### Decisions

| Id | Decision | Why | Where | Source |
|---|---|---|---|---|
| `cab-enclosure-s3d` | Enclosure: Schneider Spacial S3D NSYS3D12640P, 1200 x 600 x 400 mm, IP66, with mounting plate NSYMM126 (550 x 1150), plate offset 15 mm and door clearance 25 mm assumed (usable depth 360 mm). | Catalogue enclosure that is modified and reinforced; 400 mm depth to be checked against the climate unit (fits: 305 mm unit width on the 377 mm flat side panel). | cabinet.js | working assumption of 2026-11-22, PROPOSED BY CLAUDE, not explicitly confirmed by the user; superseded on 2026-11-23 by `box-s3d-800` |
| `cab-placement-layout` | The project has a placement layout (`layout: 'placement'`): parts placed, no conductor routes. The wire layout returns no stubs in this mode, so neither the page nor a tool derives a route or a length from it. | The task is placement, not wiring; rule 10 (no lengths before routes). | project.js; engine/settings.js hasRoutes | coordinating agent (task of 2026-11-23) |
| `cab-outside-context` | Outside the box, drawn as context only: an own galvanised base frame with a cradle under the climate unit, and an own white aluminium sun shield 40 mm (30-50 mm) off the top, back and tower side, fixed to the four factory rear lugs NSYAEFPFSC, no new holes in the box. Frame height and shield details are open. | Outdoor unit for years in sun and heat. | cabinet.js outside | working assumption of 2026-11-22; now in the site assembly (site-context.js); the probe shield is lowered under the sight line |
| `cab-climate-oc8708` | Climate unit -EC1: Seifert OC 8708YF-230V (R1234yf, 585 x 305 x 305 mm, 27 kg, IP56) outside on the LEFT side wall, the wall facing away from the tower (tower on the right), centred on the flat 377 mm of the side panel (z 36-341 mm), standing on the cradle 40 mm above the box bottom (y 575-1160 mm). | The user put the unit on the wall away from the tower; low on the wall so the cold air leaves near the duct and the cradle stays short. | data.js -EC1; cabinet.js walls | working assumption of 2026-11-22 (user, via the coordinating agent); position by Claude; on the 800 mm box 70 mm above the box bottom (site.js ac) |
| `cab-climate-openings` | PLACEHOLDER: the unit's return-air opening is drawn near its top (y 600-700) and its cold-air outlet near its bottom (y 1040-1140), 200 x 100 mm each, centred in its width. | Usual layout of side-mounted units; the OC 8708 cut-out drawing is not available. | cabinet.js EC1-ret, EC1-cold | Claude, placeholder; heights moved with `box-s3d-800`: return near the unit top, cold outlet on the hose axis |
| `cab-cold-duct` | OPEN: a duct carries the cold air from the outlet to the hose flange on the tower side: a hood over the outlet, a 102 x 120 mm run along the plate bottom behind the cables that rise from the gland plate, and a transition to the hose flange. Open: the path, the section, and whether all the cold air goes to the tower (tower first, then the box through the conduit) or part of it stays in the box. | The unit is on the wall away from the tower; the hose leaves on the tower side. | cabinet.js airDucts | Claude, flagged open; superseded by `site-cold-duct-straight` |
| `cab-hose-conduit` | Hose flange low and conduit flange high on the right (tower) wall, both DN100 placeholders (flanges 130 and 140 mm); the tower stands about 200 mm to the right. The conduit brings the tower cables in next to the drive and the -KF5 column. | User air loop: cold air out through the hose, back through the conduit; diameters open (tower heat load and air flow not known). | cabinet.js walls, outside | user concept; sizes by Claude, placeholder; superseded by `site-ports-reconciled` |
| `cab-vent` | Membrane vent (IP66, M12 placeholder) in the bottom gland plate. | Keeps the box at ambient, so the tower runs at slight overpressure; the bottom is out of the rain. | cabinet.js walls | user concept; place by Claude |
| `cab-rows` | Plate rows from the top: D1; -KF2 with -KF1 stacked (left) and -KF5 on R1 with box fan 1 under it (right), the hot zone at the top next to the conduit; drive -TA1 in the right column under -KF5; R2: -TB1, -XD3, -XD4, -RA1, -KF3, -XD5, -XD6, -KF4, -TF1; R3: -QB1, -FA1, -PG1, -FB1, -FC1 to -FC6, -XD9, -QA1; R4: -XD1, -XE1, -XD2 and the reserve; at the bottom the cold-air duct. Wire ducts 40 x 60 mm, size to confirm with the conductor count. | Mains near the bottom entry, the computers and the drive near the conduit to the tower, the return air from the tower across -KF5 first. | cabinet.js | Claude, proposal; superseded by `box-relayout-800` |
| `cab-kf2-stack` | -KF2 on 10 x M4 x 10 mm standoffs at its holes; -KF1 per kf2-board.json stack: heatsink underside 18.35 mm, top 65.98 mm above the plate, 5 standoffs from the -KF2 top (11.6 mm) to the UP board (36.6 mm). The -KF2 model is the rev 0.1 STEP (`cad/KF2_kf2-rev0.1/`); rev 0.2 is expected to keep the 270 x 180 mm outline and the 10 holes. | Board spec; another work stream revises the board. | cabinet.js free; parts/devices.js | kf2-board.json; coordinating agent (2026-11-23) |
| `cab-qa1-contactor` | New -QA1 between -FC1 and -TA1: Finder 22.74.0.024.1717 (3 NO + 1 NC mirror contact, 24 V AC/DC coil, 35 x 85 x 64.4 mm): L and N through two NO contacts, the third NO spare, the NC mirror contact to -KF2 X33 (spare DI4). The coil is fed by -KF2 through an output in series with a hardware watchdog, still being designed: coil wires 64 and 65 are planned only. | The user wants the drive de-energized by a contactor with feedback. | data.js -QA1, wires 18, 19, 62-67 | user request of 2026-11-23; type proposed by Claude |
| `cab-tb2-dropped` | -TB2 dropped: the 12 V is made on -KF2 from 24 V. Its wires 24-26, 35 and 36 are retired, -KF2 loses its 12 V input pins, -FC3 stays as a spare MCB. | Fewer parts; the board revision makes the 12 V. | data.js; project.js retiredWireIds | user decision of 2026-11-23 (via the coordinating agent) |
| `cab-tb1-240w` | -TB1 about 240 W / 10 A at 24 V: Mean Well XDR-240-24 proposed (40 x 125.2 x 116 mm, -40 to +85 C). The lh-poc supplies as built are Mean Well XDR-120E (projects/lh-poc/DECISIONS.md `power-supplies-meanwell-xdr120e`); the Schneider ABL units were only an earlier lh-poc choice, so the same family is the XDR. | It now feeds everything on 24 V. | data.js -TB1; parts.js | user decision of 2026-11-23 (240 W); type by Claude |
| `cab-temperature-points` | Box temperature points are NTC 10k: C1 in the cold air at the hose take-off, C2 in the hot zone at the top near -KF5 and -KF1. The box T/RH is the SHT40 on -KF2 (C4). The bottom point at the cable entries (old C3) is dropped. The outside probe A1 (T/RH in a radiation shield) stays, outside the box. data.js still lists -BT1, -BT2 and -BT5 as RS-485 probes: the data.js integration replaces them. | User decision on the sensor zones. | cabinet.js C1, C2, outside A1 | user decision of 2026-11-23 (via the coordinating agent) |
| `cab-box-fans` | Box fan 1 (-KF2 X20) on a bracket under -KF5, blowing up along it; box fan 2 (X22) on the inner face of the left wall in the top zone. GQ2 and GQ3 are proposed designations (not in data.js yet); 92 mm 4-wire fans assumed. The 0.5-0.8 m/s across -KF5 is to be verified. | -KF5 is rated to 50 C only with that air flow. | cabinet.js | Claude, proposal |
| `cab-m12-sockets` | The tower M12 sockets (W-X10, W-X13, W-X21, W-X41, W-X45) sit on an inner bracket of the right wall under the conduit flange; the outside ones (W-X44, W-X46) in the gland plate. | kf2-m12-wall; the conduit brings the tower cables into the box. | cabinet.js walls | Claude, proposal; see `cab-open-m12-conduit`; moved above the cold-air duct with `box-relayout-800`; tower sockets removed on 2026-11-23 (`site-tower-cables-direct`) |
| `cab-door` | Emergency stop -SF1 on the door, upper right; door switch -BG3 at the top of the frame on the lock side; door hinged on the left (assumed). | Reachable from the front; the right side faces the tower at 200 mm. | cabinet.js door, walls | Claude, proposal; hinge side open, drawn open to 90 deg (`box-door-90`) |

### Placeholders (no reliable geometry yet)

| Part | Drawn as | Source of the assumption |
|---|---|---|
| -QB1, -FA1, -PG1 | 36 x 90 x 70 mm rail boxes | 2-module DIN devices, types open |
| -KF4 | 25 x 100 x 90 mm | small DIN switch, type open |
| -TF1 | 50 x 120 x 100 mm | 5G router on a DIN bracket, supplier open |
| -KF5 | 72 wide x 170 tall x 134 deep | catalogue size, axis assignment assumed |
| -FB1, -FC1 to -FC6, -TA1, -KF3 | lh-poc library parts (Siemens 5SV3314-3, Acti9 iC60N 1P, A6-EC 400 W, Finder 38.51) | same roles, data.js types open (-TA1 is a placeholder already) |
| GQ2, GQ3 | 92 x 92 x 25 mm | fan type open |
| C1, C2 | 10 x 10 / 8 x 8 mm markers | NTC on a holder |
| -BL1 | 40 x 40 x 15 mm | type open |
| -EC1 openings | 200 x 100 mm each | cut-out drawing missing |
| cold-air duct | hood 67 x 140 x 285, run 102 x 120, transition 40 x 125 x 160 mm | path open |
| hose and conduit | DN100, flanges 130 and 140 mm, stubs 60 mm | diameters open |
| gland plate | 495 x 220 mm | S3D plate size for 600 x 400 not confirmed |
| -WD1 gland, membrane vent | M20, M12 | cable size and vent type open |
| M12 sockets | 20 mm round, 35 mm deep | Phoenix SACC-E-M12FS body not read |
| plate offset, door clearance | 15 mm, 25 mm | to measure on a delivered S3D or its DXF |
| base frame, cradle, sun shield, A1 shield, tower plane | context boxes | own designs not drawn yet |

### Open items

| Id | Open item | Where |
|---|---|---|
| `cab-open-cutout` | OC 8708 cut-out drawing from Seifert: opening positions and sizes, fixing holes, sealing and the cabinet-side rating. | -EC1 |
| `cab-open-duct` | Cold-air duct: path, section, material, and the split between tower and box. | airDucts |
| `cab-open-hose` | Hose and conduit diameters from the tower heat load and the air flow (the unit moves 280-300 m3/h in the system). | walls |
| `cab-open-m12-conduit` | With the tower cables inside the sealed conduit loop, are the M12 wall sockets of kf2-m12-wall still wanted for the tower, or do the cables plug onto the board directly? | W-X10 ... W-X45 |
| `cab-open-s3d-checks` | Confirm NSYS3D12640P includes the NSYMM126 plate; measure the plate offset and the door clearance (or read the Schneider DXF); door hinge side. | enclosure |
| `cab-open-antennas` | 5G antennas not placed: not under the aluminium sun shield. | -TF1 |

### Space reserve (2026-11-23, 1200 mm box; superseded by the 800 mm box below)

Rails: R1 22 mm free of 106 (21 %), R2 77.4 of 340 (23 %), R3 181.8 of 500 (36 %), R4 423.2 of
500 (85 %); 704 mm of 1446 mm rail free. Plate footprint not covered by a part, duct, clearance or
the cold-air duct: about 256 000 of 632 500 mm2 (40 %, gaps between parts included). Depth: the
deepest item needs 210 mm (-TA1 with its cable bend) of 360 mm usable.

## Tower and site of 2026-11-23

The camera tower sketch of 2026-11-23 (`~/Documents/LH/Engineering/MVP/Tower/`, by another
agent) is now part of this project and shown in the same 3D scene as the box, at its real place:
`site.js` (the box-tower interface, one source of truth), `tower-params.js`, `tower-shell.js`,
`tower-head.js`, `tower-inside.js`, `tower-poc.js`, `site-context.js`, `tower-sight.js`,
`tower-air.js`, `tower-notes.js` and `surroundings.js`; the PoC parts come from the PoC STEP through
`cad/TOWER_LH-POC-ASSY3/split.json`. In the page: `wiring.html?project=lh-mvp#3d`, toolbar group
Section / Air / Motion / Sight line / Reserve / PoC frame, Open door, and the notes panel under the
component list. DRAFT: a sketch for discussion, nothing is designed or ordered.

### User decisions

| Id | Decision | Why | Where | Source |
|---|---|---|---|---|
| `site-one-app` | Everything is viewed inside the IO Builder Cabinet app: no separate viewers or loose HTML files. | The user's request. | engine site assembly | user |
| `site-shell-head` | The shell stands still and the head rotates; the head caps the shell top with a skirt over it (the sketch's rain skirt). | The PoC already turns only the tube with the platform and mirror; hose and conduit end on a stationary wall. | tower-shell.js, tower-head.js | user; the separate skirt ring superseded on 2026-11-23 by `site-head-skirt` |
| `site-travel-180` | Superseded by `site-travel-90`. Rotation range +-180 deg (specified): the limit switches sit at the end of travel and the cable loop is drawn for 360 deg of travel (1.5 turns). | Specification. | tower-params.js travel, loop, limits | user |
| `site-metal-tube` | The rotating tube and structure are metal because of thermal expansion; the printed PoC tube goes. Drawn: aluminium, D223 x 3 mm wall with a 6 mm base disc (material and wall open). | Thermal expansion. | tower-inside.js tower-tube-metal | user; sizes by Claude |
| `site-lens-height` | The lens height (optical axis at the window) is 800-1200 mm, the lower the better; it is a parameter (site.js lensHeight), drawn at 1095 mm. | User. | site.js | user |
| `site-bottom-reserve` | Against water from below the structure is closed and keeps a reserve at the bottom: no openings, entries or electrical parts in the lowest 200 mm (site.js reserve); the hose, conduit and gland entries sit above it. | User; the 200 mm and the rule are a working assumption. | site.js, tower-params.js | user, 200 mm to confirm |
| `site-sight-line` | Show the camera's line of sight at the lens height and the sector the box and its sun shield block over the +-180 deg turn. | User. | tower-sight.js | user |
| `site-box-height` | The box height is set by the climate unit plus a flood gap underneath: the box bottom stands about 200 mm above ground on the base frame (the same reserve as the tower bottom; IP66 is not immersion-proof). Goal: the box top stays below the camera's line of sight, about 150 mm under the lens height. | User. | site.js box | user |

### Decisions

| Id | Decision | Why | Where | Source |
|---|---|---|---|---|
| `site-interface-one-source` | `site.js` holds the interface between the box and the tower: the site frame and its place in the enclosure frame, the box size and base, the climate unit position, the hose and conduit ports (heights, ID / OD, stubs), the S-shaped run between the stubs and the cold-air duct. cabinet.js and the tower files read it. | The two sketches disagreed (`site-ports-reconciled`). | site.js | Claude, draft |
| `site-ports-reconciled` | Hose above the conduit, as in the tower sketch: hose ID 75 / OD 105 from box Y 400 to tower Y 340; conduit ID 56 / OD 66 (cables and return air) from box Y 290 to tower Y 240; both on the tower axis plane (the middle of the box depth), box stubs D80 / D62 standing 30 mm out of the box wall, tower stubs 28 mm out of the shell. This replaces the DN100 placeholders of `cab-hose-conduit` (hose low, conduit high). The tower ports moved up from 300 / 200 mm so the whole stub stays above the 200 mm reserve. | The tower's internal layout fixes the order (fan GQ1 in the supply stub at the riser, return into the motor space); the reserve fixes the heights. | site.js ports, run | Claude, from the tower sketch and the user's reserve |
| `site-cold-duct-straight` | Cold-air duct 120 x 70 mm straight across the box on the hose axis (box Y 400, 200 mm above the box bottom), from the unit's cold outlet (placeholder at the same height) to the hose stub. Replaces the bottom run of `cab-cold-duct`. Path OPEN until the cut-out drawing. | One straight duct, as in the tower sketch. | site.js duct; cabinet.js airDucts | Claude, draft; the duct now feeds the booster with an open gap at the unit (`site-booster`) |
| `site-tower-port` | The tower sketch geometry is rebuilt in project files from engine primitives (rings, plates, boxes, cylinders, tubes); the PoC parts are cut from the PoC STEP by tools/step-to-glb.js with the sketch's mesh lists and mapping (axis at x 75.7, z 689, lift 375 mm; motor shaft up, connector towards the conduit: assumed). The converted bounding boxes match the sketch within 0.8 mm. | Repo conventions: engine generic, project data in the project, CAD through cad/. | tower-*.js, cad/TOWER_LH-POC-ASSY3/split.json | Claude, draft |
| `site-tower-changes` | Against the tower sketch: metal tube instead of the printed tube; ports raised to 240 / 340 mm; door sill at 210 mm (the door is gone, `site-tube-stack`); riser starting 50 mm under the supply port; cable loop 1.5 turns; limit switches at the cam's home angle + 180 deg +- 8 deg; outside probe shield top 150 mm under the lens height (945 mm); no sun shield on the box door side (it would cover the door). | User decisions of 2026-11-23 and the box resize. | tower-params.js, site-context.js | Claude, draft |
| `box-s3d-800` | Enclosure: Schneider Spacial S3D NSYS3D8640P, 800 x 600 x 400 mm (H x W x D), IP66, IK10, 29 kg, with mounting plate NSYMM86 (550 x 750 mm by the S3D rule B-50 x A-50), on the base frame with its bottom at 200 mm. Replaces `cab-enclosure-s3d` (1200 x 600 x 400). | Smallest S3D at 400 mm depth that holds the content: the 600 x 600 x 400 (NSYS3D6640P, plate 550 x 550) cannot hold it and its 600 mm wall leaves 7.5 mm above and below the 585 mm unit; the range has no 700 mm high and no 600 x 800 x 400 size (`site-fact-s3d-range`). | cabinet.js, site.js | Claude's proposal from the user's request; accepted by the user on 2026-11-23 (`site-box-accepted`) |
| `box-relayout-800` | Content on the 550 x 750 plate: top row as before (-KF2 with -KF1, -KF5 on R1 with box fan 1, the drive below in the right column), R2 as before, R3 now carries the former R4 (-XD1, -XE1, -XD2) beside the mains devices; ducts D1, V1, V2, D4, D6; no bottom duct (the gland cables rise straight to R3); the cold-air duct crosses above R3 in front of D6; the climate unit 70 mm above the box bottom on the cradle; the tower M12 sockets on the right wall above the duct. | Height 800. | cabinet.js | Claude, draft |
| `box-door-90` | The box door is hinged on the climate unit side (left, assumed; the hinge side is open) and drawn open to 90 deg (Open door). The unit's front face is 59 mm behind the door plane, so the S3D's 120 deg stop may clear it too; only 90 deg is drawn. | Coordinator: hinged on the unit side it may stop at about 90 deg. | cabinet.js doorSwing | coordinating agent; Claude |

### Decisions of 2026-11-23, second round

| Id | Decision | Why | Where | Source |
|---|---|---|---|---|
| `site-box-accepted` | The Schneider Spacial S3D NSYS3D8640P, 800 x 600 x 400 mm, is accepted. | User. | cabinet.js, site.js | user |
| `site-faces-away` | The tower faces away from the box, so the box never enters the field of view; the sight-line limit on the box height is dropped and the sight line stays as a display only. | User. | tower-sight.js, tower-notes.js | user |
| `site-tower-cables-direct` | Tower cables go straight to the -KF2 board through the conduit, with no M12 wall sockets for tower lines; only the outside probe A1 keeps an M12 socket at the box wall (W-X47 on -KF2 X47, kf2-board.json rev 0.2). The tower M12 bracket inside the right wall is removed; data.js: -WD3 (X10) and -WG4 (now X46, the tower T/RH probe on I2C in rev 0.2) are cables with a pluggable connector for -KF2. | User; connectors from kf2-board.json datajs_mapping. | cabinet.js walls, data.js | user |
| `site-booster` | Air loop: the climate unit blows freely into the box (its fan is not loaded by ducts); a booster fan carries the cold air into the tower and keeps the tower at overpressure. Drawn: the booster -GQ1 (the fan on -KF2 X21, no longer in the tower) against the hose stub inside the box, its suction duct (120 x 70 mm on the hose axis) with the mouth 40 mm in front of the unit's cold outlet, open, not sealed to the unit; the return comes back through the conduit as before. | User; the placement and the 40 mm gap are Claude's proposal. | site.js duct, booster; cabinet.js; data.js -GQ1 | user; drawing by Claude |
| `site-tb1-480` | -TB1 moves to a larger class because the board peak is about 255 W against 240 W: Mean Well XDR-480-24 (480 W, 48 x 125.2 x 125 mm, -40 to +85 C, same family as the lh-poc supplies). Alternatives seen: SDR-480-24 (85.5 x 125.2 x 128.5 mm, -25 to +70 C), NDR-480-24 (same size, only -20 C). | User (larger class); type by Claude from the Mean Well datasheets. | data.js -TB1, parts.js | user; type by Claude |
| `site-no-off-axis` | No off-axis drive or belt: the tower is not lowered at the cost of complexity; the lens height stays at the on-axis minimum (about 1093-1095 mm). | User. | site.js lensHeight, tower-notes.js | user |


### Decisions of 2026-11-23, third round: the tube stack

| Id | Decision | Why | Where | Source |
|---|---|---|---|---|
| `site-tube-stack` | No service door: the tower is built from metal tubes slid on from above, each upper tube outside the lower one, and screwed; service by lifting the tubes off. | Cost; no hinged door to seal. | tower-params.js, tower-shell.js, tower-head.js | user |
| `site-head-skirt` | The head tube itself hangs below the rotating platform over the shell tube as a skirt, against water running in and icing; the separate skirt ring under the head floor goes. | User. | tower-head.js | user |
| `site-tube-split` | Three tubes: base tube D448 fixed on the plinth spigot (80 mm overlap, Y 20..470) carrying the hose and conduit stubs; shell tube D456 slid over the base tube top (60 mm overlap, Y 410..881), removable; head tube D476 screwed to an upturned rim of the head floor, hanging 100 mm below the shell top with an 8 mm radial gap, a lid pressed on its top. The inner frame (floor on the spigot, posts, decks, top cap, riser) stands on the plinth on its own and stays inside r 193 (the shell lining), so the tubes slide over it; the air-curtain nozzle sits on the window frame and plugs onto the riser of the floor plenum. | Service without opening the hose and conduit: head off for window, mirror, camera and PTC; shell tube off for the cable loop, limit switches, decks and drive. | tower-params.js base, shellTube, head | Claude, draft |
| `site-tube-lining` | Each tube is one 2 mm aluminium wall with 32 mm closed-cell elastomer foam glued inside, instead of the double wall with 30 mm PU: about 20 % less thermal resistance. | One tube per element keeps the stack cheap; with a double wall every element would be two tubes and the head would grow to about D530. The head stays about 10 kg and 0.5 kgm2 (single wall at the larger radius). | tower-params.js insul | Claude, proposal |
| `site-joint-screws` | Static joints: an EPDM band in the 2 mm radial fit and 6 captive M6 screws (rivet nuts in the inner tube); the same 6 x M6 hold the head tube on the floor rim. The tubes are fixed guards: removal needs a tool and the screws stay on the tube. | EN ISO 14120 fixed guards; to confirm by the risk assessment. | tower-shell.js tower-joints, tower-head.js head-screws | Claude, draft |
| `site-skirt-air` | The overpressure air of the head leaks out between the top cap and the head floor and down the skirt gap, which keeps the gap dry and free of ice. | Uses the booster's overpressure (`site-booster`). | tower-notes.js | Claude, draft |
| `site-no-door-switch` | The service door switch -BG4 is taken out of the 3D tower (no door). data.js, sheets.js and cabinet.js still carry -BG4, its terminals -XD6 and cable -WG5 in the STO chain until the user decides. | A fixed guard needs no interlock. | tower-inside.js; data.js open | Claude; data.js change open |


### Decisions of 2026-11-23, fourth round

| Id | Decision | Why | Where | Source |
|---|---|---|---|---|
| `site-head-roof` | The head top is sloped so rain runs off: the head tube is cut at 7 deg with the lid on that plane, high over the window, 59 mm lower at the back, so the water runs off away from the window. 7 deg keeps about 20 mm between the lid lining and the top of the PoC mirror. | User: the tube top must slope so water runs off; direction and angle by Claude. | tower-params.js head.roof, tower-head.js | user; 7 deg and direction by Claude |
| `site-footprint` | The plan outline of the whole unit is marked on the ground (layer Footprint, on): 652 x 1685 mm = 1.10 m2 with the window lip, the sun shield, the climate unit and the outside probe; on the ground stand the tower plinth 520 x 520 and the base frame feet. The swing of the box door is not in it. | User. | site-context.js site-footprint, tower-notes.js | user |
| `site-labels-off` | The 3D view of this project opens with the component labels off. | User. | project.js settings.view3d.labels | user |
| `site-view-sector` | The camera's working sector is 180 deg centred on home, facing away from the box: the field-of-view display covers only it, and the Sight line layer starts off. Motion sweeps the rotating parts (head, tube, camera, lens, mirror, platform, the sight line) across the sector and back in 8 s. The mechanical travel (+-180 deg, cable loop, limit switches) is unchanged until the user says otherwise. | User. | tower-params.js sector, tower-sight.js, surroundings.js motion; engine/cabinet3d-site.js | user |
| `site-travel-90` | Travel +-90 deg (the 180 deg working sector): limit switches 5 deg beyond each end (cam at -70 deg at home, switches at -165 and +25 deg), cable loop of one turn. Supersedes the +-180 deg of `site-travel-180`. | User. | tower-params.js travel, loop, limits; tower-inside.js | user |
| `site-closed-sensor` | The tower has no door, but its opening must be detected: -BG4 becomes an inductive tower closed sensor that sees the head tube on (M30 flush in the shell tube top under the skirt, facing a 1.5 mm steel band inside the skirt all round). The shell tube cannot come off while the head is on, so one sensor covers both. It stays in the STO chain; drawn as 2 NC channels until the safety circuit is set (an OSSD sensor needs a safety relay or a series input). Type open. | User: the disassembly must be detected, perhaps inductively. | tower-shell.js tower-closed-sensor, tower-head.js head-sensor-band; data.js -BG4, -XD6, -WG5 | user; placement and circuit note by Claude |
| `site-head-no-hazards` | The tower runs without fencing, so the rotating head carries nothing that stabs, cuts or pinches (CE): the window sits in a pocket inside the tube (the pocket's top wall is the rain hood; the drip lip is gone), the head screws are countersunk and flush, the skirt bottom and the lid edge are hemmed, corners rounded; the skirt keeps a constant 8 mm gap over 100 mm, so the shear point at the shell top is 100 mm deep inside the slot (EN ISO 13857 asks 20 mm for 6-8 mm, to confirm). Drive measures (speed and torque limits, stop on following error, end stops) go to the risk assessment. | User. | tower-params.js win, tower-head.js, tower-notes.js | user; details by Claude |
| `site-camera-fov` | Camera of the MVP: Sony a9 III (35.6 x 23.8 mm) on the FE 600 mm F4 GM with the 1.4x teleconverter (840 mm, f/5.6): field 2.43 x 1.62 deg. The Sight line layer draws the beam it sees (the 150 mm entrance pupil widening with the field, 161 x 157 mm at the pane, 373 x 299 mm at 5 m, 585 x 441 mm at 10 m), turning with the head. Found: the PoC mirror (136 mm wide) clips the 153 mm beam (tested and accepted, `site-front-glass`). The converter is already in the PoC stack (user 2026-11-23), so the lens height stays; only the deeper a9 III body (about 9 mm) is to check against the 12 mm above the tube base disc. | User named the camera and lens; sizes from the Sony specifications (a9 III 136.1 x 96.9 x 82.9 mm, SEL14TC about 64 x 20.5 mm, from memory, to confirm). | tower-sight.js camera, beam; tower-notes.js | user; computation by Claude |
| `site-front-glass` | The 136 mm PoC mirror stays (tested by the customer, works). Front window: square camera filter glass. Check by rays from the 150 mm pupil, clipped by the mirror and by the clear aperture (4 mm seat): 6.6 in (167.6 mm) passes 100 % of the tested light in the centre and the corner; 5.65 in (143.5 mm) about 97 % centre / 94 % corner; a 4 x 5.65 in filter about half. Proposal 6.6 x 6.6 in; the 3D pane follows with the next geometry change (after the stage 2 simulation runs on the current one). | User: tested with 136 mm, window either 5.65 in or 6.6 in. | tower-sight.js glassCheck, tower-notes.js | user; computation and proposal by Claude; 6.6 x 6.6 in accepted by the user on 2026-11-23 |
| `site-section-plane` | The section is a plane the user moves (engine `3d-section-plane`); the first plane is the one through the tower axis (surroundings.js section). | User. | engine/cabinet3d-cut.js | user |


### Air arrangement study, stage 1 (2026-11-23): thermal network

The user asked whether cold in at the top and warm back from the bottom is right, and for a physics simulation in two stages: a quick model first, then an own 3D flow simulation (native code allowed), OpenFOAM later once the options narrow. Stage 1 is `tower-network.js` on the engine solver `engine/heat-network.js`; its results are in the notes panel (Air arrangement study). All inputs below are assumptions of Claude.

| Id | Assumption or result | Where | Source |
|---|---|---|---|
| `site-net-cases` | Four cases: summer peak +45 C 20 % RH with clear-sky sun at 50 deg N (DNI 850, elevation 62 deg, diffuse 110 W/m2, 600 W/m2 on the window), wind 1 m/s, ground 60 C; humid summer +32 C 70 % RH, hazy sun; winter night -20 C, clear sky 20 K colder, wind 5 m/s; winter fog 0 C 95 % RH. Supply at the tower stub 22 C in summer, 25 C in winter; loop dew point 12 C in summer (the evaporator dries it), outside dew point + 3 K in winter. | tower-network.js CASES | Claude, assumption |
| `site-net-model` | Zones well mixed: head, rotating tube, annulus, motor space, riser; outer surfaces with wind, sky, ground and sun (absorptance 0.35, emittance 0.9); 32 mm elastomer lining (0.034 W/mK); single 8 mm pane, its inside film 12 W/m2K under the air curtain, 4 without; pane frame on a thermal break (0.3 W/K to outside); posts to the plinth 0.5 W/K; motor 15 W, camera 5 W, 12 V converter 1.5 W; 40 m3/h booster flow. | tower-network.js | Claude, assumption |
| `site-net-joint` | Pressure balance: the return conduit with 9 cables needs about 51 Pa for 40 m3/h; the open rotating joint (4.7 mm head floor gap, 8 mm skirt gap) passes about 77 % of the flow at 2.9 Pa, so the loop is not closed and the box would draw outside air through its seals. A brush seal in the head floor gap (0.3 mm equivalent) leaves about 2 %. | tower-network.js pressure | Claude, computed |
| `site-net-result` | The arrangement changes the camera and the motor by a few K only; it decides the pane: cold in at the top keeps the pane 5-8 K warmer in winter and fog, and in humid summer keeps the outer pane 3 K above the outside dew point while the supply is at least 20 C. Proposal: keep the drawn arrangement, with the supply floor as a control rule, a sealed rotating joint and at least 40 m3/h through the tube (at 20 m3/h the camera body reaches about 39 C in the summer peak). With a sealed joint the winter loop air must be kept dry, else the pane needs about 40 W at -20 C. The head is buoyancy dominated (Richardson 2-5): the curtain on the pane is for stage 2. | tower-notes.js | Claude, proposal |


### Air arrangement study, stage 2 (2026-11-23): 3D flow and heat

Stage 2 is the native solver of the repository (engine `site-flow-heat-sim`): the drawn tower voxelized from its site parts (`tower-sim.js`), steady flow with buoyancy and heat in the air and every solid, the four cases of stage 1 for both arrangements with the brush seal, the drawn arrangement with the open joint in the summer peak and the winter night, and the summer peak with the camera at 8 W. Results: `projects/lh-mvp/sim/` (generated, not versioned; `node tools/sim-run.js`), shown in the 3D view (Air result) and the notes panel. All inputs below are assumptions of Claude unless a Source says otherwise.

| Id | Assumption or result | Where | Source |
|---|---|---|---|
| `site-sim-model` | Steady incompressible flow, Boussinesq buoyancy at the supply temperature, SIMPLEC on a staggered grid, first-order upwind; Chen-Xu zero-equation eddy viscosity (nu_t = 0.03874 V l, Pr_t 0.9) with a log-law wall shear; wall heat transfer from the natural and forced correlations of the cabinet CFD (length 0.2 m) at every air-solid face; inside long-wave exchange of each face with the mean radiant temperature of its zone (head, tube, annulus, motor space, riser; emittances per material), no view factors; outer faces as stage 1 (wind film 5.7 + 3.8 v, linearised sky and ground, absorptance 0.35, sun by face orientation, the pane absorbs 6 % and passes 85 % of the window irradiance, traced from the clear aperture into the head). Conduction in every solid. | tools/sim/src | Claude, model choice |
| `site-sim-grid` | 4 mm cells (124 x 295 x 125, 1.68 million in the air), started from an 8 mm solution. Walls thinner than a cell grow to one cell with their conductivity scaled by the thickness ratio; the PoC parts come from their converted models (cells on the surface and inside, so about half a cell fatter). | tools/sim-export.js; tools/lib/voxel-prims.js, glb-voxel.js | Claude |
| `site-sim-materials` | Conductivity W/mK (inside emittance): aluminium 160 (0.15), steel 50 (0.3), lining foam 0.034 (0.9), top cap 0.035, EPDM band 0.25, skirt gap still air 0.065, glass 1.0 (0.84), plastic 0.2, cables 0.4, motor 30 (0.9), gearbox 40, camera 15 (0.9), lens 15 (0.9), mirror 1.0 (0.1), printed PoC parts 0.3, platform 160 (0.3). Thermal break 0.01 m2K/W between the window frame and the pocket and head tube, EPDM gasket 0.015 m2K/W between the pane and the frame. | tower-sim.js materials, contacts | Claude, placeholder |
| `site-sim-placeholders` | Parts the drawing leaves open: 4 windows 60 x 50 mm in the rotating tube just above its base disc (phi 45, 135, 225, 315 deg); 4 return-air holes D46 on r 135 in the bottom deck (phi 60, 120, 240, 300 deg); riser walls 2 mm plastic; the head floor closed onto the platform; the rotating joint gap closed (its leak is lumped); the air-curtain feed (plenum, riser, nozzle) as a block that gives its heat to its own air (film 30 W/m2K on 0.06 m2). | tower-sim.js steps | Claude, placeholder |
| `site-sim-transfer` | Lumped, as drawn: the 20 x 20 mm channel half a turn each way from the riser to the head floor holes at home (friction factor 0.027, K 2), the 3 x D14 head floor holes (sharp, discharge coefficient 0.61), the 170 x 4 mm slot (K 1.5); the slot jet enters the grid with its drawn momentum. The joint leak is the stage 1 gap model (open 4.7 mm or brush seal 0.3 mm) driven by the mean channel pressure less the stack of the outside air; the return is the stage 1 conduit curve at the conduit stub. The booster gives the 40 m3/h whatever the pressure. | tower-sim.js transfer, runs; tools/sim/src/flow.cpp | Claude |
| `site-sim-bottom-up` | Cold in at the bottom uses the same hardware with the flow reversed: the supply enters the motor space at the conduit stub, the head air leaves through the slot, the feed and the head floor holes into the channel and goes down the riser to the hose stub; the return curve is the same as for the drawn arrangement. | tower-sim.js runs | Claude, as stage 1 |
| `site-sim-result-arrangement` | With the brush seal, cold in at the top (drawn) against cold in at the bottom, 4 mm grid: summer peak pane inside 35.5 / 42.3 C, camera 37.5 / 34.7 C, motor 45.5 / 36.5 C, head air 28.8 / 30.1 C; humid summer pane 28.9 / 32.7 C, coldest outer point 2.4 / 6.0 K over the outside dew point; winter night pane inside 1.2 / -9.1 C (coldest -5.2 / -12.0 C, margin 14.4 / 7.6 K over the loop dew point of -19.6 C), camera 17.6 / 20.9 C, motor 20.1 / 28.4 C; winter fog pane inside 13.8 / 8.1 C (margin 7.6 / 3.6 K over the loop dew point). The drawn arrangement keeps the pane 6-10 K warmer in winter and fog and 4-7 K cooler in summer; it runs the motor 6-9 K warmer and the camera about 3 K warmer in summer (the cold air reaches the motor space last). Proposal: keep the drawn arrangement. | projects/lh-mvp/sim/ | Claude, computed; proposal |
| `site-sim-result-curtain` | The curtain stays on the pane in every case of the drawn arrangement, summer and winter alike: 29.4 m3/h leave the 4 mm slot at 12 m/s; within 20 mm of the pane 37, 54 and 36 m3/h rise at the bottom, middle and top of the clear aperture (the jet entrains head air), 7.7, 6.6 and 3.7 m/s in the first cell; the inside film on the pane is about 22 W/m2K (stage 1 assumed 12). The jet's momentum outweighs buoyancy by far, so the head stratification of stage 1 (Richardson 2-5 on the mean throughflow) does not reach the pane. Cold in at the bottom has no curtain: the head air drifts down the pane at up to 3 m/s towards the slot, film about 7 W/m2K. | sim summaries, curtain | Claude, computed |
| `site-sim-result-transfer` | The drawn curtain feed is far too tight: the channel half a turn round, the 3 x D14 head floor holes and the 4 mm slot need about 740 Pa at 29 m3/h, so the channel stands at about 770 Pa and the booster would have to give about 920 Pa at the tower stub (plus the hose) for 40 m3/h. A booster of the -GQ1 size gives some tens of Pa. At 770 Pa even the brush seal (0.3 mm) leaks 27 % (stage 1: 2 % at 51 Pa). Proposal: open the path (an arc slot of about 2000 mm2 in the head floor over the channel instead of the 3 holes, a deeper channel, a 6-8 mm slot) to bring the feed to some tens of Pa; the curtain then still leaves at 6-8 m/s. | tower-sim.js transfer; sim flow | Claude, computed; proposal |
| `site-sim-result-open-joint` | With the open 4.7 mm joint 96 % of the supply leaks there (the tight feed makes the joint the easy way out) and only about 2 m3/h pass the head and the tube: summer peak camera 59.6 C, motor 64.5 C, head air 50.9 C, pane 50.2 C; winter night camera -1.2 C, head air -2.6 C, pane inside -14.1 C (3 K over the loop dew point). The joint must be sealed. | sim summaries | Claude, computed |
| `site-sim-result-camera` | Camera load 8 W instead of 5 W (summer peak, drawn, sealed): camera body 40.4 C instead of 37.5 C, about 1 K per W (stage 1: 5.3 K). | sim summer-peak.top-down.sealed.camera-8w | Claude, computed |
| `site-sim-result-sensors` | The T/RH probe in the motor space sees 33.7 C air in the summer peak, 11.6 C in the winter night and 18.8 C in winter fog (drawn, sealed): the loop dew point read there is the one the pane sees inside. The pane NTC at the pane edge reads 41 C in the summer peak (the sunlit frame), 7 K over the coldest clear point; in the winter night -3.5 C against -5.2 C coldest in the clear aperture and -9.3 C next to the frame; in fog 10.6 C against 9.9 C. In winter the NTC reads 1-2 K warm against the clear aperture and about 6 K warm against the pane edge: the pane heater rule should take NTC minus 2 K (clear aperture) or minus 6 K (edge). | sim summaries | Claude, computed |
| `site-sim-result-stage1` | Against stage 1 the drawn arrangement's summer motor and pane agree within 2 K; with cold in at the bottom stage 2 finds the motor 6-7 K cooler (the supply blows straight at it). Stage 2 is warmer in the summer head and camera (3 K) and much colder in winter (camera 17.6 against 30.0 C, head air 16 against 21.6 C): the 27 % leak of warm supply at the joint, the supply cooling on its way up the riser through the cold annulus (it reaches the channel at about 20 C instead of 25 C), and the camera's heat leaving through its whole surface instead of stage 1's 0.6 W/K. Stage 1 rerun with the stage 2 leak share does not close the winter gap (camera 30.0 C), so it is the camera coupling and the riser, not the leak. | index.json compare | Claude, computed |
| `site-sim-grid-check` | 8 mm against 4 mm: the sealed runs agree within 0.8 K (camera, motor, head air, pane mean and coldest point) and 0.4 points of leak share; the open-joint runs (2 m3/h through the tower) within 1.7 K. The fine runs stopped at 260 iterations: the energy balance closes within 0.1 %, the air mass within 2 % (sum of local imbalances), and in the last 75 iterations the camera moved by at most 0.14 K, the other monitored temperatures by at most 0.07 K. Time per run: 2-6 min on the 8 mm grid and 13-19 min on the 4 mm grid with 8 threads, two runs at a time. | sim logs | Claude, computed |
| `site-sim-validation` | The solver's laminar path against the de Vahl Davis heated square cavity (Pr 0.71, mean Nusselt of the hot wall, 32 / 64 / 128 cells): Ra 1e3 1.132 / 1.124 / 1.121 against 1.118; Ra 1e4 2.281 / 2.257 / 2.249 against 2.243; Ra 1e5 4.750 / 4.594 / 4.548 against 4.519; Ra 1e6 9.214 (64) / 8.956 (128) against 8.800: within 0.3-1.8 % at 128 cells, converging as a first-order scheme should. Energy balance of every tower run within 0.1 %. | projects/lh-mvp/sim/validation.json | Claude, computed |




### Tower geometry of 2026-11-23, fifth round: glass, curtain feed, bonding, tube

All rows are drafts.

| Id | Decision | Why | Where | Source |
|---|---|---|---|---|
| `site-pane-66` | Front pane: square camera filter glass, 6.6 x 6.6 in (167.6 mm), 8 mm. The pane, frame, pocket, sleeve and the lining cut follow its size (clear aperture 159.6 mm with the 4 mm seat). The recess stays and nothing stands out of the tube. The ray check of tower-sight.js passes 100 % in the centre and in the corner. | User: 6.6 in filter glass. | tower-params.js win | user; sizes by Claude |
| `site-no-raise` | The head is not raised: the teleconverter is already in the PoC stack. | User. | tower-params.js | user |
| `site-feed-arc` | Curtain feed sized for a 92 mm booster: an arc slot in the head floor (r 179..190, 200 deg, about 2000 mm2 where it lies over the riser at every head angle, four 10 mm spokes) instead of 3 x D14; a 360 deg ring plenum on the head floor (25 x 80 mm, 2 mm walls); a riser box (100 x 20 mm) up to a flat nozzle (14 mm high) with an 8 mm slot across the clear width; 26 x D8 bypass holes in the plenum top at the back (+-40 deg). The feed needs about 57 Pa at 40 m3/h (floor slot Cd 0.75, ring K 2.5, riser box K 1, slot K 1.2, holes Cd 0.61; the flow splits 54 % to the slot, 4.5 m/s); the conduit with its cables needs about 53 Pa; the hose, the riser and the tower about 20 Pa: about 130 Pa in all. | The drawn feed (3 x D14, 4 mm slot) needed about 740 Pa (`site-sim-result-transfer`). | tower-params.js feed, tower-head.js, tower-network.js feed | Claude, computed |
| `site-booster-basis` | Booster basis: a 92 x 25 mm 24 V fan of the high-pressure class, for example San Ace 92HV 9HV0924P4H0011 (9.1 W, 165 m3/h free, 190 Pa shut-off) or Delta FFB0924EHE (about 165 Pa). On a straight line between those two points it gives about 145 Pa at 40 m3/h, above the 130 Pa the loop needs. A real fan curve sags in the middle: check it against the chosen fan's curve. | Vendor data. | tower-notes.js feedNote | Claude, vendor data |
| `site-bond-braids` | EMC bonding of the tower: a tinned copper braid across each screwed tube joint (base to shell tube outside at phi 120 and 240 deg; head tube to head floor rim at phi 60 and 300 deg), a braid from the tower base to the fixed end of the cable loop, one riding on the loop (it takes the +-90 deg travel) and one inside the rotating tube up to the head floor (16 mm2 flat braids), and a 6 mm2 bond point (M8 stud welded to the base tube at phi -22 deg, Y 255) for the conductor to the box. Every braid runs in the stationary part or moves with the head inside the tube, clear of the rotating parts over +-90 deg; nothing stands out of the head. | User: bonding braids and a 6 mm2 bond point, nothing that stabs, cuts or pinches. | tower-shell.js, tower-head.js, tower-inside.js tower-bond-* | user; placement by Claude |
| `site-no-closed-sensor` | No tower closed sensor: the tower opens only with tools, after lockout. The sensor, its steel band in the skirt and the `closed` parameters are gone. The skirt stays. | User. | tower-shell.js, tower-head.js, tower-params.js, tower-notes.js | user |
| `site-tube-one-piece` | The metal rotating tube is one piece. From the PoC tube it takes only the arched cut-outs and the base disc. The joint between the printed halves, its flange and the screws that join them are not taken. Base disc as on the PoC: 12 mm, D11 centre hole, at Y 400.7..412.7 on the spacer over the gearbox output (it was drawn 6 mm at Y 383.3, inside the spacer). | User: the PoC tube was printed in two halves only to fit the printer. | tower-params.js tube, tower-inside.js tower-tube-metal | user |
| `site-tube-arches` | Arched openings, measured on the PoC tube (2026-10-12 export, meshes 1 and 2, unrolled at the wall radius): two rows of five, at Y 437..621 and 647..831 (184 mm high). The sill is 24 mm above the PoC base disc top (412.7) and the rows are 26 mm apart. Openings at phi 0 (towards the box), 68.9, 142.9, 217.0 and 291.1 deg. Four are 62.5 deg wide on the D203 PoC wall, i.e. a radial cut 105.3 mm across with semicircular ends R 52.6 (straight part 79 mm). The one at phi 0 is 40 deg, 69.4 mm across, R 34.7 (straight part 115 mm). The MVP tube takes the same heights, angles and widths in mm. At its D223 that is 56 deg (34 deg for the narrow one), and the arches are drawn as a 4 mm staircase of ring cuts. The openings take about 49 % of the wall. | User: the MVP tube must not be solid either. | tower-params.js tube.arches, tower-inside.js | Claude, measured |
| `site-open-tube-dia` | The drawn tube is D223 (r 111.5). That is the radius of the PoC tube's joint flange; the PoC tube wall itself is D203 (r 101.5, 8 mm printed wall, r 93.5 inside). With the flange gone, the metal tube could be D203 with a 3 mm wall (more room inside than the PoC, a wider annulus). Open: keep D223 or go to D203. | Measured on the PoC tube. | tower-params.js tube | Claude, open |

### Facts used

| Id | Fact | Where | Source |
|---|---|---|---|
| `site-fact-s3d-range` | Spacial S3D selection guide: at 400 mm depth only 600 x 600 (NSYS3D6640P, 19 kg, NSYMM66), 800 x 600 (NSYS3D8640P, 29 kg, NSYMM86), 1000 x 600 (NSYS3D10640P, 33 kg, NSYMM106), 1000 x 800 (NSYS3D10840P, 42 kg, NSYMM108), 1200 x 600 (NSYS3D12640P, NSYMM126) and 1200 x 800 (NSYS3D12840P, NSYMM128), all one door IP66; 1000 x 1000, 1200 x 1000 and 1200 x 1200 only with two doors, IP55. 600 x 800 exists only 300 deep (NSYS3D6830P); no 700 mm high size at 400 deep. The suffix P = with mounting plate. The side panel is flat over C-23 mm of the depth (377 mm at 400 deep, `cab-fact-s3d-cutouts`), so a 300 mm deep box (277 mm) cannot carry the 305 mm unit. | enclosure | Schneider Universal Enclosures catalogue 2015, p. 52 (selection guide) and p. 75 |
| `site-fact-lens-chain` | On-axis PoC chain (motor below the gearbox, camera and 600 mm lens looking up into the mirror): 892.5 mm from the motor bottom to the lens axis, so the lowest lens height with the motor above the 200 mm reserve is about 1093 mm (drawn 1095). The lens stays there (`site-no-off-axis`). | tower-notes.js | PoC model positions (tower sketch) |
| `site-fact-sight` | With the 800 mm box on a 200 mm base: box top 1000 mm, sun shield roof 1042 mm, climate unit top 855 mm, outside probe shield top 945 mm; at the 1095 mm lens height none of them reaches into the lens's vertical field (half angle 1.15 deg for the 24 mm sensor height and 600 mm), so no sector of the +-180 deg turn is blocked. The 1200 mm box (top 1430 mm) would block about 86 deg (head angle beyond +-137 deg), mostly through the sun shield roof. The 150 mm goal is missed: the shield roof is 53 mm and the box top 95 mm under the lens height. | tower-sight.js | computed |
| `site-fact-mass` | Head about 11.5 kg and 0.50 kgm2 about the axis (mesh estimate of the tower sketch, 14 head parts; with the tube stack about 10.3 kg and 0.52 kgm2, tower-notes.js); metal tube about 3.4 kg and 0.037 kgm2 (aluminium, 3 mm wall, 6 mm base disc, assumed); the printed PoC tube was about 0.03 kgm2. Camera, lens, mirror and platform are not included. | tower-notes.js | computed; the head from the tower sketch |

### Space reserve with the 800 mm box

Rails: R1 22 mm free of 106 (21 %), R2 77.4 of 340 (23 %), R3 111 of 500 (22 %); 210 mm of 946 mm
rail free. Plate footprint not covered by a part, duct, clearance or the cold-air duct: about
149 000 of 412 500 mm2 (36 %). Depth: 210 mm needed of 360 mm usable. Tight: R4 is gone (its
terminals are on R3); there is no bottom duct; the drive keeps exactly its 50 mm clearance to D6;
the R3 zone is 160 mm high for 91 mm devices; the cold-air duct runs just above R3.

### Open items

| Id | Open item | Where |
|---|---|---|
| `site-open-150` | Closed on 2026-11-23: the tower faces away from the box, the sight-line limit on the box height is dropped (`site-faces-away`). | site.js box |
| `site-open-unit-wall` | The OC 8708 cut-out drawing decides the minimum side wall height and the openings; with it the 600 mm wall may be possible. | -EC1 |
| `site-open-reserve` | Confirm the 200 mm reserve and the rule (no openings, entries or electrics below). | site.js |
| `site-open-tower` | The open questions of the tower sketch (rotary air joint or labyrinth, envelope against the RFQ, tube material and wall, door-side sun shield) are in the notes panel and the Open items section (topic Camera tower). | tower-notes.js |
| `site-open-tubes` | Tube source (rolled and welded aluminium, spiral duct, or pre-insulated double-wall chimney elements), lining material, skirt overlap and gap against wind-driven rain and ice, a plug at the head floor for the PTC and window sensors, and whether -BG4 leaves the STO chain. | tower-notes.js; data.js |

## Check outputs

The schematic check is recorded in `tools/golden/lh-mvp/` as a baseline for later changes, not
as an accepted result: no circuit page is drawn yet, so every conductor end is unplaced and the
set holds 8 generated pages. 2026-11-22: 114 conductors (wires 0/61, cable cores 0/29, bundle
cables 0/24). 2026-11-23: 115 (wires 0/62): wires 18 and 19 now end on -QA1, wires 62-67 are new
(-QA1 to -TA1, coil, mirror contact), wires 24-26, 35 and 36 left with -TB2, and the device list
shows -QA1 instead of -TB2. 2026-11-23, -KF2 rev 0.2 in the wiring data: 128 (wires 0/66,
cable cores 0/32, bundle cables 0/30): wires 68-71 are new (second X01 contacts, the S2 feed),
wires 64 and 65 end on X18, cables WG10-WG12, WG18 and WG19 are gone, WD10 starts at X11, WG13
at -XF1, eleven bundle cables and the three cores of WG34 are new; the device list drops -BT1,
-BT2 and -BT4 and adds -EB2, -XF1, -BT6 to -BT11, -GQ2 and -GQ3; still 8 pages. 2026-11-23,
router and safety chain: 128 (wires 0/69, cable cores 0/31, bundle cables 0/28): wires 40-43 and
45-47 and the cores of WG5 are gone, wire 64 now ends on -SF1.11, wires 82-84 are new, WD10 and
WG23 are gone, WG21 and WG22 end on -TF1; the device list drops -XD6, -KF4 and -BG4; 9 pages.
The other checks need conductor routes and do not run for this project.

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

## Control board -KF2 rev 0.2 phase 1 (2026-11-23): spec, datasheet checks, schematic, 6-layer placement

User decisions of 2026-11-23 (via the coordinating agent) applied to `pcb/kf2-board.json`, the generator
and the schematic; the board is placed on 6 layers and NOT routed. Review set (schematic PDF, placement
PDF and renders, placement STEP) in `~/Documents/LH/Engineering/MVP/PCB/rev0.2-placement/`; the rev 0.1
outputs one folder up stay as they were.

### Decisions

| Id | Decision | Why | Where | Source |
|---|---|---|---|---|
| `kf2-r2-layers` | 6 layers: L1 signals, L2 GND, L3 signals, L4 power split (+24V, +12V camera rail, +12V_A UP rail, 3V3_SYS island), L5 GND, L6 signals; outer 2 oz, inner 1 oz, 1.6 mm. | Two solid GND references and a power plane; the 10 A input stays on L4. | fabrication, planes.py | user (layers), Claude (copper) |
| `kf2-r2-12v-onboard` | 12 V made on the board from +24V by two TPS54560B (5 A, about 440 kHz, B560C, 10 uH SRP1265A): U6 feeds only the UP (F13, X14), U7 the cameras (U24). 5 A SMD fuses at the buck inputs and SMBJ15CA on the outputs crowbar a failed-short high-side switch. -TB2, X02, U2, Q2, D2 and the diode OR (D4) are gone. | -TB2 removed; a camera fault cannot pull the UP supply down; 24 V must never reach the UP. | buck12 sheet | user (12 V on board), Claude (circuit) |
| `kf2-r2-x01` | X01 becomes MSTB 2,5/4-GF-5,08 with two contacts per pole; no board input fuse. | About 10.6 A peak; -TB1 limits the current, every branch and both bucks are fused. | X01, power_in sheet | Claude, to confirm |
| `kf2-r2-watchdog` | Hardware watchdog without MCU: SN74LVC1G123 one-shot on the GPIO15 heartbeat (about 3 s, 2-4.5 s over tolerance), starts tripped. Tripped: -QA1 coil off (AND gate), heater on (OR gate), fan PWM forced to 100 % (2N7002 clamps), expanders and every other output hold; a 74HC4060 then pulses the UP reset (J4) about 85 s after the trip and every about 170 s. | User fail-safe concept: wire break or a dead server = safe state, independent of the expanders. | watchdog sheet | user (behaviour), Claude (circuit) |
| `kf2-r2-outputs` | Switched (8, four BTT6030-2ERA): iEP, network (modem + Ethernet switch on one output, X11 and X15), sensor supply, window heater, -QA1 coil, spare 24 V, camera 1, camera 2. Fuse only: S1, S2, fans (one fuse each, F06-F08), DI supply, UP 12 V. | User list; one fuse per fan keeps the other fans running when one fails short. | branches, sw24, sw24safe, sw12 | user (list), Claude (per-fan fuses) |
| `kf2-r2-failsafe-inputs` | DI1 climate alarm (closed = normal), DI2 door NC, DI3 leak NC, DI4 -QA1 NC mirror contact, DI5 spare; F12_OK on U31 tells a blown DI supply fuse from open contacts. | Wire break = alarm state. | inputs, U31 | user |
| `kf2-r2-sensors` | T/RH: two SHT45-AD1F probes on I2C at 1-4 m (X46 tower, X47 outside in a radiation shield) and the board SHT40 at the bottom edge on a slotted tongue, each on its own TCA9546A channel (all at 0x44); probe supply 3V3_PRB switched with the sensor supply. NTC: six inputs on a second TLA2528 (0x11) replacing the ADS1115, X45 box (NTC1, NTC2), X48 tower (NTC3-NTC6, shared returns). RS-485 probe buses 1 and 2, J2, J3, X40, X41, X44 removed; bus 3 stays. | Cost: about 15-25 EUR per I2C probe against 40-100 EUR per Modbus probe; PCA9615 differential I2C if a cable gets longer than about 4 m. | sensors, monitoring, rs485 sheets | user (sensor plan), Claude (interface) |
| `kf2-r2-connectors` | X17 (heater + -QA1, MSTB 4-pole) at the bottom left with F09/F10 and U22; the right edge holds X42, X46, X47, X45, X48; J4 is always fitted and moved up 1 mm. | Right edge for sensors, bottom edge for power outputs. | connectors, pcb_place*.py | Claude, to check |
| `kf2-r2-datasheet-fixes` | Answers `kf2-k-verify-symbols` and `kf2-k-verify-values`: TLA2528 pinout replaced (the rev 0.1 placeholder was wrong; ADDR open = 0x10, 11k to GND = 0x11); EMC2305 ADDR_SEL and CLK now 22k pull-ups (0x4C, 100 % default; rev 0.1 had 4.7k to GND); LM5164 C_A 3.3 nF (2.2 nF was below the minimum); PROFET R_IN/R_DEN/R_DSEL 10k per the datasheet BOM; AQY212GS on the Panasonic pad (1.2 x 0.8 mm, 6.0 mm across); BTT6030-2ERA, TCA6416A and TCA4307 pinouts confirmed; BTT6200-4ESA and its TSDSO-24 pattern dropped. | Datasheet reading. | lib/kf2.kicad_sym, lib/kf2.pretty | Claude, to check |
| `kf2-r2-via-in-pad` | The TPS54560B DDA land pattern keeps its 0.2 mm thermal vias in the exposed pad: order JLC epoxy filled and capped (or tent them); a DRC rule allows 0.2 mm holes only in U6/U7. | 5 A bucks need the thermal path. | kf2.kicad_dru, fabrication | Claude, to check |
| `kf2-r2-spec-sync` | `nets` and `circuit_blocks` in kf2-board.json are written from the design by `generate.py spec`. | The spec lists what the schematic contains. | kicad/kf2gen/spec_sync.py | Claude |

### Open items

| Id | Open item | Where |
|---|---|---|
| `kf2-r2-open-boot-time` | The first watchdog reset comes about 85 s after the trip, then every about 170 s. Is that long enough for the UP and the server to start the heartbeat? Answered in phase 2: the periodic reset arms only on the first heartbeat edge after power-up (`kf2-r2p2-arming`). | watchdog |
| `kf2-r2-open-maintenance` | Should a jumper or DIP disable the periodic UP reset during maintenance? Answered in phase 2: SW4-1 blocks the periodic UP reset, SW4-2 sets the MAINT flag (`kf2-r2p2-arming`). | watchdog |
| `kf2-r2-open-tb1` | -TB1 240 W / 10 A against an about 230 W peak (255 W with the spare at 1 A): a 320 W class supply is recommended. Answered in phase 2: the cabinet uses a Mean Well XDR-480-24 (cabinet agent); see `kf2-r2p2-open-fault-current`. | power_budget |
| `kf2-r2-open-input-fuse` | No board input fuse; add an upstream MCB if the cabinet standard asks for one. Answered in phase 2: no board fuse, the cabinet sizes the X01 wiring for the supply maximum (`kf2-r2p2-input`). | X01 |
| `kf2-r2-open-loads` | Confirm the heater (24 V 10-20 W PTC with bimetal), the -QA1 coil (TeSys D 24 V DC, 2.4-5 W) and fans that stop at 0 % PWM. Partly answered in phase 2: heater = self-regulating 24 V PTC 15-20 W with field bimetal, -QA1 = Finder 22.74 24 V AC/DC coil (`kf2-r2p2-loads`); the fans that stop at 0 % PWM are still to confirm. | B09, B10, X20-X22 |
| `kf2-r2-open-router` | The grid router still targets the 4-layer rev 0.1 layout; phase 2 has to teach it L3/L6 and the L4 split before routing. Answered in phase 2: the router works on L1, L3 and L6 with the L4 split (`kf2-r2p2-routing`). | kicad/kf2gen/pcb_route.py |
| `kf2-r2-open-datajs` | data.js and the M12 wall list still show X02, J2, J3, X40, X41, X44 and lack X17, X46, X47, X48 (W-X46, W-X47, W-X48, W-X17). | datajs_mapping |


## Control board -KF2 rev 0.2 phase 2 (2026-11-23): smaller board, routed on 6 layers

The user approved phase 2: shrink the board, then route it on six layers. Deliverables in
`~/Documents/LH/Engineering/MVP/PCB/rev0.2/`; the phase 1 review set stays in `rev0.2-placement/`,
the rev 0.1 outputs one folder up.

### Decisions

| Id | Decision | Why | Where | Source |
|---|---|---|---|---|
| `kf2-r2p2-outline` | Board 240 x 152 x 1.6 mm (was 270 x 180, -25 % area), 7 M4 holes: 4 corners, one under the UP (50, 108), (151, 49) and (100, 60). | The edge length of 25 locking headers sets the size: the UP moves 11.4 mm inboard so the left edge takes headers under its cables, and low logic sits under the UP. | board, mounting_holes | coordinating agent (user approved the shrink), size by Claude |
| `kf2-r2p2-under-up` | Only parts up to 3 mm high and no heat source under the UP (placer.LOW_LIBS): expanders, rail and NTC ADCs, watchdog logic, U5, U55, DI isolators, passives. LEDs, DIPs, fuses, bucks and connectors stay outside. | The heatsink ends 6.75 mm above the board; the area was empty before. | pcb_place*.py, KO-UP | Claude, to check |
| `kf2-r2p2-edges` | Left: X01, X42, X45, X48 (sensors under the UP cables). Bottom: X14, X03, X12, X16, X11, X18, X36 with their fuses behind. Right: X17, X13, X10 (tower power, fuses behind), X46, X47 (probes). Top: X30-X34 (DI), X20, X22, X21 (fans, fuses behind). | Fuse-backed headers never meet in a corner; tower power and probes share the right edge. | connectors | Claude, to check |
| `kf2-r2p2-connectors` | X11 4-pole carries modem and Ethernet switch (X15 gone); X18 new for the -QA1 coil; X17 the heater only; X10, X13, X17 MC 1,5 2-pole (tower cables straight to the board); J4 a JST XH 3-pole vertical header next to the UP. | Tower lines without wall sockets (user); fewer header positions. | connectors | user (tower cables), Claude (headers) |
| `kf2-r2p2-arming` | The periodic UP reset arms on the first heartbeat edge after board power-up (74LVC1G74 latch, cleared only by the power-on RC) and SW4-1 blocks it for maintenance (read on U31 P17); the coil, heater and fan fail-safe actions follow WD_OK alone. | User decision: a slow first boot is never interrupted. | watchdog sheet | user |
| `kf2-r2p2-loads` | F09 T4A for the self-regulating PTC heater (cold inrush up to about 8 A, STEGO CSK 060 class); -QA1 = Finder 22.74 24 V AC/DC coil, about 2.6 W, on F10 T1A and BTT6030 ch1. | A T2A would open at cold start; the coil is far inside the channel and fuse ratings. | B09, B10 | user (loads), Claude (fuse) |
| `kf2-r2p2-routing` | Router on three signal layers (L1, L3, L6; L3 vertical, L1/L6 horizontal), via cost 24 cells, the I2C bus on L3 by preference; buck power nodes and the input stage as L1 pours; fine-pitch pins get a fanout via only when their net leaves a 12 mm neighbourhood; no ground pours or stitching on L1/L6 (L2 and L5 are solid GND). | Fewer vias than the rev 0.1 approach (every logic pin on a via); short loops for the bucks. | kicad/kf2gen | Claude, to check |
| `kf2-r2p2-buck-feedback` | Each buck's feedback divider stands in two columns under pin 5 with both FB pads level, the compensation parts sit below the catch diode, and a 0.3 mm sense trace runs from the top resistor to the output pour between the first two output capacitors; FB, COMP and the sense are scripted on L1 without a via. | The router had closed the FB node in a ring around the +12V_A tap; a fixed layout keeps the high-impedance nodes short and away from the switch node. | pcb_place_power._buck, pcb_route.feedback | Claude, to check |
| `kf2-r2p2-plane-escapes` | Plane pins of fine-pitch parts get a 0.2 mm stub (straight or along the pad axis, then turning) after the signal fanout has taken its escapes; U65 pin 2 (D, tied high) joins pin 7 under the body; U42 GND and VDD have hand-placed escapes beside the ADDR strap. | These pads were trapped between neighbour escapes on the 0.2 mm grid. | pcb_route.plane_fanout, TIE_OFFS, ESCAPES | Claude |
| `kf2-r2p2-tower-direct` | Tower cables (camera 1 and 2, tower probe, tower NTCs, heater, tower fan) land directly on the board's MC 1,5 class pluggable headers; only the outside probe X47 keeps an M12 socket at the box wall (W-X47). X21 stays the booster fan output; the fan sits in the box at the hose stub. | User decision: fewer wall sockets; the climate unit blows freely into the box. | kf2-board.json wall_feedthroughs, datajs_mapping | user |
| `kf2-r2p2-input` | No fuse on the board input; -TB1 is current limited and the cabinet sizes the X01 wiring for its maximum current. | User decision. | X01, power_in | user |
| `kf2-r2p2-3v3-islands` | The two 3V3_SYS islands on L4 (under the UP and under the fan control) are separate copper; a track on the signal layers joins them, and the router counts vias on each island separately. | The router had treated both islands as one plane and left them unjoined. | planes.region, gridroute.components | Claude |
| `kf2-r2p2-silk` | Header outlines are cut 0.5 mm inside the board edge; the UP gets corner marks on the silk (full outline on F.Fab); test points carry their number above and a short net name below; labels and designators move to the nearest spot clear of pads and other silk, designators without room go to F.Fab. | 342 silk warnings in the first routed board; the full UP outline crossed the parts under the UP. | silk.py, silk_tidy.py | Claude |
| `kf2-r2p2-route-result` | Routed: 0 unconnected, DRC 0 errors, ERC 0. 764 vias: 402 plane drops (a via beside each SMD pad of GND, +24V, +12V and 3V3_SYS, EP via grids, the Q1 drain array) and 362 signal vias (60 fanout vias of fine-pitch ICs, 302 by the router); 153 of 261 routed signal nets have no via. Tracks 11.5 m: L1 4.81 m, L3 3.37 m, L6 3.32 m; I2C 85 % on L3. Longest nets: +24V_DI 316 mm (five DI headers), KF5_RSTREQ_L 295, I2C_SCL 282, I2C_SDA 277, KF5_PB_DRV 255, WD_TRIP 252, DSEL0 248 (15 vias, the most). | For the layer review. | kf2.kicad_pcb | Claude |

### Open items

| Id | Open item | Where |
|---|---|---|
| `kf2-r2p2-open-review` | The user's layer review of the routed board (L1, L3, L6, L4 split). | kf2.kicad_pcb, rev0.2/layers |
| `kf2-r2p2-open-fault-current` | With -TB1 = Mean Well XDR-480-24 (20 A) and no board fuse, X01, the +24V_IN pour and the 3 x 3 via array from the Q1 drain to the L4 +24V plane see the supply's limit current (about 20-25 A) during a branch short until that branch fuse opens. Check against the XDR-480 overload curve. | X01, power_in |
| `kf2-r2p2-open-silk` | About ten long connector labels (side headers X10, X13, X17, X42, X46, X48, the bottom X36, J4, F02) still touch their header outline; shorter pin texts would clear them. | silk.py |
| `kf2-r2p2-open-reproduce` | The committed board comes from a stage-wise run of the same generator code; a fresh `generate.py pcb route` takes a different rip-up path and can need extra repair passes. | kicad/kf2gen |

## -KF2 rev 0.2 in the wiring data (2026-11-23)

`data.js`, `sheets.js`, `cabinet.js` and `project.js` follow `pcb/kf2-board.json` rev 0.2: its
connectors, `wall_feedthroughs`, `datajs_mapping` with the phase notes, sensors, branches and
open questions. This answers `kf2-r2-open-datajs`. No conductor has a length (no routes).
`schematic-pages.js` names nothing of the board and is unchanged. DRAFT.

### Decisions

| Id | Decision | Why | Where | Source |
|---|---|---|---|---|
| `kf2-wd-pins` | The -KF2 pins are its rev 0.2 headers, one pin per header (kind conn), except X01 and X03, which get one pin per contact: VP24 / VP24B = X01.1 / X01.2, VM24 / VM24B = X01.3 / X01.4, S+ / S- = X03.1 / X03.2 (S1), S2+ / S2- = X03.3 / X03.4 (S2). Gone: QA (now X18), COM1, COM2 (J2, J3), X15 (in X11), X40 (bus 1). New: X13, X16, X17, X18, X22, X34, X36, X45, X47, X48, J4. -KF1 loses COM1 and COM2 and gets RST (CN17). | `datajs_mapping`; one pin per contact gives each wire its own ferrule instead of a false twin ferrule. | data.js -KF2, -KF1 | Claude, from kf2-board.json (to check) |
| `kf2-wd-x01` | X01 takes two wires per pole: 33 and 68 (L+), 34 and 69 (M), 1.5 mm2 like 33 and 34 before. | X01 has two contacts per pole for the 9.6 A peak. | wires 33, 34, 68, 69 | Claude, from kf2-board.json |
| `kf2-wd-xd3-s2` | -XD3 gets a second L+ group S2 (P7, M7) fed from X03.3 / X03.4 by wires 70 and 71 (0.75 mm2, branch B02) for the limit switches (P5) and the drive DO (P6); S1 from X03.1 / X03.2 keeps the STO channels and the brake. | `kf2-split-safety-feed`, `kf2-open-xd3-feed`: the 0.14-0.25 mm2 cores behind F02 T0.5A. | data.js -XD3, wires 70, 71 | Claude, from kf2-board.json (to confirm) |
| `kf2-wd-qa1` | The -QA1 coil wires 64 and 65 keep their ids and end on X18 (switched, F10 T1A, dropped when the watchdog trips); they are no longer "planned only". The mirror contact stays on X33 (DI4). | X18 is on the finished board. | wires 64, 65; data.js -QA1 | Claude |
| `kf2-wd-sensors` | The box T/RH is the SHT40 on -KF2 (no device of its own). -BT1, -BT2 and -BT4 (RS-485 probes) are retired. -BT3 stays as the tower T/RH probe T1 (SHT45 on I2C, X46), -BT5 as the outside probe A1 (SHT45 on I2C, X47). The NTC points are -BT6 to -BT11 = NTC1 to NTC6. | `cab-temperature-points` (user) replaces the RS-485 probes; probes that still exist keep their ids. | data.js; project.js retiredDeviceIds | user (sensor zones), ids by Claude |
| `kf2-wd-cables` | Retired: WG10, WG11, WG12 (RS-485 probe bus) and WG18, WG19 (PC COM wafers), listed in project.js retiredCableIds. WG13 is now the outside probe cable from the M12 socket to -BT5; WD10 (switch supply) starts at X11 pins 3/4 beside WD9 (pins 1/2). New: WD11 window heater (X17), WG24 socket leads (X47), WG25 and WG26 box fans (X20, X22), WG27 PC reset (J4 to CN17), WG28 to WG33 NTC leads (X45, X48), WG34 bus 3 from -PG1 to the -EC1 Modbus. Every cable at a -KF2 header names its plug (MSTB 2,5, MC 1,5 STF or JST XHP-3) and the pin functions of the board. | kf2-board.json connectors and branches; `site-tower-cables-direct` (user). | data.js cables | Claude, from kf2-board.json |
| `kf2-wd-xf1` | The M12 wall socket W-X47 is device -XF1 (signal socket, as the lh-poc wall sockets) in data.js and cabinet.js. | cabinet.js refs follow the data.js ids. | data.js -XF1; cabinet.js walls | Claude |
| `kf2-wd-devices` | New devices: -EB2 window heater (X17, rotating head), -GQ2 and -GQ3 box fans (X20, X22; names of `cab-box-fans`), -XF1. cabinet.js C1 and C2 become -BT7 (NTC2, cold outlet) and -BT6 (NTC1, hot zone). | The board feeds them; cabinet.js placed GQ2, GQ3, C1 and C2 before data.js had them. | data.js; cabinet.js | Claude |
| `kf2-wd-door-nc` | The -BG3 signal contact is NC (closed = door closed), as DI2 expects. | `kf2-r2-failsafe-inputs` (user): a wire break reads as the alarm state. | data.js -BG3, WG15 | user (fail-safe inputs) |
| `kf2-wd-ntc-leads` | The tower NTCs on X48 are drawn as one 2-core lead per NTC, with two leads in each shared return pole (pin 3 for NTC3 / NTC4, pin 6 for NTC5 / NTC6). | The board leaves the tower NTC cabling open; this drawing adds no junction. | WG30 to WG33 | Claude, open (`kf2-wd-open-ntc`) |
| `kf2-wd-unwired` | X13 (camera 2), X16 (spare 24 V), X34 (DI5) and X36 (-KF5 cross-link, optional) are pins without a cable. | The camera count and the cross-link are open; spares. | data.js -KF2 | Claude |
| `kf2-wd-sheets` | New sheet 7 "Fans & box NTC" (-GQ1, -GQ2, -GQ3, -BT6, -BT7); sheet 6 takes the tower probe, the tower NTCs and the window heater; sheet 5 the outside probe and the -EC1 bus. -KF2 is drawn 300 wide so the pin labels of both sides fit. | Readable sheets. | sheets.js; data.js x, y, w, h | Claude |

### Open items

| Id | Open item | Where |
|---|---|---|
| `kf2-wd-open-x01` | X01 conductor size (two 1.5 mm2 wires per pole drawn) against the XDR-480 limit current with no board fuse (`kf2-r2p2-input`, `kf2-r2p2-open-fault-current`). | wires 33, 34, 68, 69 |
| `kf2-wd-open-trh` | Closed on 2026-11-23: -BT3 (T1) sits in the motor space air, by the user's rule of one RH point per unit (box and motor space, 2026-11-22); the 3D tower draws it there. | -BT3 |
| `kf2-wd-open-i2c` | Each I2C probe run should stay under about 4 m: check the tower probe (conduit and cable loop) and the outside probe (socket leads and cable) once routed; else PCA9615 (not on rev 0.2) or Modbus probes. | WG4, WG13, WG24 |
| `kf2-wd-open-ntc` | X48 cabling: one lead per NTC (drawn) or one multi-core cable split in the tower; the plug at the head floor for NTC4, NTC5 and the heater; is NTC6 fitted? | WG30 to WG33, WD11 |
| `kf2-wd-open-modem` | -TF1 must take 24 V from X11. | WD9, -TF1 |
| `kf2-wd-open-bus3` | -EC1 Modbus terminal, address, baud rate, parity and termination; X42 pin 5 (shield) is unused with the single wires 59-61; is the -EC1 alarm contact closed in normal operation, and still wanted? | WG34, wires 59-61, WG14 |
| `kf2-wd-open-j4` | UP CN17 plug type and reset input level (not stated in the UP manual). | WG27 |
| `kf2-wd-open-qa1` | Confirm the -QA1 order code with the NC mirror contact and the coil power (2.6 W from the 22.74.0.024.1710 distributor data). | -QA1 |
| `kf2-wd-open-fans-heater` | Fans that stop at 0 % PWM; the PTC of -EB2 and its cold inrush (up to about 8 A) against F09 T4A. | -GQ1 to -GQ3, -EB2 |
| `kf2-wd-open-board-json` | Closed on 2026-11-23 (c90c5dd, e654b61). Older texts in kf2-board.json still name removed wall sockets: sensors T1 and NTC3-NTC6 "via W-X46 / W-X48", branch B08 "tower fan -GQ1 via M12 W-X21", B14 and B15 "via M12 W-X10 / W-X13", open question 5 (one M12 8-pin feedthrough for the tower NTCs); open question 6 is answered here. Not changed: pcb/ belongs to the board work. | kf2-board.json |

## 12 V supply -TB2 (2026-11-23)

The user decided: "take the 12 V supply off the PCB and put it separately, as in the PoC". Wiring data commit 31216da.

| Id | Decision | Why | Where | Source |
|---|---|---|---|---|
| `tb2-separate-12v` | The 12 V comes from a separate DIN supply -TB2, Mean Well XDR-120E-12 (120 W / 10 A, 30 x 125.2 x 116 mm, the lh-poc 12 V supply), fed from -FC3 (wires 72 L, 73 N from -XD9 N4, 74 PE from -XE1 p5). Its output goes to -KF2 X02 (wire 75 L+ to X02.1, 76 M to X02.2, 1.5 mm2). On the board the UP stays on F13 and the cameras on F14/F15 and their switches; the two bucks U6/U7 leave the board with rev 0.3. | User. 12 V loads peak about 67 W (UP up to 37 W, cameras up to 30 W; kf2-board.json power_budget), 56 % of 120 W. | data.js -TB2, -FC3, -KF2 X02, wires 72-76; parts.js | user; type and wiring by Claude |
| `tb2-single-earth` | -TB2's -V joins the 24 V M on -KF2 (one 0 V on the board) and is earthed only through wire 39 at -XD3, the single earth point of the PELV system, as in lh-poc. | lh-poc rule. | wires 39, 76 | Claude, from lh-poc |
| `tb2-on-r3` | -TB2 sits on R3 between -XD9 and -QA1, next to its MCB and its N and PE terminals. R2 keeps 69.4 mm (20 %), R3 drops to 76 mm (15 %, under the 20 % target); beside -TB1 on R2, R2 would drop to 34.4 mm (10 %). | The larger remaining reserve; short mains wiring; drive clearances untouched. | cabinet.js R3 | Claude, proposal |

| Id | Open item | Where |
|---|---|---|
| `tb2-open-x02` | X02 pinout (1 +12 V, 2 GND) taken from the rev 0.1 board until rev 0.3 lists X02 (2-pole MSTB, +12V_IN, GND). | -KF2 X02 |
| `tb2-open-temp` | Confirm the XDR-120E-12 operating and start-up temperature against the -20 C design target. | -TB2 |
| `tb2-open-fuses` | Confirm that -TB2's overload current (constant current 10.5-13 A, 2.1-2.6 x the T5A of F13) opens the board fuses in time. | -TB2, F13-F15 |
| `tb1-open-class` | -TB1 XDR-480-24 was sized for the about 255 W peak with the 12 V made on the board; the 24 V peak is now about 180 W. Whether -TB1 stays in the 480 W class is open. | -TB1 |
| `tb2-open-r3` | R3 is under the 20 % reserve target (15 %). | cabinet.js R3 |

## EMC measures (2026-11-23)

The user: "take every theoretical step" for EMC. Cabinet and wiring side committed as 956fba1; the board side is part of -KF2 rev 0.3. All prices are search snapshots, to confirm on the live pages before ordering.

| Id | Decision | Why | Where | Source |
|---|---|---|---|---|
| `emc-go` | Take every EMC measure in the MVP design. | User. | project | user |
| `emc-rf1` | -RF1 Schaffner FN2090-16-06 (16 A, two-stage, 0.93 mA leakage; DigiKey about 56 EUR, 513 in stock) for the whole box, after -QB1 and -FA1, before -PG1 and -FB1 (wires 79-81, 6, 9), on bare metal of the gland plate next to -WD1; line and load wires leave on opposite sides. Cheaper equivalent: DIT TB1-16A0D0 (about 27 EUR). | The A6 manual lists an EMC filter on the drive input; box worst case about 10-12 A; before the RCCB its leakage does not load -FB1. | data.js -RF1; cabinet.js walls | Claude |
| `emc-motor-encoder` | Motor cable -WD2 and encoder cable -WG1 are the shielded kit cables (AS7-C-PWB075, AS7-C-ENC076-BAT), clamped 360 deg on Phoenix SKS 8-D clamps on the bare plate under -TA1 and on the bonded tower frame at the motor; ferrite ring Wuerth 74270097 on U/V/W at the drive. Cheaper clamp: icotek SKL 3-6. | A6 manual 3.4.3 and 15.3. | WD2, WG1; cabinet.js TA1 | Claude |
| `emc-braid` | The tower signal cables run in one tinned copper braid sleeve (25 mm, about 5 EUR/m) inside the conduit, bonded 360 deg at the box wall (Phoenix SK 35-D) and at the tower stub; the motor cable runs outside the sleeve. | Far cheaper than a metal conduit with EMC fittings; separates the motor cable from the signals inside one conduit. | cabinet.js braid bond | Claude |
| `emc-bond-tower` | 6 mm2 H07V-K green-yellow bonding conductor (wire 78) from the earth stud -XE2 at the conduit entry to the tower frame -XE3, through the conduit; -XE2 also takes PE from -XE1 (wire 77). | Short bonding loop at the cable entry. | wires 77, 78 | Claude, from the user's measure list |
| `emc-braids` | Earth braids: door to body and gland plate to body (Schneider NSYEB156D6), mounting plate to body (NSYEB2025D8); -TA1 on the bare galvanised plate. | Spacial accessories; RF bonding needs short wide braids, not a PE wire. | cabinet.js walls, TA1 | Claude |
| `emc-shields` | Shields earthed at the box end only, open at the sensor: tower probe -WG4 LiYCY 4 x 0.25, tower NTC leads -WG30..33 LiYCY 2 x 0.25 on SKS 8-D clamps beside -KF2; outside probe -WG13 360 deg through the EMC nut of -XF1; bus 3 (-WG35, -WG34) Lapp UNITRONIC BUS LD 2 x 2 x 0.22, shield on -KF2 X42.5 only. Wires 59-61 retired. | User measure list. | data.js cables | Claude |
| `emc-ducts` | 230 V and the motor cable in D6; 24 V, 12 V and signals in D1, V1, V2 and D4. | Segregation. | cabinet.js ducts.carries | Claude |
| `emc-rcd-f` | -FB1 stays a 30 mA type F RCD. The drive is fed single phase (L and N through -QA1): its rectifier gives pulsating DC on a fault, which type F detects (as A), together with mixed frequencies up to 1 kHz and smooth DC up to 10 mA without losing its function. Type B is for smooth DC fault currents, which a three-phase rectifier produces; the A6 manual's "type B, at least 100 mA" is the generic line of the drive family and a margin against nuisance trips. The PoC ran the same drive behind 30 mA type F without tripping; the MVP's EMC filter -RF1 sits before -FB1, so its leakage does not add. To confirm in the risk assessment (Safecon). | User: tested with 30 mA type F, it does not trip. | -FB1 | user; reasoning by Claude |
| `emc-tower` | Tower: every static tube joint (base, shell, head tube to floor rim) gets a bonding link across the EPDM band (short tinned braid, or a serrated contact screw on bare metal at one of the six M6 screws); a flexible tinned braid from the stationary frame to the rotating head inside the cable loop (+-90 deg); the braid sleeve bonded 360 deg at the tower conduit stub; -XE3 on bare metal of the base tube or plinth; the motor and encoder shields clamped at the bonded motor bracket. | The tube stack and the head as one bonded shield. | tower files (to draw after the stage 2 simulation) | Claude |

| Id | Open item | Where |
|---|---|---|
| `emc-open-d6` | The conduit enters at the R3 level, so the braided signal bundle shares about 140 mm of D6 with 230 V and the motor cable: a divider in D6, or the conduit above D6. | cabinet.js D6, site.js conduit |
| `emc-open-30cm` | The A6 manual asks 30 cm between the motor cable and the signal or encoder cables, which one conduit cannot give: a second conduit for the motor cable? | WD2, conduit |
| `emc-open-rcd` | Closed on 2026-11-23 by `emc-rcd-f`. | -FB1 |
| `emc-open-xf1-nut` | The M16 EMC nut order number for -XF1 is not found. | -XF1 |
| `emc-open-antennas` | The 5G antenna cables and bulkheads stay away from the motor cable and the drive; antennas not placed. | -TF1 |
| `emc-open-ec1-entry` | If the -EC1 Modbus connector is outside the box, WG34 enters through an EMC gland (SKINTOP MS-SC-M20). | WG34 |
| `emc-open-s3d-door-lead` | Does the NSYS3D8640P ship with a door earth lead? | enclosure |
| `emc-open-bundle` | Tower bundle diameter about 25 mm against the 25 mm sleeve: measure, else the next size. | braid |

## -KF2 rev 0.2 silk and the UP model (2026-11-23)

| Id | Decision | Why | Where | Source |
|---|---|---|---|---|
| `kf2-r2-silk-labels` | Header labels "Xnn FUNCTION -DEVICE" from `silk_label` (names as in data.js), reading from the edge the header faces, pin texts where they fit; the foundry manual's header logo (iobuilder-header.png, traced to silk polygons, 50 x 7.4 mm) with name, designation, revision, date, 24 V PELV and an S/N field on the top. Rev 0.3: labels of connectors and fuses at least 1.5 mm and bold (user). | User requests. | silk.py, silk_tidy.py, bitmap_silk.py | user (labels, logo), Claude (placement) |
| `kf2-up-model` | The UP Squared 7100 model comes from AAEON's STEP (UP-Squared-7100-2D3D-Drawing.zip from the user), meshed through KiCad (occt-import-js gave no triangles), without its 32 mm case spacers: cad/KF1_up-squared-7100/. Measured: CN8 centre at the spec's (97.9, 107.5), 8.8 mm high; I/O band 28 mm high and 28 mm deep; heatsink 18.2 mm. Rev 0.3: the UP upside down (heatsink out), CN8 into a standard 8.5 mm socket (11 mm gap), all five holes on standoffs, the I/O band through a cut-out in the -KF2 left edge, -KF2 about 20 mm off the plate, board 270 x 152. | User: heatsink outwards, plugged directly; the raised sockets in stock give at most 16 mm, too little for the 28 mm I/O band, and an overhang leaves two UP holes unsupported. | registry boards[].attachments; rev 0.3 | user (mounting), Claude and the KiCad agent (geometry) |

## Router and safety chain (2026-11-23)

User decisions of 2026-11-23, applied to `data.js`, `cabinet.js`, `sheets.js` and `project.js`.
DRAFT: the rows below are drafts until the user accepts them.

### Decisions

| Id | Decision | Why | Where | Source |
|---|---|---|---|---|
| `net-rutc50` | -TF1 is a Teltonika RUTC50 5G router (5 x Gigabit RJ45, 2 x SIM, 9-50 V DC on a 4-pin power socket: 1 power, 2 ground, 3 digital input, 4 digital output; passive PoE input on LAN1 only, not used; 130.4 x 42.6 x 103.4 mm, 452 g; 4.61 W idle to 15.68 W max at 24 V; RED with EN 18031-1/-2, EU type examination NB2906.2024.000530). LH supplies it, IO Builder mounts and powers it. | Draft. User decision. | data.js -TF1 | user 2026-11-23; facts from the Teltonika wiki |
| `net-no-switch` | The separate Ethernet switch -KF4 goes with its supply cable -WD10 and the modem patch cable -WG23. -WG21 (-KF1 LAN2) goes to router port 2, -WG22 (-KF5 LAN1) to port 3; port 1 (PoE input) stays unused, ports 4 and 5 are free, one for service. -WD9 feeds the router from -KF2 X11.1/2 to its socket pins 1 and 2; X11.3/4 is a spare switched 24 V output. | Draft. The router has five ports. | data.js; cabinet.js R2; sheets.js 5 | user 2026-11-23 |
| `net-kf5-no-5g` | The 5G SKU of -KF5 is no longer needed. | Draft. The router carries the 5G link. | data.js -KF5 | user 2026-11-23 |
| `net-rutc50-rail` | -TF1 is drawn on R2 on its DIN rail kit, bottom face to the rail, 103.4 mm along the rail and 130.4 mm high, the RJ45 ports towards duct V2; R2 keeps 67.6 mm (19.9 %). 130.4 mm along the rail would leave 40.6 mm (12 %). | Draft. The kit and the orientation are not known yet. | cabinet.js R2 | Claude, placeholder |
| `safety-minimum` | No safety function beyond what the regulation requires. The tower opens only with tools after lockout at the main switch -QB1; no door opening and no service mode with motion while the tower is open. | Draft. User rule. | project | user 2026-11-23 |
| `safety-no-bg4` | The tower closed sensor -BG4 goes, with its pass-through terminals -XD6, its cable -WG5 and wires 42, 43, 46 and 47. Supersedes `site-closed-sensor` and the data.js part of `site-no-door-switch`. | Draft. Follows `safety-minimum`. | data.js; cabinet.js R2; sheets.js 4, 6 | user 2026-11-23 |
| `safety-bg3-signal` | -BG3 is a plain door / intrusion contact on the box door, NC, signal only, to -KF2 X31 DI2 (closed = door closed); it leaves the STO chain (wires 41 and 45 go). | Draft. Not a safety function. | data.js -BG3, -WG15 | user 2026-11-23 |
| `safety-estop-qa1` | The emergency stop -SF1 stays (Machinery Regulation Annex III 1.2.4.3). Its contact 11-12 sits in series with the -QA1 coil: -KF2 X18.1 to SF1.11 (wire 64), SF1.12 to QA1.A1 (wire 82), QA1.A2 back to X18.2 (wire 65). This is the credited stop function: stop category 0, Category 1, PL c, with -QA1 as the well-tried component. | Draft. The STO of the drive has no safety rating in its manual, so it is not credited. | wires 64, 65, 82 | user 2026-11-23 |
| `safety-estop-sto` | Contact 21-22 of -SF1 opens the STO feed of both STO inputs: -XD3 P3 to SF1.21 (wire 44), SF1.22 to STO1 and STO2 (wires 83, 84, two wires in SF1.22); STO COM stays (wire 48). Extra measure, not credited. -XD3 P2 is a spare S1 clamp. | Draft. User. | wires 44, 48, 83, 84 | user 2026-11-23 (wire layout Claude) |
| `safety-wire-ids` | Wire 64 keeps its id (the coil feed from X18.1) and now ends on SF1.11; 44 keeps its id (STO feed into SF1.21) and 48 (STO COM). Retired: wires 40-43 and 45-47, cable WG5 (its cores 1-4 all served -BG4), devices -BG4 and -XD6; new: 82, 83, 84. | Draft. Ids are reused only where a wire keeps its role. | project.js retired lists | Claude |

### Open items

| Id | Open item | Where |
|---|---|---|
| `net-open-rutc50` | The DIN rail kit of the RUTC50 and how it sits on the rail; antenna connector count and type, antennas and their mounting on the box; IP rating and operating temperature (not stated on the Teltonika wiki) against the box interior. | -TF1 |
| `safety-open-ra` | The risk assessment of the MVP (unfenced operation) has to confirm Category 1 / PL c for the emergency stop through -QA1, and the lockout procedure for opening the tower. | -SF1, -QA1 |
| `safety-open-sto-wiring` | Two wires in SF1.22 (to STO1 and STO2), 0.75 mm2 as before: check the contact block terminal and the A6 STO connector (lh-poc used 0.5 mm2 into its spring terminals). | -SF1, -TA1 |
| `safety-open-tower` | Closed on 2026-11-23: tower-shell.js no longer draws `tower-closed-sensor`, tower-head.js no longer draws `head-sensor-band`, tower-params.js has no `closed` block, and the tower notes name no BG4. | tower-*.js |

