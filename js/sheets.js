window.Wiring = window.Wiring || {};

// Sheet 1 is the connection map: every device in its place in the cabinet (cabinet.js) and
// every conductor routed along the ducts, computed by map-scene.js; map holds its settings.
// Detail sheets show the wires whose "sheet" matches, plus every device those wires touch, at
// the positions below.
Wiring.sheets = [
  {
    id: '1', kind: 'wiring', overview: true, short: 'Overview',
    title: 'Overview · connection map', width: 2400, height: 1550,
    map: { scale: 4 }
  },
  {
    id: '2', kind: 'wiring', short: 'Mains & PE',
    title: 'Mains, protection and PE bonding', width: 1600, height: 1130,
    positions: {
      XD0: [40, 100], XD1: [320, 90], FB1: [590, 70], XD9: [590, 260],
      FC1: [780, 70], FC2: [780, 260], FC3: [780, 450],
      TB1: [1010, 260], TB2: [1010, 480], TA1: [1300, 60],
      XE1: [230, 380], XE2: [300, 800], XE3: [590, 480],
      XE4: [800, 630], XE5: [800, 790]
    }
  },
  {
    id: '3', kind: 'wiring', short: '24 V / 12 V DC',
    title: '24 V and 12 V DC distribution', width: 1600, height: 1130,
    positions: {
      TB1: [60, 100], XD2: [330, 100], XE1: [60, 680], TB2: [640, 100], XD5: [960, 100],
      KF1: [900, 560], XD6: [1250, 300], BR1: [1250, 500], BT1: [640, 296], GQ1: [640, 467], XD8: [600, 640], XD11: [1250, 700]
    }
  },
  {
    id: '4', kind: 'wiring', short: 'Brake, light & STO',
    title: 'Brake, signal lamps, STO, door switch', width: 1600, height: 1250,
    positions: {
      XD2: [60, 100], TA1: [440, 40], SF1: [150, 930], XD7: [560, 760], BG3: [900, 790],
      RA1: [800, 300], XD4: [860, 490], XD3: [1050, 260], PF2: [1230, 470], PF3: [1420, 470], PF4: [1420, 660],
      MA1: [1340, 60], KF3: [1110, 850], XD10: [1350, 845]
    }
  },
  {
    id: '5', kind: 'wiring', short: 'Motor & EtherCAT',
    title: 'Motor, encoder and EtherCAT', width: 1600, height: 1130,
    positions: {
      KF1: [380, 700], TA1: [800, 40], MA1: [1250, 60]
    }
  },
  {
    id: '6', kind: 'wiring', short: 'Limit switches & PC',
    title: 'Limit switches, PC and sockets', width: 1600, height: 1130,
    positions: {
      XD8: [60, 300], BG1: [500, 700], BG2: [500, 900], KF1: [700, 260],
      XF1: [1060, 120], XF2: [1060, 290], XF3: [1060, 460], XF4: [1060, 630], XF5: [1060, 800], XF6: [1060, 970], BR1: [1360, 800],
      TA1: [1320, 40]
    }
  },
  {
    id: '7', kind: 'cabinet', short: 'Cabinet layout',
    title: 'Cabinet layout and dimensioning', width: 1600, height: 1130
  },
  {
    id: '8', kind: 'cabinet', variant: 'drill', short: 'Drilling plan',
    title: 'Drilling plan: plate and enclosure', width: 1600, height: 1130
  }
];
