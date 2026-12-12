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
  // The same height as a number, for the prims.
  const yn = (v) => v + P.dz;
  const blue = '#5b9bd5';
  const fit = (id, dir, extra) => Object.assign({
    id, group: 'tower', moves: 'stationary', lift: P.dz, kicker: 'Fitted into the new tower', model: { file: `${dir}/${id}.glb` }
  }, extra);
  const A4 = 'TOWER_LHP-ASSY4';
  const rp = S.ports.conduit;
  const hp = S.ports.hose;

  const list = [
    fit('fit-inline', A4, {
      colour: blue, bbox: [[-85.4, 563.7, 112], [85.4, 723.7, 209.3]],
      label: 'Supply inline duct with the D100 stub (assembly 4, blue ASA), fitted into the new tower',
      dims: `${Y(563.7, 723.7)}; the D100 x 2 stub centred in the D120 supply opening at Y ${S.ports.hose.towerY}, its end r ${S.ports.hose.tower.end} (25 mm out of the main tube); flat duct up the box side of the 368 x 10 bore, its inner face at r 112 (mapped from assembly 4's 105.6) so the lens support (r 109) sweeps past with 3 mm and the rotating tube with 10.5 mm; mapped radially from the 374 x 2 bore of assembly 4 (placeholder until redrawn)`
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
      group: 'head', moves: 'rotating', colour: blue, bbox: [[-137.4, 881.7, -185], [137.4, 968, -100.3]],
      label: 'Mirror line (assembly 4, blue ASA) on the new head floor, cut under the pane',
      dims: `${Y(881.7, 968)}, lowered 8 mm onto the head floor and cut at Y ${y(968)}, 5 mm under the pane's lower edge, so nothing of it stands in the beam; picks the air up from the head floor's window-side kidney openings; its open top (181 x 26 mm inside, 3273 mm2) is capped by a slotted plate`
    }),
    {
      id: 'fit-mirror-line-cap', group: 'head', moves: 'rotating', material: 'pps-supply', colour: blue, kicker: 'Fitted into the new tower',
      label: 'Slot cap on the mirror line (blue ASA print)',
      dims: `2 mm plate on its cut top at Y ${y(968)}..${y(970)} with a 12 x 140 mm slot (1680 mm2) at z -170..-158 that blows the air up the pane's inside face, as the assembly 4 nozzle did`,
      prims: [
        { box: [-92.7, 92.7, yn(968), yn(970), -179.2, -170] }, { box: [-92.7, 92.7, yn(968), yn(970), -158, -149.5] },
        { box: [-92.7, -70, yn(968), yn(970), -170, -158] }, { box: [70, 92.7, yn(968), yn(970), -170, -158] }
      ]
    },
    fit('mount3-mirror-mount', 'TOWER_MI-24678', {
      group: 'head', moves: 'rotating', material: 'aluminium', colour: '#99a1ab', bbox: [[-130, 881.7, 0], [130, 1091.7, 129]],
      model: { file: 'TOWER_MI-24678/mi-mount3.glb' },
      kicker: 'Mirror mount (user, 2026-12-09)',
      label: 'Mirror mount ST136 mount 3 (user), shortened by 40 mm, on the new head floor',
      dims: `${Y(881.7, 1091.7)}: horseshoe base plate 260 x 129 x 10 round the head floor opening (inner r 103), curved side walls and a middle rib up to the D80 x 5 plate that carries the mirror's boss and its clamp block; walls and rib cut 40 mm shorter (the new tower file stood it 35 mm low, through the head floor) so the base sits on the floor and the mirror centre on the window centre, and a relief of r 86 in the rib over Y ${y(938)}..${y(986)} clears the lens front by 3 mm; 1.48 kg in aluminium (1.92 before); metal (print rule: nothing printed holds optics)`
    }),
    // Optics shroud (user 2026-12-12): a PPS print round the light path from the lens front up to
    // the mirror and from the mirror to the window block, flocked inside against stray light; a
    // 1.5 mm lip 0.5 mm under the mirror's lowest edge catches the mirror should its bond let go
    // (the edge stands about 6 mm over the lens front). Its +z side is the mirror, the window
    // side ends 2 mm short of the window block. Chain frame: the mirror's face plane y = 1054.1 -
    // 0.9967 z (cad/TOWER_OPTICS_SCAN/fit.json mirrorAssy4 face, the scan lowered 48 mm), the
    // walls 0.5 mm under it; checked against the lens and mirror scans, mount 3 and the window
    // block (1 mm voxels, no contact).
    {
      id: 'optics-shroud', group: 'head', moves: 'rotating', material: 'pps-black', colour: '#1c1d20', kicker: 'Optics shroud',
      label: 'Optics shroud (PPS print, flocked inside) with the mirror catch lip',
      dims: `side walls x +-76..78.5 from ${Y(978, 1130.5)} up to 0.5 mm under the mirror face, a top over the reflected beam (${Y(1128, 1130.5)}), a bottom round the lens front with an r 86 cut (${Y(978, 980.5)}), z from -148 to the mirror; the lip ${Y(986, 987.5)}, z 56..68 under the mirror's lowest edge (lowest at ${y(988)}, x -8, z 65; 0.5 mm, about 3 mm over the lens front); about 170 cm3; fixing to the window block or mount 3 open`,
      prims: [
        ...[-78.5, 76].map((at) => ({ plate: { axis: 'x', at, t: 2.5, outline: [[-148, yn(978)], [-30, yn(978)], [-30, yn(985)], [62, yn(985)], [62, yn(991.6)], [-77.4, yn(1130.5)], [-148, yn(1130.5)]] } })),
        { box: [-78.5, 78.5, yn(1128), yn(1130.5), -148, -74.9] },
        { plate: { axis: 'y', at: yn(978), t: 2.5, outline: [[-78.5, -148], [78.5, -148], [78.5, -35.12], [68.03, -52.61], [57.57, -63.89], [47.1, -71.96], [36.63, -77.81], [26.17, -81.92], [15.7, -84.55], [5.23, -85.84], [-5.23, -85.84], [-15.7, -84.55], [-26.17, -81.92], [-36.63, -77.81], [-47.1, -71.96], [-57.57, -63.89], [-68.03, -52.61], [-78.5, -35.12]] } },
        { plate: { axis: 'y', at: yn(986), t: 1.5, outline: [[-76, 56], [76, 56], [76, 61], [55, 61], [55, 68], [-55, 68], [-55, 61], [-76, 61]] } }
      ]
    },
    // Return channel (user 2026-12-10: the warm return higher, and inside the tube a part that
    // makes the air leave from the bottom): a flat channel on the inside of the main tube's wall
    // on the box side, open at the bottom, closed at the top, round the moved return opening.
    // Red ASA print (return path). The motor cables come up it to the conduit.
    {
      id: 'fit-return-channel', group: 'tower', moves: 'stationary', material: 'pps-return', colour: '#c0504d', kicker: 'Fitted into the new tower',
      label: 'Return channel inside the main tube (red ASA print): takes the air from the tower bottom up to the moved return opening',
      dims: `r 148..174 over +-22 deg on the box side (about 26 x 125 mm, 3200 mm2), ${Y(255, 522)}: open at its bottom 21 mm over the base plate, closed at the top; the D110 return opening at ${Y(400, 510)} lies inside it`,
      prims: [
        { ring: { rIn: 148, rOut: 150, y0: yn(255), y1: yn(522), phi: [-22, 44] } },
        { ring: { rIn: 148, rOut: 174, y0: yn(255), y1: yn(522), phi: [-22, 0.8] } },
        { ring: { rIn: 148, rOut: 174, y0: yn(255), y1: yn(522), phi: [21.2, 0.8] } },
        { ring: { rIn: 148, rOut: 174, y0: yn(520), y1: yn(522), phi: [-22, 44] } }
      ]
    },
    // The mantle openings filled and sealed round their stubs: an EPDM grommet in the hole and a
    // printed saddle flange outside on the tube (supply blue, return red).
    ...[['supply', S.ports.hose, 'pps-supply', blue], ['return', rp, 'pps-return', '#c0504d']].map(([name, port, mat, col]) => [name, port, port.tower.hole, port.tower.stubOut, mat, col]).map(([name, port, hole, stub, mat, col]) => ({
      id: `fit-${name}-seal`, group: 'tower', moves: 'stationary', material: mat, colour: col, kicker: 'Fitted into the new tower',
      label: `${name === 'supply' ? 'Supply' : 'Return'} opening D${2 * hole} filled and sealed round its D${2 * stub} stub`,
      dims: `EPDM grommet D${2 * stub}/D${2 * hole} through the 10 mm wall and a printed saddle flange 3 mm on the tube round it (${2 * hole + 40} mm; the two flanges are one print, the openings 19 mm apart), at Y ${port.towerY}; sizes are placeholders`,
      prims: [
        { pipe: { rIn: stub, rOut: hole, a: [0, port.towerY, 172], b: [0, port.towerY, 186], material: 'epdm' } },
        { ring: { rIn: S.mi.tubeR, rOut: S.mi.tubeR + 3, y0: port.towerY - hole - 20, y1: port.towerY + hole + 20, phi: [-26, 52], cuts: [{ y0: port.towerY - stub, y1: port.towerY + stub, gap: [-16, 16] }] } }
      ]
    })),
    // Lining of the new tower (user 2026-12-10): 19 mm self-adhesive synthetic rubber foam, the
    // box's thickness, on the inside of the main tube (round the return channel, the inline duct
    // and the Y branch, up to the ring channel), of the head tube (round the window block and the
    // pane nozzle under it, from the top of its bottom collar) and under the roof. Left bare: the
    // head tube's bottom collar (Y 881.7..904.5, 5 mm thicker wall) and the tube wall behind the
    // pane nozzle.
    {
      id: 'fit-lining-tube', group: 'tower', moves: 'stationary', material: 'foam-black', colour: '#2c2e31', kicker: 'Lining',
      label: 'Main tube lining, 19 mm self-adhesive rubber foam',
      dims: `r 155..174, ${Y(243.7, 278.7)} under the cable buffer and ${Y(318.7, 798.7)} over it up to the manifold; cut out round the return collector's stub (+-25 deg, ${Y(593.7, 703.7)}) and round the supply stub and its split (+-45 deg, ${Y(710.7, 798.7)}); about 0.5 m2`,
      prims: [
        { ring: { rIn: 155, rOut: 174, y0: yn(243.7), y1: yn(278.7) } },
        { ring: { rIn: 155, rOut: 174, y0: yn(318.7), y1: yn(798.7), cuts: [{ y0: yn(593.7), y1: yn(703.7), gap: [-25, 25] }, { y0: yn(710.7), y1: yn(798.7), gap: [-45, 45] }] } }
      ]
    },
    {
      id: 'fit-lining-head', group: 'head', moves: 'rotating', material: 'foam-black', colour: '#2c2e31', kicker: 'Lining',
      label: 'Head tube lining, 19 mm self-adhesive rubber foam',
      dims: `r 185.5..204.5 from the top of the tube's bottom collar (${y(904.5)}) up to the roof; cut out with straight sides 1 mm round the window block (x +-116, ${Y(945.7, 1167.7)}) and round the pane nozzle and its flange under it (x +-88, down to the collar); 0.23 m2`,
      prims: [{ ring: { rIn: 185.5, rOut: 204.5, y0: yn(904.5), y1: yn(1194.6), slope: { deg: 15, phi: 180, at: 204.5 }, cuts: [{ y0: yn(904.5), y1: yn(945.7), half: 88, phi: 180 }, { y0: yn(945.7), y1: yn(1167.7), half: 116, phi: 180 }] } }]
    },
    {
      id: 'fit-lining-roof', group: 'head', moves: 'rotating', material: 'foam-black', colour: '#2c2e31', kicker: 'Lining',
      label: 'Roof lining, 19 mm self-adhesive rubber foam',
      dims: 'under the 15 deg roof inside the head tube lining; 2.5 mm over the mirror mount clamp, 6.8 mm over the mirror; 0.11 m2',
      prims: [{ ring: { rIn: 0, rOut: 185.5, y0: yn(1194.6) - 19, y1: yn(1194.6), slope: { deg: 15, phi: 180, at: 204.5, whole: true } } }]
    },
    {
      id: 'fit-return-stub', group: 'tower', moves: 'stationary', material: 'powder-white', colour: '#e4edf6', kicker: 'Fitted into the new tower',
      label: `Return stub D${2 * rp.tower.stubOut} in the moved D${2 * rp.tower.hole} return opening (placeholder)`,
      dims: `D${2 * rp.tower.stubOut} x ${rp.tower.stubOut - rp.tower.stubIn} at Y ${rp.towerY}, r 168..${rp.tower.end} (${rp.tower.end - S.mi.tubeR} mm out of the main tube); the return conduit slides over it; how it is held and sealed in the opening is open`,
      prims: [{ pipe: { rIn: rp.tower.stubIn, rOut: rp.tower.stubOut, a: [0, rp.towerY, 168], b: [0, rp.towerY, rp.tower.end] } }]
    }
  ];

  // The evolved fittings (tools/fitgen-run.js, projects/lh-mvp/fitgen.js) replace the fittings
  // of assembly 4 and the first return channel; those stay on the Earlier air fittings layer.
  const REPLACED = ['fit-inline', 'fit-y-branch', 'fit-ring-channel', 'fit-mirror-line', 'fit-mirror-line-cap', 'fit-return-channel'];
  const evolved = Wiring.fitgenParts || [];
  if (!evolved.length) return list;
  list.forEach((p) => {
    if (REPLACED.includes(p.id)) Object.assign(p, { layer: 'earlier-fittings', kicker: 'Earlier air fitting (replaced by the evolved ones)' });
  });
  const LABEL = {
    'supply-riser': 'Supply riser, evolved (blue ASA): from the hose stub up and round the annulus to the manifold',
    'supply-manifold': 'Supply manifold under the bearing housing, evolved (blue ASA): open top over the two kidneys',
    'head-gallery': 'Head gallery on the head floor, evolved (blue ASA): open bottom over the six kidneys, takes the air round to the window at any angle',
    'head-nozzle': 'Pane nozzle, evolved (blue ASA): from the gallery up to the slot under the pane',
    'head-camera': 'Camera branch, evolved: from the gallery a short way down the free ring beside the lens',
    'return-collector': 'Return collector, evolved (red ASA): from the tower bottom to the conduit stub'
  };
  evolved.forEach((e) => {
    const ret = e.problem === 'return';
    list.push({
      id: `fitgen-${e.id}`, group: e.frame === 'rotating' ? 'head' : 'tower', moves: e.frame, lift: P.dz,
      model: { file: e.file }, bbox: e.bbox, material: ret ? 'pps-return' : 'pps-supply', colour: ret ? '#c0504d' : blue,
      kicker: 'Evolved air fitting', label: LABEL[e.id] || e.id,
      dims: `design ${e.design}: ${e.dp} Pa at ${e.q} m3/h for its problem (${e.problem}); ${e.pieces} piece(s) for the H2D, spine ${e.length} mm; wall 2 mm`
    });
  });
  // The parts through the bearing platform (fittings/transfer.js) take the place of the evolved
  // manifold, gallery and nozzle; the air through them shows on the Air path layer.
  const xfer = Wiring.fitgenTransfer || [];
  if (xfer.length) {
    list.forEach((p) => {
      if (['fitgen-supply-manifold', 'fitgen-head-gallery', 'fitgen-head-nozzle'].includes(p.id)) Object.assign(p, { layer: 'earlier-fittings', kicker: 'First evolved fitting (replaced by the platform parts)' });
    });
    const XLABEL = {
      'xfer-manifold': 'Manifold under the bearing housing (blue ASA): open flange over the housing\'s two kidneys, 3 x M4 into the housing',
      'xfer-manifold-gasket': 'Manifold gasket, 2 mm EPDM, with the kidney windows',
      'xfer-gallery': 'Gallery on the head floor (blue ASA) with the pane nozzle and the camera branch top: open flange over the six kidneys, 4 x M4 into the head floor',
      'xfer-gallery-gasket': 'Gallery gasket, 2 mm EPDM, with the six kidney windows',
      'xfer-air-stationary': 'Air path: manifold, windows, housing kidneys',
      'xfer-air-head': 'Air path: head floor kidneys, gallery, nozzle to the slot'
    };
    xfer.forEach((e) => {
      const air = e.id.includes('air');
      list.push({
        id: `fitgen-${e.id}`, group: e.frame === 'rotating' ? 'head' : 'tower', moves: e.frame, lift: P.dz,
        model: { file: e.file }, bbox: e.bbox, material: e.material, colour: e.colour, kicker: air ? 'Air path' : 'Evolved air fitting',
        label: XLABEL[e.id] || e.id, dims: e.note, layer: air ? 'air-path' : undefined
      });
    });
  }
  // The printable supply pieces (fittings/assemble.js) take the place of the evolved riser, its
  // stub and the platform manifold; the supply air through them shows on the Air path layer.
  const pcs = Wiring.fitgenPieces || [];
  if (pcs.length) {
    list.forEach((p) => {
      if (['fitgen-supply-riser', 'fitgen-xfer-manifold', 'fitgen-xfer-air-stationary', 'fitgen-xfer-gallery', 'fitgen-xfer-air-head', 'fitgen-head-camera', 'fitgen-return-collector', 'fit-return-stub'].includes(p.id)) Object.assign(p, { layer: 'earlier-fittings', kicker: 'Superseded by the printable pieces' });
    });
    pcs.forEach((e) => {
      const air = e.id.includes('air');
      list.push({
        id: `piece-${e.id}`, group: e.frame === 'rotating' ? 'head' : 'tower', moves: e.frame, lift: P.dz,
        model: { file: e.file }, bbox: e.bbox, material: e.material, colour: e.colour, kicker: air ? 'Air path' : 'Printable piece (H2D)',
        label: air ? `Air path: ${e.note}` : `Printed piece ${e.id} (${e.material === 'pps-return' ? 'red' : 'blue'} ASA)`, dims: e.note, layer: air ? 'air-path' : undefined
      });
    });
  }
  // The recessed window (user 2026-12-11; ~/Documents/LH/Engineering/MVP/Calc/window-2026-12-11/
  // window_block.py): the pane 30 mm behind the head tube's outer surface in a CNC-machined
  // 6082 block screwed into a smaller opening of the tube, a clamp frame whose relieved bottom
  // bar forms the curtain slot (160 x 7 mm); it replaces the folded frame, the seat plate and
  // the pane of the MI file.
  const WIN = 'TOWER_WINDOW';
  const winPart = (id, extra) => Object.assign({ id, group: 'head', moves: 'rotating', lift: P.dz, kicker: 'Recessed window', model: { file: `${WIN}/${id}.glb` } }, extra);
  list.push(
    winPart('window-block', { material: 'aluminium', colour: '#d6dadf', bbox: [[-115, 946.7, -209], [115, 1166.7, -150]], label: 'Window block, CNC-machined 6082 (1.07 kg)', dims: 'u +-115 x Y 946.7..1166.7 x r 150..209 (convex face R 201.5 on the tube); the pane pocket, the 160 mm aperture through the nose, a plenum channel round three sides of the pane fed from below (100 x 10 mm port), 11 x M4 for the clamp frame, 6 x M5 from outside through the tube' }),
    winPart('window-clamp-frame', { material: 'aluminium', colour: '#d6dadf', bbox: [[-103.7, 953, -174.5], [103.7, 1160.4, -162.5]], label: 'Clamp and curtain frame, 12 mm 6082 (0.51 kg)', dims: 'presses the pane on its sides and top through a 1 mm EPDM gasket, covers the plenum; its bottom bar relieved 6 mm: the 160 x 7 mm curtain slot up the pane\'s inner face' }),
    winPart('window-pane', { material: 'glass', colour: '#bfe6f5', bbox: [[-83.8, 972.9, -179.5], [83.8, 1140.5, -175.5]], label: 'Optical pane NiSi 6.6 x 6.6 in, 30 mm behind the tube\'s outer surface', dims: '167.6 x 167.6 x 4, outer face r 179.5' }),
    winPart('window-seat-gasket', { material: 'foam-black', colour: '#2c2e31', bbox: [[-84.2, 972.5, -180.5], [84.2, 1140.9, -179.5]], label: 'Pane seat gasket, 1 mm EPDM' }),
    winPart('window-inner-gasket', { material: 'foam-black', colour: '#2c2e31', bbox: [[-84.2, 978.7, -175.5], [84.2, 1140.9, -174.5]], label: 'Pane clamp gasket, 1 mm EPDM (sides and top)' }),
    winPart('window-thermal-break', { material: 'foam-black', colour: '#3b3f44', bbox: [[-115, 946.7, -204.5], [115, 1166.7, -165.5]], label: 'Thermal break, G10 1.5 mm + EPDM 1.5 mm between the block and the tube' })
  );
  list.forEach((p) => {
    if (['mi-window-frame', 'mi-window-seat', 'mi-pane'].includes(p.id)) Object.assign(p, { layer: 'earlier-fittings', kicker: 'Replaced by the recessed window' });
  });
  if (!pcs.length) list.push({
    id: 'fitgen-supply-stub', group: 'tower', moves: 'stationary', material: 'pps-supply', colour: blue, kicker: 'Evolved air fitting',
    label: `Supply stub D${2 * hp.tower.stubOut} through the D${2 * hp.tower.hole} opening, the hose slides on it`,
    dims: `D${2 * hp.tower.stubOut} x ${hp.tower.stubOut - hp.tower.stubIn} at Y ${hp.towerY}, r 170..${hp.tower.end}; the riser's socket takes it inside the lining`,
    prims: [{ pipe: { rIn: hp.tower.stubIn, rOut: hp.tower.stubOut, a: [0, hp.towerY, 170], b: [0, hp.towerY, hp.tower.end] } }]
  });
  return list;
})();
