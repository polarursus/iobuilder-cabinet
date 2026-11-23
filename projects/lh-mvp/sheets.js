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
      EC1: [1690, 400], EB1: [1690, 640], TB2: [1360, 900], RF1: [700, 820], XE2: [1030, 790]
    }
  },
  {
    id: '3', kind: 'wiring', short: '24 V & PCs',
    title: '24 V and 12 V supplies, control board, computers and the drive contactor', width: 1600, height: 1130,
    positions: {
      XE1: [40, 60], TB1: [40, 475], QA1: [40, 715], KF2: [370, 60], XD3: [370, 600], KF1: [700, 60],
      KF5: [700, 325], TB2: [700, 540]
    }
  },
  {
    id: '4', kind: 'wiring', short: 'Safety & brake',
    title: 'Safety chain, STO, brake relay and limit switch terminals', width: 1600, height: 1130,
    positions: {
      TA1: [40, 60], XD3: [40, 400], SF1: [40, 815], BG3: [370, 60], XD6: [370, 300], KF3: [370, 515],
      XD4: [370, 755], RA1: [700, 60], XD5: [700, 275]
    }
  },
  {
    id: '5', kind: 'wiring', short: 'Buses & signals',
    title: 'Energy meter and climate unit bus, box signals, outside probe and network', width: 1600, height: 1130,
    positions: {
      PG1: [40, 60], TA1: [40, 325], EC1: [40, 665], KF2: [370, 60], BG3: [370, 600], KF1: [370, 840],
      KF5: [700, 60], KF4: [700, 275], TF1: [700, 540], BL1: [700, 755], XF1: [1030, 60], BT5: [1030, 250]
    }
  },
  {
    id: '6', kind: 'wiring', short: 'Rotary housing',
    title: 'Interconnect to the rotary housing: drive, camera, tower sensors and window heater (cable loop, no slip ring)', width: 1600, height: 1130,
    positions: {
      TA1: [40, 60], KF2: [40, 400], XD6: [370, 60], XD4: [370, 275], XD5: [370, 490], KF5: [370, 730],
      MA1: [700, 60], BG1: [700, 375], BG2: [700, 615], BG4: [1030, 60], TB3: [1030, 325], BR1: [1030, 515],
      EB2: [1030, 730], BT3: [1360, 60], BT8: [1360, 250], BT9: [1360, 440], BT10: [1360, 630], BT11: [1360, 820],
      XE2: [700, 860], XE3: [1030, 920]
    }
  },
  {
    id: '7', kind: 'wiring', short: 'Fans & box NTC',
    title: 'Booster and box fans, box temperature points', width: 1600, height: 1130,
    positions: {
      KF2: [40, 60], GQ2: [520, 200], GQ3: [520, 400], GQ1: [520, 600], BT6: [850, 60], BT7: [850, 260]
    }
  }
];
