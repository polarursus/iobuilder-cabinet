window.Wiring = window.Wiring || {};

// Project settings of the LH PoC cabinet that the engine reads instead of knowing them itself.
Wiring.project = {
  id: 'lh-poc',

  // Supply outputs and earth points with the potential they carry, for the clamp validator.
  potentials: { 'TB1.VP': 'L+ 24 V', 'TB2.VP': 'L+ 12 V', 'TB1.VM': 'M/PE', 'TB2.VM': 'M/PE' }
};
