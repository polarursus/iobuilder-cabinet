[out:json][timeout:120];
(
  nwr["barrier"](around:400,50.04267,8.548963);
  nwr["amenity"~"^(parking|parking_space|parking_entrance|bicycle_parking)$"](around:400,50.04267,8.548963);
  way["highway"~"^(service|footway|path|cycleway|pedestrian|steps|track|living_street)$"](around:400,50.04267,8.548963);
  nwr["aeroway"](around:400,50.04267,8.548963);
  nwr["area:aeroway"](around:400,50.04267,8.548963);
  node["highway"~"^(street_lamp|stop|give_way|traffic_signals)$"](around:400,50.04267,8.548963);
  nwr["light_source"](around:400,50.04267,8.548963);
  nwr["man_made"](around:400,50.04267,8.548963);
  nwr["traffic_sign"](around:400,50.04267,8.548963);
);
out geom;
