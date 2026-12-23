window.Wiring = window.Wiring || {};

// Drawing sheets of the MVP draft. There is no connection map (it needs the enclosure layout):
// sheet 1 is the plain overview with every connection, the devices at their data.js positions.
// The detail sheets show the wires and cables whose "sheet" matches, plus every device they touch.
Wiring.sheets = [
  {
    id: '1', kind: 'wiring', overview: true, short: 'Overview',
    title: 'Overview: every connection', width: 3400, height: 1700
  },
  {
    id: '2', kind: 'wiring', short: 'Mains & PE',
    title: 'Mains entry, protection, 230 V loads and PE', width: 2060, height: 1130,
    positions: {
      XD0: [40, 60], XD1: [40, 300], QB1: [40, 540], FA1: [40, 755], PG1: [370, 60], FB1: [370, 325],
      FC1: [370, 540], FC2: [370, 730], FC3: [700, 60], FC4: [700, 250], FC5: [700, 440], FC6: [700, 630],
      XD9: [1030, 60], XE1: [1030, 375], XD2: [1360, 60], TB1: [1360, 375], QA1: [1360, 615], TA1: [1690, 60],
      EC1: [1690, 400], EB1: [1690, 640], EB3: [1690, 870], TB2: [1360, 900], RF1: [700, 820], XE2: [1030, 790], FT1: [1030, 960],
      QA2: [370, 900]
    }
  },
  {
    id: '3', kind: 'wiring', short: '24 V & PCs',
    title: '24 V and 12 V supplies, control board, computers, the contactors of the drive and the climate unit with their restart relays on -KF2', width: 1600, height: 1130,
    positions: {
      XE1: [40, 60], TB1: [40, 475], QA1: [40, 715], KF2: [370, 60], XD3: [370, 625], KF1: [700, 60],
      KF5: [700, 325], TB2: [700, 540], FT2: [1030, 60], QA2: [1030, 240]
    }
  },
  {
    id: '4', kind: 'wiring', short: 'E-stop & limits',
    title: 'Emergency stop to the two STO channels of the drive, and the limit switch terminals', width: 1600, height: 1130,
    positions: {
      TA1: [40, 60], XD3: [40, 400], SF1: [40, 815], XD5: [370, 60]
    }
  },
  {
    id: '5', kind: 'wiring', short: 'Buses & signals',
    title: 'Energy meter and climate unit bus, box signals and network', width: 1600, height: 1130,
    positions: {
      PG1: [40, 60], TA1: [40, 325], EC1: [40, 665], KF2: [370, 60], BG3: [370, 625], KF1: [370, 840],
      KF5: [700, 60], TF1: [700, 275], BL1: [700, 755], PF2: [1030, 60], PF3: [1030, 230], PF4: [1030, 400]
    }
  },
  {
    id: '6', kind: 'wiring', short: 'Rotary housing',
    title: 'Interconnect to the rotary housing: drive, camera and the tower sensor boards on CAN (cable loop, no slip ring)', width: 1600, height: 1130,
    positions: {
      TA1: [40, 60], KF2: [40, 400], XD5: [370, 490], KF5: [370, 730], KF8: [370, 60],
      MA1: [700, 60], BG1: [700, 375], BG2: [700, 615], TB3: [1030, 325], BR1: [1030, 515],
      KF6: [1030, 60], KF7: [1030, 705], BT8: [1360, 60], BT9: [1360, 440], BT10: [1360, 630], BT11: [1360, 820],
      XE2: [700, 860], XE3: [1030, 920]
    }
  },
  {
    id: '7', kind: 'wiring', short: 'Fan, drying, NTC',
    title: 'Booster fan, dehumidifier, sensor board of the box with its temperature points', width: 1600, height: 1130,
    positions: {
      KF2: [40, 60], GQ1: [520, 600], KF8: [520, 60], BT6: [850, 60], BT7: [850, 260], EC2: [520, 800]
    }
  }
];
