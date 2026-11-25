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
//                   (PPS-CF 1.3 g/cm3; walls drawn as printed, solid rings at the fill named) and
//                   about 14 g/h on the H2D with a 0.4 mm hardened nozzle; the filament itself is
//                   the one bought line 'filament-pps-cf'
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
  const print = (id, description, pieces, massG, note) => item({
    id, group: 'prints', description, unit: 'set', responsibility: 'us', supplier: 'own print (Bambu H2D)',
    print: { filament: 'PPS-CF', pieces, massG, hours: Math.round(massG / 14) }, note: note || ''
  });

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
    mi('mi-port-stubs', 'Port stubs, galvanised tube 76.1 x 2 (supply) and 60.3 x 2 (return)', 'tube laser'),
    mi('mi-limit-cam', 'Limit cam on the base disc', 'sheet laser'),
    mi('mi-platform', 'Rotating platform remade in laser-cut aluminium (the PoC one is printed, D323)', 'sheet laser (site-make-details)'),
    mi('mi-bearing-housing', '61840 bearing housing, turned aluminium, as the PoC', 'lathe'),
    mi('mi-brackets', 'Brackets of aluminium angle: limit switches, -TB3 rail bracket, outside probe arm', 'tube laser'),
    mi('mi-site-frame', 'Site base frame of 60 x 60 SHS with the climate unit cradle, galvanised', 'site context, own design not drawn yet'),
    mi('mi-sun-shield', 'Sun shield, 2 mm aluminium, white powder coat, on the four rear lugs of the box', 'site context'),

    // Glass and its seat.
    item({
      id: 'glass-pane', group: 'glass', description: 'Front pane: clear optical flat 6.6 x 6.6 in (167.6 mm) camera filter glass', partNo: 'Schneider 6.6x6.6 Optical Flat Clear (Adorama SR68120066)',
      responsibility: 'bought', supplier: 'Adorama', unitPriceEur: Math.round(282 * 0.92), stock: 'not shown', leadTime: '',
      source: 'adorama.com, 2026-11-25: 282 USD (10 % off); Formatt-Hitech 6.6x6.6 clear optical flat 214 USD at Hot Rod Cameras (availability on request); Tiffen 6.6x6.6 clear coated 385 USD at tiffen.com (sold out), 338.99 at Vocas (2 weeks)',
      note: 'thickness not stated in the listings: the seat is drawn for 8 mm (site-pane-66); check before ordering'
    }),
    item({
      id: 'glass-gasket', group: 'glass', description: 'Pane seat gasket, EPDM sponge tape about 10 x 3 mm, both faces of the pane', qtyPerUnit: 1.4, unit: 'm',
      responsibility: 'bought', supplier: '', unitPriceEur: 2, source: 'estimate, not searched', note: '2 x 0.67 m round the pane'
    }),

    // Insulation.
    item({
      id: 'lining-kflex-19', group: 'lining', description: 'K-Flex ST self-adhesive 19 mm (body tube 0.70 m2, head wall and lid 0.51, floor 0.08, window sleeve 0.03 = 1.31 m2, plus 20 % offcuts)',
      partNo: 'K-Flex ST SK 19 mm, 6 m2 roll', qtyPerUnit: 1.6, unit: 'm2', responsibility: 'bought', supplier: 'Kaufland.de / eBay',
      unitPriceEur: Math.round((75 / 1.19 / 6) * 100) / 100, stock: 'listed', leadTime: '',
      source: 'box-lining (DECISIONS): 6 m2 roll about 73-78 EUR incl. VAT', note: 'the box lining takes 1.55 m2 per box from the same material (box BOM): about 6.3 m2 for both units and boxes, two rolls'
    }),
    item({
      id: 'lining-adhesive', group: 'lining', description: 'K-Flex K-414 adhesive for seams and edges, 0.5 l', partNo: 'K-414 (850CL020002)', qtyPerUnit: 0.5, unit: 'can',
      responsibility: 'bought', supplier: 'Frigopartners', unitPriceEur: Math.round(NET(30.89, 0.21) * 100) / 100, stock: 'in stock', leadTime: '',
      source: 'frigopartners.com 30.89 EUR (in stock); aio.lv 22.49 EUR incl. taxes', note: 'one can for both units'
    }),

    // Prints (PPS-CF, see the filament line).
    print('print-riser', 'Supply riser duct, 2 mm walls: segment 1 (r 108..150 x 40 deg, 450 mm) split in two for the 325 mm build height, transition, step and top segments', 5, 600, 'drawn as four segments (site-riser-narrow); 462 cm3 of wall'),
    print('print-feed', 'Air-curtain feed: ring plenum r 160..180 x 95 (2 mm walls) in three 120 deg arcs, riser box and flat nozzle', 5, 610, 'the D360 ring does not fit the 350 x 320 bed in one piece; 470 cm3 of wall'),
    print('print-top-cap', 'Top cap ring r 165..173.5 x 30, four segments', 4, 160, '136 cm3 solid at 90 %'),
    print('print-head-rim', 'Head rim ring r 191.2..200.2 x 15, five segments, heat-set inserts for the head tube screws', 5, 220, '169 cm3, printed solid'),
    print('print-skirt-ring', 'Skirt ring r 185.8..200.9 x 30 in the skirt bottom, five segments', 5, 465, '550 cm3 at 65 % (4 walls, 40 % infill); outside duty'),
    print('print-window-pocket', 'Window pocket (rain hood, side walls, sill), 2 mm walls', 1, 30, 'outside duty'),
    print('print-port-flanges', 'Port stub flange pairs (supply D108, return D86), on EPDM gaskets', 4, 110, 'outside duty for the outer flanges'),
    print('print-loop', 'Cable loop hub (ring r 40..46) and post', 2, 75, ''),
    print('print-switch-brackets', 'Limit switch brackets (if not aluminium angle)', 2, 30, ''),
    print('print-camera-cradle', 'Camera cradle for the a9 III with the 1.4x teleconverter (remake of the PoC cradle)', 1, 200, 'design open (scan-open-cradle); mass estimated'),
    print('print-lens-clamp', 'Lens support clamp as the PoC', 1, 120, 'PoC design; mass estimated'),
    print('print-mirror-mount', 'Mirror mount and fixing plug as the PoC', 2, 350, 'PoC part; that it is printed is assumed, to confirm; mass estimated'),
    print('print-gearbox-spacer', 'Spacer on the gearbox output (PET-CF in the PoC)', 1, 40, ''),
    item({
      id: 'filament-pps-cf', group: 'prints', description: 'Bambu Lab PPS-CF filament, 1.75 mm, 0.75 kg spool: the print masses above (3.01 kg) plus 15 % for purge, brims and reprints',
      partNo: 'Bambu Lab PPS-CF black 0.75 kg', qtyPerUnit: 3.5, unit: 'kg', responsibility: 'bought', supplier: '3DJake (HU)',
      unitPriceEur: HUF(NET(69902, 0.27)), stock: '0 at 3DJake HU ("in stock from February 05"); Bambu EU store not readable', leadTime: 'restock',
      source: '3djake.com 2026-11-25: 52 426 HUF incl. VAT per 0.75 kg (69 902 HUF/kg)', note: 'about 215 h of printing per unit on one H2D'
    }),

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
      id: 'seal-epdm-sheet', group: 'seals', description: 'EPDM sheet 2 mm for the port flange gaskets (4) and the window frame gasket', qtyPerUnit: 0.25, unit: 'm2',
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

    // Hose and conduit (box to tower, about 150 mm between the stubs).
    item({
      id: 'hose', group: 'hose-conduit', description: 'Supply hose: PU spiral ducting ID 76', partNo: 'Prosiflex translucent PU ducting 76 mm ID, 5 m reel (RS 027-1397)',
      qtyPerUnit: 0.4, unit: 'm', responsibility: 'bought', supplier: 'RS', unitPriceEur: 7.36, stock: '',
      source: 'ie.rs-online.com: 36.78 EUR ex VAT per 5 m reel', note: 'one reel for both units; 0.15 m between the stubs plus the ends over the stubs'
    }),
    item({
      id: 'hose-insulation', group: 'hose-conduit', description: 'Hose insulation to OD 105: K-Flex ST tube about 13-15 mm wall for 76-80 mm, or 19 mm sheet offcut wrapped and taped', qtyPerUnit: 0.4, unit: 'm',
      responsibility: 'bought', supplier: '', unitPriceEur: 12, source: 'estimate: no 76 mm K-Flex tube price found', note: ''
    }),
    item({ id: 'hose-clamps', group: 'hose-conduit', description: 'Stainless worm-drive clamps for the hose ends', qtyPerUnit: 2, responsibility: 'bought', unitPriceEur: 2, source: 'estimate', note: '' }),
    item({
      id: 'conduit', group: 'hose-conduit', description: 'Return conduit NW 56 (cables and return air), polyamide corrugated', partNo: 'HellermannTyton 166-11109 (ID 56.3 mm)',
      qtyPerUnit: 0.4, unit: 'm', responsibility: 'bought', supplier: 'Buerklin', unitPriceEur: Math.round(NET(30.99, 0.19) * 100) / 100, stock: '',
      source: 'buerklin.com: 30.99 EUR/m incl. VAT at 1 m; Lapp SILVYN FPAS 67/56 21.92 EUR/m (on request)', note: ''
    }),
    item({ id: 'conduit-ends', group: 'hose-conduit', description: 'Conduit ends on the D62 box stub and the tower stub (fitting or printed adapter with clamp)', qtyPerUnit: 2, responsibility: 'bought', unitPriceEur: 8, source: 'estimate', note: 'type open' }),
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
    item({ id: 'bt5-outside', group: 'sensors', description: '-BT5 outside T/RH probe (SHT45 class, M12) in a passive multi-plate radiation shield about D120', responsibility: 'bought', unitPriceEur: 45, source: 'estimate: probe about 20 EUR, shield about 25 EUR', note: 'probe and shield not chosen; the M12 wall socket -XF1 is in the box BOM' }),

    // Drive chain and optics of the PoC, rebought for the new units.
    item({
      id: 'poc-bearing', group: 'poc-parts', description: '61840 deep groove ball bearing 200 x 250 x 24', partNo: 'SKF 61840 (or budget 6840 / 61840-EU)', responsibility: 'bought', supplier: 'RS / Simply Bearings',
      unitPriceEur: Math.round(97.66 * 1.17), stock: 'budget part in stock; SKF temporarily out of stock at RS',
      source: 'simplybearings.co.uk 61840-EU 97.66 GBP ex VAT; RS IE SKF 61840 MA 1013.82 EUR ex VAT (back order); RS BE SKF 61840 780.18 EUR (2024)', note: 'brand to decide'
    }),
    item({ id: 'poc-gearbox', group: 'poc-parts', description: 'ZXS20 gearbox with the cast-iron adapter, as the PoC', responsibility: 'bought', supplier: 'as the PoC purchase', unitPriceEur: null, source: 'not searched', note: '' }),
    item({ id: 'poc-motor', group: 'poc-parts', description: 'A6M60-400H2B1-M17 servo motor with brake', responsibility: 'bought', supplier: 'StepperOnline', unitPriceEur: 0, source: 'in the A6 servo kit line of the box BOM', note: 'listed here for the tower assembly only' }),
    item({ id: 'poc-motor-frame', group: 'poc-parts', description: 'Motor frame of 20 x 20 aluminium profiles with angles, as the PoC', unit: 'set', responsibility: 'bought', unitPriceEur: 30, source: 'estimate', note: 'lengths from the PoC model' }),
    item({ id: 'poc-mirror', group: 'poc-parts', description: '136 mm 45 deg mirror with its back boss, as the PoC (tested by the customer)', responsibility: 'bought', supplier: 'as the PoC purchase', unitPriceEur: null, source: 'not searched', note: '' }),
    item({ id: 'poc-camera', group: 'poc-parts', description: 'Sony a9 III, FE 600 mm F4 GM, 1.4x teleconverter', unit: 'set', responsibility: 'bought', supplier: 'LH (customer supplied)', unitPriceEur: 0, source: 'site-camera-fov', note: 'not in our scope' }),

    // Proposed: fine filter at the booster intake (box side of the loop).
    item({
      id: 'filter-mat', group: 'air-filter', description: 'Fine filter mat M5 (ISO ePM10 >= 50 %) 173 x 173 x 12 mm in a PPS cassette at the booster intake', partNo: 'Rittal SK 3181.100 (pack of 5)',
      qtyPerUnit: 0.2, unit: 'pack', responsibility: 'bought', supplier: 'Rittal distributor', unitPriceEur: null, stock: 'price on request (automa.net)',
      source: 'rittal spec sheet 3181100: F5/M5, 173 x 173 x 12, 5 pcs', proposal: true, note: 'one mat per unit, changed every 6 months: a pack lasts a unit 2.5 years'
    }),
    print('filter-cassette', 'Filter cassette and widened intake for the booster transition, 173 mm mat frame with a slide-out lid', 2, 120, 'proposal; space against -TA1 and duct D6 to check in cabinet.js')
  ];
  items.find((i) => i.id === 'filter-cassette').proposal = true;

  return { units: 2, items };
})();
