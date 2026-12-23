window.Wiring = window.Wiring || {};

// Cost and procurement BOM of the Digitize R MVP for two units (state of 2026-12-15). Placement
// layout: no conductor is routed, so the wire and cable quantities are estimates (engine) and
// not order quantities. Responsibilities (user 2026-11-25): the electrical box complete and the
// climate unit by IO Builder; the metalwork by Metal Industry, 10000 EUR for both units together
// (provisional, user 2026-12-15); glass, insulation and 3D printing by IO Builder. The tower and site items
// come from bom-tower.js (Wiring.bomTower); the router -TF1, the Orin -KF5 and the camera are supplied by LH.
// Prices are net of VAT: a row keeps the currency of its source (Hungarian shop prices in HUF,
// gross ones through ftGross), USD and GBP sources convert with the tower BOM's rates (MNB middle
// rates of 2026-12-14). Quantities are per unit; perOrder rows count once for the order, whole
// rolls, packs and spools included.
Wiring.bomDefaults = (function () {
  'use strict';

  const tower = Wiring.bomTower || { units: 2, items: [] };
  const eur = (price, o) => Object.assign({ price, currency: 'EUR' }, o);
  const huf = (price, o) => Object.assign({ price, currency: 'HUF' }, o);
  const RATES = tower.rates || { eurHuf: 368.13, usdHuf: 342, gbpHuf: 440.8 };
  const round2 = (v) => Math.round(v * 100) / 100;
  const usd = (v) => round2((v * RATES.usdHuf) / RATES.eurHuf);
  const gbp = (v) => round2((v * RATES.gbpHuf) / RATES.eurHuf);
  // A Hungarian shop's gross price (27 % VAT) as a net HUF row.
  const ftGross = (v, o) => huf(round2(v / 1.27), o);
  // Wire and cable estimates (placement layout): metres per unit, not an order quantity.
  const est = (qty, o) => Object.assign({ qty, estimate: true }, o);

  // Cable prices per metre (net EUR) and their sources, shared by the cable rows below.
  const CABLE = {
    ysly2x075: huf(117.5, { mfrPart: 'YSLY-OZ 2 x 0.75', supplier: 'ZS-VILL', url: 'https://zsvill.hu/kabelek-vezetekek/kabelek/vezerlokabelek/ysly-oz-2x075-vezerlokabel', stock: 'external stock (2026-10-14)', source: 'lh-poc BOM, per metre' }),
    h05vk05: huf(48, { mfrPart: 'MCSKH (H05V-K) 1 x 0.5', supplier: 'ZS-VILL', url: 'https://zsvill.hu/kabelek--vezetekek/mcskh-1x0-5-sarga', source: 'lh-poc BOM, per metre' }),
    liycy4x025: huf(304, { mfrPart: 'Helukabel LiYCY 4 x 0.25 (18191521)', supplier: 'HESTORE', url: 'https://www.hestore.hu/prod_10050486.html', stock: 'more than 450 m in 3 working days', source: 'HESTORE 483 Ft net per m at 1 m, about 304 Ft from 5 m, 276 Ft from 10 m (2026-11-25)' }),
    liycy2x025: eur(1.14, { mfrPart: 'LiYCY 2 x 0.25 grey (Buerklin 94F3230)', supplier: 'Buerklin', url: 'https://www.buerklin.com/en/control-cable-shielded/p/94f3230', stock: '1424 m', source: 'buerklin.com about 1.14 EUR per m, 10 m minimum, VAT status not confirmed (2026-11-25)' }),
    h05vvf3g15: ftGross(339, { mfrPart: 'H05VV-F 3G1.5 black', supplier: 'Lumenet', url: 'https://lumenet.hu/shop_search.php?search=H05VV-F%203x1%2C5', stock: 'more than 1000 m', source: 'Lumenet 339 Ft gross per m (2026-11-25)' }),
    h05vvf2x15: ftGross(235, { mfrPart: 'H05VV-F 2 x 1.5 white', supplier: 'Lumenet', stock: 'more than 1000 m', source: 'Lumenet 235 Ft gross per m (2026-11-25)' }),
    h07rnf3g25: ftGross(1009, { mfrPart: 'H07RN-F 3G2.5', supplier: 'Lumenet', url: 'https://lumenet.hu/shop_search.php?search=H07RN-F%203x2%2C5', stock: 'more than 200 m', source: 'Lumenet 1 009 Ft gross per m (2026-11-25)' }),
    busld: eur(gbp(1.97), { mfrPart: 'Lapp UNITRONIC BUS LD 2 x 2 x 0.22 (2170204)', supplier: 'Rapid Online (UK)', url: 'https://www.rapidonline.com/lapp-2170204-unitronic-bus-ld-violet-bus-cable-2-x-2-x-0-22mm-63-5736', stock: 'back order', leadTime: '6 weeks', source: 'Rapid 1.97 GBP net per m from 3 m (2026-11-25); Buerklin about 2.64-3.02 EUR per m, about 15 100 m in 7 days' }),
    cat6a1: ftGross(2230, { mfrPart: 'Legrand LCS3 Cat 6A S/FTP LSZH patch cable 1 m (051866)', supplier: 'Lumenet', url: 'https://lumenet.hu/legrand-patch-kabel-cat6a-s-ftp-lszh-1m-zold-d6-2mm-lcs3-leg051866', stock: 'supplier stock, ships fast', source: 'Lumenet 2 230 Ft gross (2026-11-25)' }),
    cat6a2: ftGross(2043, { mfrPart: 'Legrand LCS3 Cat 6A S/FTP LSZH patch cable 2 m (051552)', supplier: 'Lumenet', url: 'https://lumenet.hu/legrand-patch-kabel-cat6a-s-ftp-lszh-2-meter-lcs3-leg051552', stock: 'supplier stock, ships fast', source: 'Lumenet 2 043 Ft gross (2026-11-25)' })
  };
  // A cable row: the estimate per unit with the price of its cable type.
  const cable = (qty, type, o) => Object.assign(est(qty), CABLE[type], o);
  const kit = (note) => ({ price: 0, currency: 'EUR', note });
  const LEADSHINE_LENGTH = 'length to confirm with the order: about 3 m needed from the box to the motor space (Leadshine sells 1.5 to 15 m)';

  // Single-core wire: about 0.7 m per wire plus 20 %, at least 2 m (no routes yet).
  const WIRE = (price, o) => est(o.qty, Object.assign({ price, currency: 'HUF', supplier: 'ZS-VILL', source: 'lh-poc BOM (ZS-VILL, per metre, 2026-10-14)' }, o));

  // Tower and site items: their group becomes a category, their responsibility one of ours
  // (glass, insulation and prints are IO Builder's own work; LH supplies the camera).
  const TOWER_GROUPS = {
    metalwork: 'Tower: metalwork', glass: 'Tower: glass', lining: 'Tower: insulation', prints: 'Tower: 3D prints',
    seals: 'Tower: seals', fasteners: 'Tower: fasteners', bonding: 'Tower: bonding', 'hose-conduit': 'Tower: hose and conduit', 'cable-belt': 'Tower: cable cassette',
    sensors: 'Tower: sensors and heaters', 'poc-parts': 'Tower: drive chain and optics', 'air-filter': 'Tower: air filter (proposal)',
    'site-work': 'Delivery, installation and services'
  };
  const OWN_WORK = ['glass', 'lining', 'prints'];
  function towerResponsibility(it) {
    if (it.responsibility === 'metal-industry') return 'metal-industry';
    if (/^LH\b/.test(it.supplier || '')) return 'customer';
    if (it.group === 'site-work') return 'site-work';
    return OWN_WORK.includes(it.group) ? 'us' : 'bought';
  }
  function towerSpec(it) {
    const p = it.print;
    const print = p ? `${p.filament}, ${p.pieces} pieces, about ${p.massG} g, about ${p.hours} h` : '';
    return [it.partNo, print, it.proposal ? 'proposal, not in the drawing yet' : ''].filter(Boolean).join('; ');
  }
  const towerExtras = tower.items.map((it) => ({
    id: `tower-${it.id}`, group: TOWER_GROUPS[it.group] || `Tower: ${it.group}`, item: it.description, spec: towerSpec(it),
    qty: it.qtyPerUnit, unit: it.unit === 'pc' ? 'pcs' : it.unit
  }));
  const towerRows = {};
  tower.items.forEach((it) => {
    const mi = it.responsibility === 'metal-industry';
    // A print's material is the filament line; the print time is own work.
    const printed = !!it.print && it.unitPriceEur === null;
    towerRows[`extra:tower-${it.id}`] = {
      mfrPart: it.partNo || '', supplier: it.supplier || '', responsibility: towerResponsibility(it), perOrder: !!it.perOrder,
      // Metal Industry parts without an own price are inside its package line.
      price: it.unitPriceEur === null && (mi || printed) ? 0 : it.unitPriceEur, currency: 'EUR',
      stock: it.stock || '', leadTime: it.leadTime || '', source: it.source || '',
      note: [mi && it.unitPriceEur === null ? 'in the Metal Industry package line' : '', printed ? 'material in its filament line (PC/ABS FR, FR ASA or PPS-CF); the print time is own work' : '',
        it.note]
        .filter(Boolean).join('; ')
    };
  });

  return {
    rate: RATES.eurHuf,
    usdRate: RATES.usdHuf,
    vat: 0.27,
    units: tower.units || 2,
    groupBy: 'responsibility',
    procurementColumns: true,
    displayCurrency: 'EUR',
    // Rows from the drawing belong to the box unless their row says otherwise.
    responsibility: 'box',
    responsibilities: [
      { id: 'box', title: 'IO Builder: electrical box and climate unit' },
      { id: 'metal-industry', title: 'Metal Industry: metalwork (10000 EUR for both units, provisional)' },
      { id: 'us', title: 'IO Builder: glass, insulation and 3D prints' },
      { id: 'bought', title: 'IO Builder: other tower and site parts' },
      { id: 'site-work', title: 'IO Builder: delivery, installation and outside services' },
      { id: 'customer', title: 'LH: supplied by the customer' }
    ],

    // Box devices bought as one item each (terminal-type devices are counted as parts). Not
    // here: the tower devices (-BG1, -BG2, -BT8 to -BT11, the sensor boards -KF6, -KF7 and -KF8, -TB3, in
    // bom-tower.js), -MA1 (the motor, drive-motor in bom-tower.js), the camera -BR1 (LH), the site supply -XD0, the
    // heater -EB1 (inside the climate unit 570801201), the earth point -XE3 (tower bond point).
    devices: ['QB1', 'FA1', 'RF1', 'PG1', 'FB1', 'FC1', 'FC2', 'FC3', 'FC4', 'FC5', 'FC6', 'TB1', 'TB2', 'TA1', 'QA1', 'QA2', 'EC1', 'EC2', 'EB3', 'FT1', 'FT2',
      'KF2', 'SF1', 'BG3', 'PF2', 'PF3', 'PF4', 'KF1', 'KF5', 'TF1', 'BT6', 'BT7', 'BL1', 'GQ1'],

    extras: [
      { id: 'breather', group: 'Enclosure and mechanics', item: 'Breather STEGO DA 084, pack of 2', spec: 'two pressure compensation devices in the gland plate (box-breather)', qty: 1, unit: 'pack' },
      { id: 'drain-box', group: 'Enclosure and mechanics', item: 'Drain with pressure compensation ELMEKO OUT-FIT OF-M20-BA, M20 x 1.5, in the box bottom', spec: 'lets off the condensate of the dehumidifier through its hose connection and the water on the box floor; mounted from below (humidity-elmeko)', qty: 1 },
      { id: 'humidity-buffer', group: 'Enclosure and mechanics', item: 'Humidity buffer: cassette of silica gel beads, 950 g, in the loop air before the booster filter', spec: 'takes up water above about 55 % RH and gives it back when the climate unit or the dehumidifier dries the air: no change or baking (humidity-balance-2)', qty: 1 },
      { id: 'ec1-drain-hose', group: 'Enclosure and mechanics', item: 'Condensate hose for the drain outlet of -EC1, 1 m', spec: 'D20 outlet in its underside, through the notch in the cradle shelf', qty: 1 },
      { id: 'lining-19', group: 'Enclosure and mechanics', item: 'Box lining Kaiflex KKplus s1 self-adhesive 19 mm (EN 13501-1 B-s1,d0)', spec: 'sides, top, bottom and door, 1.55 m2 per box with offcuts (box-lining, insul-fire-class); the tower takes about 1.0 m2 of the same sheet (bom-tower.js lining-19)', qty: 1.55, unit: 'm2' },
      { id: 'lining-10', group: 'Enclosure and mechanics', item: 'Box lining Kaiflex KKplus s1 self-adhesive 10 mm (EN 13501-1 B-s1,d0)', spec: 'back wall behind the plate, 0.48 m2 per box (box-lining, insul-fire-class)', qty: 0.48, unit: 'm2' },
      { id: 'box-prints', group: 'Enclosure and mechanics', item: 'Box prints in black PPS-CF (shape and strength, UL 94 V-0): M130 hose bulkhead with its nut and flange, and the booster seat', spec: 'printed in house; about 283 cm3 or 0.37 kg (estimate, not weighed)', qty: 1, unit: 'set' },
      { id: 'gq1-cap', group: 'Enclosure and mechanics', item: 'Electrolytic capacitor 470 uF 35 V for the booster', spec: 'across +24 V and GND at the fan leads, in the WG3 splice under heat-shrink (ebm-papst data sheet)', qty: 1 },
      { id: 'box-prints-pcabs', group: 'Enclosure and mechanics', item: 'Box air path prints in PC/ABS FR V0 (black; drawn blue for the supply and red for the return): booster seat with its posts, filter funnel, filter end cap, baffle, return foot, the flat return duct (in pieces) and its head', spec: 'printed in house; about 550 cm3 or 0.65 kg from the drawn parts (2-3 mm walls, the funnel about 130 cm3 with a 45 deg cone that prints without support from its fan plate, the cap a ribbed 3 mm disc), 0.75 kg with 15 %; the flat return duct for 120 m3/h (2026-12-14) adds about 310 cm3 or 0.4 kg (2 mm walls, 46 x 143 mm, 0.4 m): 1.15 kg (estimate, not weighed)', qty: 1, unit: 'set' },
      { id: 'qb1-padlock', group: 'Devices', item: 'Safety padlock for the -QB1 handle, shackle 4 to 8 mm', spec: 'keeps the box off during work (EN 60204-1 5.3, 5.6)', qty: 1 },
      { id: 'sf1-plate', group: 'Devices', item: 'Legend plate D60 yellow NOT-HALT for -SF1', spec: 'drawn under the button on the door (site-estop-door)', qty: 1 },
      { id: 'door-loom', group: 'Enclosure and mechanics', item: 'Cable loom to the door: 2.5 mm2 H07V-K for -QB1 (two pairs of 1.5 m), spiral wrap, tie mounts', spec: '-QB1 and -SF1 sit on the door', qty: 1, unit: 'set' },
      { id: 'kf2-pcb', group: 'Devices', item: '-KF2 printed circuit board rev 0.4 and its assembly', spec: '270 x 152 mm, 6 layers, assembled at JLCPCB (the parts are in the -KF2 row)', qty: 1 },
      { id: 'wall-lugs', group: 'Enclosure and mechanics', item: 'Wall fixing lugs Schneider NSYAEFPFSC, set of 4', spec: 'the four rear lugs that carry the sun shield (cab-outside-context)', qty: 1, unit: 'set' },
      { id: 'braid-door', group: 'Enclosure and mechanics', item: 'Earth braid door and gland plate to body, Schneider NSYEB156D6', spec: 'emc-braids', qty: 2 },
      { id: 'braid-plate', group: 'Enclosure and mechanics', item: 'Earth braid mounting plate to body, Schneider NSYEB2025D8', spec: 'emc-braids', qty: 1 },
      { id: 'shield-clamp', group: 'Enclosure and mechanics', item: 'Shield clamp Phoenix SK 35-D for the braided tower bundle', spec: 'on bare metal of the right wall at the conduit (emc-braid)', qty: 1 },
      { id: 'shield-clamps-8', group: 'Enclosure and mechanics', item: 'Shield clamps Phoenix SKS 8-D on the bare mounting plate, pack of 10', spec: 'motor and encoder cable under -TA1, the bus and sensor cables beside -KF2: 4 per unit', qty: 4 },
      { id: 'wd2-ferrite', group: 'Enclosure and mechanics', item: 'Ferrite ring on U, V, W of the motor cable at the drive', spec: 'bore 27 mm, 2-4 turns (data.js -WD2)', qty: 1 },
      { id: 'kf2-standoffs', group: 'Enclosure and mechanics', item: 'Standoffs of -KF2 and -KF1: 9 x M4 x 20 mm, 4 x M2.5 x 11 mm, brass, with screws', spec: 'cabinet.js free', qty: 1, unit: 'set' },
      { id: 'tf1-rail-kit', group: 'Enclosure and mechanics', item: 'DIN rail kit for the router -TF1', spec: 'Teltonika PR5MEC00', qty: 1 },
      { id: 'rf1-tabs', group: 'Ferrules and markers', item: 'Insulated 6.3 mm push-on receptacles for -RF1', spec: 'two lines in, two out, PE, one spare', qty: 6 },
      { id: 'eb3-bracket', group: 'Enclosure and mechanics', item: 'Angle bracket and short TS 35 rail under -EB3 and -FT1', spec: 'cabinet.js walls EB3, free FT1', qty: 1, unit: 'set' },
      { id: 'ec2-bracket', group: 'Enclosure and mechanics', item: 'Bent bracket of the dehumidifier -EC2, sheet steel 2 mm, with four M4 x 12 screws', spec: 'cabinet.js free EC2-bracket', qty: 1 },
      { id: 'fx-box', group: 'Enclosure and mechanics', item: 'Screws and washers in the box: rails, ducts, clamps, filter, braids', spec: 'M4 to M6, zinc plated or A2', qty: 1, unit: 'set' },
      { id: 'fx-outside', group: 'Enclosure and mechanics', item: 'Screws outside the box, A2: box to base frame, sun shield with 40 mm spacers on the four lugs, antenna plate, climate unit to its cradle', spec: 'M6 to M10 with washers and lock nuts', qty: 1, unit: 'set' },
      { id: 'consumables', group: 'Enclosure and mechanics', item: 'Consumables: thread locker, neutral silicone, heat-shrink, cleaner, zinc spray', spec: 'for both units', qty: 1, unit: 'set' },
      { id: 'xe2-stud', group: 'Enclosure and mechanics', item: '-XE2 earth stud M6 with nuts and serrated washers', spec: 'through the right wall at the conduit stub', qty: 1, unit: 'set' },
      { id: 'rivet-nuts', group: 'Enclosure and mechanics', item: 'Rivet nut M5, zinc-plated steel', spec: 'fixings of the fan mounts through the duct bases (cabinet.js fixings: 5) and spares', qty: 10 },
      { id: 'gland-wd1', group: 'Enclosure and mechanics', item: 'Cable gland M20 with lock nut for -WD1', spec: 'polyamide, IP68', qty: 1 },
      { id: 'gland-wg39', group: 'Enclosure and mechanics', item: 'Cable gland M16 x 1.5 with lock nut for the signal lamp cable -WG39', spec: 'polyamide, IP68', qty: 1 },
      { id: 'ant', group: 'Devices', item: 'Outdoor 5G antenna for -TF1, Poynting MIMO-4-4 V2 white', spec: '4x4 MIMO 617-6000 MHz, IP69K, four 2 m leads with SMA plugs (ant-choice)', qty: 1 },
      { id: 'ant-gland', group: 'Enclosure and mechanics', item: 'Cable gland M16 x 1.5 with lock nut for an antenna lead', spec: 'polyamide, IP68, clamping range 4.5-10 mm; one per lead in the gland plate (ant-entry-glands)', qty: 4 },
      { id: 'ant-lead', group: 'Devices', item: 'SMA plug to SMA jack extension lead, 1 m, 50 ohm, 6 GHz', spec: 'inside the box, from the antenna leads to the four mobile sockets of -TF1 (ant-entry-glands)', qty: 4 },
      { id: 'ant-plate', group: 'Enclosure and mechanics', item: 'Antenna ground plate 220 x 220 x 3 mm, aluminium', spec: 'bolted through the sun shield roof (ec1-antenna)', qty: 1 },
      { id: 'marker-strip', group: 'Ferrules and markers', item: 'Marker cards for TOPJOB S terminals', spec: 'WMB', qty: 1, unit: 'pack' },
      { id: 'cable-ties', group: 'Ferrules and markers', item: 'Cable ties 200 x 4.8 mm, pack of 100', spec: 'strain relief and the antenna leads', qty: 1, unit: 'pack' },
      { id: 'sign-w012-door', group: 'Safety signs and labels', item: 'Warning sign W012 electricity, 50 x 43 mm, pictogram only', spec: 'door', qty: 1 },
      { id: 'signs-set', group: 'Safety signs and labels', item: 'Signs ISO 7010: W012 inside the box (2), W017 at the heater -EB3 (1), W018 on the main tube (2)', spec: 'markings-set; the M021, mass and removal labels on the polyester sheets of the rating plate', qty: 5 },
      { id: 'heater-foil', group: 'Enclosure and mechanics', item: 'Self-adhesive aluminium foil tape over the door lining in front of -EB3', spec: 'insul-heater-foil', qty: 1, unit: 'roll' },
      { id: 'earth-label', group: 'Safety signs and labels', item: 'Protective earth symbol labels (IEC 60417-5019), 20 x 20 mm', spec: 'next to -XE1 and -XE2', qty: 2 },
      { id: 'rating-plate', group: 'Safety signs and labels', item: 'Rating plate and text labels, silver polyester, A4 sheets', spec: 'EN 60204-1 16.4 rating plate; one pack for both units', qty: 1, unit: 'pack' }
    ].concat(towerExtras),

    rows: Object.assign({
      // Devices.
      'dev:QB1': ftGross(7045, { item: '-QB1 Main switch, rotary, through the door', spec: '3-pole 25 A, red / yellow handle, lockable in the off position with 1 to 3 padlocks, IP65 at the front; operated from outside without opening the box (EN 60204-1 5.3)', mfrPart: 'Schneider TeSys Vario VCF0', supplier: 'Lumenet', url: 'https://lumenet.hu/shop_search.php?search=VCF0', stock: 'more than 20 (page read 2026-12-15)', source: 'Lumenet 7 045 Ft gross (2026-12-15); Buerklin 32.13 EUR incl. VAT, 564', note: 'user 2026-12-15: on the electric cabinet, weatherproof, lockable off; drawn on the door beside -SF1' }),
      'dev:FA1': ftGross(17901, { mfrPart: 'Schneider Acti9 iPRD20 1P+N 350 V (A9L20500)', supplier: 'Lumenet', url: 'https://lumenet.hu/schneider-electric-acti-9-iprd-a9l20500-tulfeszultseg-korlatozo-csbet-20ka-1p-n-350v', stock: 'more than 10', source: 'Lumenet 17 901 Ft gross (2026-11-25); Phoenix VAL-MS 230/1+1-FM 2804432 with a remote contact 47.14 EUR net, 6 in stock', note: 'user 2026-11-25' }),
      'dev:RF1': eur(43.94, { mfrPart: 'Schaffner FN2090-16-06 (RS 292-824)', supplier: 'RS (IE listing)', stock: '162, 2 working days (search 2026-12-15)', source: 'ie.rs-online.com 43.94 EUR ex VAT at 1-4 (search 2026-12-15); Buerklin 47.95 EUR incl. VAT, 12 weeks; DigiKey 55.60 EUR', note: 'cheaper equivalent DIT TB1-16A0D0, about 27 EUR' }),
      'dev:PG1': eur(42.77, { mfrPart: 'Eastron SDM120 Modbus', supplier: 'Daycomp (CZ)', url: 'https://www.daycomp.eu/en/monitoring-and-management/12196-eastron-sdm120-modbus-electricity-meter-for-lan-controller-8592457183655.html', stock: '26', leadTime: 'about 5 days', source: 'daycomp.eu 42.77 EUR net (2026-11-25); energymetershop.com SDM120-Modbus-MID 32.76 EUR, out of stock', note: 'user 2026-11-25; MID not required' }),
      'dev:FB1': eur(round2(125.2 / 1.19), { mfrPart: 'Siemens 5SV3314-3 (type F, 2P 40 A 30 mA)', supplier: 'DE web shops (wolf-online-shop.de, meinhausshop.de)', url: 'https://www.wolf-online-shop.de/Siemens-FI-Schutzschalter-2-polig-TypF-40A-30mA-5SV3314-3::260505.html', stock: 'on order', leadTime: '5-7 working days', source: 'search 2026-12-15: 125.20 EUR incl. VAT; Doepke DFS2 040-2/0,03-F 136.37 EUR incl. VAT, 12 in stock (smartgoods.de)', note: 'Lumenet is cheaper, 37 379 Ft gross (29 432 net), but has 1 (page read 2026-12-15) and 2 are needed' }),
      'dev:FC1': ftGross(1705, { mfrPart: 'Schneider Acti9 iC60N A9F04106 (1P C6)', supplier: 'Lumenet', url: 'https://lumenet.hu/schneider-electric-acti-9-ic60n-a9f04106-kismegszakito-1p-c-6a', stock: 'more than 500 (page read 2026-12-15)', source: 'Lumenet 1 705 Ft gross (2026-12-15)', note: 'C6 assumed for every MCB until the ratings are set' }),
      'dev:FC2': ftGross(1705, { mfrPart: 'Schneider Acti9 iC60N A9F04106 (1P C6)', supplier: 'Lumenet', url: 'https://lumenet.hu/schneider-electric-acti-9-ic60n-a9f04106-kismegszakito-1p-c-6a', stock: 'more than 500 (page read 2026-12-15)', source: 'Lumenet 1 705 Ft gross (2026-12-15)', note: 'rating open' }),
      'dev:FC3': ftGross(1705, { mfrPart: 'Schneider Acti9 iC60N A9F04106 (1P C6)', supplier: 'Lumenet', url: 'https://lumenet.hu/schneider-electric-acti-9-ic60n-a9f04106-kismegszakito-1p-c-6a', stock: 'more than 500 (page read 2026-12-15)', source: 'Lumenet 1 705 Ft gross (2026-12-15)', note: 'rating open' }),
      'dev:FC4': huf(3789, { mfrPart: 'Schneider Acti9 iC60N A9F05106 (1P D6)', supplier: 'Lumenet', url: 'https://lumenet.hu/schneider-electric-acti-9-ic60n-a9f05106-kismegszakito-1p-d-6a', stock: 'ships fast, count not shown (page read 2026-12-15)', source: 'Lumenet 4 812 Ft gross (2026-12-15)', note: 'characteristic D: the climate unit manual asks for MCB type D or K' }),
      'dev:FC5': ftGross(1705, { mfrPart: 'Schneider Acti9 iC60N A9F04106 (1P C6)', supplier: 'Lumenet', url: 'https://lumenet.hu/schneider-electric-acti-9-ic60n-a9f04106-kismegszakito-1p-c-6a', stock: 'more than 500 (page read 2026-12-15)', source: 'Lumenet 1 705 Ft gross (2026-12-15)', note: 'rating open' }),
      'dev:FC6': ftGross(1705, { mfrPart: 'Schneider Acti9 iC60N A9F04106 (1P C6)', supplier: 'Lumenet', url: 'https://lumenet.hu/schneider-electric-acti-9-ic60n-a9f04106-kismegszakito-1p-c-6a', stock: 'more than 500 (page read 2026-12-15)', source: 'Lumenet 1 705 Ft gross (2026-12-15)' }),
      'dev:TB1': eur(73.49, { mfrPart: 'Mean Well XDR-480E-24', supplier: 'Elpro (elpro.org)', url: 'https://www.elpro.org/gb/mean-well-xdr-480e-series/251388-xdr-480e-24.html', stock: '741 in the listing, date unknown: to confirm', source: 'search 2026-12-15: elpro.org 73.49 EUR, EVE Electronics 87.42 EUR (743), DigiKey NL 86.52 EUR (17 weeks), RS UK 80.80 GBP; TME 76.01 GBP on 2026-11-25', note: 'user 2026-11-25, in place of the XDR-480-24 (scarce and dear in the EU): same 48 x 125.2 x 125 mm housing, -40 to +70 C (datasheet 2026-04-10)' }),
      'dev:TB2': huf(7480, { mfrPart: 'Mean Well XDR-120E-12', supplier: 'meanwell.hu', url: 'https://meanwell.hu/termekek/mean_well_xdr120e12_tapegyseg_120w12vdc-p4639/', stock: 'not shown; EVE Electronics 867 (search 2026-12-15)', source: 'meanwell.hu 7 480 Ft net (page read 2026-12-15); DigiKey IE 22.61 EUR; RS UK 21.11 GBP' }),
      'dev:TA1': huf(120000, { item: '-TA1 Servo drive 400 W, EtherCAT, STO (SIL 3)', spec: 'Leadshine EL8-EC400F (user 2026-12-08, in place of the StepperOnline A6); its motor is in the tower list', mfrPart: 'Leadshine EL8-EC400F, with the 2 m STO cable', supplier: 'Variometrum (HU)', url: 'https://variometrum.eu/en/leadshine-ac-servo-driver-el8-series-400w-ethercat', stock: '8 (page read 2026-12-15)', leadTime: '1-5 working days', source: 'user 2026-12-15: 120 000 HUF net each; variometrum.eu 2026-12-15: 123 000 HUF net; Soprolec (FR) 365.57 EUR net; Power Belt on quote', note: 'the drawing (data.js, schematic, 3D model) still shows the A6: to change over' }),
      'dev:QA1': ftGross(8564, { mfrPart: 'Finder 22.32.0.024.4320 (2 NO, 25 A, 24 V AC/DC coil, no selector)', supplier: 'Lumenet', url: 'https://lumenet.hu/finder-22-32-0-024-4320-installacios-magneskapcsolo-kontaktor-25a-ac-7a-2no-24v-ac-dc-mechanikus-allapotjelzes-led-8012823356266', stock: '6 (page read 2026-12-16)', source: 'Lumenet 8 564 Ft gross (2026-12-16)', note: 'remote restart of the drive (user 2026-12-23), no safety function; two needed per unit with -QA2, four for both units' }),
      'dev:QA2': ftGross(8564, { mfrPart: 'Finder 22.32.0.024.4320 (2 NO, 25 A, 24 V AC/DC coil, no selector)', supplier: 'Lumenet', url: 'https://lumenet.hu/finder-22-32-0-024-4320-installacios-magneskapcsolo-kontaktor-25a-ac-7a-2no-24v-ac-dc-mechanikus-allapotjelzes-led-8012823356266', stock: '6 (page read 2026-12-16)', source: 'Lumenet 8 564 Ft gross (2026-12-16)', note: 'takes the climate unit off when -FT2 opens, and for its remote restart' }),
      'dev:EC1': eur(1250, { mfrPart: 'Seifert 570801201 (OC 5708-230V, heater and aluminium filter, mild steel RAL 7035)', supplier: 'OEM Automatic (Budaoers), Seifert distributor', stock: 'in stock at the distributor (user 2026-12-10); 2 pieces to confirm', leadTime: 'from stock, about 2 weeks (quote of 2026-11-22)', source: 'user 2026-12-15: 1250 EUR net each; for comparison the stainless 57080182 was 1636 EUR net, EXW Budaoers (OEM Automatic, 2026-11-22)', note: 'freight about 12 000 HUF (GLS) extra in the quote of 2026-11-22; the order has to be invoiced before 2026-12-31: ask for 2 units, invoiced in 2026, with written confirmation that they were placed on the market in 2026 (R513A, F-gas Regulation 2024/573)' }),
      'dev:PF2': huf(773, { mfrPart: 'AUSPICIOUS L22-24VDC-R (HESTORE 100.469.54)', supplier: 'HESTORE', url: 'https://www.hestore.hu/prod_10046954.html', stock: 'more than 10 in stock (2026-12-11)', source: 'HESTORE 773 HUF net at 1 (5+ 575), 2026-12-11; the PoC lamp', note: '\u00d822.5 mm, IP65, -20..60 C' }),
      'dev:PF3': huf(772, { mfrPart: 'AUSPICIOUS L22-24VDC-Y (HESTORE 100.469.57)', supplier: 'HESTORE', url: 'https://www.hestore.hu/prod_10046957.html', stock: 'more than 5 in stock (2026-12-11)', source: 'HESTORE 772 HUF net at 1 (5+ 574), 2026-12-11; the PoC lamp', note: '\u00d822.5 mm, IP65, -20..60 C' }),
      'dev:PF4': huf(923, { mfrPart: 'AUSPICIOUS L22-24VDC-G (HESTORE 100.469.51)', supplier: 'HESTORE', url: 'https://www.hestore.hu/prod_10046951.html', stock: 'more than 5 in stock (2026-12-11)', source: 'HESTORE 923 HUF net at 1 (5+ 718), 2026-12-11; the PoC lamp', note: '\u00d822.5 mm, IP65, -20..60 C' }),
      'dev:EB3': eur(163.89, { mfrPart: 'STEGO CR 027, 02700.0-00', supplier: 'TME', stock: '6-25 (search copies 2026-12-15)', source: 'TME 163.89 EUR net at 1 (2026-12-15); Buerklin 201.85 EUR incl. VAT, 2 weeks; RS UK 152.59 GBP' }),
      'dev:FT1': eur(usd(16.89), { mfrPart: 'STEGO KTO 111, 11100.0-00 (NC, 0 to +60 C)', supplier: 'TME', stock: 'to confirm', source: 'TME 16.89 USD net at 1 (search 2026-12-16); TLA UK 13.37 GBP net, 66 in stock', note: 'overheat protection of the cabinet heater, dial at +45 C (user 2026-12-16); the older KTO 011 is being discontinued' }),
      'dev:FT2': eur(usd(16.89), { mfrPart: 'STEGO KTO 111, 11100.0-00 (NC, 0 to +60 C)', supplier: 'TME', stock: 'to confirm', source: 'as -FT1', note: 'overheat protection of the climate unit, dial at +55 C (user 2026-12-16)' }),
      'dev:EC2': eur(198, { mfrPart: 'ELMEKO MSE 20, 40 ME2 52L (24 V DC), with 1 m of condensate hose', supplier: 'ELMEKO', url: 'https://www.elmeko.de/en/products/schaltschrank-klimatisierung/entfeuchten/entfeuchtungsgerat-mse-20/', stock: 'about 3-4 working days', leadTime: '3-4 working days', source: 'elmeko.de 2026-12-15: from 198 EUR net, shipping extra; data from its manual', note: 'user 2026-12-16: the dehumidifier dries the box; the bigger MSE 40: 550 ml a day, 64 W, from 415 EUR' }),
      'dev:KF2': eur(0, { mfrPart: 'own board rev 0.4: parts (kf2-board.json)', supplier: 'JLCPCB / LCSC', stock: 'rev 0.3 parts in JLC stock at their MOQ (2026-11-23); the Kefa headers and plugs, the relays and the CAN parts of rev 0.4 seen in stock (search 2026-12-23)', source: 'user 2026-11-25: the board is one figure, 2000 EUR for both units', note: 'parts included in the -KF2 PCB row (about 57 USD of parts per board at quantity 1 without the plugs, kf2-board.json cost_summary)' }),
      'dev:SF1': ftGross(5711, { mfrPart: 'Schneider Harmony XB5AS8444 (D40, turn to release, 2 NC)', supplier: 'Lumenet', url: 'https://lumenet.hu/schneider-electric-harmony-xb5-xb5as8444-komplett-muanyag-40-gombafeju-veszgomb-22-forgatasra-kioldo-2nc', stock: 'more than 50 (page read 2026-12-15)', source: 'Lumenet 5 711 Ft gross (2026-12-15)', note: 'weatherproof at the front (Harmony XB5, IP66 class), through the door of the electric cabinet (user 2026-12-15); its legend plate in its own row' }),
      'dev:BG3': huf(1832, { mfrPart: 'Moujen ME-8104 (roller lever, 1 NO + 1 NC, IP65)', supplier: 'HESTORE', url: 'https://www.hestore.hu/prod_10052058.html', stock: 'more than 50 (2026-10-14)', source: 'lh-poc BOM, HESTORE 100.520.58', note: 'type open in data.js; the lh-poc door contact' }),
      'dev:KF1': eur(usd(700), { mfrPart: 'AAEON UP Squared TWL UPS-TWLN150-A10-0864 (Intel N150, 8 GB LPDDR5, 64 GB eMMC, heatsink)', supplier: 'AAEON (ordered by the user)', stock: 'ordered 2026-12-14', status: 'ordered', source: 'user 2026-12-15: 1400 USD for the two', note: 'final, ordered (user 2026-12-14); the 64 GB eMMC is enough, no SSD (user 2026-12-15); rated 0-60 C with 0.5 m/s airflow, -20 to 70 C with the active cooler (WiTAS1, not in the list)' }),
      'dev:KF5': eur(0, { mfrPart: 'ASRock Industrial iEP-6020E-000 (Jetson Orin NX 16 GB)', supplier: 'LH (customer supplied)', responsibility: 'customer', source: 'user 2026-12-15: the customer supplies the modem and the Orin', note: 'IO Builder mounts and powers it' }),
      'dev:TF1': eur(0, { mfrPart: 'Teltonika RUTC50', supplier: 'LH (customer supplied)', responsibility: 'customer', source: 'net-rutc50', note: 'supplied by LH; IO Builder mounts and powers it' }),
      'dev:BT6': huf(1851.58, { mfrPart: 'TEWA TT05-10KC8-1S-T105-1500 (10k, B 3435, 1 %, 1.5 m lead)', supplier: 'DigiKey', url: 'https://www.digikey.hu/en/products/detail/tewa-sensors-llc/TT05-10KC8-1S-T105-1500/10264792', stock: '1358', source: 'DigiKey HU 1 851.58 Ft net (2026-11-25)', note: 'user 2026-11-25' }),
      'dev:BT7': huf(1851.58, { mfrPart: 'TEWA TT05-10KC8-1S-T105-1500 (10k, B 3435, 1 %, 1.5 m lead)', supplier: 'DigiKey', url: 'https://www.digikey.hu/en/products/detail/tewa-sensors-llc/TT05-10KC8-1S-T105-1500/10264792', stock: '1358', source: 'DigiKey HU 1 851.58 Ft net (2026-11-25)', note: 'user 2026-11-25' }),
      'dev:BL1': ftGross(16867 + 9195, { mfrPart: 'ELKO EP HRH-5 level relay (24-230 V AC/DC, DIN rail, 1 CO) with the Finder 072.11 floor probe', supplier: 'Lumenet', url: 'https://lumenet.hu/hrh-5-24-230vac-dc-folyadekszint-kapcsolo-elko-ep-5058-8595188136396', stock: 'relay more than 10; probe supplier stock', source: 'Lumenet: HRH-5 16 867 Ft gross, Finder 072.11 9 195 Ft gross (2026-11-25)', note: 'user 2026-11-25; the relay sits on R3 (17.6 mm); that the probe suits the relay and the setting for a contact closed when dry are to check' }),
      'dev:GQ1': eur(188, { mfrPart: 'ebm-papst 4114 N/2H8PU (IP54; 119 x 119 x 38 mm, 24 V, up to 147.5 W, PWM, tach; 1340 Pa, 565 m3/h)', supplier: 'RS (4114 N/2H8PU)', stock: 'RS 4, then 13 weeks (Findchips 2026-12-15); Master Electronics 99, E-Sonic 9', leadTime: 'to confirm', source: 'search 2026-12-14: RS about 188 EUR ex VAT (1-4); 2026-12-15: RS UK 167.16 GBP, Master Electronics 197.39 USD, DigiKey marketplace 234.25 USD, 1 in stock; the IP20 4114 N/2H8P 196 EUR at Buerklin (8 in stock)', note: 'fixed by the user 2026-12-14 for the loop sized for 120 m3/h (Calc/airflow-2026-12-14); a 470 uF capacitor across its leads (extra:gq1-cap); confirm stock and price live before ordering' }),
      'extra:gq1-cap': eur(0.5, { mfrPart: 'NCC EKY-350ETD471MJ20S, 470 uF 35 V, 10 x 20 mm, 46 mOhm, 7000 h at 105 C', supplier: 'LCSC (C410326)', responsibility: 'us', stock: 'not read (the page loads it live)', source: 'lcsc.com C410326 (2026-12-14); price an estimate', note: 'across the booster leads at the fan, in the WG3 splice (fan data sheet)' }),
      // Box extras.
      'extra:drain-box': eur(67.5, { mfrPart: 'ELMEKO 74 OF20 BA', supplier: 'ELMEKO', url: 'https://www.elmeko.de/en/products/schaltschrank-zubehor/entwaesserungselemente/out-fit-of-m20-ba/', stock: 'about 3-4 working days', leadTime: '3-4 working days', source: 'elmeko.de 2026-12-15: 67.50 EUR net, shipping extra', note: 'user 2026-12-15; beside the two STEGO breathers, not in their place: a membrane passes far less air than the loop draws in' }),
      'extra:humidity-buffer': eur(round2(72.87 / 1.22), { mfrPart: 'PROSorb cassette 950 g (40-60 % RH)', supplier: 'silica-gel.it', url: 'https://www.silica-gel.it/en/museum-products/82-prosorb-950-gr-cassette-for-museum-display-cases.html', stock: 'to confirm', source: 'silica-gel.it 72.87 EUR incl. VAT (search 2026-12-15); Preservation Equipment 48 GBP net for 500 g', note: 'user 2026-12-15: an industrial silica that dries by itself, as a buffer beside the dehumidifier and the climate unit; size about 335 x 110 x 44 mm: place to find, or 1 kg of beads in an own printed cassette with a steel mesh' }),
      'extra:ec1-drain-hose': eur(3, { source: 'estimate, not searched', note: 'ESTIMATE' }),
      'extra:breather': eur(gbp(11.2), { mfrPart: 'STEGO DA 084, 08400.0-02-9002 (pack of 2)', supplier: 'RS UK', stock: 'Farnell 466 packs', source: 'box-breather (DECISIONS): RS UK about 11.2 GBP per pack; Farnell about 19.6 USD per pack' }),
      'extra:lining-19': eur(30, { mfrPart: 'Kaimann Kaiflex KKplus s1 endless sheet, self-adhesive, 19 mm (KK+s1-Pl-e-...-19-SK)', supplier: 'quote needed', responsibility: 'us', stock: 'not confirmed', source: 'no KKplus s1 shop price found on 2026-12-12 (German shops list KKplus without a stated grade at 12-17 EUR/m2 incl. VAT; Armaflex Ultima SK 19 mm, B-s2,d0, 232.64 GBP ex VAT per 5 m2 at pipelagging.com): estimate, quote from Kaimann or a distributor needed', note: 'insulation is IO Builder work (user 2026-11-25); one order for the box and tower lining of both units' }),
      'extra:lining-10': eur(22, { mfrPart: 'Kaimann Kaiflex KKplus s1 endless sheet, self-adhesive, 10 mm', supplier: 'quote needed', responsibility: 'us', stock: 'not confirmed', source: 'no KKplus s1 shop price found on 2026-12-12 (German shops list KKplus without a stated grade at 12-17 EUR/m2 incl. VAT; Armaflex Ultima SK 19 mm, B-s2,d0, 232.64 GBP ex VAT per 5 m2 at pipelagging.com): estimate, quote from Kaimann or a distributor needed', note: 'one order covers the back walls and the duct insulation of both units' }),
      'extra:box-prints': eur(0, { supplier: 'own print (Bambu H2D)', responsibility: 'us', note: 'material in the PPS-CF spools of the tower list (filament-pps-cf); the mass estimated from the drawn sizes, the bulkhead bore taken as D119' }),
      'extra:box-prints-pcabs': eur(0, { supplier: 'own print (Bambu H2D)', responsibility: 'us', note: 'material in the PC/ABS spools of the tower list (filament-pcabs); mass estimated from the drawn parts, not weighed' }),
      'extra:qb1-padlock': huf(4250, { mfrPart: 'type open (4 to 8 mm shackle)', source: 'by analogy: a red safety padlock at RS HU, 4 250 Ft net (search 2026-12-15; its 3 mm shackle is too thin)', note: 'ESTIMATE' }),
      'extra:sf1-plate': ftGross(1717, { mfrPart: 'Schneider ZBY9220', supplier: 'Lumenet', stock: '4 (page read 2026-12-15)', source: 'Lumenet 1 717 Ft gross (2026-12-15)' }),
      'extra:door-loom': eur(8, { source: 'estimate, not searched', note: 'ESTIMATE' }),
      'extra:kf2-pcb': eur(1000, { supplier: 'JLCPCB', responsibility: 'box', source: 'user 2026-11-25: 2000 EUR for both units, all in (PCB, parts, stencil, assembly)', note: 'the user\'s budget figure, not a JLC quote' }),
      'extra:wall-lugs': eur(9.67, { mfrPart: 'Schneider NSYAEFPFSC (set of 4)', supplier: 'RS IE', stock: '85 (listing)', leadTime: '2 working days', source: 'ie.rs-online.com 9.67 EUR ex VAT (search copy, 2026-11-25); RS UK 9.35 GBP', note: 'if the S3D does not ship with them' }),
      'extra:braid-door': ftGross(1205, { mfrPart: 'Schneider NSYEB156D6 (6 mm2, 150 mm, M6)', supplier: 'Lumenet', url: 'https://lumenet.hu/schneider-electric-spacial-crn-nsyeb156d6-foldelo-fonat-l150mm-6mm2-d6', stock: 'supplier stock, ships fast', source: 'Lumenet 1 205 Ft gross (2026-11-25); pack size not shown' }),
      'extra:braid-plate': ftGross(1358, { mfrPart: 'Schneider NSYEB2025D8 (25 mm2, 200 mm, M8)', supplier: 'Lumenet', url: 'https://lumenet.hu/schneider-electric-spacial-sm-nsyeb2025d8-foldelo-fonat-l200mm-25mm2-d8', stock: 'supplier stock, ships fast', source: 'Lumenet 1 358 Ft gross (2026-11-25)' }),
      'extra:shield-clamp': eur(17.5, { mfrPart: 'Phoenix Contact SK 35-D (3026890)', source: 'no verified shop price: distributor listings in a search show about 16-19 EUR (2026-11-25)', note: 'ESTIMATE; check the price' }),
      'extra:shield-clamps-8': eur(56.38, { pack: 10, mfrPart: 'Phoenix Contact SKS 8-D (3240213)', supplier: 'RS (IE listing, 241-6177)', stock: '8 packs (search 2026-12-15)', source: 'ie.rs-online.com 56.38 EUR ex VAT per pack of 10 (search 2026-12-15)' }),
      'extra:wd2-ferrite': eur(3.07, { mfrPart: 'Wuerth Elektronik 7427015 (27.4 x 40.6 x 15 mm)', supplier: 'DigiKey', stock: 'to confirm', source: 'DigiKey 3.07 EUR ex VAT (search 2026-12-15)' }),
      'extra:kf2-standoffs': eur(8, { supplier: 'RS / Essentra', source: 'M4 x 20: RS UK 22.87 GBP per 50 (search 2026-12-15); the M2.5 x 11 and the screws estimated', note: 'ESTIMATE' }),
      'extra:tf1-rail-kit': eur(7.66, { mfrPart: 'Teltonika PR5MEC00', supplier: 'DigiKey', stock: '1 732 (search 2026-12-15)', source: 'digikey.at 7.66 EUR; Bechtle 7.99 EUR net' , note: 'drop it if LH delivers the router with its rail kit' }),
      'extra:rf1-tabs': eur(0.2, { source: 'estimate, not searched', note: 'ESTIMATE' }),
      'extra:eb3-bracket': eur(5, { source: 'estimate, not searched', note: 'ESTIMATE; own sheet metal part' }),
      'extra:ec2-bracket': eur(5, { source: 'estimate, not searched', note: 'ESTIMATE; own sheet metal part' }),
      'extra:fx-box': eur(10, { source: 'estimate, not searched', note: 'ESTIMATE' }),
      'extra:fx-outside': eur(20, { source: 'estimate after M8 x 25 A2 at 69 Ft net (RETI, search 2026-12-15); spacers not searched', note: 'ESTIMATE' }),
      'extra:consumables': eur(60, { perOrder: true, source: 'estimate, not searched', note: 'ESTIMATE, one set for both units' }),
      'extra:xe2-stud': eur(1.5, { source: 'estimate after the tower bond point (fx-bond)', note: 'estimate' }),
      'extra:rivet-nuts': huf(39.44, { mfrPart: 'rivet nut M5 KP RD MFX (HESTORE 100.406.92)', supplier: 'HESTORE', url: 'https://www.hestore.hu/prod_10040692.html', stock: 'more than 5', source: 'HESTORE 39.44 Ft net each at 10, 21.08 at 50 (2026-11-25)', note: 'material and plating not stated on the page' }),
      'extra:gland-wd1': huf(800, { source: 'by analogy: the M16 size 599 Ft net (Phoenix G-INB, RS HU, search 2026-12-15)', note: 'ESTIMATE; size follows the supply cable' }),
      'extra:gland-wg39': huf(598.7, { mfrPart: 'Phoenix Contact G-INB M16 x 1.5, 4.5-10 mm, IP68', supplier: 'RS (0517543)', stock: 'to confirm', source: 'RS HU 5 987 HUF net per 10 (search copy 2026-12-15), the pack of the antenna glands' }),
      'extra:ant': eur(round2(214.99 / 1.19), { mfrPart: 'Poynting A-MIMO-0004-V2-04-W (white)', supplier: 'wlan-shop24.de', url: 'https://www.wlan-shop24.de/poynting-mimo-4-19-antenna-5g-4g-antenna-4x4-mimo', stock: 'available (page read 2026-12-15)', leadTime: '1-2 working days in Germany', source: 'wlan-shop24.de 2026-12-15: 214.99 EUR incl. 19 % VAT, white', note: 'the white radome stays cooler in the sun; GNSS variant MIMO-4-14 V2 if LH wants GNSS' }),
      'extra:ant-gland': huf(598.7, { mfrPart: 'Phoenix Contact G-INB M16 x 1.5, 4.5-10 mm, IP68', supplier: 'RS (0517543)', url: 'https://hu.rs-online.com/web/p/tomszelencek/0517543', stock: 'to confirm', source: 'RS HU 5 987 HUF net per 10 (search copy 2026-12-15); RS PRO 5-10 mm 2 855 HUF net per 10', note: 'the SMA plug (8 mm across flats) has to pass the open seal; the lead diameter (RTK-031) is not published: both to check on the antenna' }),
      'extra:ant-lead': eur(20.5, { mfrPart: 'type open', supplier: 'DigiKey or RS', stock: 'to confirm', source: 'by analogy: the 1 m RG316 SMA plug to plug lead Amphenol RF 135101-01-M1.00, 20.50 EUR at digikey.fr (search 2026-12-15); no price found for 1 m plug to jack', note: 'or that plug to plug lead with an SMA jack to jack adapter' }),
      'extra:ant-plate': eur(0, { supplier: 'Metal Industry', responsibility: 'metal-industry', source: 'not in their quoted scope yet', note: 'to add to the Metal Industry scope (sheet laser, aluminium)' }),
      'extra:marker-strip': huf(1210, { mfrPart: 'WAGO 793-5566 WMB 1-50', supplier: 'Lumenet', url: 'https://lumenet.hu/wago-793-5566-wmb-multi-jelolorendszer-1-50-4044918805841', stock: '8 (2026-10-14)', source: 'lh-poc BOM' }),
      'extra:cable-ties': huf(766, { mfrPart: 'HESTORE CV 200/4,8/B (100.299.89)', supplier: 'HESTORE', url: 'https://www.hestore.hu/prod_10029989.html', source: 'lh-poc BOM, 2026-10-14' }),
      'extra:sign-w012-door': huf(245, { mfrPart: 'HESTORE ISO7010-W012-50X43 (100.509.84)', supplier: 'HESTORE', url: 'https://www.hestore.hu/prod_10050984.html', stock: 'more than 25 (2026-10-14)', source: 'lh-poc BOM' }),
      'extra:signs-set': huf(245, { mfrPart: 'HESTORE ISO 7010 signs, 50 x 43 mm class', supplier: 'HESTORE', source: 'price taken as the W012 door sign', note: 'price by analogy; the W018 signs are drawn 100 mm, outdoor grade to choose' }),
      'extra:heater-foil': eur(6, { perOrder: true, source: 'estimate, not searched', note: 'one roll for both units; also clads the hose insulation if Armafinish is dropped' }),
      'extra:earth-label': huf(70.52, { mfrPart: 'HESTORE PROT-EARTH-20X20 (100.510.10)', supplier: 'HESTORE', url: 'https://www.hestore.hu/prod_10051010.html', stock: 'more than 500 (2026-10-14)', source: 'lh-poc BOM' }),
      'extra:rating-plate': huf(5433, { mfrPart: 'Avery Zweckform L6013-8 (A4, silver polyester, 8 sheets)', supplier: 'averybolt.hu', url: 'https://averybolt.hu/avery-zweckform-L6013-8-ezust-ipari-etikett-cimke', perOrder: true, source: 'lh-poc BOM, 6 900 gross (2026-10-14)', note: 'one pack for both units' }),

      // Terminal blocks, rail and duct.
      'part:TB-2.5': huf(154, { mfrPart: 'WAGO 2002-1201', supplier: 'Lumenet', url: 'https://lumenet.hu/wago-2002-1201-topjob-s-025-25-mm2-szurke-atmeno-sorkapocs-4017332999168', stock: 'in stock (2026-10-14)', source: 'lh-poc BOM' }),
      'part:TB-2.5-N': huf(154, { mfrPart: 'WAGO 2002-1204 (blue)', supplier: 'Lumenet', source: 'price taken as the grey 2002-1201 at Lumenet (lh-poc BOM); Buerklin 0.82 EUR incl. VAT each per 100, DigiKey 2.78 EUR at 1', note: 'price by analogy, check the page' }),
      'part:TB-PE': eur(2.11, { mfrPart: 'WAGO 2002-1207 (green-yellow, 2 conductors)', supplier: 'Buerklin', source: 'buerklin.com about 2.51 EUR incl. VAT (search copy, 2026-11-25); DigiKey 6.31 EUR at 1' }),
      'part:TB-2.5-Q': huf(328, { mfrPart: 'WAGO 2002-1401', supplier: 'Lumenet', url: 'https://lumenet.hu/wago-2002-1401-4-vezetos-atmeno-sorkapocs-szurke-25mm2-4017332999281', stock: 'in stock (2026-10-14)', source: 'lh-poc BOM' }),
      'part:TB-2.5-Q-N': huf(310, { mfrPart: 'WAGO 2002-1404', supplier: 'Lumenet', url: 'https://lumenet.hu/wago-2002-1404-4-vezetos-atmeno-sorkapocs-kek-25mm2-4017332999304', stock: 'more than 100 (2026-10-14)', source: 'lh-poc BOM' }),
      'part:TB-FUSE-WSI': huf(1202, { mfrPart: 'Weidm\u00fcller WSI 4 1886580000', supplier: 'Lumenet', url: 'https://lumenet.hu/biztositos-sorkapocs-63a-4mm2-wsi-4-1886580000-weidmuller-4032248492060', stock: 'more than 50 (lh-poc BOM); RS HU 9 in stock at 1 363 Ft net (search 2026-12-23)', source: 'lh-poc BOM', note: 'no end plate needed' }),
      'part:TB-PE-Q': huf(881, { mfrPart: 'WAGO 2002-1407', supplier: 'Lumenet', url: 'https://lumenet.hu/wago-2002-1407-topjob-s-025-25-mm2-z-s-4-vezetekes-foldelokapocs-4017332999311', stock: 'in stock (2026-10-14)', source: 'lh-poc BOM' }),
      'part:TB-DIODE-V3': huf(1457, { mfrPart: 'Legrand Viking 3 037154 (1N4007)', supplier: 'Lumenet', url: 'https://lumenet.hu/legrand-viking3-fazis-2-5mm2-diodas-sorkapocs-szurke-1-emeletes-csavarral-leg037154', stock: '8 (2026-10-14)', source: 'lh-poc BOM' }),
      'part:END-PLATE-V3': huf(157, { mfrPart: 'Legrand Viking 3 037555', supplier: 'Lumenet', url: 'https://lumenet.hu/legrand-viking3-szigetelo-vegzaro-szak-eseten-6-mm-hez-funkcios-eseten-5-mm-hez-leg037555', stock: '5 (2026-10-14)', source: 'lh-poc BOM' }),
      'part:END-PLATE': huf(110, { mfrPart: 'WAGO 2002-1291', supplier: 'Lumenet', url: 'https://lumenet.hu/wago-2002-1291-topjob-s-veglap-szurke-2001-2002-sorozatu-sorkapcsokhoz-4055143234085', stock: 'in stock (2026-10-14)', source: 'lh-poc BOM' }),
      'part:END-PLATE-Q': huf(146, { mfrPart: 'WAGO 2002-1491', supplier: 'Lumenet', url: 'https://lumenet.hu/wago-2002-1491-topjob-s-veglap-szurke-2001-2002-sorozatu-sorkapcsokhoz-4055143234238', stock: 'special order', leadTime: '7-14 days', source: 'lh-poc BOM' }),
      'part:END-STOP': huf(176, { mfrPart: 'WAGO 249-116', supplier: 'Lumenet', url: 'https://lumenet.hu/wago-249-116-vegbak-6mm-szurke-4017332270823', stock: 'in stock (2026-10-14)', source: 'lh-poc BOM' }),
      'rail:ts35': ftGross(2110, { mfrPart: 'Schneider NSYSDR200BD, TS35 x 7.5 perforated, 2 m', supplier: 'Lumenet', url: 'https://lumenet.hu/schneider-electric-linergy-tr-terminals-blocks-nsysdr200bd-din-sin-7-5x35-2m-perf', stock: 'more than 10', source: 'Lumenet 2 110 Ft gross (2026-11-25)' }),
      'duct:40 x 60': ftGross(8540, { mfrPart: 'Legrand Transcab 636107, 40 x 60 slotted PVC, grey', supplier: 'Lumenet', url: 'https://lumenet.hu/legrand-transcab-40x60-perforalt-muanyag-vezetekcsatorna-636107-3245066361079', stock: 'more than 20 m', source: 'Lumenet 4 270 Ft gross per m (2026-11-25), so 8 540 Ft gross per 2 m piece', note: 'that the cover is included is not confirmed' }),

      // Fuses of -XD3 and -KF2 (5 x 20 mm), one spare per rating.
      'fuse:T1A': huf(57, { mfrPart: '5 x 20 mm glass, T1A', supplier: 'Lumenet', url: 'https://lumenet.hu/uvegbiztositek-5x20-t-1-0-a-2220047101005', stock: 'more than 100', source: 'lh-poc BOM' }),
      'fuse:T0.5A': huf(61, { mfrPart: '5 x 20 mm glass, T500mA', supplier: 'Lumenet', url: 'https://lumenet.hu/uvegbiztositek-5x20-t-500ma-2220182201004', stock: 'in stock', source: 'lh-poc BOM' }),
      'fuse:T8A': eur(0.13, { mfrPart: 'Littelfuse 0218008.MXP (5 x 20 mm glass, T8A)', supplier: 'JLCPCB / LCSC (C142703)', source: 'kf2-board.json parts: 0.14 USD' }),
      'fuse:T2A': huf(58, { mfrPart: '5 x 20 mm glass, T2A', supplier: 'Lumenet', url: 'https://lumenet.hu/uvegbiztositek-5x20-t-2-0a-2220047400504', source: 'lh-poc BOM' }),
      'fuse:T3.15A': huf(57, { mfrPart: '5 x 20 mm glass, T3.15A', supplier: 'Lumenet', url: 'https://lumenet.hu/uvegbiztositek-5x20-t-3-15a-2220047701007', stock: 'more than 50 (2026-10-14)', source: 'lh-poc BOM' }),
      'fuse:T5A': huf(57, { mfrPart: '5 x 20 mm glass, T5A', supplier: 'Lumenet', source: 'price taken as the T3.15A and T4A of the same series (lh-poc BOM)', note: 'price by analogy, check the page' }),

      // Ferrules, lugs and markers (lh-poc parts).
      'ferrule:single:0.25': huf(709, { mfrPart: 'Haupa 270714 0.25/6 light blue', supplier: 'Lumenet', url: 'https://lumenet.hu/erveghuvely-szigetelt-025-6-vilagoskek-270714-haupa-4011923096281', pack: 100, source: 'lh-poc BOM' }),
      'ferrule:twin:0.25': huf(3.15, { mfrPart: 'twin ferrule 2 x 0.25 (Stilo series)', supplier: 'Lumenet', source: 'price taken as the Stilo STI1116 twin 2 x 1.0 (lh-poc BOM)', note: 'price by analogy, check the page' }),
      'ferrule:single:0.5': huf(15, { mfrPart: 'Ettinger NITI 0,5x8 WH (K8050WS)', supplier: 'HESTORE', url: 'https://www.hestore.hu/prod_10023957.html', source: 'lh-poc BOM' }),
      'ferrule:single:0.75': huf(236, { mfrPart: 'Haupa 270803/25 0.75/8 grey (SmallPack)', supplier: 'Lumenet', url: 'https://lumenet.hu/erveghuvely-szigetelt-075-8-szurke-270803-25-smallpack-haupa-25db-bliszter-4011923582142', pack: 25, stock: 'in stock (2026-10-14)', source: 'lh-poc BOM' }),
      'ferrule:twin:0.75': huf(3.15, { mfrPart: 'twin ferrule 2 x 0.75 (Stilo series)', supplier: 'Lumenet', source: 'price taken as the Stilo STI1116 twin 2 x 1.0 (lh-poc BOM)', note: 'price by analogy, check the page' }),
      'ferrule:single:1.5': huf(236, { mfrPart: 'Haupa 270808/25 1.5/8 black (SmallPack)', supplier: 'Lumenet', url: 'https://lumenet.hu/erveghuvely-szigetelt-15-8-fekete-270808-25-smallpack-haupa-25db-bliszter-4011923582166', pack: 25, stock: 'in stock (2026-10-14)', source: 'lh-poc BOM' }),
      'ferrule:twin:1.5': huf(10.24, { mfrPart: 'Stilo STI1117 twin 2 x 1.5/8 black', supplier: 'Lumenet', url: 'https://lumenet.hu/erveghuvely-iker-2-1-5-8-fekete', stock: 'more than 1000 (2026-10-14)', source: 'lh-poc BOM' }),
      'ferrule:single:2.5': huf(256, { mfrPart: 'Haupa 270810/25 2.5/8 blue (SmallPack)', supplier: 'Lumenet', url: 'https://lumenet.hu/erveghuvely-szigetelt-25-8-kek-270810-25-smallpack-haupa-25db-bliszter-4011923582173', pack: 25, stock: 'in stock (2026-10-14)', source: 'lh-poc BOM' }),
      'ferrule:twin:2.5': huf(12.6, { mfrPart: 'Stilo STI1118 twin 2 x 2.5/10 blue', supplier: 'Lumenet', url: 'https://lumenet.hu/erveghuvely-iker-2-2-5-10-kek', stock: 'more than 1000 (2026-10-14)', source: 'lh-poc BOM' }),
      'ferrule:single:4': huf(7.87, { mfrPart: 'Weidmueller H4.0/18 9026010000 (4.0/10 grey)', supplier: 'Lumenet', url: 'https://lumenet.hu/erveghuvely-szigetelt-40-10-szurke-h4-0-18-9026010000-weidmuller-4008190117382', stock: 'more than 200 (2026-10-14)', source: 'lh-poc BOM' }),
      'lug:M6:yellow': huf(41.7, { mfrPart: 'Haupa 260288 SSZ6 2.5-6/6, insulated', supplier: 'Lumenet', url: 'https://lumenet.hu/szemes-saru-szigetelt-ssz6-25-6-6-260288-4011923088743', stock: 'more than 1000 (2026-10-14)', source: 'lh-poc BOM' }),
      'lug:M6:blue': huf(27.6, { mfrPart: 'Haupa 260274 KSZ6, insulated, 1.5-2.5 mm2, M6', supplier: 'Lumenet', url: 'https://lumenet.hu/szemes-saru-szigetelt-ksz6-260274-4011923088675', stock: 'more than 1000 (2026-10-14)', source: 'lh-poc BOM' }),
      'marker:0': eur(16.25, { mfrPart: 'NIIMBOT C1 PVC marker tube 1.5 mm2, white', supplier: 'niimbot.eu', url: 'https://niimbot.eu/hu/term%C3%A9k/niimbot-c1-PVC-vezet%C3%A9kjel%C3%B6l%C5%91k-15mm%C2%B2/', pack: 1000, source: 'lh-poc BOM (19.99 EUR incl. 23 % VAT)', note: 'the lh-poc NIIMBOT C1 printer is reused' }),
      'marker:1': eur(16.25, { mfrPart: 'NIIMBOT C1 PVC marker tube 0.75 mm2, white', supplier: 'niimbot.eu', url: 'https://niimbot.eu/hu/term%C3%A9k/niimbot-c1-PVC-vezet%C3%A9kjel%C3%B6l%C5%91k-075mm%C2%B2/', pack: 1000, source: 'lh-poc BOM' }),
      'marker:2': huf(118, { mfrPart: 'Haupa 262502 cable tie 100 x 2.5 with a printed marker tube piece', supplier: 'Lumenet', url: 'https://lumenet.hu/kabelkotegelo-100x25-natur-262502-haupa-4011923098582', pack: 50, stock: 'more than 1000 (2026-10-14)', source: 'lh-poc BOM' }),

      'enclosure': ftGross(115249, { mfrPart: 'Schneider Spacial S3D NSYS3D8640P (with mounting plate)', supplier: 'Lumenet', url: 'https://lumenet.hu/schneider-electric-spacial-s3d-nsys3d8640p-elosztoszekreny-h800xw600xd400-szerelolappal', stock: 'more than 10 in 3-7 working days (page read 2026-12-15)', leadTime: '3-7 working days', source: 'Lumenet 115 249 Ft gross (2026-12-15); Buerklin 263.03 EUR incl. VAT but 1 in stock' }),

      // Wire: estimates per unit (metres), not orders.
      'wire:H05V-K|0.75|BU': WIRE(44, { qty: 7, mfrPart: 'H05V-K 1 x 0.75 blue', supplier: 'Lumenet', source: 'Lumenet 56 Ft gross per m for the black one (2026-11-25), more than 1000 m' }),
      'wire:H05V-K|0.75|RD': WIRE(44, { qty: 10, mfrPart: 'H05V-K 1 x 0.75 red', supplier: 'Lumenet', source: 'Lumenet 56 Ft gross per m for the black one (2026-11-25), more than 1000 m' }),
      'wire:H07V-K|1.5|BN': WIRE(87.5, { qty: 6, mfrPart: 'MKH (H07V-K) 1 x 1.5 brown', note: 'price as the other 1.5 mm2 colours' }),
      'wire:H07V-K|1.5|BU': WIRE(87.5, { qty: 9, mfrPart: 'MKH (H07V-K) 1 x 1.5 blue', url: 'https://zsvill.hu/kabelek--vezetekek/vezetekek/mkh/mkh-1x1-5-kek' }),
      'wire:H07V-K|1.5|GNYE': WIRE(87.5, { qty: 5, mfrPart: 'MKH (H07V-K) 1 x 1.5 green-yellow', url: 'https://zsvill.hu/kabelek--vezetekek/vezetekek/mkh/mkh-1x1-5-zs' }),
      'wire:H07V-K|1.5|RD': WIRE(85, { qty: 3, mfrPart: 'MKH (H07V-K) 1 x 1.5 red', url: 'https://zsvill.hu/kabelek--vezetekek/vezetekek/mkh/mkh-1x1-5-piros' }),
      'wire:H07V-K|1.5|WH': WIRE(201, { qty: 2, mfrPart: 'H07V-K 1 x 1.5 white (HESTORE 100.498.61)', supplier: 'HESTORE', url: 'https://www.hestore.hu/prod_10049861.html', source: 'lh-poc BOM (HESTORE, per metre)' }),
      'wire:H07V-K|2.5|BN': WIRE(139.1, { qty: 10, mfrPart: 'MKH (H07V-K) 1 x 2.5 brown', note: 'price as the other 2.5 mm2 colours' }),
      'wire:H07V-K|2.5|BU': WIRE(139.1, { qty: 6, mfrPart: 'MKH (H07V-K) 1 x 2.5 blue', url: 'https://zsvill.hu/kabelek--vezetekek/vezetekek/mkh/mkh-1x2-5-kek-h07v-k' }),
      'wire:H07V-K|2.5|GNYE': WIRE(139.1, { qty: 3, mfrPart: 'MKH (H07V-K) 1 x 2.5 green-yellow', url: 'https://zsvill.hu/kabelek--vezetekek/vezetekek/mkh/mkh-1x2-5-zs' }),
      'wire:H07V-K|4|GNYE': WIRE(243, { qty: 2, mfrPart: 'MKH (H07V-K) 1 x 4 green-yellow', url: 'https://zsvill.hu/kabelek--vezetekek/vezetekek/mkh/mkh-1x4-zs-h07v-k-meretre-vagva' }),
      'wire:H07V-K|6|GNYE': WIRE(451, { qty: 2, mfrPart: 'MKH (H07V-K) 1 x 6 green-yellow, cut to length', supplier: 'argep.hu listing', source: 'argep.hu 364-451 Ft per m (VAT not clear, 2026-11-25)' }),

      // Cables: estimates per unit (metres of the cut-to-length ones), not orders.
      'cable:WD1': cable(5, 'h07rnf3g25', { note: 'site supply run: the distance to the site connection is open' }),
      'cable:WD5': cable(1.5, 'h05vvf3g15'),
      'cable:WD6': cable(1.5, 'h05vvf3g15', { note: 'not needed with the 570801201 (heater inside the unit, fed through its own supply): drop or keep, OPEN' }),
      'cable:WD12': cable(1, 'h05vvf2x15'),
      'cable:WD13': cable(1, 'ysly2x075', { note: 'the -KF2 plug with the -KF2 parts, the other plug with the MSE 20' }),
      'cable:WD2': huf(6000, { mfrPart: 'Leadshine mounted motor cable for the ELM1 (IP67 connector, no brake cores)', supplier: 'Variometrum (HU)', url: 'https://variometrum.eu/en/leadshine-elm1-ac-servo-motor-400w', source: 'user 2026-12-15: 6 000 HUF net each', note: LEADSHINE_LENGTH }),
      'cable:WG1': huf(15000, { mfrPart: 'Leadshine mounted encoder cable for the ELM1 (IP67 connector)', supplier: 'Variometrum (HU)', url: 'https://variometrum.eu/en/leadshine-elm1-ac-servo-motor-400w', source: 'user 2026-12-15: 15 000 HUF net each', note: LEADSHINE_LENGTH }),
      'cable:WG2': est(1, { mfrPart: 'EL8 CN1 I/O cable, 1 m', supplier: 'Variometrum or Power Belt (quote)', price: 15, currency: 'EUR', source: 'estimate: no price found (2026-12-15)', note: 'type to take from the EL8-EC manual' }),
      'cable:WG7': eur(round2(30.59 / 1.19), { mfrPart: 'binder 79 3430 37 04 (M12 A female, 4-pole, 5 m PUR lead, IP69K)', supplier: 'Buerklin', stock: 'to confirm', source: 'buerklin.com 30.59 EUR incl. VAT (search 2026-12-15); Murrelektronik 7000-12221-6140500 in PVC 22.46 EUR net at RS IE', note: 'the limit switch has an M12 connector; cheaper to check: Pepperl+Fuchs V1-G-BK5M-PUR-U, 5 m PUR for drag chains, 19.95 EUR net, and Balluff from 14.45 EUR (search 2026-12-23)' }),
      'cable:WG8': eur(round2(30.59 / 1.19), { mfrPart: 'binder 79 3430 37 04 (M12 A female, 4-pole, 5 m PUR lead, IP69K)', supplier: 'Buerklin', stock: 'to confirm', source: 'buerklin.com 30.59 EUR incl. VAT (search 2026-12-15); Murrelektronik 7000-12221-6140500 in PVC 22.46 EUR net at RS IE', note: 'the limit switch has an M12 connector; cheaper to check: Pepperl+Fuchs V1-G-BK5M-PUR-U, 5 m PUR for drag chains, 19.95 EUR net, and Balluff from 14.45 EUR (search 2026-12-23)' }),
      'cable:WD3': cable(3, 'ysly2x075'),
      'cable:WD4': kit('lead of the camera supply -TB3 (tower BOM)'),
      'cable:WG9': eur(57.66, { qty: 2, mfrPart: 'Tether Tools TetherPro CUC15RT-BLK (USB-C to USB-C, USB 3.2 Gen 1 5 Gbit/s, 4.6 m, right-angle C at the camera)', supplier: 'teamworkphoto.com', stock: 'in stock, call to confirm (search 2026-12-15)', source: 'teamworkphoto.com: 69.19 EUR incl. VAT, 57.66 EUR excl. VAT; aio.lv 48.75 EUR excl. VAT (price valid to 2026-07-10)', note: 'one piece from -KF5 to the camera, no couplers (the maker rates the 4.6 m for 5 Gbit/s); in the cassette round the gearbox it bends through about a 2-2.5 % strain range, which it is not rated for, so it is changed every six months (user 2026-12-13: 3 years first, the change in maintenance): 2 per unit = fitted plus the spare for the first change, 5 changes per unit in 3 years; P-clip clamps at both band ends and at the camera; the Orin watches the USB link (errors, resets, fall-back to USB 2) to call the change early; needs a USB-C host port on -KF5 (else the TetherPro USB-A to USB-C cable)' }),
      'cable:WG3': kit('the leads of the booster fan; the AWG 22 extension from the wire stock'),
      'cable:WG25': kit('the lead of the fan'),
      'cable:WG26': kit('the lead of the fan'),
      'cable:WG42': kit('a piece of the CAN bus cable of the tower BOM (can-cable), with plugs of the board parts'),
      'cable:WG40': kit('the CAN bus cable of the tower BOM (can-cable), with plugs of the board parts'),
      'cable:WG41': kit('the rest of the CAN bus cable (tower BOM)'),
      'cable:WG30': cable(0.5, 'liycy2x025'),
      'cable:WG31': cable(0.5, 'liycy2x025'),
      'cable:WG32': cable(0.5, 'liycy2x025'),
      'cable:WG33': cable(0.5, 'liycy2x025', { note: 'optional sensor' }),
      'cable:WG28': cable(1, 'liycy2x025'),
      'cable:WG29': cable(1, 'liycy2x025'),
      'cable:WG35': cable(1.5, 'busld'),
      'cable:WG34': cable(1.5, 'busld'),
      'cable:WG14': cable(1.5, 'liycy2x025'),
      'cable:WG15': cable(1, 'liycy2x025'),
      'cable:WG16': cable(1, 'liycy4x025'),
      'cable:WG27': est(0.1, { price: 20, currency: 'EUR', source: 'estimate', note: 'own harness of about 60 mm: housings and crimps, about 2 EUR' }),
      'cable:WD7': cable(0.2, 'ysly2x075', { note: 'plugs with the -KF2 parts' }),
      'cable:WD8': cable(0.6, 'ysly2x075', { note: 'plugs with the -KF2 parts' }),
      'cable:WD9': cable(0.6, 'ysly2x075', { note: 'the router power plug comes with -TF1' }),
      'cable:WG36': cable(1.2, 'h05vk05', { note: 'two cores of about 0.6 m' }),
      'cable:WG39': est(4, { price: 0.94, currency: 'EUR', mfrPart: 'Lapp OELFLEX CLASSIC 110 4 x 0.5 class, black, UV resistant (type open)', supplier: 'Buerklin', source: 'the grey 1119754/1119004 class at Buerklin: 1.12 EUR incl. VAT per m at 10 m (search 2026-12-15); the black one to price' }),
      'cable:WG20': Object.assign({}, CABLE.cat6a1),
      'cable:WG21': Object.assign({}, CABLE.cat6a1),
      'cable:WG22': Object.assign({}, CABLE.cat6a2)
    }, towerRows)
  };
})();
