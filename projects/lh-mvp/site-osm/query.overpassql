[out:json][timeout:180];
(
  nwr["aeroway"~"^(apron|taxiway|taxilane|runway|parking_position|holding_position|stopway|blast_pad|hangar|terminal|gate|windsock|helipad|navigationaid)$"](around:2000,50.04267,8.548963);
  nwr["building"](around:2000,50.04267,8.548963);
  way["highway"](around:2000,50.04267,8.548963);
  nwr["landuse"](around:2000,50.04267,8.548963);
  nwr["landcover"](around:2000,50.04267,8.548963);
  nwr["natural"~"^(tree|tree_row|wood|scrub|grassland|heath|water)$"](around:2000,50.04267,8.548963);
  way["barrier"~"^(fence|wall|hedge|jersey_barrier)$"](around:2000,50.04267,8.548963);
  nwr["man_made"~"^(mast|tower|lighting|flagpole|silo|storage_tank)$"](around:2000,50.04267,8.548963);
  node["highway"="street_lamp"](around:2000,50.04267,8.548963);
);
out geom;
