window.Wiring = window.Wiring || {};

// Thermal inputs of the LH PoC cabinet for the thermal and flow simulations (engine/thermal-params.js,
// engine/thermal-scene.js, engine/cfd-scene.js).
Wiring.projectThermal = (function () {
  'use strict';

  const SITE = { name: 'Frankfurt Airport', lat: 50.03, lon: 8.57 };

  // Scenario buttons: each sets these fields and leaves the others as they are. Office: 25 degC,
  // the upper end of a usual office (23-25 degC), still air, no sun; it equals the defaults.
  const PRESETS = [
    { key: 'office', label: 'Office', title: 'Still air at 25 \u00b0C, no sun', values: { placement: 'indoor', ambientMode: 'steady', tSteady: 25, wind: 0 } },
    { key: 'summer', label: 'Outdoor, Frankfurt summer', title: 'Clear sky on 21 July, air 20 \u00b0C at night to 35 \u00b0C at 15:00, light wind 1.5 m/s', values: { placement: 'outdoor', ambientMode: 'daily', tMin: 20, tMax: 35, tPeakHour: 15, wind: 1.5, sunMode: 'clear', sunStrength: 100, lat: SITE.lat, lon: SITE.lon, month: 7, day: 21 } }
  ];

  // Heat inside the enclosure. P = idle + (full - idle) * load; where 'outside' only adds to the
  // output of its supply, whose loss stays inside. supply: the DC supply that feeds it.
  const SOURCES = [
    { id: 'TA1', ref: 'TA1', label: 'Servo drive', where: 'inside', full: 35, idle: 10, load: 0.5,
      note: 'No loss figure in the A6 manual. Full load from a comparable 400 W drive (Yaskawa SGD7S-2R8A: 22.5 W main circuit + 12 W control circuit); idle 10 W assumed; load = average share of the rated current (assumed 0.5)' },
    { id: 'KF1', ref: 'KF1', label: 'Industrial PC', where: 'inside', supply: 'TB2', full: 20, idle: 7, load: 0.55,
      note: 'MSI Cubi N ADL S, Intel N100 (6 W TDP): about 7 W idle and 20 W under load assumed' },
    { id: 'IO', ref: 'reserve', label: 'EtherCAT I/O reserve (Us)', where: 'inside', supply: 'TB1', full: 3, idle: 0, load: 1,
      note: 'Reserve on rail R1, as in the dimensioning sheet; load 0 while it is not fitted' },
    { id: 'KF3', ref: 'KF3', label: 'Brake relay coil', where: 'inside', supply: 'TB1', full: 0.25, idle: 0, load: 1,
      note: 'Finder 38.51.7.024: 10.4 mA at 24 V; load = share of time the axis is enabled' },
    { id: 'XD1', ref: 'XD1', label: 'Mains inlet module: rocker lamp and filter', where: 'inside', full: 0.5, idle: 0, load: 1,
      note: 'No loss figure from the seller: about 0.5 W assumed for the lamp in the rocker switch and the filter chokes at a few amperes' },
    { id: 'gear', ref: 'FB, FC, XD', label: 'RCCB, breakers, fuses, terminals, wires', where: 'inside', full: 2, idle: 0, load: 1,
      note: 'I\u00b2R losses at a few amperes, estimate' },
    { id: 'MA1', ref: 'MA1', label: 'Motor holding brake', where: 'outside', supply: 'TB1', full: 7.3, idle: 0, load: 0.5,
      note: 'Released while the axis is enabled; load = share of that time' },
    { id: 'lamps', ref: 'PF2-PF4', label: 'Signal lamps in the enclosure top', where: 'outside', supply: 'TB1', full: 1.5, idle: 0, load: 0.67,
      note: 'Three lamps of about 20 mA, two lit on average; counted outside: about 1 W, mostly in the lenses above the top wall' },
    { id: 'field', ref: 'BG1-BG3, TA1', label: 'Limit switches, STO and DI inputs', where: 'outside', supply: 'TB1', full: 1.1, idle: 0, load: 1,
      note: 'From the 24 V power budget' },
    { id: 'Up', ref: 'reserve', label: 'Custom part, 24 V on FC9 (budget)', where: 'outside', supply: 'TB1', full: 55, idle: 0, load: 1,
      note: 'FC9 at its full budget, as on sheet 7, with the EtherCAT I/O outputs later; set 0 while nothing is connected' },
    { id: 'custom12', ref: 'reserve', label: 'Custom part, 12 V on FC8 (budget)', where: 'outside', supply: 'TB2', full: 36, idle: 0, load: 1,
      note: 'FC8 at its full budget, as on sheet 7; set 0 while nothing is connected' },
    { id: 'BR1', ref: 'BR1', label: 'Camera', where: 'outside', supply: 'TB2', full: 16, idle: 0, load: 1,
      note: 'Limit of the dummy battery cable -WD5 (8 V / 2 A); camera model open' }
  ];

  // no load: input power at 230 V without load; eff: efficiency at full load (taken as constant).
  const SUPPLIES = [
    { ref: 'TB1', label: '24 V supply loss', rated: 120, eff: 0.91, noLoad: 1.0, note: 'Mean Well XDR-120E-24: 91 %, 1 W without load at 230 V' },
    { ref: 'TB2', label: '12 V supply loss', rated: 120, eff: 0.89, noLoad: 0.9, note: 'Mean Well XDR-120E-12: 89 %, 0.9 W without load at 230 V' }
  ];

  // Temperature ratings of the devices inside. derate: [[temperature, share of the rating]],
  // linear in between; loadOf: the source or supply whose load is held against it; maxRate:
  // largest change of the air temperature the device accepts, K/min.
  const DERATE_XDR = [[-40, 0.5], [-30, 1], [50, 1], [60, 0.8], [70, 0.75]];
  const RATINGS = [
    { ref: 'KF1', label: 'Industrial PC', min: 0, max: 35, note: 'MSI Cubi N ADL S: 0-35 \u00b0C operating' },
    { ref: 'TA1', label: 'Servo drive', min: 0, max: 55, derate: [[45, 1], [55, 0.8]], loadOf: 'TA1', maxRate: 0.5, note: 'A6 manual 2.1: 0-55 \u00b0C, above 45 \u00b0C 10 % less per 5 K, change below 0.5 \u00b0C/min' },
    { ref: 'FB1', label: 'RCCB type F', min: -25, max: 45, note: 'Siemens 5SV3 type F data sheets (5SV3317-3, 5SV3344-3): -25 to +45 \u00b0C; check the 5SV3314-3 sheet' },
    { ref: 'TB1', label: '24 V supply', min: -40, max: 70, derate: DERATE_XDR, loadOf: 'TB1', note: 'Mean Well XDR-120E: full load -30 to 50 \u00b0C, 80 % at 60 \u00b0C, 75 % at 70 \u00b0C' },
    { ref: 'TB2', label: '12 V supply', min: -40, max: 70, derate: DERATE_XDR, loadOf: 'TB2', note: 'Mean Well XDR-120E: full load -30 to 50 \u00b0C, 80 % at 60 \u00b0C, 75 % at 70 \u00b0C' },
    { ref: 'FC1', label: 'MCB servo drive', min: -35, max: 70, note: 'Schneider iC60N: -35 to +70 \u00b0C (not checked on the data sheet); trips earlier when warm' },
    { ref: 'FC2', label: 'MCB 24 V supply', min: -35, max: 70, note: 'Schneider iC60N: -35 to +70 \u00b0C (not checked on the data sheet)' },
    { ref: 'FC3', label: 'MCB 12 V supply', min: -35, max: 70, note: 'Schneider iC60N: -35 to +70 \u00b0C (not checked on the data sheet)' },
    { ref: 'KF3', label: 'Brake relay', min: -40, max: 70, note: 'Finder 38.51: -40 to +70 \u00b0C (not checked on the data sheet)' },
    { ref: 'GQ1', label: 'Fan', min: -10, max: 70, note: 'Sunon MF series: -10 to +70 \u00b0C (not checked on the data sheet)' },
    { ref: 'XD1', label: 'Mains inlet module', min: -25, max: 85, note: 'Typical for such filter modules (-25 to +85 \u00b0C), not verified: the seller gives no range' }
  ];

  // Field defaults of this cabinet: the Sunon fan curve and power, the inside limit of the PC.
  const DEFAULTS = { fanFlow: 67.1, fanPmax: 24.9, fanW: 1.01, limit: 35 };

  // The 'gear' source (protective devices, terminals, wires) is spread over these devices.
  const GEAR = ['FB1', 'FC1', 'FC2', 'FC3'];

  // Flow simulation surfaces: wetted area over the box surface (fins), conductance into the
  // plate in W/K, emissivity.
  const SURFACE = {
    KF1: { areaFactor: 2.5, plateG: 0.17, eps: 0.85 },
    TA1: { areaFactor: 1.5, plateG: 0.5, eps: 0.85 },
    TB1: { plateG: 0.05, eps: 0.9 },
    TB2: { plateG: 0.05, eps: 0.9 },
    reserve: { plateG: 0.05, eps: 0.9 }
  };

  return { site: SITE, presets: PRESETS, sources: SOURCES, supplies: SUPPLIES, ratings: RATINGS, defaults: DEFAULTS, fanSupply: 'TB1', gear: GEAR, surface: SURFACE };
})();
