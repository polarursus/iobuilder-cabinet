window.Wiring = window.Wiring || {};

// Cost and procurement BOM of the Digitize R MVP for two units (draft of 2026-11-25). Placement
// layout: no conductor is routed, so the wire and cable quantities are estimates (engine) and
// not order quantities. Responsibilities (user 2026-11-25): the electrical box complete and the
// climate unit by IO Builder; the metalwork by Metal Industry, 8000 EUR for both units together
// (4000 EUR per unit); glass, insulation and 3D printing by IO Builder. The tower and site items
// come from bom-tower.js (Wiring.bomTower); the router -TF1 and the camera are supplied by LH.
// Prices are net of VAT: EUR rows as found (USD at 0.92, GBP at 1.17 EUR), HUF rows from the
// lh-poc purchase research of 2026-10-13/14 where the part is the same; the rate is the tower
// BOM's 400 HUF per EUR. Quantities are per unit; perOrder rows count once for the order.
Wiring.bomDefaults = (function () {
  'use strict';

  const tower = Wiring.bomTower || { units: 2, items: [] };
  const eur = (price, o) => Object.assign({ price, currency: 'EUR' }, o);
  const huf = (price, o) => Object.assign({ price, currency: 'HUF' }, o);
  const usd = (v) => Math.round(v * 0.92 * 100) / 100;
  const gbp = (v) => Math.round(v * 1.17 * 100) / 100;
  // Wire and cable estimates (placement layout): metres per unit, not an order quantity.
  const est = (qty, o) => Object.assign({ qty, estimate: true }, o);

  // Cable prices per metre (net EUR) and their sources, shared by the cable rows below.
  const CABLE = {
    ysly2x075: huf(117.5, { mfrPart: 'YSLY-OZ 2 x 0.75', supplier: 'ZS-VILL', url: 'https://zsvill.hu/kabelek-vezetekek/kabelek/vezerlokabelek/ysly-oz-2x075-vezerlokabel', stock: 'external stock (2026-10-14)', source: 'lh-poc BOM, per metre' }),
    h05vk05: huf(48, { mfrPart: 'MCSKH (H05V-K) 1 x 0.5', supplier: 'ZS-VILL', url: 'https://zsvill.hu/kabelek--vezetekek/mcskh-1x0-5-sarga', source: 'lh-poc BOM, per metre' }),
    liycy4x025: eur(0.76, { mfrPart: 'Helukabel LiYCY 4 x 0.25 (18191521)', supplier: 'HESTORE', url: 'https://www.hestore.hu/prod_10050486.html', stock: 'more than 450 m in 3 working days', source: 'HESTORE 483 Ft net per m at 1 m, 0.76 EUR from 5 m, 0.69 EUR from 10 m (2026-11-25)' }),
    liycy2x025: eur(1.14, { mfrPart: 'LiYCY 2 x 0.25 grey (Buerklin 94F3230)', supplier: 'Buerklin', url: 'https://www.buerklin.com/en/control-cable-shielded/p/94f3230', stock: '1424 m', source: 'buerklin.com about 1.14 EUR per m, 10 m minimum, VAT status not confirmed (2026-11-25)' }),
    h05vvf3g15: eur(0.67, { mfrPart: 'H05VV-F 3G1.5 black', supplier: 'Lumenet', url: 'https://lumenet.hu/shop_search.php?search=H05VV-F%203x1%2C5', stock: 'more than 1000 m', source: 'Lumenet 339 Ft gross per m (2026-11-25)' }),
    h05vvf2x15: eur(0.46, { mfrPart: 'H05VV-F 2 x 1.5 white', supplier: 'Lumenet', stock: 'more than 1000 m', source: 'Lumenet 235 Ft gross per m (2026-11-25)' }),
    h07rnf3g25: eur(1.99, { mfrPart: 'H07RN-F 3G2.5', supplier: 'Lumenet', url: 'https://lumenet.hu/shop_search.php?search=H07RN-F%203x2%2C5', stock: 'more than 200 m', source: 'Lumenet 1 009 Ft gross per m (2026-11-25)' }),
    busld: eur(2.3, { mfrPart: 'Lapp UNITRONIC BUS LD 2 x 2 x 0.22 (2170204)', supplier: 'Rapid Online (UK)', url: 'https://www.rapidonline.com/lapp-2170204-unitronic-bus-ld-violet-bus-cable-2-x-2-x-0-22mm-63-5736', stock: 'back order', leadTime: '6 weeks', source: 'Rapid 1.97 GBP net per m from 3 m (2026-11-25); Buerklin about 2.64-3.02 EUR per m, about 15 100 m in 7 days' }),
    cat6a1: eur(4.39, { mfrPart: 'Legrand LCS3 Cat 6A S/FTP LSZH patch cable 1 m (051866)', supplier: 'Lumenet', url: 'https://lumenet.hu/legrand-patch-kabel-cat6a-s-ftp-lszh-1m-zold-d6-2mm-lcs3-leg051866', stock: 'supplier stock, ships fast', source: 'Lumenet 2 230 Ft gross (2026-11-25)' }),
    cat6a2: eur(4.02, { mfrPart: 'Legrand LCS3 Cat 6A S/FTP LSZH patch cable 2 m (051552)', supplier: 'Lumenet', url: 'https://lumenet.hu/legrand-patch-kabel-cat6a-s-ftp-lszh-2-meter-lcs3-leg051552', stock: 'supplier stock, ships fast', source: 'Lumenet 2 043 Ft gross (2026-11-25)' })
  };
  // A cable row: the estimate per unit with the price of its cable type.
  const cable = (qty, type, o) => Object.assign(est(qty), CABLE[type], o);
  const kit = (note) => ({ price: 0, currency: 'EUR', note });

  // Single-core wire: about 0.7 m per wire plus 20 %, at least 2 m (no routes yet).
  const WIRE = (price, o) => est(o.qty, Object.assign({ price, currency: 'HUF', supplier: 'ZS-VILL', source: 'lh-poc BOM (ZS-VILL, per metre, 2026-10-14)' }, o));

  // Tower and site items: their group becomes a category, their responsibility one of ours
  // (glass, insulation and prints are IO Builder's own work; LH supplies the camera).
  const TOWER_GROUPS = {
    metalwork: 'Tower: metalwork', glass: 'Tower: glass', lining: 'Tower: insulation', prints: 'Tower: 3D prints',
    seals: 'Tower: seals', fasteners: 'Tower: fasteners', bonding: 'Tower: bonding', 'hose-conduit': 'Tower: hose and conduit', 'cable-belt': 'Tower: cable cassette',
    sensors: 'Tower: sensors and heaters', 'poc-parts': 'Tower: drive chain and optics', 'air-filter': 'Tower: air filter (proposal)'
  };
  const OWN_WORK = ['glass', 'lining', 'prints'];
  function towerResponsibility(it) {
    if (it.responsibility === 'metal-industry') return 'metal-industry';
    if (/^LH\b/.test(it.supplier || '')) return 'customer';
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
        it.id === 'mi-package' ? '8000 EUR for both units together, 4000 EUR per unit (user 2026-11-25)' : '', it.note]
        .filter(Boolean).join('; ')
    };
  });

  return {
    rate: 400,
    usdRate: 368,
    vat: 0.27,
    units: tower.units || 2,
    groupBy: 'responsibility',
    procurementColumns: true,
    displayCurrency: 'EUR',
    // Rows from the drawing belong to the box unless their row says otherwise.
    responsibility: 'box',
    responsibilities: [
      { id: 'box', title: 'IO Builder: electrical box and climate unit' },
      { id: 'metal-industry', title: 'Metal Industry: metalwork (8000 EUR for both units)' },
      { id: 'us', title: 'IO Builder: glass, insulation and 3D prints' },
      { id: 'bought', title: 'IO Builder: other tower and site parts' },
      { id: 'customer', title: 'LH: supplied by the customer' },
      { id: 'excluded', title: 'Not in this BOM (user 2026-11-25)' }
    ],

    // Box devices bought as one item each (terminal-type devices are counted as parts). Not
    // here: the tower devices (-BG1, -BG2, -BT3, -BT8 to -BT11, -EB2, -TB3, in
    // bom-tower.js), -MA1 (in the -TA1 kit), the camera -BR1 (LH), the site supply -XD0, the
    // heater -EB1 (inside the climate unit 570801201), the earth point -XE3 (tower bond point).
    devices: ['QB1', 'FA1', 'RF1', 'PG1', 'FB1', 'FC1', 'FC2', 'FC3', 'FC4', 'FC5', 'FC6', 'TB1', 'TB2', 'TA1', 'QA1', 'EC1', 'EB3',
      'KF2', 'SF1', 'BG3', 'PF2', 'PF3', 'PF4', 'KF1', 'KF5', 'TF1', 'BT6', 'BT7', 'BL1', 'GQ1'],

    extras: [
      { id: 'breather', group: 'Enclosure and mechanics', item: 'Breather STEGO DA 084, pack of 2', spec: 'two pressure compensation devices in the gland plate (box-breather)', qty: 1, unit: 'pack' },
      { id: 'lining-19', group: 'Enclosure and mechanics', item: 'Box lining Kaiflex KKplus s1 self-adhesive 19 mm (EN 13501-1 B-s1,d0)', spec: 'sides, top, bottom and door, 1.55 m2 per box with offcuts (box-lining, insul-fire-class); the tower takes about 1.0 m2 of the same sheet (bom-tower.js lining-19)', qty: 1.55, unit: 'm2' },
      { id: 'lining-10', group: 'Enclosure and mechanics', item: 'Box lining Kaiflex KKplus s1 self-adhesive 10 mm (EN 13501-1 B-s1,d0)', spec: 'back wall behind the plate, 0.48 m2 per box (box-lining, insul-fire-class)', qty: 0.48, unit: 'm2' },
      { id: 'box-prints', group: 'Enclosure and mechanics', item: 'Box prints in black PPS-CF (shape and strength, UL 94 V-0): hose bulkhead with its nut and flange', spec: 'printed in house; about 0.15 kg (to weigh from the models)', qty: 0.15, unit: 'kg' },
      { id: 'box-prints-pcabs', group: 'Enclosure and mechanics', item: 'Box air path prints in PC/ABS FR V0 (black; drawn blue for the supply and red for the return): booster seat with its posts, filter funnel, filter end cap, baffle, return foot and head', spec: 'printed in house; about 550 cm3 or 0.65 kg from the drawn parts (2-3 mm walls, the funnel about 130 cm3 with a 45 deg cone that prints without support from its fan plate, the cap a ribbed 3 mm disc), 0.75 kg with 15 % (estimate, not weighed)', qty: 0.75, unit: 'kg' },
      { id: 'flex-d63', group: 'Enclosure and mechanics', item: 'Aluminium flexible ventilation hose D63, semi-rigid, non-combustible', spec: 'tower return hose from the foot up to the head: 0.38 m drawn plus 2 x 40 mm over the spigots, 0.5 m per box', qty: 0.5, unit: 'm' },
      { id: 'flex-clips', group: 'Enclosure and mechanics', item: 'Stainless worm-drive hose clips for the D63 return hose (50-70 mm)', spec: 'one at each hose end on its printed spigot (the D63 roll brings two)', qty: 2 },
      { id: 'qb1-lock', group: 'Devices', item: 'Padlock adaptor for the -QB1 switch-disconnector, Schneider A9A26970', spec: 'pack of 10: locks -QB1 in the off position (EN 60204-1 5.3)', qty: 1 },
      { id: 'kf2-pcb', group: 'Devices', item: '-KF2 printed circuit board rev 0.3 and its assembly', spec: '270 x 152 mm, 6 layers, assembled at JLCPCB (the parts are in the -KF2 row)', qty: 1 },
      { id: 'wall-lugs', group: 'Enclosure and mechanics', item: 'Wall fixing lugs Schneider NSYAEFPFSC, set of 4', spec: 'the four rear lugs that carry the sun shield and the antenna arm (cab-outside-context)', qty: 1, unit: 'set' },
      { id: 'braid-door', group: 'Enclosure and mechanics', item: 'Earth braid door and gland plate to body, Schneider NSYEB156D6', spec: 'emc-braids', qty: 2 },
      { id: 'braid-plate', group: 'Enclosure and mechanics', item: 'Earth braid mounting plate to body, Schneider NSYEB2025D8', spec: 'emc-braids', qty: 1 },
      { id: 'shield-clamp', group: 'Enclosure and mechanics', item: 'Shield clamp Phoenix SK 35-D for the braided tower bundle', spec: 'on bare metal of the right wall at the conduit (emc-braid)', qty: 1 },
      { id: 'xe2-stud', group: 'Enclosure and mechanics', item: '-XE2 earth stud M6 with nuts and serrated washers', spec: 'through the right wall at the conduit stub', qty: 1, unit: 'set' },
      { id: 'rivet-nuts', group: 'Enclosure and mechanics', item: 'Rivet nut M5, zinc-plated steel', spec: 'fixings of the fan mounts through the duct bases (cabinet.js fixings: 5) and spares', qty: 10 },
      { id: 'gland-wd1', group: 'Enclosure and mechanics', item: 'Cable gland M20 with lock nut for -WD1', spec: 'polyamide, IP68', qty: 1 },
      { id: 'gland-wg39', group: 'Enclosure and mechanics', item: 'Cable gland M16 x 1.5 with lock nut for the signal lamp cable -WG39', spec: 'polyamide, IP68', qty: 1 },
      { id: 'ant', group: 'Devices', item: 'Outdoor 5G antenna for -TF1, Poynting MIMO-4-4 V2 white', spec: '4x4 MIMO 617-6000 MHz, IP69K, four 2 m leads with SMA plugs (ant-choice)', qty: 1 },
      { id: 'ant-bulkhead', group: 'Devices', item: 'SMA bulkhead jack to jack, stainless, IP68', spec: 'antenna entry in the gland plate (ant-entry)', qty: 4 },
      { id: 'ant-lead', group: 'Devices', item: 'SMA plug to SMA plug lead, RG316, 1 m', spec: 'from the bulkheads to the four mobile sockets of -TF1 (ant-leads-inside)', qty: 4 },
      { id: 'ant-tape', group: 'Enclosure and mechanics', item: 'Self-amalgamating tape, one roll', spec: 'over the mated SMA joints outside', qty: 1, unit: 'roll' },
      { id: 'ant-plate', group: 'Enclosure and mechanics', item: 'Antenna ground plate 220 x 220 x 3 mm and arm 40 x 4 mm, aluminium', spec: 'on the top left rear lug with the sun shield (ant-place)', qty: 1, unit: 'set' },
      { id: 'marker-strip', group: 'Ferrules and markers', item: 'Marker cards for TOPJOB S terminals', spec: 'WMB', qty: 1, unit: 'pack' },
      { id: 'cable-ties', group: 'Ferrules and markers', item: 'Cable ties 200 x 4.8 mm, pack of 100', spec: 'strain relief and the antenna leads', qty: 1, unit: 'pack' },
      { id: 'sign-w012-door', group: 'Safety signs and labels', item: 'Warning sign W012 electricity, 50 x 43 mm, pictogram only', spec: 'door', qty: 1 },
      { id: 'earth-label', group: 'Safety signs and labels', item: 'Protective earth symbol labels (IEC 60417-5019), 20 x 20 mm', spec: 'next to -XE1 and -XE2', qty: 2 },
      { id: 'rating-plate', group: 'Safety signs and labels', item: 'Rating plate and text labels, silver polyester, A4 sheets', spec: 'EN 60204-1 16.4 rating plate; one pack for both units', qty: 1, unit: 'pack' }
    ].concat(towerExtras),

    rows: Object.assign({
      // Devices.
      'dev:QB1': eur(18.35, { mfrPart: 'Schneider Acti9 iSW A9S65240 (2P 40 A)', supplier: 'Lumenet', url: 'https://lumenet.hu/schneider-electric-acti-9-isw-a9s65240-terheleskapcsolo-2p-40a-415ac', stock: 'special order', leadTime: '3-7 working days', source: 'Lumenet 9 323 Ft gross (2026-11-25)', note: 'user 2026-11-25; padlock adaptor in its own row' }),
      'dev:FA1': eur(35.24, { mfrPart: 'Schneider Acti9 iPRD20 1P+N 350 V (A9L20500)', supplier: 'Lumenet', url: 'https://lumenet.hu/schneider-electric-acti-9-iprd-a9l20500-tulfeszultseg-korlatozo-csbet-20ka-1p-n-350v', stock: 'more than 10', source: 'Lumenet 17 901 Ft gross (2026-11-25); Phoenix VAL-MS 230/1+1-FM 2804432 with a remote contact 47.14 EUR net, 6 in stock', note: 'user 2026-11-25' }),
      'dev:RF1': eur(55.6, { mfrPart: 'Schaffner FN2090-16-06 (DigiKey 817-1333-ND)', supplier: 'DigiKey', stock: '513 (FR site); 221 on the DE site', leadTime: '23 weeks factory', source: 'DigiKey 55.60 EUR at 1 (search copy, 2026-11-25); RS IE 56.24 EUR, 145 in stock', note: 'cheaper equivalent DIT TB1-16A0D0, about 27 EUR' }),
      'dev:PG1': eur(42.77, { mfrPart: 'Eastron SDM120 Modbus', supplier: 'Daycomp (CZ)', url: 'https://www.daycomp.eu/en/monitoring-and-management/12196-eastron-sdm120-modbus-electricity-meter-for-lan-controller-8592457183655.html', stock: '26', leadTime: 'about 5 days', source: 'daycomp.eu 42.77 EUR net (2026-11-25); energymetershop.com SDM120-Modbus-MID 32.76 EUR, out of stock', note: 'user 2026-11-25; MID not required' }),
      'dev:FB1': huf(28547, { mfrPart: 'Siemens 5SV3314-3 (type F, 2P 40 A 30 mA)', supplier: 'Lumenet', url: 'https://lumenet.hu/siemens-5sv3314-3-fi-rele-40a-2p-30ma-f-tipus-4001869484389', stock: '1 (2026-10-13)', source: 'lh-poc BOM, Lumenet 2026-10-13' }),
      'dev:FC1': huf(1583, { mfrPart: 'Schneider Acti9 iC60N A9F04106 (1P C6)', supplier: 'Lumenet', url: 'https://lumenet.hu/schneider-electric-acti-9-ic60n-a9f04106-kismegszakito-1p-c-6a', stock: 'more than 50 (2026-10-13)', source: 'lh-poc BOM, Lumenet 2026-10-13', note: 'C6 assumed for every MCB until the ratings are set' }),
      'dev:FC2': huf(1583, { mfrPart: 'Schneider Acti9 iC60N A9F04106 (1P C6)', supplier: 'Lumenet', url: 'https://lumenet.hu/schneider-electric-acti-9-ic60n-a9f04106-kismegszakito-1p-c-6a', stock: 'more than 50 (2026-10-13)', source: 'lh-poc BOM, Lumenet 2026-10-13', note: 'rating open' }),
      'dev:FC3': huf(1583, { mfrPart: 'Schneider Acti9 iC60N A9F04106 (1P C6)', supplier: 'Lumenet', url: 'https://lumenet.hu/schneider-electric-acti-9-ic60n-a9f04106-kismegszakito-1p-c-6a', stock: 'more than 50 (2026-10-13)', source: 'lh-poc BOM, Lumenet 2026-10-13', note: 'rating open' }),
      'dev:FC4': huf(3789, { mfrPart: 'Schneider Acti9 iC60N A9F05106 (1P D6)', supplier: 'Lumenet', url: 'https://lumenet.hu/schneider-electric-acti-9-ic60n-a9f05106-kismegszakito-1p-d-6a', stock: 'more than 20 in 3-7 working days (2026-12-10)', source: 'Lumenet 4812 Ft gross (3789 net at 27 % VAT), 2026-12-10', note: 'characteristic D: the climate unit manual asks for MCB type D or K' }),
      'dev:FC5': huf(1583, { mfrPart: 'Schneider Acti9 iC60N A9F04106 (1P C6)', supplier: 'Lumenet', url: 'https://lumenet.hu/schneider-electric-acti-9-ic60n-a9f04106-kismegszakito-1p-c-6a', stock: 'more than 50 (2026-10-13)', source: 'lh-poc BOM, Lumenet 2026-10-13', note: 'rating open' }),
      'dev:FC6': huf(1583, { mfrPart: 'Schneider Acti9 iC60N A9F04106 (1P C6)', supplier: 'Lumenet', url: 'https://lumenet.hu/schneider-electric-acti-9-ic60n-a9f04106-kismegszakito-1p-c-6a', stock: 'more than 50 (2026-10-13)', source: 'lh-poc BOM, Lumenet 2026-10-13' }),
      'dev:TB1': eur(gbp(76.01), { mfrPart: 'Mean Well XDR-480E-24', supplier: 'TME', stock: '20 (search copy, 2026-11-25)', source: 'TME 76.01 GBP net (search copy); XDR-480-24 at Radiomag 266.05 EUR net (3 pcs, 14-21 days), XDR-480-24PI at TME 147.31 USD (0 in stock)', note: 'user 2026-11-25, in place of the XDR-480-24 (scarce and dear in the EU): same 48 x 125.2 x 125 mm housing, -40 to +70 C (datasheet 2026-04-10)' }),
      'dev:TB2': huf(7480, { mfrPart: 'Mean Well XDR-120E-12', supplier: 'meanwell.hu', url: 'https://meanwell.hu/termekek/mean_well_xdr120e12_tapegyseg_120w12vdc-p4639/', stock: 'not shown', source: 'lh-poc BOM, meanwell.hu 2026-10-13 (9 500 gross)' }),
      'dev:TA1': eur(143.7, { mfrPart: 'StepperOnline A6-EC400H2B1-M17-STO kit with the A6M60-400H2B1-M17 motor (-MA1) and its 3 m cables', supplier: 'StepperOnline', stock: 'not shown (the page refuses automated reads)', source: 'lh-poc order 2026-10', note: 'kit with the motor -MA1; this placeholder kit has a brake motor, the MVP motor has none (mvp-no-brake)' }),
      'dev:QA1': eur(42, { mfrPart: 'Finder 22.74.0.024.1717 (3 NO + 1 NC, 32 A, 24 V AC/DC coil)', supplier: 'eibabo (DE)', leadTime: '11-12 days', source: 'eibabo 49.98 EUR incl. VAT (2026-11-25); Buerklin 48.74 EUR net, 1 week; Rapid UK 52.22 GBP net, 56 in stock', note: 'the NC contact is the -QA1 mirror contact (DI4)' }),
      'dev:EC1': eur(1636, { mfrPart: 'Seifert 570801201 (OC 5708-230V, heater and aluminium filter, mild steel RAL 7035)', supplier: 'OEM Automatic (Budaoers), Seifert distributor', stock: 'in stock at the distributor (user 2026-12-10); 2 pieces to confirm', leadTime: 'from stock, about 2 weeks (quote of 2026-11-22)', source: 'no quote for 570801201 yet; the figure is the OEM Automatic quote of 2026-11-22 for the stainless 57080182 (same unit, SS304 housing): 1636 EUR net, EXW Budaoers', note: 'STAND-IN price until the 570801201 quote: ask for 2 units, invoiced in 2026, with written confirmation that they were placed on the market in 2026 (R513A, F-gas Regulation 2024/573)' }),
      'dev:PF2': huf(773, { mfrPart: 'AUSPICIOUS L22-24VDC-R (HESTORE 100.469.54)', supplier: 'HESTORE', url: 'https://www.hestore.hu/prod_10046954.html', stock: 'more than 10 in stock (2026-12-11)', source: 'HESTORE 773 HUF net at 1 (5+ 575), 2026-12-11; the PoC lamp', note: '\u00d822.5 mm, IP65, -20..60 C' }),
      'dev:PF3': huf(772, { mfrPart: 'AUSPICIOUS L22-24VDC-Y (HESTORE 100.469.57)', supplier: 'HESTORE', url: 'https://www.hestore.hu/prod_10046957.html', stock: 'more than 5 in stock (2026-12-11)', source: 'HESTORE 772 HUF net at 1 (5+ 574), 2026-12-11; the PoC lamp', note: '\u00d822.5 mm, IP65, -20..60 C' }),
      'dev:PF4': huf(923, { mfrPart: 'AUSPICIOUS L22-24VDC-G (HESTORE 100.469.51)', supplier: 'HESTORE', url: 'https://www.hestore.hu/prod_10046951.html', stock: 'more than 5 in stock (2026-12-11)', source: 'HESTORE 923 HUF net at 1 (5+ 718), 2026-12-11; the PoC lamp', note: '\u00d822.5 mm, IP65, -20..60 C' }),
      'dev:EB3': eur(164.54, { mfrPart: 'STEGO CR 027, 02700.0-00', supplier: 'TME', stock: '24 (search copy, 2026-11-25)', source: 'TME 164.54 EUR net at 1; Buerklin 169.62 EUR net; RS UK 161.68 GBP' }),
      'dev:KF2': eur(0, { mfrPart: 'own board rev 0.3: parts (kf2-board.json, 100 lines)', supplier: 'JLCPCB / LCSC', stock: 'every part in JLC stock at its MOQ (2026-11-23)', source: 'user 2026-11-25: the board is one figure, 2000 EUR for both units', note: 'parts included in the -KF2 PCB row (about 105 USD per board at quantity 1, kf2-r3-parts)' }),
      'dev:SF1': huf(5512, { mfrPart: 'Schneider XB5AS8444 (button only)', supplier: 'Lumenet', url: 'https://lumenet.hu/schneider-electric-harmony-xb5-xb5as8444-komplett-muanyag-40-gombafeju-veszgomb-22-forgatasra-kioldo-2nc', stock: 'not shown', source: 'lh-poc BOM, Lumenet 2026-10-13 (7 000 gross)' }),
      'dev:BG3': huf(1832, { mfrPart: 'Moujen ME-8104 (roller lever, 1 NO + 1 NC, IP65)', supplier: 'HESTORE', url: 'https://www.hestore.hu/prod_10052058.html', stock: 'more than 50 (2026-10-14)', source: 'lh-poc BOM, HESTORE 100.520.58', note: 'type open in data.js; the lh-poc door contact' }),
      'dev:KF1': eur(usd(828), { mfrPart: 'AAEON UP Squared 7100 UPS-ASLN97-A10-0864 (N97, 8 GB, 64 GB eMMC)', supplier: 'AAEON eShop', stock: '2 left (2026-11-25)', source: 'eshop.aaeon.com 828 USD (live 2026-11-25); older snapshots 282-352 USD', note: 'ask for a quote; rated 0-60 C, -20 to 70 C only with the active cooler (WiTAS1); no separate wide-temperature SKU' }),
      'dev:KF5': eur(0, { mfrPart: 'ASRock Industrial iEP-6020E-000 (Jetson Orin NX 16 GB)', supplier: 'not in this BOM', responsibility: 'excluded', source: 'user 2026-11-25: the image-processing PC is not written into this BOM', note: 'left out of the totals by the user' }),
      'dev:TF1': eur(0, { mfrPart: 'Teltonika RUTC50', supplier: 'LH (customer supplied)', responsibility: 'customer', source: 'net-rutc50', note: 'supplied by LH; IO Builder mounts and powers it' }),
      'dev:BT6': eur(4.63, { mfrPart: 'TEWA TT05-10KC8-1S-T105-1500 (10k, B 3435, 1 %, 1.5 m lead)', supplier: 'DigiKey', url: 'https://www.digikey.hu/en/products/detail/tewa-sensors-llc/TT05-10KC8-1S-T105-1500/10264792', stock: '1358', source: 'DigiKey HU 1 851.58 Ft net (2026-11-25)', note: 'user 2026-11-25' }),
      'dev:BT7': eur(4.63, { mfrPart: 'TEWA TT05-10KC8-1S-T105-1500 (10k, B 3435, 1 %, 1.5 m lead)', supplier: 'DigiKey', url: 'https://www.digikey.hu/en/products/detail/tewa-sensors-llc/TT05-10KC8-1S-T105-1500/10264792', stock: '1358', source: 'DigiKey HU 1 851.58 Ft net (2026-11-25)', note: 'user 2026-11-25' }),
      'dev:BL1': eur(Math.round((33.2 + 18.1) * 100) / 100, { mfrPart: 'ELKO EP HRH-5 level relay (24-230 V AC/DC, DIN rail, 1 CO) with the Finder 072.11 floor probe', supplier: 'Lumenet', url: 'https://lumenet.hu/hrh-5-24-230vac-dc-folyadekszint-kapcsolo-elko-ep-5058-8595188136396', stock: 'relay more than 10; probe supplier stock', source: 'Lumenet: HRH-5 16 867 Ft gross, Finder 072.11 9 195 Ft gross (2026-11-25)', note: 'user 2026-11-25; the relay sits on R3 (17.6 mm); that the probe suits the relay and the setting for a contact closed when dry are to check' }),
      'dev:GQ1': eur(95.33, { mfrPart: 'ebm-papst 3214 J/2H4P (92 x 92 x 38 mm, 24 V, PWM, tach)', supplier: 'Farnell BE (1875276)', stock: '19 (search snapshot 2026-12-12, live page not read)', leadTime: 'next business day if in stock', source: 'search snapshot 2026-12-12: Farnell BE 95.33 EUR net; Buerklin 90B1896 58.05 EUR, 6 weeks; RS 749-6972 100.10 EUR (back order in 2024)', note: 'one fan in place of the Delta pair (user 2026-12-12); confirm stock and price live before ordering' }),
      // Box extras.
      'extra:breather': eur(gbp(11.2), { mfrPart: 'STEGO DA 084, 08400.0-02-9002 (pack of 2)', supplier: 'RS UK', stock: 'Farnell 466 packs', source: 'box-breather (DECISIONS): RS UK about 11.2 GBP per pack; Farnell about 19.6 USD per pack' }),
      'extra:lining-19': eur(30, { mfrPart: 'Kaimann Kaiflex KKplus s1 endless sheet, self-adhesive, 19 mm (KK+s1-Pl-e-...-19-SK)', supplier: 'quote needed', responsibility: 'us', stock: 'not confirmed', source: 'no KKplus s1 shop price found on 2026-12-12 (German shops list KKplus without a stated grade at 12-17 EUR/m2 incl. VAT; Armaflex Ultima SK 19 mm, B-s2,d0, 232.64 GBP ex VAT per 5 m2 at pipelagging.com): estimate, quote from Kaimann or a distributor needed', note: 'insulation is IO Builder work (user 2026-11-25); one order for the box and tower lining of both units' }),
      'extra:lining-10': eur(22, { mfrPart: 'Kaimann Kaiflex KKplus s1 endless sheet, self-adhesive, 10 mm', supplier: 'quote needed', responsibility: 'us', stock: 'not confirmed', source: 'no KKplus s1 shop price found on 2026-12-12 (German shops list KKplus without a stated grade at 12-17 EUR/m2 incl. VAT; Armaflex Ultima SK 19 mm, B-s2,d0, 232.64 GBP ex VAT per 5 m2 at pipelagging.com): estimate, quote from Kaimann or a distributor needed', note: 'one order covers the back walls and the duct insulation of both units' }),
      'extra:box-prints': eur(Math.round((70609 / 1.27 / 400) * 100) / 100, { mfrPart: 'Bambu Lab PPS-CF black 0.75 kg (UL 94 V-0)', supplier: '3DJake (HU)', responsibility: 'us', stock: '0 at 3DJake HU ("in stock from February 05", orderable)', leadTime: 'restock', source: '3djake.com 2026-11-26: 52 957 HUF incl. VAT per 0.75 kg (70 609 HUF/kg)', note: 'mass estimated, not weighed' }),
      'extra:box-prints-pcabs': eur(Math.round((14490 / 1.27 / 400) * 100) / 100, { mfrPart: 'Spectrum PC/ABS FR V0 Black, 1.75 mm, 1 kg (SPC-81011, UL 94 V-0, halogen free)', supplier: '3DJake (HU)', responsibility: 'us', stock: '91 at 3DJake HU on 2026-12-12', leadTime: 'days', source: '3djake.hu 2026-12-12: 14 490 HUF incl. VAT per kg; print 240-265 C, bed 90-110 C; the maker sells it at 35.90 EUR incl. VAT', note: 'mass estimated from the drawn parts, not weighed; the tower air prints take the same filament (bom-tower.js)' }),
      'extra:flex-d63': eur(Math.round((18.15 / 1.19 / 5) * 100) / 100, { mfrPart: 'aluminium semi-rigid flex D63, 5 m roll with two stainless clips (Intelmann F63SGSS)', supplier: 'eBay DE (Intelmann)', responsibility: 'us', stock: 'listed', source: 'search 2026-12-12: 18.15 EUR incl. VAT per 5 m with 2 clips; Hornbach RO lists D63 x 2.4 m aluminium', note: 'one roll for both units; confirm the fire class with the seller' }),
      'extra:flex-clips': eur(1.5, { supplier: '', responsibility: 'us', source: 'estimate', note: 'the D63 roll brings two' }),
      'extra:qb1-lock': eur(33.9, { mfrPart: 'Schneider A9A26970 (pack of 10)', supplier: 'Lumenet', url: 'https://lumenet.hu/schneider-electric-acti-9-ic60-a9a26970-reteszelo-kiegeszito-10db', pack: 10, stock: 'supplier stock, ships fast', source: 'Lumenet 17 223 Ft gross per pack of 10 (2026-11-25)', note: 'one pack for both units' }),
      'extra:kf2-pcb': eur(1000, { supplier: 'JLCPCB', responsibility: 'box', source: 'user 2026-11-25: 2000 EUR for both units, all in (PCB, parts, stencil, assembly)', note: 'the user\'s budget figure, not a JLC quote' }),
      'extra:wall-lugs': eur(9.67, { mfrPart: 'Schneider NSYAEFPFSC (set of 4)', supplier: 'RS IE', stock: '85 (listing)', leadTime: '2 working days', source: 'ie.rs-online.com 9.67 EUR ex VAT (search copy, 2026-11-25); RS UK 9.35 GBP', note: 'if the S3D does not ship with them' }),
      'extra:braid-door': eur(2.37, { mfrPart: 'Schneider NSYEB156D6 (6 mm2, 150 mm, M6)', supplier: 'Lumenet', url: 'https://lumenet.hu/schneider-electric-spacial-crn-nsyeb156d6-foldelo-fonat-l150mm-6mm2-d6', stock: 'supplier stock, ships fast', source: 'Lumenet 1 205 Ft gross (2026-11-25); pack size not shown' }),
      'extra:braid-plate': eur(2.67, { mfrPart: 'Schneider NSYEB2025D8 (25 mm2, 200 mm, M8)', supplier: 'Lumenet', url: 'https://lumenet.hu/schneider-electric-spacial-sm-nsyeb2025d8-foldelo-fonat-l200mm-25mm2-d8', stock: 'supplier stock, ships fast', source: 'Lumenet 1 358 Ft gross (2026-11-25)' }),
      'extra:shield-clamp': eur(17.5, { mfrPart: 'Phoenix Contact SK 35-D (3026890)', source: 'no verified shop price: distributor listings in a search show about 16-19 EUR (2026-11-25)', note: 'ESTIMATE; check the price' }),
      'extra:xe2-stud': eur(1.5, { source: 'estimate after the tower bond point (fx-bond)', note: 'estimate' }),
      'extra:rivet-nuts': huf(39.44, { mfrPart: 'rivet nut M5 KP RD MFX (HESTORE 100.406.92)', supplier: 'HESTORE', url: 'https://www.hestore.hu/prod_10040692.html', stock: 'more than 5', source: 'HESTORE 39.44 Ft net each at 10, 21.08 at 50 (2026-11-25)', note: 'material and plating not stated on the page' }),
      'extra:gland-wd1': eur(1, { source: 'estimate, not searched', note: 'ESTIMATE; size follows the supply cable' }),
      'extra:gland-wg39': eur(1, { source: 'estimate, not searched', note: 'ESTIMATE' }),
      'extra:ant': eur(Math.round((182.16 / 1.2) * 1.17 * 100) / 100, { mfrPart: 'Poynting A-MIMO-0004-V2-04-W (white)', supplier: 'Linuxkit UK', stock: '12 (black A-MIMO-0004-V2-04-B)', source: 'linuxkit.co.uk 182.16 GBP incl. VAT (black); 5gstore.com 229 USD (white)', note: 'the white radome stays cooler in the sun; GNSS variant MIMO-4-14 V2 if LH wants GNSS' }),
      'extra:ant-bulkhead': eur(Math.round(40.07 * 0.6 * 100) / 100, { mfrPart: 'Amphenol RF 132170-12SS', supplier: 'DigiKey', stock: '1153', leadTime: '12 weeks factory', source: 'digikey.com.au: AUD 47.14 at 1, 40.07 at 10 (AUD at 0.60 EUR)', note: 'IP68; the plain 132170 (RS 144-0952, 10.43 GBP) is not IP rated' }),
      'extra:ant-lead': eur(20.31, { mfrPart: 'Amphenol RF 135101-01-M1.00', supplier: 'Farnell', stock: 'incoming', source: 'be.farnell.com 20.31 EUR net; Buerklin 21.79 EUR; RS UK 19.46 GBP net' }),
      'extra:ant-tape': eur(3.65, { mfrPart: 'Tracon ONVSZ19 self-amalgamating tape 19 mm x 10 m', supplier: 'Lumenet', url: 'https://lumenet.hu/onvsz19-onvulkanizalo-szalag-10x19-5997374155991', perOrder: true, stock: '10', source: 'Lumenet 1 854 Ft gross (2026-11-25); 3M Scotch 23 at HESTORE 15.82 EUR', note: 'one roll for both units' }),
      'extra:ant-plate': eur(0, { supplier: 'Metal Industry', responsibility: 'metal-industry', source: 'not in their quoted scope yet', note: 'to add to the Metal Industry scope (sheet laser, aluminium)' }),
      'extra:marker-strip': huf(1210, { mfrPart: 'WAGO 793-5566 WMB 1-50', supplier: 'Lumenet', url: 'https://lumenet.hu/wago-793-5566-wmb-multi-jelolorendszer-1-50-4044918805841', stock: '8 (2026-10-14)', source: 'lh-poc BOM' }),
      'extra:cable-ties': huf(766, { mfrPart: 'HESTORE CV 200/4,8/B (100.299.89)', supplier: 'HESTORE', url: 'https://www.hestore.hu/prod_10029989.html', source: 'lh-poc BOM, 2026-10-14' }),
      'extra:sign-w012-door': huf(245, { mfrPart: 'HESTORE ISO7010-W012-50X43 (100.509.84)', supplier: 'HESTORE', url: 'https://www.hestore.hu/prod_10050984.html', stock: 'more than 25 (2026-10-14)', source: 'lh-poc BOM' }),
      'extra:earth-label': huf(70.52, { mfrPart: 'HESTORE PROT-EARTH-20X20 (100.510.10)', supplier: 'HESTORE', url: 'https://www.hestore.hu/prod_10051010.html', stock: 'more than 500 (2026-10-14)', source: 'lh-poc BOM' }),
      'extra:rating-plate': huf(5433, { mfrPart: 'Avery Zweckform L6013-8 (A4, silver polyester, 8 sheets)', supplier: 'averybolt.hu', url: 'https://averybolt.hu/avery-zweckform-L6013-8-ezust-ipari-etikett-cimke', perOrder: true, source: 'lh-poc BOM, 6 900 gross (2026-10-14)', note: 'one pack for both units' }),

      // Terminal blocks, rail and duct.
      'part:TB-2.5': huf(154, { mfrPart: 'WAGO 2002-1201', supplier: 'Lumenet', url: 'https://lumenet.hu/wago-2002-1201-topjob-s-025-25-mm2-szurke-atmeno-sorkapocs-4017332999168', stock: 'in stock (2026-10-14)', source: 'lh-poc BOM' }),
      'part:TB-2.5-N': huf(154, { mfrPart: 'WAGO 2002-1204 (blue)', supplier: 'Lumenet', source: 'price taken as the grey 2002-1201 at Lumenet (lh-poc BOM); Buerklin 0.82 EUR incl. VAT each per 100, DigiKey 2.78 EUR at 1', note: 'price by analogy, check the page' }),
      'part:TB-PE': eur(2.11, { mfrPart: 'WAGO 2002-1207 (green-yellow, 2 conductors)', supplier: 'Buerklin', source: 'buerklin.com about 2.51 EUR incl. VAT (search copy, 2026-11-25); DigiKey 6.31 EUR at 1' }),
      'part:TB-2.5-Q': huf(328, { mfrPart: 'WAGO 2002-1401', supplier: 'Lumenet', url: 'https://lumenet.hu/wago-2002-1401-4-vezetos-atmeno-sorkapocs-szurke-25mm2-4017332999281', stock: 'in stock (2026-10-14)', source: 'lh-poc BOM' }),
      'part:TB-2.5-Q-N': huf(310, { mfrPart: 'WAGO 2002-1404', supplier: 'Lumenet', url: 'https://lumenet.hu/wago-2002-1404-4-vezetos-atmeno-sorkapocs-kek-25mm2-4017332999304', stock: 'more than 100 (2026-10-14)', source: 'lh-poc BOM' }),
      'part:TB-PE-Q': huf(881, { mfrPart: 'WAGO 2002-1407', supplier: 'Lumenet', url: 'https://lumenet.hu/wago-2002-1407-topjob-s-025-25-mm2-z-s-4-vezetekes-foldelokapocs-4017332999311', stock: 'in stock (2026-10-14)', source: 'lh-poc BOM' }),
      'part:TB-DIODE-V3': huf(1457, { mfrPart: 'Legrand Viking 3 037154 (1N4007)', supplier: 'Lumenet', url: 'https://lumenet.hu/legrand-viking3-fazis-2-5mm2-diodas-sorkapocs-szurke-1-emeletes-csavarral-leg037154', stock: '8 (2026-10-14)', source: 'lh-poc BOM' }),
      'part:END-PLATE-V3': huf(157, { mfrPart: 'Legrand Viking 3 037555', supplier: 'Lumenet', url: 'https://lumenet.hu/legrand-viking3-szigetelo-vegzaro-szak-eseten-6-mm-hez-funkcios-eseten-5-mm-hez-leg037555', stock: '5 (2026-10-14)', source: 'lh-poc BOM' }),
      'part:END-PLATE': huf(110, { mfrPart: 'WAGO 2002-1291', supplier: 'Lumenet', url: 'https://lumenet.hu/wago-2002-1291-topjob-s-veglap-szurke-2001-2002-sorozatu-sorkapcsokhoz-4055143234085', stock: 'in stock (2026-10-14)', source: 'lh-poc BOM' }),
      'part:END-PLATE-Q': huf(146, { mfrPart: 'WAGO 2002-1491', supplier: 'Lumenet', url: 'https://lumenet.hu/wago-2002-1491-topjob-s-veglap-szurke-2001-2002-sorozatu-sorkapcsokhoz-4055143234238', stock: 'special order', leadTime: '7-14 days', source: 'lh-poc BOM' }),
      'part:END-STOP': huf(176, { mfrPart: 'WAGO 249-116', supplier: 'Lumenet', url: 'https://lumenet.hu/wago-249-116-vegbak-6mm-szurke-4017332270823', stock: 'in stock (2026-10-14)', source: 'lh-poc BOM' }),
      'rail:ts35': eur(4.15, { mfrPart: 'Schneider NSYSDR200BD, TS35 x 7.5 perforated, 2 m', supplier: 'Lumenet', url: 'https://lumenet.hu/schneider-electric-linergy-tr-terminals-blocks-nsysdr200bd-din-sin-7-5x35-2m-perf', stock: 'more than 10', source: 'Lumenet 2 110 Ft gross (2026-11-25)' }),
      'duct:40 x 60': eur(16.81, { mfrPart: 'Legrand Transcab 636107, 40 x 60 slotted PVC, grey', supplier: 'Lumenet', url: 'https://lumenet.hu/legrand-transcab-40x60-perforalt-muanyag-vezetekcsatorna-636107-3245066361079', stock: 'more than 20 m', source: 'Lumenet 4 270 Ft gross per m (2026-11-25), so 16.81 EUR net per 2 m piece', note: 'that the cover is included is not confirmed' }),

      // Fuses of -KF2 (5 x 20 mm), one spare per rating.
      'fuse:T2A': huf(58, { mfrPart: '5 x 20 mm glass, T2A', supplier: 'Lumenet', url: 'https://lumenet.hu/uvegbiztositek-5x20-t-2-0a-2220047400504', source: 'lh-poc BOM' }),
      'fuse:T3.15A': huf(57, { mfrPart: '5 x 20 mm glass, T3.15A', supplier: 'Lumenet', url: 'https://lumenet.hu/uvegbiztositek-5x20-t-3-15a-2220047701007', stock: 'more than 50 (2026-10-14)', source: 'lh-poc BOM' }),
      'fuse:T4A': huf(56, { mfrPart: '5 x 20 mm glass, T4A', supplier: 'Lumenet', url: 'https://lumenet.hu/uvegbiztositek-5x20-t-4-0a-2220047801004', stock: 'more than 50 (2026-10-13)', source: 'lh-poc BOM' }),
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

      'enclosure': eur(232.19, { mfrPart: 'Schneider Spacial S3D NSYS3D8640P (with mounting plate)', supplier: 'Buerklin', leadTime: '1 week (factory)', source: 'buerklin.com 232.19 EUR net (live 2026-11-25), B2B only; Lieske 252.82 EUR net; Schneider HU list 155 279 Ft net' }),

      // Wire: estimates per unit (metres), not orders.
      'wire:H05V-K|0.5|RD': WIRE(48, { qty: 2, mfrPart: 'MCSKH (H05V-K) 1 x 0.5 red' }),
      'wire:H05V-K|0.5|WH': WIRE(48, { qty: 2, mfrPart: 'MCSKH (H05V-K) 1 x 0.5 white' }),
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
      'cable:WD2': est(3, kit('the 3 m motor cable of the -TA1 kit')),
      'cable:WG1': eur(10.08, { mfrPart: 'StepperOnline AS7-C-ENC076-BAT-3.0', supplier: 'StepperOnline', source: 'lh-poc order 2026-10' }),
      'cable:WG2': est(1, { mfrPart: 'StepperOnline HDB15-1M (1 m assembly)', supplier: 'StepperOnline', price: 9.35, currency: 'EUR', source: 'lh-poc BOM 2026-10-14 (10.27 USD), 200 in stock' }),
      'cable:WG7': cable(3, 'liycy4x025', { note: 'an M12 sensor cable instead if the M12 limit switches are chosen' }),
      'cable:WG8': cable(3, 'liycy4x025', { note: 'an M12 sensor cable instead if the M12 limit switches are chosen' }),
      'cable:WD3': cable(3, 'ysly2x075'),
      'cable:WD4': kit('lead of the camera supply -TB3 (tower BOM)'),
      'cable:WG9': eur(57.66, { qty: 2, mfrPart: 'Tether Tools TetherPro CUC15RT-BLK (USB-C to USB-C, USB 3.2 Gen 1 5 Gbit/s, 4.6 m, right-angle C at the camera)', supplier: 'teamworkphoto.com (also aio.lv 58.99 EUR)', stock: 'in stock, call to confirm (search 2026-12-13)', source: 'teamworkphoto.com: 69.19 EUR incl. VAT, 57.66 EUR excl. VAT', note: 'one piece from -KF5 to the camera, no couplers (the maker rates the 4.6 m for 5 Gbit/s); in the cassette round the gearbox it bends through about a 2-2.5 % strain range, which it is not rated for, so it is changed every six months (user 2026-12-13: 3 years first, the change in maintenance): 2 per unit = fitted plus the spare for the first change, 5 changes per unit in 3 years; P-clip clamps at both band ends and at the camera; the Orin watches the USB link (errors, resets, fall-back to USB 2) to call the change early; needs a USB-C host port on -KF5 (else the TetherPro USB-A to USB-C cable)' }),
      'cable:WD11': cable(3, 'ysly2x075'),
      'cable:WG3': kit('the leads of the booster fan; the AWG 22 extension from the wire stock'),
      'cable:WG25': kit('the lead of the fan'),
      'cable:WG26': kit('the lead of the fan'),
      'cable:WG4': cable(3, 'liycy4x025'),
      'cable:WG30': cable(3, 'liycy2x025'),
      'cable:WG31': cable(3, 'liycy2x025'),
      'cable:WG32': cable(3, 'liycy2x025'),
      'cable:WG33': cable(3, 'liycy2x025', { note: 'optional sensor' }),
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
      'cable:WG36': cable(0.6, 'h05vk05'),
      'cable:WG20': Object.assign({}, CABLE.cat6a1),
      'cable:WG21': Object.assign({}, CABLE.cat6a1),
      'cable:WG22': Object.assign({}, CABLE.cat6a2)
    }, towerRows)
  };
})();
