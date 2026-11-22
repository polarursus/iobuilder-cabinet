window.Wiring = window.Wiring || {};

// Project settings of the LH PoC cabinet that the engine reads instead of knowing them itself.
Wiring.project = {
  id: 'lh-poc',
  title: 'Rotary platform wiring',
  pageTitle: 'Rotary Platform Wiring',
  eyebrow: 'IO Builder \u00b7 Digitize R \u00b7 PoC skeleton',

  // Browser storage of the page: drafts, discarded states and view preferences are kept under
  // keys that start with this prefix (keys of earlier page versions included, so drafts survive).
  storage: { prefix: 'iobuilder-dr-poc-wiring' },

  // Wire ids that were used by earlier versions of this cabinet and are never given again (old
  // saved states still name them).
  retiredWireIds: [3, 4, 96, 97],

  // Supply outputs and earth points with the potential they carry, for the clamp validator.
  potentials: { 'TB1.VP': 'L+ 24 V', 'TB2.VP': 'L+ 12 V', 'TB1.VM': 'M/PE', 'TB2.VM': 'M/PE' },

  // Wall items that are openings of the enclosure, by ref: the fan, the air outlet, the cable hole.
  wallRoles: { GQ1: 'fan', outlet: 'outlet', hole: 'hole' },

  // Element types of the devices: colour of the device header in the sheets and of the device
  // in the cabinet layout, and the grouping of the device list.
  deviceGroups: [
    { key: 'protection', title: 'Protection and switching', classes: 'FB, FC' },
    { key: 'supply', title: 'Power supplies', classes: 'TB' },
    { key: 'drive', title: 'Servo drive', classes: 'TA' },
    { key: 'controller', title: 'Industrial PC', classes: 'KF' },
    { key: 'relay', title: 'Relays and diodes', classes: 'KF, RA' },
    { key: 'operator', title: 'Operator controls and indication', classes: 'SF, PF' },
    { key: 'terminal', title: 'Terminals and earthing', classes: 'XD, XE' },
    { key: 'connector', title: 'Plugs and couplings', classes: 'XD' },
    { key: 'cooling', title: 'Enclosure cooling', classes: 'GQ' },
    { key: 'field', title: 'Field devices', classes: 'MA, BR' }
  ],

  // Circuit kinds of the single wires, in the order of the wire list.
  wireKinds: [
    { kind: 'ac', title: '230 V AC' },
    { kind: 'pe', title: 'Protective earth (PE)' },
    { kind: 'dc', title: 'DC supply (24 V, 12 V)' },
    { kind: 'ctl', title: '24 V DC control' }
  ],

  // Dimensioning sheet: title of the plate-height stack.
  dimensioning: { heightTitle: 'Plate height, rail column right of D4' },

  // Purchasing list groups, in this order; the last ones hold the project's own items.
  bomGroups: [
    'Devices', 'Terminal blocks and rail', 'Jumpers', 'Fuses', 'Wire', 'Cables',
    'Ferrules and markers', 'Enclosure and mechanics', 'Safety signs and labels', 'Machine housing', 'Custom'
  ],

  // Marker of a conductor end by cross-section (smallest mm2 first match from the top): the
  // printed PVC marker tubes of this cabinet; the 4 mm2 bonding wires carry it on a cable tie, and
  // the 0.75 mm2 tube sits loose on thinner cores, where a 2 mm heat-shrink tube fits.
  markerCarriers: [
    { min: 4, carrier: 'on a cable tie' },
    { min: 2.5, carrier: 'tube 2.5 mm\u00b2' },
    { min: 1.5, carrier: 'tube 1.5 mm\u00b2' },
    { min: 1, carrier: 'tube 1 mm\u00b2' },
    { min: 0.5, carrier: 'tube 0.75 mm\u00b2' },
    { min: 0, above: true, carrier: 'heat-shrink 2 mm or tube 0.75 mm\u00b2' }
  ],

  // Drilling plan: fixing keys of the plate holes (listed under the hole table) and the notes
  // under the plate and the wall cut-outs.
  drill: {
    fixings: {
      A: 'M4 \u00d7 10, lock nut behind (rails; ducts through their base)',
      F: 'M4 \u00d7 10, serrated washers under head and nut (PE bond), lock nut behind',
      B: 'M4 \u00d7 10 from behind into the standoff, before the plate goes in',
      C: 'M4 \u00d7 10, lock nut; mark through the part, then drill',
      D: 'M6 \u00d7 20 from behind, on the bench: -XE3 with lug, clamps held by a plain nut',
      E: 'tie through D4 base, T1, behind the plate and out at T2, before fitting it'
    },
    plateNotes: [
      'x to the right, y down, from the top left corner of the plate, seen from the front.',
      'Dashed outlines: ducts, rails and devices, for orientation only. Dashed hole: mark through the part.',
      'Drill from the front and deburr both sides; the galvanised plate needs no paint removed.',
      'Before drilling, measure the gap from the back of the plate to the back wall: at least 7 mm',
      '(M6 heads with washer 6.7 mm, M4 screw tails 7 mm); use low heads (ISO 7380) if it is less.',
      'Rails: drill the first hole of each to the table, mark the second through the rail slot.'
    ],
    wallNotes: [
      'Walls 4 mm ABS: hole saw \u00d889 for the fan and the outlet;',
      '\u00d822.5 with a PG16 step or a 22.5 mm punch, \u00d824 on a 2 mm step drill;',
      'slot and panel cut-out: drill the corners \u00d810 (R5) and saw between.',
      'Panel: hold it at its edges, drill the fixing holes through it, trace its outline;',
      'the cut-out lies inside the outline (panel table). Dashed: usable band of the walls.'
    ]
  },

  // Values the engine has defaults for, as this cabinet was designed with them.
  settings: {
    // Load limits of the dimensioning sheet: fuse branch current and supply output, share of the
    // rating. 80 %, as the PoC was dimensioned and delivered; the engine default is the 75 % rule.
    limits: { branchLoad: 0.8, supplyLoad: 0.8 },
    // Order reserve on single wire and cut-to-length cable, on ferrules, spare ring lugs per size.
    purchasing: { wireReserve: 1.2, cableReserve: 1.2, ferruleReserve: 1.2, lugSpare: 3 },
    // Decimal separator of the CSV exports.
    csv: { decimal: ',' },
    // Cut lengths (engine/cabinet-lengths.js) and conductor routing (engine/cabinet3d-route.js,
    // engine/cabinet3d-wires.js), mm.
    lengths: { ductShare: 0.1, endReserve: 50, strip: 10, step: 50, bridgeStep: 10 },
    route: { bridge: 30, bridgeOut: 8, cross: 60, crossDepth: 5, bendFactor: 4, bendMin: 8, bendCable: 25, stub: 20 },
    // Routing grid of the overview connection map (engine/map-graph.js), mm.
    map: { grid: 4, free: 12, bend: 10 }
  }
};
