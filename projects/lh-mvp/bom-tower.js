window.Wiring = window.Wiring || {};

// Tower and site items of the Digitize R MVP for the BOM (state of 2026-12-15, the Metal Industry
// tower SW-MI-00024678 of 2026-12-11 with the 120 m3/h loop), per unit; two units are ordered.
// Responsibilities (user 2026-11-25): the electrical box and the climate unit by us (their items
// are in the box BOM, not here), the metalwork by Metal Industry as one line of 10000 EUR for the
// order (provisional, user 2026-12-15), the window frame and the mirror mount 2500 EUR with their
// delivery beside it, delivery, accommodation and installation on site 2500 EUR, the safety expert
// Safecon 4000 EUR, Mate Tibai 3000 EUR, glass, insulation and 3D printing by us.
//   responsibility  'us' (made by us: prints), 'metal-industry' (inside the Metal Industry line,
//                   no own price), 'bought' (bought-in part, priced)
//   unitPriceEur    net of VAT, converted with RATES; null when no price was found (source says so)
//   perOrder        the line is for the whole order of two units, not per unit: things bought as
//                   whole rolls, spools and cans count what has to be bought
//   print           for a print: { filament, pieces, massG, hours } estimated from the drawn volume
//                   (walls drawn as printed, solid rings at the fill named) at the filament's
//                   density and print rate on the H2D (FILAMENTS); the filament itself is the
//                   bought line 'filament-<name>' of its material
// Masses of the metal parts: volumes of the STEP export of 2026-12-14 (design-step) at 7.85 g/cm3
// (steel) and 2.7 g/cm3 (aluminium).
Wiring.bomTower = (function () {
  'use strict';

  // MNB middle rates of 2026-12-14: 368.13 HUF/EUR, 342.00 HUF/USD, 440.80 HUF/GBP.
  const RATES = { eurHuf: 368.13, usdHuf: 342, gbpHuf: 440.8 };
  const round2 = (v) => Math.round(v * 100) / 100;
  const HUF = (v) => round2(v / RATES.eurHuf);
  const GBP = (v) => HUF(v * RATES.gbpHuf);
  const NET = (gross, vat) => round2(gross / (1 + vat));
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
      qtyPerUnit: 1, unit: 'package', perOrder: true, responsibility: 'metal-industry', supplier: 'Metal Industry', unitPriceEur: 10000,
      source: 'user 2026-12-15: 8000 EUR is planned (contract draft), but they will ask for more: count with 10000 EUR net for now', note: 'PROVISIONAL until the Metal Industry quote; the lines marked ADDED are later than their file of 2026-12-11 or than the first figure: check that the quote has them; one line for the order of two units: do not multiply by the unit count'
    }),
    mi('mi-base', 'Base plate 450 x 450 x 15 (23.3 kg) with 4 x D24 anchor holes, and the main tube foot ring D418 x 10 (3.4 kg)', 'sheet laser, tapped holes'),
    mi('mi-main-tube', 'Main tube 368 x 10, 600 mm (50.6 kg): the two square openings of the MI file filled flush, new openings D147 (supply) and D122 (return), white powder coat', 'tube laser; the D122 opening cuts one M5 hole of the tube foot (structure-check-1); ADDED: holes for the prints (5 x D4.5), the stop blocks (4 x M8 clearance) and the cable exit'),
    mi('mi-port-stubs', 'Port stubs at the D147 and D122 openings: steel tube 127 x 2.5 (supply) and 101.6 x 2.5 (return), about 35 mm out with a rolled bead for the hose', 'ADDED; OPEN: the drawing has printed stubs in EPDM grommets with printed saddle flanges instead (print-fittings, print-saddles): one of the two, decided with the hose run between the box and the tower, which cannot be built as drawn (design-step)'),
    mi('mi-drive-mount', 'Motor deck D260 x 10 (3.4 kg) on four 20 x 20 posts (1.2 kg)', 'sheet laser, bar; tapped ends'),
    mi('mi-rotating', 'Rotating tube 203 x 8, 470 mm, machined, with its windows (15.0 kg), and its base disc D203 x 10 (2.1 kg) on the gearbox output', 'tube laser, lathe; ADDED: a slot in the disc for the cables'),
    mi('mi-camera-mounts', 'Camera holder (0.7 kg) and lens support (0.3 kg)', 'sheet laser, bending'),
    mi('mi-bearing-housing', '61840 bearing housing D368 x 34 (12.1 kg) with two kidney openings, and the ring on the inner race D266 x 5 (0.5 kg)', 'lathe; ADDED: 3 x M4 tapped for the manifold'),
    mi('mi-head-floor', 'Head floor D419 x 8 (5.6 kg) with two 3 mm plates under it, and the skirt r 187..197 x 50 (2.4 kg), white powder coat', 'sheet laser, tube; ADDED: 6 x M4 tapped for the gallery'),
    mi('mi-head-tube', 'Top cover tube 419 x 5, cut at 15 deg (12.7 kg) with the window opening 200 x 190 mm and 6 x D5.5, and the 3 mm roof (3.3 kg), white powder coat', 'tube laser, sheet laser, welding; the opening grows if the window block is reworked (design-step); 4 mm roof proposed for a 1 kN lean (structure-check-1)'),
    mi('mi-loop-cassette', 'Cable cassette round the gearbox: stainless hub ring r 61.5..64.5 (rolled) under the base disc, stainless tray on the motor deck (2 mm 1.4301 floor ring r 65.5..138, perforated; wall ring r 135.5..138, rolled, with a cable slot), clamp brackets', 'ADDED; sheet laser, rolling; in place of the MI cable buffer ring and bracket'),
    mi('mi-end-stops', 'End stops: steel stop dog on the rotating tube, two steel stop blocks in the main tube; limit cam ring of 5 mm stainless under the base disc (1.1 kg); two bent sensor brackets', 'ADDED; sheet laser, milled or sawn blocks; in place of the MI sensors, switch and cam plate'),
    mi('mi-baffle', 'Annulus baffle ring r 106..155 x 1.5 stainless on three bent brackets', 'ADDED; sheet laser'),
    mi('mi-site-frame', 'Site base frame of 60 x 60 SHS on four legs with 140 x 140 x 10 foot plates and the climate unit cradle, hot-dip galvanised', 'site context; wall thickness and weld details open'),
    mi('mi-sun-shield', 'Sun shield, 2 mm aluminium, flanged edges, white powder coat, on the four rear lugs of the box', 'site context; its roof needs hold-down spacers or posts against wind uplift (structure-check-1)'),
    // The window assembly (the only 3-axis CNC parts, user 2026-12-11) and the mirror mount: one
    // figure for the order.
    item({
      id: 'window-cnc', group: 'metalwork', description: 'Window frame and mirror mount for both units: window block (6082, 220 x 230 x 59 mm, 1.05 kg from 60 mm plate) and clamp frame (6082, 207 x 207 x 12 mm, 0.51 kg), 3-axis CNC; the mirror mount in the line below',
      unit: 'package', perOrder: true, responsibility: 'bought', supplier: 'quote needed', unitPriceEur: 2500, source: 'user 2026-12-15: 2500 EUR for the window frame and the mirror mount with delivery, on top of the Metal Industry line; no quote yet (STEP in CAD/air-fittings-step-2026-12-14)', note: 'BUDGET figure, one sum for both units; ask for the quote after the block\'s rework (its sides open through the convex face, six clamp screws have no material: design-step); maker and surface finish open'
    }),
    item({
      id: 'mi-mirror-mount', group: 'metalwork', description: 'Mirror mount ST136 mount 3 (user), shortened by 40 mm, aluminium (1.5 kg)', responsibility: 'bought', supplier: 'quote needed', unitPriceEur: 0,
      source: 'user 2026-12-15', note: 'in the 2500 EUR line of the window frame; after the user\'s file'
    }),
    item({
      id: 'window-break', group: 'glass', description: 'Thermal break of the window block: G10 / FR4 sheet 1.5 mm, 220 x 230 mm, and 6 G10 washers', unit: 'set', responsibility: 'bought', unitPriceEur: 10, source: 'estimate, not searched', note: ''
    }),

    // Glass and its seat.
    item({
      id: 'glass-pane', group: 'glass', description: 'Front pane: NiSi Cinema 6.6 x 6.6 in explosion-proof protector filter (167.64 x 167.64 mm, clear glass with a shatter-proof film)', partNo: 'NiSi NIC-66-EXP',
      responsibility: 'bought', supplier: 'open (AVLGear, Adorama, AbelCine in the US; digitec.ch)', unitPriceEur: 220, stock: 'to confirm', leadTime: '',
      source: 'user 2026-12-15: 220 EUR net each; avlgear.com 249 USD (search copy 2026-12-15)', note: 'the explosion-proof version (user 2026-12-15), not the plain Pure Clear of the PoC; TO CONFIRM before the window block is made: its thickness with the film (drawn 4 mm) and the film\'s effect on the image at 600 mm'
    }),
    item({
      id: 'glass-gasket', group: 'glass', description: 'EPDM sheet 1 mm for the pane seat gasket and the clamp gasket, and 1.5 mm for the thermal break', qtyPerUnit: 1, unit: 'set',
      responsibility: 'bought', supplier: '', unitPriceEur: 4, source: 'estimate, not searched', note: 'cut to shape from the window STEP'
    }),

    // Insulation.
    item({
      id: 'lining-19', group: 'lining', description: 'Self-adhesive elastomeric foam 19 mm, fire rated (EN 13501-1 B-s1,d0), the new tower (main tube 0.52 m2, head tube 0.23, under the roof 0.11 = 0.86 m2, plus 20 % offcuts; tower-fit.js fit-lining-*)',
      partNo: 'Kaimann Kaiflex KKplus s1 endless sheet, self-adhesive, 19 mm', qtyPerUnit: 1.0, unit: 'm2', responsibility: 'bought', supplier: 'quote needed',
      unitPriceEur: 30, stock: 'not confirmed', leadTime: '',
      source: 'no KKplus s1 price found (2026-12-12 and 2026-12-15): isolierhandel24.de sells the KKplus s3 19 mm self-adhesive at 99.95 EUR incl. VAT per 6 m2, Pohl KKplus sheets at 12-26 EUR/m2 by carton; estimate, quote from Kaimann or a distributor needed', note: 'the same sheet as the box lining (1.55 m2 per box): 5.1 m2 for both units, so one 6 m2 carton (insul-fire-class)'
    }),
    item({
      id: 'lining-adhesive', group: 'lining', description: 'K-Flex K-414 adhesive for seams and edges, 0.5 l', partNo: 'K-414 (850CL020002)', qtyPerUnit: 1, perOrder: true, unit: 'can',
      responsibility: 'bought', supplier: 'Frigopartners', unitPriceEur: NET(30.89, 0.21), stock: 'in stock', leadTime: '',
      source: 'frigopartners.com 30.89 EUR (in stock); aio.lv 22.49 EUR incl. taxes', note: 'one can for both units'
    }),

    // Prints (see the filament lines); the box prints are in the box BOM.
    print('print-fittings', 'Air fittings of the tower: supply Y with its stub and bulk spout, two branches in two pieces each, manifold, head gallery in three pieces, camera tube, return stub (cad/TOWER_FITGEN/pieces)', 11, 759, 'PC/ABS FR', 'volumes of the printed pieces; support material not counted'),
    print('print-saddles', 'Saddle flanges outside round the supply and return openings, 3 mm', 2, 102, 'ASA FR', 'outside; not needed with welded steel stubs (mi-port-stubs)'),
    print('print-optics-shroud', 'Optics shroud: an elbow round the light path from the lens front over the mirror to the window aperture, fixed to mount 3 by two tabs, its rim under the mirror edge, saw teeth 2 mm at 1.5 mm in the horizontal leg, rings in the half tube, two pairs of hooded gills, a skirt down round the lens into the camera tube (tower-shroud.js, tuned by tools/shroudgen-run.js)', 1, 372, 'PPS-CF', 'about 187 x 254 x 237 mm, likely printed in two pieces (the vertical leg with the skirt and the horizontal leg)'),
    item({ id: 'shroud-fixings', group: 'prints', description: 'Optics shroud fixings: 2 M3 heat-set inserts and M3 x 20 A2 screws through mount 3\'s side walls, 3 mm closed-cell EPDM foam strip for the gasket on the window clamp frame', unit: 'set', qtyPerUnit: 1, responsibility: 'bought', supplier: 'fastener stock', unitPriceEur: 4, source: 'estimate', note: 'the two holes in mount 3 drilled to the tabs on assembly' }),
    item({ id: 'paint-shroud', group: 'prints', description: 'Matt black 2K spray paint for the optics shroud (the stray light run: a third less scattered light on the lens front, 70 % less near its axis) (RAL 9005 matt, solvent 2K with its hardener in the can), two coats inside and out', partNo: 'HORNBACH 2K PRO spray paint matt RAL 9005, 400 ml (art. 10340507)', qtyPerUnit: 1, unit: 'can', perOrder: true, responsibility: 'bought', supplier: 'HORNBACH', unitPriceEur: NET(19.95, 0.19), stock: 'not shown (search 2026-12-13); not found on hornbach.hu', leadTime: '', source: 'search 2026-12-13: hornbach.de 19.95 EUR incl. VAT (also AT; CZ 459 CZK, RO 69.90 lei); 3.75 m2/l per coat, about 1.5 m2 per can', note: 'user 2026-12-13: paint, no flock; one can covers both shrouds (about 0.25 m2 each, two coats); cure fully (or 60 C) before fitting, so it does not outgas onto the optics' }),
    item({ id: 'primer-shroud', group: 'prints', description: 'Plastic adhesion primer under the shroud paint (PPS: sand P400, clean with IPA, one thin coat)', partNo: 'Motip plastic primer 400 ml, transparent', qtyPerUnit: 1, unit: 'can', perOrder: true, responsibility: 'bought', supplier: 'maxiscoot.com', unitPriceEur: NET(18.5, 0.19), stock: 'not shown (search 2026-12-13); no Hungarian listing found', leadTime: '', source: 'search 2026-12-13: maxiscoot.com 18.50 EUR incl. VAT', note: 'adhesion on PPS to try on a print offcut first' }),
    print('print-sun-hood', 'Sun hood in front of the window in place of the MI rain hood: a visor like a traffic light\'s, 220 mm out from the pane, open below, its top falling outwards, its sides shortening downwards, clear of the camera field, knife-edge baffles inside, a saddle flange on the head tube (tower-sunhood.js)', 2, 385, 'ASA FR', 'outside, in the sun; two pieces bolted at flanges (the 256 mm bed); matt white outside (no glint towards the taxiway), matt black inside'),
    item({ id: 'paint-hood-white', group: 'prints', description: 'Matt white paint for the sun hood outside (gloss under 10 GU at 60 deg: no glint towards the cockpits), on the plastic primer', partNo: 'matt white 2K spray, 400 ml (to choose)', qtyPerUnit: 1, unit: 'can', perOrder: true, responsibility: 'bought', supplier: 'to choose', unitPriceEur: 20, stock: 'to check', leadTime: '', source: 'estimate, as the black 2K can', note: 'the inside takes the shroud black (paint-shroud)' }),
    item({
      id: 'filament-pcabs', group: 'prints', description: 'PC/ABS FR V0 filament black 1.75 mm, 1 kg spool (UL 94 V-0, halogen free), tower and box prints of both units: 2 x (0.89 kg x 1.15 in the tower + 1.15 kg in the box) = 4.3 kg',
      partNo: 'Spectrum PC/ABS FR V0 Black 1 kg (SPC-81011)', qtyPerUnit: 5, perOrder: true, unit: 'spool', responsibility: 'bought', supplier: '3DJake (HU)',
      unitPriceEur: HUF(NET(14490, 0.27)), stock: '91 on 2026-12-12', leadTime: 'days',
      source: '3djake.hu 2026-12-12: 14 490 HUF incl. VAT per kg; print 240-265 C, bed 90-110 C', note: 'reprints beyond 15 % not counted'
    }),
    item({
      id: 'filament-asa-fr', group: 'prints', description: 'Flame retardant ASA filament 1.75 mm, 1 kg spool (UL 94 V-0, UV stable), the outside prints of both units: 2 x 0.52 kg plus 15 % = 1.2 kg',
      partNo: 'Spectrum FlameGuard ASA 275 1 kg (the sun hood in black, stock of the colour to check; seen: Blood Red SPC-81567)', qtyPerUnit: 2, perOrder: true, unit: 'spool', responsibility: 'bought', supplier: '3DJake (HU)',
      unitPriceEur: HUF(NET(16790, 0.27)), stock: '0 on 2026-12-12 (next delivery on its way)', leadTime: 'restock',
      source: '3djake.hu 2026-12-12: 16 790 HUF incl. VAT per kg', note: 'one spool if the stubs are welded steel and the saddles fall away'
    }),
    item({
      id: 'filament-pps-cf', group: 'prints', description: 'Bambu Lab PPS-CF black 1.75 mm, 0.75 kg spool (UL 94 V-0), both units: 2 x (shroud 0.48 kg + hose bulkhead, nut and booster seat 0.37 kg) plus 15 % = 2.0 kg',
      partNo: 'Bambu Lab PPS-CF black 0.75 kg', qtyPerUnit: 3, perOrder: true, unit: 'spool', responsibility: 'bought', supplier: 'filament2print (ES)',
      unitPriceEur: 110.74, stock: '16 (page read 2026-12-15)', leadTime: 'days',
      source: 'filament2print.com 2026-12-15: 110.74 EUR excl. VAT per 0.75 kg spool; 3DJake 130.99 USD excl. VAT, from 22 December', note: 'needs the hardened nozzle and drying; not for the AMS'
    }),

    // Cable cassette round the gearbox (cable-loop-gearbox, user 2026-12-14).
    item({
      id: 'loop-strip', group: 'cable-belt', description: 'Carrier strip of the cable band: 1.4310 spring steel strip 0.3 x 10 mm, straight, on edge between the two cables (the USB below, the trunk above; holds the band up and its shape in fast moves; stays when the cable is changed)',
      partNo: 'Federbandstahl 1.4310 0.3 x 10 mm (a 2 m length or a coil)', qtyPerUnit: 1.1, unit: 'm', responsibility: 'bought', supplier: 'eBay DE (1 m lengths); coils from Zapp or Bucher Stahl',
      unitPriceEur: NET(13.8, 0.19), stock: 'listed', source: 'ebay.de 2026-12-13: 13.80 EUR incl. VAT for 1000 mm of nichtrostend Federbandstahl (the 15 x 0.3 size; 10 x 0.3 in the same range, its price to check)', note: 'one piece of 1.1 m per unit (the 900 mm band and its ends): a 1 m length is too short, ask for a longer length or a coil'
    }),
    print('print-loop-clips', 'Cable band clips: about 21 per unit, capsule shaped (oval in plan, 5 mm along the band, noses 3 mm past the cables, rounded so neighbouring turns slide past each other), holding the USB, the strip and the trunk stacked, a foot on the floor, opening for a cable change', 21, 57, 'iglidur I150', 'iglidur on the stainless floor: the sliding pair igus designs it for'),
    item({
      id: 'print-budget', group: 'prints', description: '3D printing, on top of the filament lines: machine time, wear, test pieces and reprints, for both units',
      unit: 'package', perOrder: true, responsibility: 'us', supplier: 'own print (Bambu H2D)', unitPriceEur: 1200, source: 'user 2026-12-15: 1200 EUR more for printing', note: 'BUDGET figure'
    }),
    item({
      id: 'filament-iglidur', group: 'prints', description: 'igus iglidur I150-PF tribo filament 1.75 mm, 750 g: the cable band clips (about 0.15 kg for both units)',
      partNo: 'igus iglidur I150-PF-0175-0750', qtyPerUnit: 1, perOrder: true, unit: 'spool', responsibility: 'bought', supplier: 'RS Components',
      unitPriceEur: 75.13, stock: 'listed', source: 'ie.rs-online.com 2026-12-13: 75.13 EUR per 750 g spool (Belgium 74.57 excl. VAT)', note: 'one spool covers both units'
    }),
    item({ id: 'loop-clamps', group: 'cable-belt', description: 'Rubber-lined stainless P-clips for the cable band: two at each band end (hub ring, tray wall) and one at the camera holder', qtyPerUnit: 5, responsibility: 'bought', unitPriceEur: 1, source: 'estimate', note: 'size to the cables chosen' }),

    // Seals.
    item({
      id: 'seal-v-ring', group: 'seals', description: 'V-ring under the head floor, 350 VL R, NBR (mi-authority)', partNo: 'SKF 350 VL R', responsibility: 'bought', supplier: 'Klium (NL)',
      unitPriceEur: 71.86, stock: 'on order', leadTime: 'from 2026-12-24', source: 'klium.nl 2026-12-15: 71.86 EUR excl. VAT; RS DE 107.04 EUR excl. VAT', note: 'NBR swells little in kerosene but ages outdoors (ozone, UV): an FKM version or yearly check'
    }),
    item({
      id: 'seal-epdm-sheet', group: 'seals', description: 'EPDM sheet 2 mm for the manifold and gallery gaskets (about 0.25 m2 cut) and 10 mm EPDM for the two opening grommets', qtyPerUnit: 1, unit: 'set',
      responsibility: 'bought', supplier: '', unitPriceEur: 15, source: 'estimate, not searched', note: 'the grommets only with the printed stubs'
    }),
    item({
      id: 'seal-grommets', group: 'seals', description: 'Cable grommets (base disc slot, tray slot, main tube cable exit) and the sealing silicone of the print joints', qtyPerUnit: 1, unit: 'set', responsibility: 'bought', unitPriceEur: 10,
      source: 'estimate', note: ''
    }),

    // Moisture in the tower (user 2026-12-15, humidity-elmeko).
    item({
      id: 'drain-tower', group: 'seals', description: 'Drain with pressure compensation ELMEKO OUT-FIT OF-M25-W, M25 x 1.5, low in the side of the main tube: lets off water that gathers in the motor space', partNo: 'ELMEKO 74 OF25 W', responsibility: 'bought', supplier: 'ELMEKO',
      unitPriceEur: 68.5, stock: 'about 3-4 working days', leadTime: '3-4 working days', source: 'elmeko.de 2026-12-15: 68.50 EUR net, shipping extra', note: 'not drawn yet: an M25 hole with a flat face in the 10 mm tube wall by Metal Industry; it would sit under the 200 mm flood reserve'
    }),
    item({
      id: 'silica-cartridge', group: 'seals', description: 'Silica gel cartridge 40 g in an aluminium case with an indicator window, regenerated in an oven, 50 x 100 x 12 mm: one in the camera space, one dry to swap', partNo: 'Peli 1500D', qtyPerUnit: 2, responsibility: 'bought', supplier: 'Thomann',
      unitPriceEur: HUF(NET(9777, 0.27)), stock: 'shipped after 2-5 days (page read 2026-12-15)', leadTime: '2-5 days', source: 'thomannmusic.hu 2026-12-15: 9 777 HUF incl. VAT', note: 'for standstill, storage and transport: it takes about 10 g of water, the running loop brings in 20 to 70 g an hour; ELMEKO sells none; holder not drawn yet'
    }),

    // Fasteners: counts of the joints in the structural check (Calc/structure-2026-12-14) and the
    // prints' hole table; spares included.
    item({ id: 'fx-m4', group: 'fasteners', description: 'M4 A2 screws: gearbox to the motor deck (12), gearbox output (16), head floor to the rotating tube (12), prints (14), pane nozzle (2), window clamp frame (11)', qtyPerUnit: 75, responsibility: 'bought', unitPriceEur: 0.06, source: 'M4 x 12 A2 10 Ft gross (barkacsshop.hu, search 2026-12-15), with washers', note: 'the 16 of the gearbox output in the class KOFON states (usually 12.9: structure-check-1)' }),
    item({ id: 'fx-m5', group: 'fasteners', description: 'M5 A2 screws: main tube foot (12), bearing housing (12), base disc (12), head tube (15), window block (6), cam ring (8)', qtyPerUnit: 72, responsibility: 'bought', unitPriceEur: 0.07, source: 'M5 x 16 A2 9 Ft net (RETI, search 2026-12-15), with washers', note: '' }),
    item({ id: 'fx-m6-m8', group: 'fasteners', description: 'M8 A2 screws with washers: foot ring (12), posts (8), stop blocks (4); M6 for the stop dog (2) and its dowel pin', qtyPerUnit: 28, responsibility: 'bought', unitPriceEur: 0.3, source: 'M8 x 25 A2 69 Ft net (RETI, search 2026-12-15), with washers', note: 'the post screws with a controlled preload and thread locker (structure-check-1)' }),
    item({ id: 'fx-insert-m4', group: 'fasteners', description: 'Heat-set insert M4 for the print joints and the booster seat', qtyPerUnit: 12, responsibility: 'bought', supplier: 'TME (Tappex)', unitPriceEur: 0.25, source: 'estimate after the M5 price', note: '' }),
    item({ id: 'fx-buffers', group: 'fasteners', description: 'Polyurethane buffer D16 x 15 mm, about 90 Shore A, on the end stop blocks', qtyPerUnit: 2, responsibility: 'bought', unitPriceEur: 3, source: 'estimate, not searched', note: '' }),
    item({
      id: 'anchor-rods', group: 'fasteners', description: 'Anchors: threaded rod 8.8 galvanised, 4 x M20 (tower, about 0.35 m each) and 16 x M12 (base frame, about 0.22 m each): 2 x 1 m M20 and 4 x 1 m M12, with 16 M20 and 64 M12 nuts and washers', unit: 'set',
      responsibility: 'bought', supplier: 'argep.hu listings', unitPriceEur: 40, source: 'argep.hu 2026-12-15: M20 8.8 1 m 2 645 HUF gross (5.66 EUR net); M12 rods, nuts and washers estimated', note: 'embedment open: the site surface decides it (site-anchors)'
    }),
    item({
      id: 'anchor-mortar', group: 'fasteners', description: 'Injection mortar for the anchors, 300 ml with mixers (fischer FIS V class)', partNo: 'fischer FIS VL 300 T or FIS V Zero 300 T', qtyPerUnit: 3, unit: 'cartridge',
      responsibility: 'bought', supplier: 'Bauhaus (DE)', unitPriceEur: NET(17.95, 0.19), source: 'bauhaus.info 2026-12-15: 17.95 EUR incl. VAT per 300 ml; aio.lv FIS V Plus 28.99 EUR', note: 'count estimated for 20 rods'
    }),
    item({ id: 'fx-bond', group: 'fasteners', description: 'Bond point: M8 x 25 A4, lock nut, two serrated washers', qtyPerUnit: 1, unit: 'set', responsibility: 'bought', unitPriceEur: 1.5, source: 'estimate', note: 'tower-bond-point' }),

    // Bonding.
    item({
      id: 'bond-braid', group: 'bonding', description: 'Tinned copper flat braid 16 mm2: across the head joint, the base joint and the rotating joint',
      qtyPerUnit: 2.6, unit: 'm', partNo: 'Farnell FTCB20-16 or nVent ERIFLEX 557240 class', responsibility: 'bought', supplier: 'Farnell', unitPriceEur: 6,
      source: 'price estimate: no listed price found (Farnell FTCB20-16, 150 m coil; nVent 557240)', note: 'the braid across the rotation beside the cable cassette is not drawn yet; the 6 mm2 conductor to the box is wire 78 of the box cable list'
    }),
    item({ id: 'bond-lugs', group: 'bonding', description: 'Crimp ring lugs 16 mm2 (M5, M6, M8)', qtyPerUnit: 14, responsibility: 'bought', unitPriceEur: 0.4, source: 'estimate', note: '' }),

    // Supply hose and return hose (box to tower, the loop sized for 120 m3/h, user 2026-12-14):
    // each over a spigot at each end; the cables to the tower in their own conduit. The run
    // between the stubs cannot be built as drawn (design-step, finding 1).
    item({
      id: 'hose', group: 'hose-conduit', description: 'Supply hose DN 125: flexible ventilation ducting ID 125, wire-reinforced, 6 m roll', partNo: 'STERR CFD125_6',
      qtyPerUnit: 1, perOrder: true, unit: 'roll', responsibility: 'bought', supplier: 'sterr.hu', unitPriceEur: HUF(NET(8730, 0.27)), stock: 'to confirm', leadTime: '',
      source: 'between its neighbours at sterr.hu 2026-12-15 (6 m rolls, gross): CFD080_6 7 681 Ft, CFD150_6 9 313 Ft, both in stock; climaled.fr 10 m insulated 66 EUR', note: 'one roll for both units (about 0.4 m each); its material is given as PVC or as aluminium/polyester, to confirm; the run to redraw first'
    }),
    item({
      id: 'hose-clamps', group: 'hose-conduit', description: 'Hose clamps 110-130 mm, 12 mm band, stainless W4, one at each supply hose end', partNo: 'NORMA TORRO 110-130/12 W4',
      qtyPerUnit: 2, responsibility: 'bought', supplier: 'hcl-clamping.eu', unitPriceEur: 5.64, stock: '100 (search 2026-12-15)',
      source: 'hcl-clamping.eu 5.64 EUR (search 2026-12-15, VAT status not shown)', note: 'W4 for the outside'
    }),
    item({
      id: 'hose-insulation', group: 'hose-conduit', description: 'Supply hose insulation: Armaflex Ultima tube 13 mm for 133 mm (BL-s1,d0), slit over the hose and taped', partNo: 'Armacell Armaflex Ultima 13 x 133',
      qtyPerUnit: 0.4, unit: 'm', responsibility: 'bought', supplier: 'Onninen / Ahlsell (quote)', unitPriceEur: 30, stock: 'to check',
      source: 'estimate after the 13 x 89 tube (about 20 EUR/m)', note: 'outdoors: two coats of Armafinish 99 (insulation-uv)'
    }),
    item({
      id: 'return-hose', group: 'hose-conduit', description: 'Return hose DN 100 (air only): flexible ducting ID 100, OD 103, aluminium/polyester/PVC, -30..+140 C, 10 m roll', partNo: 'STERR CFD100_10',
      qtyPerUnit: 1, perOrder: true, unit: 'roll', responsibility: 'bought', supplier: 'sterr.hu', unitPriceEur: HUF(NET(8161, 0.27)), stock: 'in stock on the page the user linked (2026-12-08)',
      source: 'the user\'s link 2026-12-08: 8 161 Ft per 10 m', note: 'one roll for both units (about 0.7 m each); the run to redraw first'
    }),
    item({
      id: 'return-hose-clamps', group: 'hose-conduit', description: 'Hose clamps 90-110 mm, 12 mm band, stainless W4, one at each return hose end', partNo: 'NORMA TORRO 90-110/12 W4',
      qtyPerUnit: 2, responsibility: 'bought', supplier: 'hcl-clamping.eu', unitPriceEur: 4.9, stock: '0 (search 2026-12-15)', source: 'hcl-clamping.eu 4.90 EUR (search 2026-12-15, VAT status not shown); also NORMA shop', note: ''
    }),
    item({
      id: 'return-insulation', group: 'hose-conduit', description: 'Return hose insulation: Armaflex Ultima tube 13 mm for 108 mm (BL-s1,d0), slit over the hose and taped', partNo: 'Armacell Armaflex Ultima 13 x 108',
      qtyPerUnit: 0.6, unit: 'm', responsibility: 'bought', supplier: 'Onninen / Ahlsell (quote)', unitPriceEur: 25, stock: 'to check', source: 'estimate after the 13 x 89 tube', note: 'insul-outside'
    }),
    item({
      id: 'cable-conduit', group: 'hose-conduit', description: 'Cable conduit NW 48 for the tower cables (16 cables, about 27 % fill, 33 % with a quarter spare; link-sizing), polyamide corrugated, with two IP68 fittings', partNo: 'HellermannTyton HG-SW54 and its fittings',
      qtyPerUnit: 1, unit: 'set', responsibility: 'bought', supplier: 'Buerklin / HellermannTyton distributor', unitPriceEur: 45, stock: 'to check',
      source: 'estimate: conduit 54 mm PA6 NW 48 31.94 GBP net per 10 m reel (Voltimum, search 2026-12-15), the rest for two fittings per unit, not searched', note: 'from the box wall to the tower\'s cable entry at phi 85 (tower-loop.js); its route and the box entry to draw'
    }),
    item({
      id: 'insulation-uv', group: 'hose-conduit', description: 'UV protection of the outside insulation: Armafinish 99 white, two coats (the maker\'s rule for Armaflex outdoors)', partNo: 'Armacell Armafinish 99 white, 2.5 l',
      qtyPerUnit: 1, unit: 'can', perOrder: true, responsibility: 'bought', supplier: 'pipelagging.com (UK)', unitPriceEur: GBP(95.03), stock: 'to check',
      source: 'pipelagging.com: 95.03 GBP ex VAT (white 2.5 l); grey 91.82 GBP elsewhere', note: 'far more than the two short runs need: an aluminium foil tape cladding would also do, cheaper'
    }),
    item({ id: 'braid-sleeve', group: 'hose-conduit', description: 'Tinned copper braid sleeve 25 mm over the tower signal cables in the cable conduit', qtyPerUnit: 0.6, unit: 'm', responsibility: 'bought', unitPriceEur: 5, source: 'emc-braid (DECISIONS): about 5 EUR/m', note: 'bonded at the box wall (SK 35-D, box BOM) and at the tower entry' }),

    // Sensors, heaters and the camera supply in the tower. The small sensors sit on own boards on a
    // CAN bus (user 2026-12-15).
    item({
      id: 'sensor-boards', group: 'sensors', description: 'Sensor boards of both units: own small PCBs with their microcontroller and CAN interface, parts and assembly, with the T/RH (SHT45 class) and the differential pressure sensors (SDP810 class)',
      unit: 'package', perOrder: true, responsibility: 'bought', supplier: 'JLCPCB / LCSC', unitPriceEur: 600, source: 'user 2026-12-15: 600 EUR for the sensor PCBs', note: 'BUDGET figure, taken as one sum for both units with the sensors on them; boards to design (tower-sensing)'
    }),
    item({
      id: 'can-cable', group: 'sensors', description: 'CAN bus cable to the sensor boards: M12 A-coded 5-pole plug to socket, shielded, PUR, 5 m; power and bus in one cable, also the trunk of the cable band', partNo: 'Phoenix Contact SAC-5P-M12MS/5,0-920/M12FS (1507560)', responsibility: 'bought', supplier: 'RS (803-6833)',
      unitPriceEur: 90.2, stock: 'to confirm', source: 'ie.rs-online.com 90.20 EUR ex VAT; Buerklin 82.76 EUR, VAT status not clear (search 2026-12-15); by the metre igus CFBUS.PUR.022 9.49 GBP on a 100 m reel', note: 'one per unit, cut at the first board; its diameter (6.5 mm drawn) and its bending life in the cassette to confirm'
    }),
    item({ id: 'sense-tube', group: 'sensors', description: 'Silicone tube 3 x 5 mm for the pressure sensors, 4 m', unit: 'set', responsibility: 'bought', unitPriceEur: 5, source: 'estimate, not searched', note: '' }),
    item({
      id: 'bt3-trh', group: 'sensors', description: '-BT3 T/RH probe, motor space: SHT45 class with filter membrane, I2C, M12 A-coded 4-pin', responsibility: 'bought', supplier: '',
      unitPriceEur: 0, source: 'user 2026-12-15 (sensor boards)', note: 'on a sensor board: in the sensor-boards line'
    }),
    item({
      id: 'bt8-ntc-motor', group: 'sensors', description: '-BT8 NTC 10k ring lug M5 on the motor / gearbox', partNo: 'Vishay NTCALUG54A103G351A', responsibility: 'bought', supplier: 'Farnell (3105422)',
      unitPriceEur: GBP(3.33), stock: '456 in stock', source: 'uk.farnell.com: 3.33 GBP ex VAT', note: ''
    }),
    item({ id: 'bt9-ntc-camera', group: 'sensors', description: '-BT9 NTC 10k on the camera body (ring lug or adhesive)', responsibility: 'bought', unitPriceEur: 4, source: 'estimate after the ring lug price', note: 'type open' }),
    item({ id: 'bt10-ntc-pane', group: 'sensors', description: '-BT10 NTC 10k thin-film / foil bonded to the inner pane outside the field of view', responsibility: 'bought', unitPriceEur: 6, source: 'estimate', note: 'type open' }),
    item({ id: 'bt11-ntc-sun', group: 'sensors', description: '-BT11 NTC 10k on a sun-exposed surface (optional)', responsibility: 'bought', unitPriceEur: 4, source: 'estimate', note: 'whether it is fitted is open' }),
    item({
      id: 'bg1-bg2', group: 'sensors', description: '-BG1 / -BG2 inductive limit switches M12, PNP NC, 10-30 V DC', partNo: 'Omron E2E-X8MB212-M1 (PNP NC, M12 connector)', qtyPerUnit: 2,
      responsibility: 'bought', supplier: 'DigiKey', unitPriceEur: 63.87, stock: '1 + 95 factory', source: 'digikey.at: 63.87 EUR at 1; Leuze IS 212MM/4NC-4E0-S12 72.42 USD', note: 'cheaper: Omron E2B-M12KS04-M1-B2, 29.73 USD at DigiKey NL, 411 at Newark (2026-12-15), but its 4 mm range leaves little over the 2 mm gap on the stainless cam ring'
    }),
    item({
      id: 'eb2-ptc', group: 'sensors', description: '-EB2 window heater, self-regulating PTC 24 V 10-20 W on the frame seat (drawn 60 x 12 x 12)', responsibility: 'bought', supplier: '',
      unitPriceEur: 15.68, source: 'digikey.fr 2026-12-15 (search): European Thermodynamics HP03-1/04-12/24ET, 24 V 20 W, 62 x 38 x 8.5 mm, 15.68 EUR; DBK FG800002 24 V 15 W, 50 mm, 16.46 EUR at RS IE; the STEGO CSK 060 24 V 20 W (06030.1-00, TME 36.51 EUR net, 4 in stock; RS IE 49.28 EUR, 13 in stock) sized fuse F09 but is 98 x 38 x 75 mm and does not fit the frame seat',
      note: 'type open; its place in the recessed window block to draw'
    }),
    item({ id: 'eb2-thermostat', group: 'sensors', description: '-EB2 bimetal thermostat D14 (snap disc) beside the pane', responsibility: 'bought', unitPriceEur: 3, source: 'estimate', note: 'type and switching point open' }),
    item({
      id: 'tb3', group: 'sensors', description: '-TB3 camera supply as in the PoC: D-Tap to NP-FZ100 dummy battery with its built-in converter, fed 12 V from -KF2 X10 (camera-usb)', partNo: 'K&F Concept KF28.0151', responsibility: 'bought', supplier: 'syntex.tv (CZ/HU)',
      unitPriceEur: 27.27, stock: 'Prague more than 5, Budapest 1 (2026-12-15)', leadTime: 'days', source: 'syntex.tv 2026-12-15: 33 EUR incl. VAT, 27.27 EUR net', note: 'the D-Tap end replaced by the -WD3 cable'
    }),

    // Drive chain and optics.
    item({
      id: 'drive-bearing', group: 'poc-parts', description: '61840-2RS deep groove ball bearing, sealed both sides, 200 x 250 x 24 (the PoC bearing)', partNo: 'NEU 61840 2RS',
      responsibility: 'bought', supplier: 'csapagybolt.webshopod.hu or rolling.hu', unitPriceEur: HUF(30000), stock: 'Erd (rolling.hu, search copy)', leadTime: '',
      source: 'user 2026-12-15: 30 000 HUF each; rolling.hu NEU 61840 2RS 29 630 Ft in a search copy of 2026-12-15 (another copy 35 778 Ft; VAT status not shown); 123kugellager.de 140.85 EUR, 1 in stock; 123bearing ZEN 271.66 USD, 10 in stock', note: 'site-bearing-2rs'
    }),
    item({
      id: 'drive-gearbox', group: 'poc-parts', description: 'Strain wave gear KOFON KBG-HF-25, size 25 as in the Metal Industry file, ratio 1:100 (structure-check-1)', partNo: 'KOFON KBG-HF-25-100', responsibility: 'bought', supplier: 'Power Belt (HU, KOFON distributor)', unitPriceEur: HUF(220000),
      source: 'user 2026-12-15: 220 000 HUF net each', note: 'to clear with the order: the input register (D70 G7) against the motor\'s D50 flange (adapter flange), backlash, the output bearing\'s load, the output screws\' class and torque'
    }),
    item({
      id: 'drive-motor', group: 'poc-parts', description: '-MA1 servo motor 400 W, 60 mm flange, 23 bit absolute encoder, no brake, IP67', partNo: 'Leadshine ELM1H-0400MA60F', responsibility: 'bought', supplier: 'Variometrum (HU)',
      unitPriceEur: HUF(35000), stock: '9 (page read 2026-12-15)', leadTime: '1-5 working days', source: 'user 2026-12-15: 35 000 HUF net each; variometrum.eu 2026-12-15: 38 000 HUF net', note: 'the motor of the Metal Industry file; its drive EL8-EC400F is -TA1 in the box BOM'
    }),
    item({ id: 'poc-mirror', group: 'poc-parts', description: 'SkyWatcher 136 mm minor-axis Newton secondary mirror, glued on its factory holder, as the PoC (tested by the customer)', partNo: 'st136', responsibility: 'bought', supplier: 'tavcso.hu (Budapesti Tavcso Centrum)', unitPriceEur: HUF(NET(360000, 0.27)), stock: '1 by courier, Budapest shop restocking (page read 2026-12-15); 2 needed', source: 'user 2026-12-15: 360 000 HUF incl. 27 % VAT each (283 465 net); https://tavcso.hu/termek/st136 2026-12-15: 348 700 HUF incl. VAT', note: 'the 50 cm Dobson secondary; arrives glued on the factory holder; ask the shop for the second piece' }),
    item({ id: 'poc-camera', group: 'poc-parts', description: 'Sony a9 III, FE 600 mm F4 GM, 1.4x teleconverter', unit: 'set', responsibility: 'bought', supplier: 'LH (customer supplied)', unitPriceEur: 0, source: 'site-camera-fov', note: 'not in our scope' }),

    // Filter of the loop air to the tower: a cylindrical HEPA-type filter in the booster's funnel
    // (the funnel and the end cap are box prints, bom-defaults.js).
    item({
      id: 'filter-cyl', group: 'air-filter', description: 'Cylindrical HEPA-type filter D166 x 154 mm (pleated, with pre-filter) in the cup of the printed funnel on the booster, its open end on the foam ring in the cup, the far end closed by the printed cap', partNo: 'Philips FY0611/30 NanoProtect (Air Purifier 600 Series)',
      qtyPerUnit: 1, responsibility: 'bought', supplier: 'fizz.hu', unitPriceEur: HUF(NET(12775, 0.27)), stock: 'in stock (search 2026-12-15)', leadTime: 'days',
      source: 'search 2026-12-15: fizz.hu 12 775 HUF, aqua.hu 12 760, MediaMarkt 13 899, all incl. VAT; size 166 x 166 x 154 mm, 0.24 kg (Philips data sheet); bore not published', note: 'user 2026-12-13: a cylindrical filter, so the fan is not throttled; its pressure drop at the loop flow is not published (about 105 Pa estimated at 120 m3/h, to measure); not EN 1822 graded; not flame rated; a wear part: spares to agree'
    }),
    item({
      id: 'filter-rod', group: 'air-filter', description: 'Filter tie rod: M6 A2 threaded rod 200 mm, wing nut and two washers (funnel spider to end cap); foam ring and silicone gaskets of the booster', unit: 'set',
      qtyPerUnit: 1, responsibility: 'bought', supplier: 'fastener stock', unitPriceEur: 6, source: 'estimate', note: 'length to set on the measured filter'
    }),

    // Delivery, work on site and the outside safety expert, one figure each for the order.
    item({
      id: 'site-install', group: 'site-work', description: 'Delivery to the site, accommodation and installation of both units',
      unit: 'package', perOrder: true, responsibility: 'bought', supplier: 'IO Builder', unitPriceEur: 2500, source: 'user 2026-12-15: 2500 EUR', note: 'BUDGET figure, one sum for both units'
    }),
    item({
      id: 'safecon', group: 'site-work', description: 'Safecon: machine safety expert for the CE conformity of the MVP',
      unit: 'package', perOrder: true, responsibility: 'bought', supplier: 'Safecon', unitPriceEur: 4000, source: 'user 2026-12-15: 4000 EUR', note: 'taken as net and as one sum for both units'
    }),
    item({
      id: 'design-mate', group: 'site-work', description: 'Mate Tibai: mechanical design, help with assembly and installation, testing (the MVP part of the contract draft)',
      unit: 'package', perOrder: true, responsibility: 'bought', supplier: 'Mate Tibai', unitPriceEur: 3000, source: 'user 2026-12-15: 3000 EUR for the MVP; contract draft: 3000 EUR + VAT for the two units beside the PoC part', note: 'one sum for both units'
    })
  ];

  return { units: 2, rates: RATES, items };
})();
