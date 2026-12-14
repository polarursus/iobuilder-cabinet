window.Wiring = window.Wiring || {};

// Tower and site items of the Digitize R MVP for the BOM (draft of 2026-11-25), per unit; two
// units are ordered. Responsibilities (user 2026-11-25): the electrical box and the climate unit
// by us (their items are in the box BOM, not here), the metalwork by Metal Industry as one line
// of 8000 EUR for the order, glass, insulation and 3D printing by us.
//   responsibility  'us' (made by us: prints), 'metal-industry' (inside the Metal Industry line,
//                   no own price), 'bought' (bought-in part, priced)
//   unitPriceEur    net of VAT; HUF at 400 HUF/EUR, USD at 0.92 EUR, GBP at 1.17 EUR; null when
//                   no price was found (source says so)
//   perOrder        the line is for the whole order of two units, not per unit
//   print           for a print: { filament, pieces, massG, hours } estimated from the drawn volume
//                   (walls drawn as printed, solid rings at the fill named) at the filament's
//                   density and print rate on the H2D (FILAMENTS); the filament itself is the
//                   bought line 'filament-<name>' of its material
//   proposal        a proposed item not yet in the drawing
// Assumed Metal Industry scope (to confirm in their quote): all metal material including the
// bought tubes (355.6 x 4.0 and 406.4 x 2.0 steel, 204 x 2.0 stainless, the galvanised stub
// tubes, the 40 x 40 x 4 angle, plates and bar), tube laser cuts, sheet laser parts, lathe work,
// the TIG-welded lid, white powder coat and hot-dip galvanising, and the site base frame, the
// climate unit cradle and the sun shield.
Wiring.bomTower = (function () {
  'use strict';

  const HUF = (v) => Math.round((v / 400) * 100) / 100;
  const NET = (gross, vat) => gross / (1 + vat);
  const item = (o) => Object.assign({
    partNo: '', qtyPerUnit: 1, unit: 'pc', supplier: '', unitPriceEur: null, stock: '', leadTime: '', source: '', note: ''
  }, o);
  const mi = (id, description, note) => item({ id, group: 'metalwork', description, responsibility: 'metal-industry', supplier: 'Metal Industry', note: note || '' });
  // Filaments by duty: the air path prints inside in PC/ABS FR V0 (user 2026-12-12; drawn blue
  // for the supply and red for the return), the ones outside in the sun in flame retardant ASA
  // (UV stable, UL 94 V-0); black PPS-CF where shape or strength matters. Nothing of the rotation and no
  // holder of the camera, optics, mirror or pane is printed: those are metal. Density g/cm3 and
  // the average print rate g/h assumed on the H2D (0.4 mm nozzle, hardened for PPS-CF).
  const FILAMENTS = {
    'PC/ABS FR': { density: 1.17, rate: 18 },
    'ASA FR': { density: 1.07, rate: 20 },
    'PPS-CF': { density: 1.3, rate: 14 },
    // igus iglidur I150-PF tribo filament for the sliding cable clips (density and rate assumed)
    'iglidur I150': { density: 1.3, rate: 12 }
  };
  // A print of the drawn volume cm3 (walls as printed, solid parts at their fill) in a filament.
  const print = (id, description, pieces, cm3, filament, note) => {
    const f = FILAMENTS[filament];
    const massG = Math.round(cm3 * f.density);
    return item({
      id, group: 'prints', description, unit: 'set', responsibility: 'us', supplier: 'own print (Bambu H2D)',
      print: { filament, pieces, massG, hours: Math.round(massG / f.rate) }, note: note || ''
    });
  };

  const items = [
    // Metalwork: one line for the order, the parts it covers listed without own prices.
    item({
      id: 'mi-package', group: 'metalwork', description: 'Metalwork package for both units (material, tube laser, sheet laser, lathe, welding, coatings; scope in the lines below)',
      qtyPerUnit: 1, unit: 'package', perOrder: true, responsibility: 'metal-industry', supplier: 'Metal Industry', unitPriceEur: 8000,
      source: 'user 2026-11-25', note: 'one line for the order of two units: do not multiply by the unit count'
    }),
    mi('mi-body-tube', 'Body tube 355.6 x 4.0 steel, 861 mm, hose and conduit stub holes, white powder coat', 'tube laser; the bought tube is in the package (no online price for thin-wall 355.6 x 4.0 was found: site-fact-tubes-timar)'),
    mi('mi-head-tube', 'Head tube 406.4 x 2.0 steel, cut at 7 deg, window cut-out; 2 mm steel lid ellipse TIG stitch-welded and ground; white powder coat', 'tube laser, sheet laser, welding'),
    mi('mi-rotating-tube', 'Rotating tube 204 x 2.0 stainless 1.4307, 438 mm, two rows of five arched openings', 'tube laser; tube on quote at thyssenkrupp Materials Hungary or Ahlsell (scan-tube-buy)'),
    mi('mi-journal-ring', 'Journal ring, steel, turned: D200 for the 61840, bore D172, screwed radially into the tube', 'lathe'),
    mi('mi-base-disc', 'Base disc 12 mm aluminium, D11 centre hole, turned to the tube bore', 'sheet laser and lathe'),
    mi('mi-plinth', 'Plinth plate 520 x 520 x 12 with 4 anchor holes and 6 lugs of 40 x 40 x 4 angle, galvanised', 'tube laser (angle), sheet laser'),
    mi('mi-floor', 'Floor disc on the lugs', 'sheet laser'),
    mi('mi-decks', 'Bottom deck D300 x 10 and top deck D306 x 10 aluminium (D75 and D228 holes turned)', 'sheet laser and lathe'),
    mi('mi-posts', 'Four posts D16 round bar, about 488 mm, turned shoulders, tapped ends', 'lathe'),
    mi('mi-head-floor', 'Head floor ring 4 mm aluminium, r 164..200.2, with the feed arc slot', 'sheet laser'),
    mi('mi-window-frame', 'Window frame (bezel and pane seat) aluminium, 207.64 mm square, clear 159.64 mm', 'sheet laser or milled plate: to confirm with Metal Industry (no milling in house)'),
    mi('mi-port-stubs', 'Port bosses welded radially into the main tube 368 x 10 at its D100 and D82 openings (link-tower-ports): supply a stub of steel tube 76.1 x 2.6, about 60 mm out, with a rolled bead for the hose; return a turned boss with a flat face and an M63 x 1.5 thread for the conduit fitting; welded before the powder coat, nothing sealed on the curved surface', 'tube laser (openings, the stub saddle end), lathe (boss, thread), manual welds'),
    mi('mi-limit-cam', 'Limit cam on the base disc', 'sheet laser'),
    mi('mi-platform', 'Rotating platform remade in laser-cut aluminium (the PoC one is printed, D323)', 'sheet laser (site-make-details)'),
    mi('mi-bearing-housing', '61840 bearing housing, turned aluminium, as the PoC', 'lathe'),
    mi('mi-brackets', 'Brackets of aluminium angle: limit switches, -TB3 rail bracket, outside probe arm', 'tube laser'),
    mi('mi-site-frame', 'Site base frame of 60 x 60 SHS with the climate unit cradle, galvanised', 'site context, own design not drawn yet'),
    mi('mi-sun-shield', 'Sun shield, 2 mm aluminium, white powder coat, on the four rear lugs of the box', 'site context'),
    // Additions to the Metal Industry scope (user 2026-11-26: no printed parts in the rotation or in
    // holding the camera, optics and mirror); the 8000 EUR quote may not include them.
    mi('mi-head-rim', 'Head rim ring r 191.2..200.2 x 15: three 5 mm aluminium rings (sheet laser), stacked and screwed to the floor ring, tapped M5 for the head tube screws', 'ADDITION to the quoted scope (was a print)'),
    mi('mi-skirt-ring', 'Skirt ring r 185.8..200.9 x 3 aluminium (sheet laser, edges deburred) on five 20 x 20 x 2 angle clips riveted through the head tube', 'ADDITION (was a print)'),
    mi('mi-window-pocket', 'Window pocket: top wall (rain hood), sill and side walls, 2 mm aluminium plates (sheet laser) riveted on angle strips and screwed to the window frame', 'ADDITION (was a print)'),
    mi('mi-gearbox-spacer', 'Spacer on the gearbox output, turned aluminium D72 x 25.5 (PoC shape)', 'ADDITION (was printed in the PoC)'),
    mi('mi-camera-cradle', 'Camera cradle for the a9 III with the 1.4x teleconverter: aluminium plates (sheet laser) screwed together, turned 1/4 in screw boss', 'ADDITION; design open (scan-open-cradle)'),
    mi('mi-lens-clamp', 'Lens support clamp: laser-cut aluminium half rings with rubber lining, screwed to a plate', 'ADDITION; design after the PoC part'),
    mi('mi-mirror-mount', 'Mirror mount and fixing plug: aluminium plates (sheet laser) and a turned boss for the mirror holder, screwed', 'ADDITION; design after the PoC part'),

    // Glass and its seat.
    item({
      id: 'glass-pane', group: 'glass', description: 'Front pane: NiSi 6.6 x 6.6 in Pure Clear cinema filter, 4 mm, uncoated (the PoC pane)', partNo: 'NiSi NIC-66-CLR',
      responsibility: 'bought', supplier: 'Hot Rod Cameras / Adorama (US)', unitPriceEur: Math.round(59 * 0.92 * 100) / 100, stock: 'not shown (contact the shop)', leadTime: '',
      source: 'hotrodcameras.com and adorama.com 2026-11-25: 59 USD list, 47.20 USD on sale; no EU listing with a price found', note: 'user 2026-11-25: nisi clear; uncoated: about 4 % reflected at each face'
    }),
    item({
      id: 'glass-gasket', group: 'glass', description: 'Pane seat gasket, EPDM sponge tape about 10 x 3 mm, both faces of the pane', qtyPerUnit: 1.4, unit: 'm',
      responsibility: 'bought', supplier: '', unitPriceEur: 2, source: 'estimate, not searched', note: '2 x 0.67 m round the pane'
    }),

    // Insulation.
    item({
      id: 'lining-19', group: 'lining', description: 'Self-adhesive elastomeric foam 19 mm, fire rated (EN 13501-1 B-s1,d0), the new tower (main tube 0.52 m2, head tube 0.23, under the roof 0.11 = 0.86 m2, plus 20 % offcuts; tower-fit.js fit-lining-*)',
      partNo: 'Kaimann Kaiflex KKplus s1 endless sheet, self-adhesive, 19 mm', qtyPerUnit: 1.0, unit: 'm2', responsibility: 'bought', supplier: 'quote needed',
      unitPriceEur: 30, stock: 'not confirmed', leadTime: '',
      source: 'no KKplus s1 shop price found on 2026-12-12 (German shops list KKplus without a stated grade at 12-17 EUR/m2 incl. VAT; Armaflex Ultima SK 19 mm, B-s2,d0, 232.64 GBP ex VAT per 5 m2 at pipelagging.com): estimate, quote from Kaimann or a distributor needed', note: 'the same sheet as the box lining (1.55 m2 per box): 5.1 m2 for both units (insul-fire-class)'
    }),
    item({
      id: 'lining-adhesive', group: 'lining', description: 'K-Flex K-414 adhesive for seams and edges, 0.5 l', partNo: 'K-414 (850CL020002)', qtyPerUnit: 0.5, unit: 'can',
      responsibility: 'bought', supplier: 'Frigopartners', unitPriceEur: Math.round(NET(30.89, 0.21) * 100) / 100, stock: 'in stock', leadTime: '',
      source: 'frigopartners.com 30.89 EUR (in stock); aio.lv 22.49 EUR incl. taxes', note: 'one can for both units'
    }),

    // Prints (see the filament lines); the box prints are in the box BOM.
    print('print-riser', 'Supply riser duct, 2 mm walls: segment 1 (r 108..150 x 40 deg, 450 mm) split in two for the 325 mm build height, transition, step and top segments', 5, 462, 'PC/ABS FR', 'drawn as four segments (site-riser-narrow)'),
    print('print-feed', 'Air-curtain feed: ring plenum r 160..180 x 95 (2 mm walls) in three 120 deg arcs, riser box and flat nozzle', 5, 470, 'PC/ABS FR', 'the D360 ring does not fit the 350 x 320 bed in one piece'),
    print('print-top-cap', 'Top cap ring r 165..173.5 x 30 with the channel to the floor slot, four segments', 4, 123, 'PC/ABS FR', '136 cm3 solid at 90 %'),
    print('print-optics-shroud', 'Optics shroud: an elbow round the light path from the lens front over the mirror to the window aperture, fixed to mount 3 by two tabs, its rim under the mirror edge, saw teeth 2 mm at 1.5 mm in the horizontal leg, rings in the half tube, two pairs of hooded gills, a skirt down round the lens into the camera tube (tower-shroud.js, tuned by tools/shroudgen-run.js)', 1, 355, 'PPS-CF', 'about 187 x 270 x 250 mm, likely printed in two pieces (the vertical leg with the skirt and the horizontal leg); volume from the drawn prims (1 mm voxels), not weighed'),
    item({ id: 'shroud-fixings', group: 'prints', description: 'Optics shroud fixings: 2 M3 heat-set inserts and M3 x 20 A2 screws through mount 3\'s side walls, 3 mm closed-cell EPDM foam strip for the gasket on the window clamp frame', unit: 'set', qtyPerUnit: 1, responsibility: 'bought', supplier: 'fastener stock', unitPriceEur: 4, source: 'estimate', note: 'the two holes in mount 3 drilled to the tabs on assembly' }),
    item({ id: 'paint-shroud', group: 'prints', description: 'Matt black 2K spray paint for the optics shroud (the stray light run: a third less scattered light on the lens front, 70 % less near its axis) (RAL 9005 matt, solvent 2K with its hardener in the can), two coats inside and out', partNo: 'HORNBACH 2K PRO spray paint matt RAL 9005, 400 ml (art. 10340507)', qtyPerUnit: 1, unit: 'can', perOrder: true, responsibility: 'bought', supplier: 'HORNBACH', unitPriceEur: Math.round(NET(19.95, 0.19) * 100) / 100, stock: 'not shown (search 2026-12-13); not found on hornbach.hu', leadTime: '', source: 'search 2026-12-13: hornbach.de 19.95 EUR incl. VAT (also AT; CZ 459 CZK, RO 69.90 lei); 3.75 m2/l per coat, about 1.5 m2 per can', note: 'user 2026-12-13: paint, no flock; one can covers both shrouds (about 0.25 m2 each, two coats); cure fully (or 60 C) before fitting, so it does not outgas onto the optics' }),
    item({ id: 'primer-shroud', group: 'prints', description: 'Plastic adhesion primer under the shroud paint (PPS: sand P400, clean with IPA, one thin coat)', partNo: 'Motip plastic primer 400 ml, transparent', qtyPerUnit: 1, unit: 'can', perOrder: true, responsibility: 'bought', supplier: 'maxiscoot.com', unitPriceEur: Math.round(NET(18.5, 0.19) * 100) / 100, stock: 'not shown (search 2026-12-13); no Hungarian listing found', leadTime: '', source: 'search 2026-12-13: maxiscoot.com 18.50 EUR incl. VAT', note: 'adhesion on PPS to try on a print offcut first' }),
    print('print-sun-hood', 'Sun hood in front of the window in place of the MI rain hood: a visor like a traffic light\'s, 220 mm out from the pane, open below, its top falling outwards, its sides shortening downwards, clear of the camera field, knife-edge baffles inside, a saddle flange on the head tube (tower-sunhood.js)', 2, 300, 'ASA FR', 'outside, in the sun; two pieces bolted at flanges (the 256 mm bed); matt white outside (no glint towards the taxiway), matt black inside; volume from the drawn prims, not weighed'),
    item({ id: 'paint-hood-white', group: 'prints', description: 'Matt white paint for the sun hood outside (gloss under 10 GU at 60 deg: no glint towards the cockpits), on the plastic primer', partNo: 'matt white 2K spray, 400 ml (to choose)', qtyPerUnit: 1, unit: 'can', perOrder: true, responsibility: 'bought', supplier: 'to choose', unitPriceEur: 20, stock: 'to check', leadTime: '', source: 'estimate, as the black 2K can', note: 'the inside takes the shroud black (paint-shroud)' }),
    item({
      id: 'filament-pcabs', group: 'prints', description: 'PC/ABS FR V0 filament black 1.75 mm, 1 kg (UL 94 V-0, halogen free): the PC/ABS prints above (1.23 kg) plus 15 %',
      partNo: 'Spectrum PC/ABS FR V0 Black 1 kg (SPC-81011)', qtyPerUnit: 1.42, unit: 'kg', responsibility: 'bought', supplier: '3DJake (HU)',
      unitPriceEur: HUF(NET(14490, 0.27)), stock: '91 on 2026-12-12', leadTime: 'days',
      source: '3djake.hu 2026-12-12: 14 490 HUF incl. VAT per kg; print 240-265 C, bed 90-110 C', note: 'the box air path prints take the same filament (box BOM)'
    }),
    item({
      id: 'filament-asa-fr', group: 'prints', description: 'Flame retardant ASA filament 1.75 mm, 1 kg (UL 94 V-0, UV stable): the outside prints above (the sun hood, 0.32 kg) plus 15 %',
      partNo: 'Spectrum FlameGuard ASA 275 Blood Red 1 kg (SPC-81567); the sun hood in black (same line, stock to check)', qtyPerUnit: 0.37, unit: 'kg', responsibility: 'bought', supplier: '3DJake (HU)',
      unitPriceEur: HUF(NET(16790, 0.27)), stock: '0 on 2026-12-12 (next delivery on its way)', leadTime: 'restock',
      source: '3djake.hu 2026-12-12: 16 790 HUF incl. VAT per kg', note: 'one spool covers both units'
    }),
    item({
      id: 'filament-pps-cf', group: 'prints', description: 'Bambu Lab PPS-CF black 1.75 mm, 0.75 kg (UL 94 V-0): the optics shroud (0.46 kg) plus 15 %',
      partNo: 'Bambu Lab PPS-CF black 0.75 kg', qtyPerUnit: 0.55, unit: 'kg', responsibility: 'bought', supplier: '3DJake (HU)',
      unitPriceEur: HUF(NET(70609, 0.27)), stock: '0 at 3DJake HU ("in stock from February 05", orderable)', leadTime: 'restock',
      source: '3djake.com 2026-11-26: 52 957 HUF incl. VAT per 0.75 kg (70 609 HUF/kg)', note: 'the other PPS-CF prints (hose bulkhead, fan mounts, duct stand-off) are in the box BOM'
    }),

    // Cable cassette round the gearbox (cable-loop-gearbox, user 2026-12-14).
    mi('mi-loop-cassette', 'Cable cassette round the gearbox: stainless hub ring r 64.5..67.5 (rolled) screwed under the base disc on lugs, a slot in the base disc for the cables, stainless tray on the motor deck (2 mm 1.4301 floor ring r 68.5..155.5, sheet laser, deburred, perforated past the deck edge for the return air; wall ring r 153..155.5, rolled), clamp brackets; the lining cut out on the box side (phi -45..45, chain 290..445) for the return collector; the home and limit sensors and the end stops moved out of the gap between the deck and the disc', 'sheet laser, rolling; metal because it is part of the rotation; the sensor and stop positions to agree with MI'),
    item({
      id: 'loop-strip', group: 'cable-belt', description: 'Carrier strip of the cable band: 1.4310 spring steel strip 0.3 x 10 mm, straight, on edge between the two cables (the USB below, the trunk above; holds the band up and its shape in fast moves; stays when the cable is changed)',
      partNo: 'Federbandstahl 1.4310 0.3 x 10 mm (a 2 m length or a coil)', qtyPerUnit: 1.1, unit: 'm', responsibility: 'bought', supplier: 'eBay DE (1 m lengths); coils from Zapp or Bucher Stahl',
      unitPriceEur: Math.round((13.8 / 1.19) * 100) / 100, stock: 'listed', source: 'ebay.de 2026-12-13: 13.80 EUR incl. VAT for 1000 mm of nichtrostend Federbandstahl (the 15 x 0.3 size; 10 x 0.3 in the same range, its price to check)', note: 'one piece of 1.1 m per unit (the 1000 mm band and its ends): a 1 m length is too short, ask for a longer length or a coil'
    }),
    print('print-loop-clips', 'Cable band clips: about 21 per unit, capsule shaped (oval in plan, 5 mm along the band, noses 3 mm past the cables, rounded so neighbouring turns slide past each other), holding the USB, the strip and the trunk stacked, a foot on the floor, opening for a cable change', 21, 57, 'iglidur I150', 'iglidur on the stainless floor: the sliding pair igus designs it for'),
    item({
      id: 'filament-iglidur', group: 'prints', description: 'igus iglidur I150-PF tribo filament 1.75 mm, 750 g: the cable band clips (about 0.15 kg for both units)',
      partNo: 'igus iglidur I150-PF-0175-0750', qtyPerUnit: 0.5, unit: 'spool', responsibility: 'bought', supplier: 'RS Components',
      unitPriceEur: 75.13, stock: 'listed', source: 'ie.rs-online.com 2026-12-13: 75.13 EUR per 750 g spool (Belgium 74.57 excl. VAT)', note: 'one spool covers both units'
    }),
    item({ id: 'loop-clamps', group: 'cable-belt', description: 'Rubber-lined stainless P-clips for the cable band: two at each band end (hub ring, tray wall) and one at the camera holder', qtyPerUnit: 5, responsibility: 'bought', unitPriceEur: 1, source: 'estimate', note: 'size to the cables chosen' }),

    // Seals.
    item({
      id: 'seal-brush', group: 'seals', description: 'Brush seal strip at the rotating joint (head floor gap, about 0.3 mm left; the air study assumes it sealed)', qtyPerUnit: 1.4, unit: 'm',
      partNo: 'RS PRO brush strip 6 x 8 mm, 20 m reel (bristle height to match the 4.7 mm gap)', responsibility: 'bought', supplier: 'RS', unitPriceEur: Math.round(3.694 * 1.17 * 100) / 100, stock: '',
      source: 'uk.rs-online.com 1752561: 73.87 GBP per 20 m reel (indicative)', note: 'one reel for both units and spares; joint design still open (site-sim-result-open-joint)'
    }),
    item({
      id: 'seal-epdm-band', group: 'seals', description: 'EPDM band 2 mm x 30 mm in the radial fits (body tube on the lugs, head tube on the rim)', qtyPerUnit: 2.5, unit: 'm',
      responsibility: 'bought', supplier: '', unitPriceEur: 2, source: 'estimate, not searched', note: 'site-joint-screws'
    }),
    item({
      id: 'seal-epdm-sheet', group: 'seals', description: 'EPDM sheet 2 mm for the window frame gasket', qtyPerUnit: 0.1, unit: 'm2',
      responsibility: 'bought', supplier: '', unitPriceEur: 25, source: 'estimate, not searched', note: ''
    }),
    item({
      id: 'seal-v-ring', group: 'seals', description: 'V-ring on the rotating platform, as the PoC (about D307)', responsibility: 'bought', supplier: 'as the PoC purchase',
      unitPriceEur: null, source: 'not searched', note: 'part number from the PoC purchase'
    }),
    item({
      id: 'seal-grommets', group: 'seals', description: 'Cable grommets (base disc braid pass, deck pass-throughs)', qtyPerUnit: 4, responsibility: 'bought', unitPriceEur: 1,
      source: 'estimate', note: ''
    }),

    // Fasteners (drawn counts where the drawing has them, else estimated).
    item({ id: 'fx-m6-button', group: 'fasteners', description: 'M6 x 12 ISO 7380 A2, body tube to the plinth lugs', qtyPerUnit: 6, responsibility: 'bought', unitPriceEur: 0.2, source: 'estimate', note: 'drawn (tower-joints)' }),
    item({ id: 'fx-m5-button', group: 'fasteners', description: 'M5 x 12 ISO 7380 A2, head tube to the PPS rim', qtyPerUnit: 6, responsibility: 'bought', unitPriceEur: 0.15, source: 'estimate', note: 'drawn (head-screws)' }),
    item({ id: 'fx-m4', group: 'fasteners', description: 'M4 x 12 A2 screws for the print joints (rim, skirt ring, top cap, riser, feed, window frame, brackets)', qtyPerUnit: 70, responsibility: 'bought', unitPriceEur: 0.08, source: 'estimate', note: 'count estimated' }),
    item({ id: 'fx-m8', group: 'fasteners', description: 'M8 x 20 A2 with washers, decks to posts and lugs to the plinth', qtyPerUnit: 20, responsibility: 'bought', unitPriceEur: 0.3, source: 'estimate', note: 'count estimated' }),
    item({ id: 'fx-insert-m5', group: 'fasteners', description: 'Heat-set insert M5 for the head tube screws', qtyPerUnit: 6, responsibility: 'bought', supplier: 'TME (Tappex)', unitPriceEur: 0.3, source: 'TME, 0.25-0.38 EUR net per piece at 100', note: '' }),
    item({ id: 'fx-insert-m4', group: 'fasteners', description: 'Heat-set insert M4 for the print joints', qtyPerUnit: 50, responsibility: 'bought', supplier: 'TME (Tappex)', unitPriceEur: 0.25, source: 'estimate after the M5 price', note: '' }),
    item({ id: 'fx-rivet-nut-m5', group: 'fasteners', description: 'Rivet nut M5 in the body tube (top cap, riser)', qtyPerUnit: 12, responsibility: 'bought', unitPriceEur: 0.15, source: 'estimate', note: '' }),
    item({ id: 'fx-anchors', group: 'fasteners', description: 'Concrete anchor M12 for the plinth', qtyPerUnit: 4, responsibility: 'bought', unitPriceEur: 3.5, source: 'estimate', note: 'the site surface decides the anchor type' }),
    item({ id: 'fx-bond', group: 'fasteners', description: 'Bond point: M8 x 25 A4, lock nut, two serrated washers', qtyPerUnit: 1, unit: 'set', responsibility: 'bought', unitPriceEur: 1.5, source: 'estimate', note: 'tower-bond-point' }),
    item({ id: 'fx-poc-drive', group: 'fasteners', description: 'Screws of the drive chain as the PoC (motor frame, gearbox, bearing housing)', qtyPerUnit: 1, unit: 'set', responsibility: 'bought', unitPriceEur: 10, source: 'estimate', note: '' }),

    // Bonding.
    item({
      id: 'bond-braid', group: 'bonding', description: 'Tinned copper flat braid 16 mm2: two across the head joint, two across the base joint, base to loop, on the loop, inside the rotating tube',
      qtyPerUnit: 2.6, unit: 'm', partNo: 'Farnell FTCB20-16 or nVent ERIFLEX 557240 class', responsibility: 'bought', supplier: 'Farnell', unitPriceEur: 6,
      source: 'price estimate: no listed price found (Farnell FTCB20-16, 150 m coil; nVent 557240)', note: 'the 6 mm2 conductor to the box is wire 78 of the box cable list'
    }),
    item({ id: 'bond-lugs', group: 'bonding', description: 'Crimp ring lugs 16 mm2 (M5, M6, M8)', qtyPerUnit: 14, responsibility: 'bought', unitPriceEur: 0.4, source: 'estimate', note: '' }),

    // Hose and conduit (box to tower, about 150 mm between the stubs; link-tower-ports): the
    // hose over a spigot at each end (the box's printed bulkhead, the tower's welded stub), the
    // conduit in an IP68 fitting at each end (through the box wall, into the tower's welded boss).
    item({
      id: 'hose', group: 'hose-conduit', description: 'Supply hose: PU spiral ducting ID 76, OD 82', partNo: 'Prosiflex translucent PU ducting 76 mm ID, 5 m reel (RS 271-397)',
      qtyPerUnit: 0.4, unit: 'm', responsibility: 'bought', supplier: 'RS', unitPriceEur: 7.36, stock: 'to check (RS IE)',
      source: 'ie.rs-online.com: 36.78 EUR ex VAT per 5 m reel; the 10 m reel RS 271-403 61.31 GBP ex VAT (uk.rs-online.com)', note: 'one reel for both units; 0.15 m between the stubs plus 2 x 60 mm over the spigots (OD 76: the box bulkhead and the tower stub 76.1)'
    }),
    item({
      id: 'hose-clamps', group: 'hose-conduit', description: 'Hose clamps 70-90 mm, 12 mm band, stainless W4, one at each hose end', partNo: 'NORMA TORRO 70-90/12 C7 W4 (0136 7704 080)',
      qtyPerUnit: 2, responsibility: 'bought', supplier: 'Tameson', unitPriceEur: Math.round((10.5 / 2) * 0.92 * 100) / 100, stock: 'to check',
      source: 'tameson.com: 10.50 USD ex VAT for 2 (70-90 mm, 12 mm, stainless 304); Norma datasheet: W4 part 0136 7704 080, packs of 25', note: 'W4 for the outside; the hose OD 82 sits in the middle of the range'
    }),
    item({
      id: 'hose-insulation', group: 'hose-conduit', description: 'Hose insulation: Armaflex Ultima tube 13 mm for 89 mm (BL-s1,d0, the tube grade of the lining\'s B-s1,d0), slit over the hose (OD 82) and taped', partNo: 'Armacell Armaflex Ultima 13 x 89 (2 m lengths)',
      qtyPerUnit: 0.3, unit: 'm', responsibility: 'bought', supplier: 'Onninen / Ahlsell (quote)', unitPriceEur: 22, stock: 'listed at Onninen and Ahlsell, price on login',
      source: 'estimate: Armaflex XG 13 x 89 about 20 EUR/m on a distributor sheet (2026-12-13); no Kaiflex KKplus s1 tube price found', note: 'outdoors: two coats of Armafinish 99 (insulation-uv); replaces the KKplus s1 tube of insul-outside, the same fire class'
    }),
    item({
      id: 'conduit', group: 'hose-conduit', description: 'Return conduit NW 56 (cables and return air), polyamide corrugated, OD 67.2, ID 56.3', partNo: 'HellermannTyton HG-SW67 (166-11109)',
      qtyPerUnit: 0.4, unit: 'm', responsibility: 'bought', supplier: 'Buerklin', unitPriceEur: Math.round(NET(30.99, 0.19) * 100) / 100, stock: 'to check',
      source: 'buerklin.com: 30.99 EUR/m incl. VAT at 1 m; Lapp SILVYN FPAS 67/56 21.92 EUR/m (on request)', note: 'size 67 (NW 56): its fittings take M63'
    }),
    item({
      id: 'conduit-fittings', group: 'hose-conduit', description: 'Conduit fitting straight, M63 external thread, with conduit seal and washer, IP68 (IP69K): one through the box wall (D63.5 hole, lock nut inside), one into the tower boss', partNo: 'HellermannTyton HGL67-S-M63-PA66/TPE-BK (166-21654)',
      qtyPerUnit: 2, responsibility: 'bought', supplier: 'HellermannTyton distributor (quote)', unitPriceEur: Math.round(16.63 * 1.17 * 1.3 * 100) / 100, stock: 'no price or stock found',
      source: 'estimate: the IP66 HG67-S-M63 (166-21009) is 16.63 GBP ex VAT at Rapid (3 in stock, 2026-12-13) and 20.83 EUR at Buerklin (0 in stock, 1 week); the IP68 one with its seal taken 30 % dearer', note: 'IP66 fallback 166-21009 (no conduit seal: a little of the return air may leak past the corrugation)'
    }),
    item({
      id: 'conduit-seal-rings', group: 'hose-conduit', description: 'Sealing rings M63 under the fitting collars (box wall outside, tower boss face), chloroprene, ID 62.5, OD 73 x 1.5, pack of 10', partNo: 'HellermannTyton AWS-M63-CR-BK (166-50507)',
      qtyPerUnit: 1, unit: 'pack', perOrder: true, responsibility: 'bought', supplier: 'Buerklin (42P7205)', unitPriceEur: 10, stock: 'to check',
      source: 'estimate; listed at Buerklin 42P7205', note: 'whether the HGL67 washer already seals on the face is to read in its datasheet'
    }),
    item({
      id: 'conduit-insulation', group: 'hose-conduit', description: 'Conduit insulation: Armaflex Ultima tube 13 mm for 70 mm (BL-s1,d0), slit over the conduit (OD 67.2) and its braid sleeve, the seam glued', partNo: 'Armacell Armaflex Ultima 13 x 70',
      qtyPerUnit: 0.3, unit: 'm', responsibility: 'bought', supplier: 'Onninen / Ahlsell (quote)', unitPriceEur: 18, stock: 'to check',
      source: 'estimate after the 13 x 89 tube', note: 'insul-outside'
    }),
    item({
      id: 'insulation-uv', group: 'hose-conduit', description: 'UV protection of the outside insulation: Armafinish 99 white, two coats (the maker\'s rule for Armaflex outdoors)', partNo: 'Armacell Armafinish 99 white, 2.5 l',
      qtyPerUnit: 1, unit: 'can', perOrder: true, responsibility: 'bought', supplier: 'pipelagging.com (UK)', unitPriceEur: Math.round(95.03 * 1.17 * 100) / 100, stock: 'to check',
      source: 'pipelagging.com: 95.03 GBP ex VAT (white 2.5 l); grey 91.82 GBP elsewhere', note: 'far more than the two short runs need: an aluminium foil tape cladding would also do, cheaper'
    }),
    item({ id: 'braid-sleeve', group: 'hose-conduit', description: 'Tinned copper braid sleeve 25 mm over the tower signal cables in the conduit', qtyPerUnit: 0.6, unit: 'm', responsibility: 'bought', unitPriceEur: 5, source: 'emc-braid (DECISIONS): about 5 EUR/m', note: 'bonded at the box wall (SK 35-D, box BOM) and at the tower stub' }),

    // Sensors and heaters in the tower (no lights are drawn in the tower).
    item({
      id: 'bt3-trh', group: 'sensors', description: '-BT3 T/RH probe, motor space: SHT45 class with filter membrane, I2C, M12 A-coded 4-pin', responsibility: 'bought', supplier: '',
      unitPriceEur: 20, source: 'kf2-r2-sensors: about 15-25 EUR per I2C probe; SHT45-AD1F-R2 chip 5.90 USD at DigiKey (about 14 800 in stock)', note: 'type not chosen (kf2-open-probes)'
    }),
    item({
      id: 'bt8-ntc-motor', group: 'sensors', description: '-BT8 NTC 10k ring lug M5 on the motor / gearbox', partNo: 'Vishay NTCALUG54A103G351A', responsibility: 'bought', supplier: 'Farnell (3105422)',
      unitPriceEur: Math.round(3.33 * 1.17 * 100) / 100, stock: '456 in stock', source: 'uk.farnell.com: 3.33 GBP ex VAT', note: ''
    }),
    item({ id: 'bt9-ntc-camera', group: 'sensors', description: '-BT9 NTC 10k on the camera body (ring lug or adhesive)', responsibility: 'bought', unitPriceEur: 4, source: 'estimate after the ring lug price', note: 'type open' }),
    item({ id: 'bt10-ntc-pane', group: 'sensors', description: '-BT10 NTC 10k thin-film / foil bonded to the inner pane outside the field of view', responsibility: 'bought', unitPriceEur: 6, source: 'estimate', note: 'type open' }),
    item({ id: 'bt11-ntc-sun', group: 'sensors', description: '-BT11 NTC 10k on a sun-exposed surface (optional)', responsibility: 'bought', unitPriceEur: 4, source: 'estimate', note: 'whether it is fitted is open' }),
    item({
      id: 'bg1-bg2', group: 'sensors', description: '-BG1 / -BG2 inductive limit switches M12, PNP NC, 10-30 V DC', partNo: 'Omron E2E-X8MB212-M1 (PNP NC, M12 connector)', qtyPerUnit: 2,
      responsibility: 'bought', supplier: 'DigiKey', unitPriceEur: 63.87, stock: '1 + 95 factory', source: 'digikey.at: 63.87 EUR at 1; Leuze IS 212MM/4NC-4E0-S12 72.42 USD', note: 'type open in data.js; the cable to the box is in the cable list'
    }),
    item({
      id: 'eb2-ptc', group: 'sensors', description: '-EB2 window heater, self-regulating PTC 24 V 10-20 W on the frame seat (drawn 60 x 12 x 12)', responsibility: 'bought', supplier: '',
      unitPriceEur: 15, source: 'estimate; the STEGO CSK 060 24 V 20 W (06030.1-00, TME 36.51 EUR net, 4 in stock; RS IE 49.28 EUR, 13 in stock) sized fuse F09 but is 98 x 38 x 75 mm and does not fit the frame seat',
      note: 'type open'
    }),
    item({ id: 'eb2-thermostat', group: 'sensors', description: '-EB2 bimetal thermostat D14 (snap disc) beside the pane', responsibility: 'bought', unitPriceEur: 3, source: 'estimate', note: 'type and switching point open' }),
    item({ id: 'tb3', group: 'sensors', description: '-TB3 camera supply: converter from the 12 V rail to the camera input, DIN module about 52 x 90 x 55', responsibility: 'bought', unitPriceEur: null, source: 'not priced', note: 'type open until the camera input is fixed' }),

    // Drive chain and optics of the PoC, rebought for the new units.
    item({
      id: 'poc-bearing', group: 'poc-parts', description: '61840-2RS deep groove ball bearing, sealed both sides, 200 x 250 x 24 (the PoC bearing)', partNo: 'NEU 61840 2RS',
      responsibility: 'bought', supplier: 'csapagybolt.webshopod.hu', unitPriceEur: null, stock: 'not read', leadTime: '',
      source: 'user 2026-11-25; the shop page could not be read (its TLS certificate has expired); for reference: budget 61840-2RS at Bearing Boys 237.13 GBP excl. VAT, in stock; ZEN 61840-2RS at 123bearing 135.94 USD, 8-10 days',
      note: 'same 200 x 250 x 24 as the open 61840: the drawn seat (inner ring Y 842.7..866.7, housing 38 mm) stays'
    }),
    item({ id: 'poc-gearbox', group: 'poc-parts', description: 'ZXS20 gearbox with the cast-iron adapter, as the PoC', responsibility: 'bought', supplier: 'as the PoC purchase', unitPriceEur: null, source: 'not searched', note: '' }),
    item({ id: 'poc-motor', group: 'poc-parts', description: 'Servo motor without brake (mvp-no-brake; the PoC A6M60-400H2B1-M17 has one)', responsibility: 'bought', supplier: 'StepperOnline', unitPriceEur: 0, source: 'in the A6 servo kit line of the box BOM', note: 'listed here for the tower assembly only' }),
    item({ id: 'poc-motor-frame', group: 'poc-parts', description: 'Motor frame of 20 x 20 aluminium profiles with angles, as the PoC', unit: 'set', responsibility: 'bought', unitPriceEur: 30, source: 'estimate', note: 'lengths from the PoC model' }),
    item({ id: 'poc-mirror', group: 'poc-parts', description: 'SkyWatcher 136 mm minor-axis Newton secondary mirror, glued on its factory holder, as the PoC (tested by the customer)', partNo: 'st136', responsibility: 'bought', supplier: 'tavcso.hu (Budapesti Tavcso Centrum)', unitPriceEur: Math.round(348700 / 1.27 / 400 * 100) / 100, stock: 'limited: 1 by courier, Budapest shop restocking (2026-11-25); 2 needed, ask the shop', source: 'https://tavcso.hu/termek/st136, 348 700 HUF incl. 27 % VAT (user 2026-11-25: the mirror comes from tavcso.hu)', note: 'the 50 cm Dobson secondary; arrives glued on the factory holder' }),
    item({ id: 'poc-camera', group: 'poc-parts', description: 'Sony a9 III, FE 600 mm F4 GM, 1.4x teleconverter', unit: 'set', responsibility: 'bought', supplier: 'LH (customer supplied)', unitPriceEur: 0, source: 'site-camera-fov', note: 'not in our scope' }),

    // Filter of the loop air to the tower: a cylindrical HEPA-type filter in the booster's funnel
    // (the funnel and the end cap are box prints, bom-defaults.js).
    item({
      id: 'filter-cyl', group: 'air-filter', description: 'Cylindrical HEPA-type filter D166 x 154 mm (pleated, with pre-filter) in the cup of the printed funnel on the booster, its open end on the foam ring in the cup, the far end closed by the printed cap', partNo: 'Philips FY0611/30 NanoProtect (Air Purifier 600 Series)',
      qtyPerUnit: 1, responsibility: 'bought', supplier: 'Alza.hu', unitPriceEur: Math.round((14190 / 1.27 / 400) * 100) / 100, stock: '4 in stock (search snapshot 2026-12-13, to confirm)', leadTime: 'days',
      source: 'search 2026-12-13: alza.hu 14 190 HUF incl. VAT; Philips AT 29.99 EUR incl. VAT; size 166 x 166 x 154 mm, 0.24 kg (Philips data sheet); bore not published', note: 'user 2026-12-13: a cylindrical filter, so the fan is not throttled; its pressure drop at the loop flow is not published (about 30 Pa estimated, to measure); not EN 1822 graded (Philips: 99.97 % of 0.003 um particles); not flame rated'
    }),
    item({
      id: 'filter-rod', group: 'air-filter', description: 'Filter tie rod: M6 A2 threaded rod 200 mm, wing nut and two washers (funnel spider to end cap)', unit: 'set',
      qtyPerUnit: 1, responsibility: 'bought', supplier: 'fastener stock', unitPriceEur: 3, source: 'estimate', note: 'length to set on the measured filter'
    })
  ];

  return { units: 2, items };
})();
