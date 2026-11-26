window.Wiring = window.Wiring || {};

// Shader details of the 3D surfaces that need the shape of the piece they lie on (the preset's
// wear or foam flag, cabinet3d-materials.js). The geometry carries its primitive in its own
// frame (assembly-geom.js, cabinet3d.js: attributes aPrimLocal, the point in the primitive's
// frame, aPrimLo and aPrimHi, its bounds, and aPrimKind: x 1 box, 2 ring about the Y axis (bounds
// rIn, y0 and rOut, y1), 0 none; y the side its back is fixed to, 1 the high bound, -1 the low);
// a geometry without them draws plain. Lengths in mm.
//   wear  powder coat with soft edge wear: within a few millimetres of an edge (near two bounds
//         at once) the coat is thinner and greyer and a little rougher, patchy along the edge
//   foam  closed-cell foam lining (K-Flex): on the faces across its thickness (cut edges) the
//         cell structure and, along the back, the self-adhesive layer; on the inner skin the
//         joint tape over the seams (a ring's seam at phi 0, the back; a sheet's edges)
//   CHUNKS(flags) -> { vertexPars, vertex, fragmentPars, colour, roughness } or null
Wiring.materialDetails = (function () {
  'use strict';

  const VERTEX_PARS = [
    'attribute vec3 aPrimLocal;',
    'attribute vec3 aPrimLo;',
    'attribute vec3 aPrimHi;',
    'attribute vec2 aPrimKind;',
    'varying vec3 vPrimLocal;',
    'varying vec3 vPrimLo;',
    'varying vec3 vPrimHi;',
    'varying vec2 vPrimKind;'
  ].join('\n');
  const VERTEX = '\tvPrimLocal = aPrimLocal;\n\tvPrimLo = aPrimLo;\n\tvPrimHi = aPrimHi;\n\tvPrimKind = aPrimKind;';

  const FRAGMENT_PARS = [
    'varying vec3 vPrimLocal;',
    'varying vec3 vPrimLo;',
    'varying vec3 vPrimHi;',
    'varying vec2 vPrimKind;',
    'float mdHash( vec3 p ) { return fract( sin( dot( p, vec3( 17.1, 113.7, 41.3 ) ) ) * 43758.5453 ); }',
    'float mdNoise( vec3 p ) {',
    '\tvec3 i = floor( p ); vec3 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );',
    '\treturn mix( mix( mix( mdHash( i ), mdHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( mdHash( i + vec3( 0, 1, 0 ) ), mdHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),',
    '\t\tmix( mix( mdHash( i + vec3( 0, 0, 1 ) ), mdHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( mdHash( i + vec3( 0, 1, 1 ) ), mdHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );',
    '}',
    // the point in the primitive's own measure: a ring by radius and height
    'vec3 mdQ() { return vPrimKind.x > 1.5 ? vec3( length( vPrimLocal.xz ), vPrimLocal.y, 0.0 ) : vPrimLocal; }',
    // distances to the bounds per axis (a ring has two)
    'vec3 mdDist( vec3 q ) { vec3 d = min( q - vPrimLo, vPrimHi - q ); if ( vPrimKind.x > 1.5 ) d.z = 1e6; return max( d, vec3( 0.0 ) ); }',
    // near an edge: the second smallest distance is small
    'float mdEdge( vec3 d ) { float a = min( d.x, min( d.y, d.z ) ); float c = max( d.x, max( d.y, d.z ) ); return d.x + d.y + d.z - a - c; }',
    // F1 distance of 2D cells (mm), for the foam's cut faces
    'vec2 mdCells( vec2 p ) {',
    '\tvec2 i = floor( p ); vec2 f = fract( p ); float d1 = 8.0; float d2 = 8.0;',
    '\tfor ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) {',
    '\t\tvec2 g = vec2( float( x ), float( y ) );',
    '\t\tvec2 o = vec2( mdHash( vec3( i + g, 1.0 ) ), mdHash( vec3( i + g, 7.0 ) ) );',
    '\t\tfloat d = length( g + o - f );',
    '\t\tif ( d < d1 ) { d2 = d1; d1 = d; } else if ( d < d2 ) d2 = d;',
    '\t}',
    '\treturn vec2( d1, d2 );',
    '}'
  ].join('\n');

  const WEAR = [
    '\tfloat mdWear = 0.0;',
    '\tif ( vPrimKind.x > 0.5 ) {',
    '\t\tfloat e = mdEdge( mdDist( mdQ() ) );',
    '\t\tfloat mdPatch = smoothstep( 0.35, 0.75, mdNoise( vPrimLocal * 0.06 ) ) * 0.7 + 0.3 * mdNoise( vPrimLocal * 0.5 );',
    '\t\tmdWear = ( 1.0 - smoothstep( 0.4, 4.5, e ) ) * mdPatch;',
    '\t\tdiffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.78, 0.77, 0.74 ), mdWear );',
    '\t}'
  ].join('\n');
  const WEAR_ROUGH = '\troughnessFactor = clamp( roughnessFactor + 0.18 * mdWear, 0.03, 1.0 );';

  const FOAM = [
    '\tfloat mdCut = 0.0;',
    '\tfloat mdGlue = 0.0;',
    '\tfloat mdTape = 0.0;',
    '\tif ( vPrimKind.x > 0.5 ) {',
    '\t\tvec3 q = mdQ();',
    '\t\tvec3 ext = vPrimHi - vPrimLo;',
    '\t\tvec3 thin; float across; vec2 inPlane = vec2( 1e6 );',
    '\t\tfloat wallHi = vPrimKind.y < 0.0 ? 0.0 : 1.0;',
    '\t\tif ( vPrimKind.x > 1.5 ) {',
    // a tube lining: thin radially, its back on the outer radius; a disc: thin in height
    '\t\t\tif ( ext.x < ext.y ) { thin = normalize( vec3( vPrimLocal.x, 0.0, vPrimLocal.z ) + 1e-6 ); across = ( vPrimHi.x - q.x ) / max( ext.x, 1e-3 ); }',
    '\t\t\telse { thin = vec3( 0.0, 1.0, 0.0 ); across = mix( q.y - vPrimLo.y, vPrimHi.y - q.y, wallHi ) / max( ext.y, 1e-3 ); }',
    '\t\t} else {',
    '\t\t\tvec3 d = mdDist( q );',
    '\t\t\tif ( ext.x <= ext.y && ext.x <= ext.z ) { thin = vec3( 1, 0, 0 ); across = mix( q.x - vPrimLo.x, vPrimHi.x - q.x, wallHi ) / ext.x; inPlane = d.yz; }',
    '\t\t\telse if ( ext.y <= ext.z ) { thin = vec3( 0, 1, 0 ); across = mix( q.y - vPrimLo.y, vPrimHi.y - q.y, wallHi ) / ext.y; inPlane = d.xz; }',
    '\t\t\telse { thin = vec3( 0, 0, 1 ); across = mix( q.z - vPrimLo.z, vPrimHi.z - q.z, wallHi ) / ext.z; inPlane = d.xy; }',
    '\t\t}',
    '\t\tvec3 nL = normalize( cross( dFdx( vPrimLocal ), dFdy( vPrimLocal ) ) );',
    '\t\tmdCut = 1.0 - smoothstep( 0.3, 0.6, abs( dot( nL, thin ) ) );',
    // the cut face: cells about 0.7 mm across, their walls lighter than the hollows
    '\t\tvec3 an = abs( nL );',
    '\t\tvec2 p2 = an.x > 0.5 ? vPrimLocal.yz : ( an.y > 0.5 ? vPrimLocal.xz : vPrimLocal.xy );',
    '\t\tvec2 c = mdCells( p2 / 0.7 );',
    '\t\tfloat wall = 1.0 - smoothstep( 0.0, 0.18, c.y - c.x );',
    '\t\tvec3 cutCol = mix( vec3( 0.035, 0.036, 0.04 ), vec3( 0.12, 0.122, 0.13 ), wall );',
    '\t\tdiffuseColor.rgb = mix( diffuseColor.rgb, cutCol, mdCut );',
    // the self-adhesive layer along the back of the cut edge (its first half millimetre)
    '\t\tmdGlue = mdCut * ( 1.0 - smoothstep( 0.02, 0.045, across ) );',
    '\t\tdiffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.34, 0.35, 0.36 ), mdGlue );',
    // joint tape (50 mm) on the inner skin over the seams
    '\t\tfloat seam = 1e6;',
    '\t\tif ( vPrimKind.x > 1.5 && ext.x < ext.y ) seam = abs( atan( vPrimLocal.x, vPrimLocal.z ) ) * q.x;',
    '\t\telse if ( vPrimKind.x < 1.5 ) seam = min( inPlane.x, inPlane.y );',
    '\t\tfloat inner = step( 0.5, across );',
    '\t\tmdTape = ( 1.0 - mdCut ) * inner * ( 1.0 - smoothstep( 24.0, 25.5, seam ) );',
    '\t\tfloat tapeEdge = mdTape * smoothstep( 23.2, 24.6, seam );',
    '\t\tfloat joint = ( 1.0 - mdCut ) * inner * ( 1.0 - smoothstep( 0.2, 0.7, seam ) );',
    '\t\tdiffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.075, 0.076, 0.082 ), mdTape );',
    '\t\tdiffuseColor.rgb *= 1.0 - 0.35 * tapeEdge - 0.5 * joint;',
    '\t}'
  ].join('\n');
  const FOAM_ROUGH = [
    '\troughnessFactor = mix( roughnessFactor, 0.95, mdCut );',
    '\troughnessFactor = mix( roughnessFactor, 0.38, mdGlue );',
    '\troughnessFactor = mix( roughnessFactor, 0.5, mdTape );'
  ].join('\n');

  function CHUNKS(flags) {
    if (!flags || (!flags.wear && !flags.foam)) return null;
    return {
      vertexPars: VERTEX_PARS,
      vertex: VERTEX,
      fragmentPars: FRAGMENT_PARS,
      colour: [flags.wear ? WEAR : '', flags.foam ? FOAM : ''].filter(Boolean).join('\n'),
      roughness: [flags.wear ? WEAR_ROUGH : '', flags.foam ? FOAM_ROUGH : ''].filter(Boolean).join('\n')
    };
  }

  // The primitive attributes of a geometry in the primitive's own frame (before it is placed):
  // kind 'box' (bounds from the geometry) or 'ring' (rIn, rOut, y0, y1; offset: the ring's
  // move, taken off the points), wall: 1 or -1 (the side its back is fixed to).
  function tag(geometry, kind, o) {
    const pos = geometry.attributes.position;
    if (!pos) return geometry;
    const n = pos.count;
    const local = new Float32Array(n * 3);
    const lo = new Float32Array(n * 3);
    const hi = new Float32Array(n * 3);
    const kd = new Float32Array(n * 2);
    const off = (o && o.offset) || [0, 0, 0];
    let L;
    let H;
    if (kind === 'ring') {
      L = [o.rIn || 0, o.y0, 0];
      H = [o.rOut, o.y1, 0];
    } else {
      geometry.computeBoundingBox();
      const b = geometry.boundingBox;
      L = [b.min.x, b.min.y, b.min.z];
      H = [b.max.x, b.max.y, b.max.z];
    }
    for (let i = 0; i < n; i++) {
      local[3 * i] = pos.getX(i) - off[0];
      local[3 * i + 1] = pos.getY(i) - off[1];
      local[3 * i + 2] = pos.getZ(i) - off[2];
      lo.set(L, 3 * i);
      hi.set(H, 3 * i);
      kd[2 * i] = kind === 'ring' ? 2 : 1;
      kd[2 * i + 1] = o && o.wall === -1 ? -1 : 1;
    }
    geometry.setAttribute('aPrimLocal', new THREE.BufferAttribute(local, 3));
    geometry.setAttribute('aPrimLo', new THREE.BufferAttribute(lo, 3));
    geometry.setAttribute('aPrimHi', new THREE.BufferAttribute(hi, 3));
    geometry.setAttribute('aPrimKind', new THREE.BufferAttribute(kd, 2));
    return geometry;
  }

  return { CHUNKS, tag };
})();
