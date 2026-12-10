window.Wiring = window.Wiring || {};
Wiring.siteParts = Wiring.siteParts || {};

// The parts the new tower (tower-mi.js) lacks, fitted into it (user 2026-12-10: put the air
// elements, the hoses and the new mirror mount together with the new tower). Converted in the
// new tower's frame and moved with it onto the ground (lift P.dz):
// - the supply duct of tower assembly 4 (cad/TOWER_LHP-ASSY4/split.json, fit-*): the inline duct
//   lifted 53.0 mm so its D100 stub sits in the new D120 supply opening, the Y branch and the ring
//   channel lowered 53.0 mm to follow it without the middle line (no room under the bearing
//   housing), the ring channel 2 mm under the housing so its window side feeds the housing's two
//   kidney openings; all three mapped radially from the assembly 4 annulus (r 105.6..185) to the
//   new one (r 105..174), so the ducts are about 12 mm shallower (placeholders until redrawn);
// - the mirror line of assembly 4 lowered 8 mm onto the new head floor;
// - the user's mirror mount ST136 mount 3 as the new tower file places it, shortened by 40 mm
//   (cad/TOWER_MI-24678 mi-mount3, cut in FreeCAD: ~/Documents/LH/Engineering/MVP/Calc/
//   tower-2026-12-10/trim.py) so its base plate stands on the head floor and the mirror centre
//   on the new window centre; the scanned mirror follows it (tower-poc.js);
// - the return stub at the new D110 return opening (placeholder, as the assembly 4 stub).
// bbox = the converted model's extent (cad/models.json) in the converted frame.
Wiring.siteParts.fit = (function () {
  'use strict';

  const S = Wiring.site;
  const P = Wiring.towerParams;
  const y = (v) => String(Math.round((v + P.dz) * 10) / 10);
  const Y = (a, b) => `Y ${y(a)}..${y(b)}`;
  const blue = '#5b9bd5';
  const fit = (id, dir, extra) => Object.assign({
    id, group: 'tower', moves: 'stationary', lift: P.dz, kicker: 'Fitted into the new tower', model: { file: `${dir}/${id}.glb` }
  }, extra);
  const A4 = 'TOWER_LHP-ASSY4';
  const rp = S.ports.conduit;

  return [
    fit('fit-inline', A4, {
      colour: blue, bbox: [[-84.8, 563.7, 105], [84.8, 723.7, 209.3]],
      label: 'Supply inline duct with the D100 stub (assembly 4, blue ASA), fitted into the new tower',
      dims: `${Y(563.7, 723.7)}; the D100 x 2 stub centred in the D120 supply opening at Y ${S.ports.hose.towerY}, its end r ${S.ports.hose.tower.end} (25 mm out of the main tube); flat duct up the box side of the 368 x 10 bore, 3.5 mm from the rotating tube; mapped radially from the 374 x 2 bore of assembly 4 (placeholder until redrawn)`
    }),
    fit('fit-y-branch', A4, {
      colour: blue, bbox: [[-114.9, 723.7, 111.7], [114.9, 798.7, 171.4]],
      label: 'Supply Y branch (assembly 4, blue ASA), fitted into the new tower',
      dims: `${Y(723.7, 798.7)}, straight on the inline duct (the middle line left out: no room under the bearing housing); splits the duct in two along the wall into the ring channel; mapped radially (placeholder until redrawn)`
    }),
    fit('fit-ring-channel', A4, {
      colour: blue, bbox: [[-174, 798.7, -173.4], [174, 836.7, 173.4]],
      label: 'Ring channel (assembly 4 top pipe line, blue ASA) under the bearing housing, fitted into the new tower',
      dims: `r 130..174, ${Y(798.7, 836.7)}, 2 mm under the bearing housing: takes the two branches round to the window side, where the housing's two kidney openings let the air up to the head floor's six; how it seals against the housing is open (placeholder until redrawn)`
    }),
    fit('fit-mirror-line', A4, {
      group: 'head', moves: 'rotating', colour: blue, bbox: [[-137.4, 881.7, -185], [137.4, 1036.4, -100.3]],
      label: 'Mirror line (assembly 4, blue ASA) on the new head floor',
      dims: `${Y(881.7, 1036.4)}, lowered 8 mm onto the head floor; picks the air up from the head floor's window-side kidney openings and blows it up the window; drawn for assembly 4's window: its top end stands 63 mm above the new pane's lower edge, about 33 mm into the bottom of the beam (18 mm before the window came 15 mm lower; to reshape)`
    }),
    fit('mount3-mirror-mount', 'TOWER_MI-24678', {
      group: 'head', moves: 'rotating', material: 'aluminium', colour: '#99a1ab', bbox: [[-130, 881.7, 0], [130, 1091.7, 129]],
      model: { file: 'TOWER_MI-24678/mi-mount3.glb' },
      kicker: 'Mirror mount (user, 2026-12-09)',
      label: 'Mirror mount ST136 mount 3 (user), shortened by 40 mm, on the new head floor',
      dims: `${Y(881.7, 1091.7)}: horseshoe base plate 260 x 129 x 10 round the head floor opening (inner r 103), curved side walls and a middle rib up to the D80 x 5 plate that carries the mirror's boss and its clamp block; walls and rib cut 40 mm shorter (the new tower file stood it 35 mm low, through the head floor) so the base sits on the floor and the mirror centre on the window centre, and a relief of r 86 in the rib over Y ${y(938)}..${y(986)} clears the lens front by 3 mm; 1.48 kg in aluminium (1.92 before); metal (print rule: nothing printed holds optics)`
    }),
    {
      id: 'fit-return-stub', group: 'tower', moves: 'stationary', material: 'powder-white', colour: '#e4edf6', kicker: 'Fitted into the new tower',
      label: 'Return stub D80 x 2 in the new D110 return opening (placeholder, as assembly 4)',
      dims: `D${2 * rp.tower.stubOut} x ${rp.tower.stubOut - rp.tower.stubIn} at Y ${rp.towerY}, r 168..${rp.tower.end} (${rp.tower.end - S.mi.tubeR} mm out of the main tube); the return conduit slides over it; how it is held and sealed in the opening is open`,
      prims: [{ pipe: { rIn: rp.tower.stubIn, rOut: rp.tower.stubOut, a: [0, rp.towerY, 168], b: [0, rp.towerY, rp.tower.end] } }]
    }
  ];
})();
