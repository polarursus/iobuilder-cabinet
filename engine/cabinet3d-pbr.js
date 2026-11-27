window.Wiring = window.Wiring || {};

// Photographic texture sets of the rendered view (vendor/textures/, CC0; see SOURCES.txt there):
// colour, roughness and normal maps, loaded on the first Render. The models have no texture
// coordinates, so each set is mapped from three sides in the object's own frame (triplanar,
// normal maps blended per side by the whiteout rule), and against visible tiling every side is
// read twice, the second time rotated, scaled and shifted, mixed by a slow value noise, with a
// slow brightness variation on top. A set may draw joints (the apron's slabs).
//   sets      name -> { files, tile (mm per texture repeat), colour: 'replace' | 'modulate' | none,
//             normal (strength), roughMix (0 keeps the preset's roughness, 1 takes the map's),
//             joints (mm between joints), reflect (paved: mirrors the scene while wet,
//             cabinet3d-reflect.js), mean (the colour map's average, sRGB, measured) and
//             target (the average wanted, sRGB): a replaced colour is scaled by target / mean, so
//             a warm photo of concrete reads as the light grey of an apron }
//   load(renderer) -> promise; ready(name); uniforms(name) for a material (shared textures)
//   chunks(name, ortho)  GLSL: { vertexPars, vertex, fragmentPars, colour, roughness, normal };
//             ortho: the ground takes its colour from the site's orthophoto (site-ortho.js) where
//             it covers, the set's colour map then only adding its fine light and dark detail,
//             and the set's drawn joints give way to the photographed ones
Wiring.cabinet3dPbr = (function () {
  'use strict';

  const PH = 'vendor/textures/polyhaven/';
  const AC = 'vendor/textures/ambientcg/';
  const SETS = {
    concrete: { col: `${PH}brushed_concrete_03_diff_2k.jpg`, rough: `${PH}brushed_concrete_03_rough_2k.jpg`, nor: `${PH}brushed_concrete_03_nor_gl_2k.jpg`, tile: 2000, colour: 'replace', normal: 1, roughMix: 1, joints: 5000, mean: [107, 93, 77], target: [158, 156, 150], reflect: true },
    asphalt: { col: `${PH}clean_asphalt_diff_1k.jpg`, rough: `${PH}clean_asphalt_rough_1k.jpg`, nor: `${PH}clean_asphalt_nor_gl_1k.jpg`, tile: 2100, colour: 'replace', normal: 1, roughMix: 1, mean: [69, 70, 70], target: [76, 76, 78], reflect: true },
    paving: { col: `${PH}brushed_concrete_03_diff_2k.jpg`, rough: `${PH}brushed_concrete_03_rough_2k.jpg`, nor: `${PH}brushed_concrete_03_nor_gl_2k.jpg`, tile: 2600, colour: 'replace', normal: 0.8, roughMix: 1, mean: [107, 93, 77], target: [138, 137, 133], reflect: true },
    field: { col: `${PH}sparse_grass_diff_1k.jpg`, rough: `${PH}sparse_grass_rough_1k.jpg`, nor: `${PH}sparse_grass_nor_gl_1k.jpg`, tile: 2400, colour: 'replace', normal: 1, roughMix: 1, mean: [79, 61, 21], target: [118, 112, 66], dry: [146, 132, 92] },
    'forest-floor': { col: `${PH}sparse_grass_diff_1k.jpg`, rough: `${PH}sparse_grass_rough_1k.jpg`, nor: `${PH}sparse_grass_nor_gl_1k.jpg`, tile: 1800, colour: 'replace', normal: 1, roughMix: 1, mean: [79, 61, 21], target: [62, 70, 38], dry: [86, 82, 52] },
    grass: { col: `${PH}sparse_grass_diff_1k.jpg`, rough: `${PH}sparse_grass_rough_1k.jpg`, nor: `${PH}sparse_grass_nor_gl_1k.jpg`, tile: 2000, colour: 'replace', normal: 1, roughMix: 1, mean: [79, 61, 21], target: [92, 108, 52], dry: [138, 128, 84] },
    brushed: { col: `${AC}Metal012/Metal012_1K-JPG_Color.jpg`, rough: `${AC}Metal012/Metal012_1K-JPG_Roughness.jpg`, nor: `${AC}Metal012/Metal012_1K-JPG_NormalGL.jpg`, tile: 900, colour: 'modulate', normal: 0.6, roughMix: 0.3 },
    powder: { rough: `${AC}Metal027/Metal027_1K-JPG_Roughness.jpg`, nor: `${AC}Metal027/Metal027_1K-JPG_NormalGL.jpg`, tile: 700, normal: 0.45, roughMix: 0.45 },
    rubber: { col: `${AC}Rubber004/Rubber004_1K-JPG_Color.jpg`, rough: `${AC}Rubber004/Rubber004_1K-JPG_Roughness.jpg`, nor: `${AC}Rubber004/Rubber004_1K-JPG_NormalGL.jpg`, tile: 750, colour: 'modulate', normal: 0.7, roughMix: 0.7 },
    // Generated sets (surface-textures.js), drawn in the working view too (always): powder coat
    // orange peel, printed carbon-filled plastic, closed-cell foam skin.
    peel: { gen: 'peel', tile: 24, normal: 0.2, roughMix: 0.35, always: true },
    'peel-soft': { gen: 'peel', tile: 30, normal: 0.14, roughMix: 0.3, always: true },
    carbon: { gen: 'carbon', tile: 16, normal: 0.32, roughMix: 0.5, always: true },
    skin: { gen: 'skin', tile: 20, normal: 0.42, roughMix: 0.4, always: true }
  };

  const textures = new Map();
  let loading = null;

  function load(renderer) {
    if (loading) return loading;
    const loader = new THREE.TextureLoader();
    const aniso = renderer && renderer.capabilities ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : renderer && renderer.getMaxAnisotropy ? Math.min(8, renderer.getMaxAnisotropy()) : 4;
    const one = (url, colour) => new Promise((resolve, reject) => {
      loader.load(url, (tex) => {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.anisotropy = aniso;
        textures.set(url, tex);
        resolve(tex);
      }, undefined, () => reject(new Error(`${url} did not load`)));
    });
    const jobs = [];
    const seen = new Set();
    const once = (url, colour) => {
      if (!url || seen.has(url)) return;
      seen.add(url);
      jobs.push(one(url, colour));
    };
    Object.values(SETS).forEach((s) => {
      if (s.gen) return;
      once(s.col, true);
      once(s.rough, false);
      once(s.nor, false);
    });
    loading = Promise.all(jobs);
    loading.catch(() => { loading = null; });
    return loading;
  }

  // the maps of a generated set, made on first use
  function generate(name) {
    const s = SETS[name];
    if (!s || !s.gen || s.rough) return;
    const m = Wiring.surfaceTextures && Wiring.surfaceTextures.maps(s.gen);
    if (!m) return;
    const tex = (canvas) => {
      const t = new THREE.CanvasTexture(canvas);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = THREE.NoColorSpace;
      t.anisotropy = 4;
      return t;
    };
    s.rough = `gen:${s.gen}:rough`;
    s.nor = `gen:${s.gen}:nor`;
    if (!textures.has(s.rough)) textures.set(s.rough, tex(m.rough));
    if (!textures.has(s.nor)) textures.set(s.nor, tex(m.nor));
  }

  const ready = (name) => {
    const s = SETS[name];
    if (s && s.gen) generate(name);
    return !!s && [s.col, s.rough, s.nor].every((u) => !u || textures.has(u));
  };
  // a set drawn in the working view as well as with Render on
  const always = (name) => !!SETS[name] && !!SETS[name].always;

  const linear = (v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const gain = (s, target) => new THREE.Vector3(...[0, 1, 2].map((k) => (s.mean && (target || s.target) ? linear((target || s.target)[k]) / linear(s.mean[k]) : 1)));
  // one colour gain per set, shared by its materials, so the season can turn the grass
  const gains = {};
  const gainOf = (name) => gains[name] || (gains[name] = { value: gain(SETS[name]) });
  // Dryness 0 (spring green) to 1 (late-summer straw): the sets with a dry colour move towards it.
  function setDryness(d) {
    Object.entries(SETS).forEach(([name, s]) => {
      if (!s.dry || !s.target) return;
      const t = s.target.map((v, k) => v + (s.dry[k] - v) * Math.max(0, Math.min(1, d)));
      gainOf(name).value.copy(gain(s, t));
    });
  }

  function uniforms(name) {
    const s = SETS[name];
    return {
      pbrCol: { value: s.col ? textures.get(s.col) : null },
      pbrRough: { value: s.rough ? textures.get(s.rough) : null },
      pbrNorm: { value: s.nor ? textures.get(s.nor) : null },
      pbrTile: { value: 1 / s.tile },
      pbrNormalScale: { value: s.normal || 0 },
      pbrRoughMix: { value: s.roughMix || 0 },
      pbrJoint: { value: s.joints || 0 },
      pbrGain: gainOf(name),
      // 1 / luminance of the colour map's average: the map's detail as a factor about 1
      pbrMeanInv: { value: s.mean ? 1 / Math.max(1e-3, 0.2126 * linear(s.mean[0]) + 0.7152 * linear(s.mean[1]) + 0.0722 * linear(s.mean[2])) : 1 }
    };
  }

  const COMMON = [
    'uniform sampler2D pbrCol;',
    'uniform sampler2D pbrRough;',
    'uniform sampler2D pbrNorm;',
    'uniform float pbrTile, pbrNormalScale, pbrRoughMix, pbrJoint, pbrMeanInv;',
    'uniform vec3 pbrGain;',
    'varying mat3 vPbrNM;',
    'float pbrHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }',
    'float pbrNoise( vec2 p ) {',
    '\tvec2 i = floor( p );',
    '\tvec2 f = fract( p );',
    '\tf = f * f * ( 3.0 - 2.0 * f );',
    '\treturn mix( mix( pbrHash( i ), pbrHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( pbrHash( i + vec2( 0.0, 1.0 ) ), pbrHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );',
    '}',
    // The second read of a side: rotated by about 38 deg, scaled and shifted.
    'const mat2 PBR_ROT = mat2( 0.788, 0.616, -0.616, 0.788 );',
    'vec2 pbrUv2( vec2 uv ) { return PBR_ROT * uv * 0.71 + vec2( 0.37, 0.19 ); }',
    'float pbrMix( vec2 uv ) { return smoothstep( 0.3, 0.7, pbrNoise( uv * 0.27 ) ); }',
    'vec4 pbrTap( sampler2D t, vec2 uv ) { return mix( texture2D( t, uv ), texture2D( t, pbrUv2( uv ) ), pbrMix( uv ) ); }',
    // A normal map read the same way; the rotated read turned back into the side's axes.
    'vec3 pbrTapN( vec2 uv ) {',
    '\tvec3 a = texture2D( pbrNorm, uv ).xyz * 2.0 - 1.0;',
    '\tvec3 b = texture2D( pbrNorm, pbrUv2( uv ) ).xyz * 2.0 - 1.0;',
    '\tb.xy = transpose( PBR_ROT ) * b.xy;',
    '\tvec3 n = mix( a, b, pbrMix( uv ) );',
    '\treturn vec3( n.xy * pbrNormalScale, n.z );',
    '}'
  ].join('\n');

  function chunks(name, ortho) {
    const s = SETS[name];
    const O = ortho && Wiring.siteOrtho ? Wiring.siteOrtho.CHUNKS : null;
    const setup = [
      '\tvec3 pbrN = normalize( vTriNormal );',
      '\tvec3 pbrW = pow( abs( pbrN ), vec3( 4.0 ) );',
      '\tpbrW /= pbrW.x + pbrW.y + pbrW.z + 1e-5;',
      '\tvec2 pbrUvX = vTriPos.zy * pbrTile;',
      '\tvec2 pbrUvY = vTriPos.xz * pbrTile;',
      '\tvec2 pbrUvZ = vTriPos.xy * pbrTile;'
    ].join('\n');
    let colour = `${setup}\n\tfloat pbrOrthoA = 0.0;`;
    if (s.colour) {
      colour += '\n' + [
        '\tvec3 pbrC = pbrTap( pbrCol, pbrUvX ).rgb * pbrW.x + pbrTap( pbrCol, pbrUvY ).rgb * pbrW.y + pbrTap( pbrCol, pbrUvZ ).rgb * pbrW.z;',
        '\tfloat pbrMacro = 0.86 + 0.28 * pbrNoise( vTriPos.xz * pbrTile * 0.031 + vTriPos.y * 0.0001 );',
        s.colour === 'replace' ? '\tdiffuseColor.rgb *= pbrC * pbrGain * pbrMacro;' : '\tdiffuseColor.rgb *= ( 0.7 + 0.6 * dot( pbrC, vec3( 0.299, 0.587, 0.114 ) ) ) * mix( 1.0, pbrMacro, 0.5 );'
      ].join('\n');
      if (O) {
        colour += '\n' + [
          '\tvec4 pbrOrtho = orthoColour( vOrthoEN );',
          '\tpbrOrthoA = pbrOrtho.a;',
          '\tfloat pbrDetail = mix( 1.0, dot( pbrC, vec3( 0.2126, 0.7152, 0.0722 ) ) * pbrMeanInv, 0.6 );',
          '\tdiffuseColor.rgb = mix( diffuseColor.rgb, pbrOrtho.rgb * pbrDetail, pbrOrthoA );'
        ].join('\n');
      }
    }
    if (s.joints) {
      colour += '\n' + [
        '\tvec2 pbrG = abs( fract( vTriPos.xz / pbrJoint + 0.5 ) - 0.5 ) * pbrJoint;',
        '\tfloat pbrD = min( pbrG.x, pbrG.y );',
        '\tfloat pbrFw = max( fwidth( pbrD ), 0.5 );',
        // the joints fade out where a pixel covers more than a few percent of a slab (moire)
        '\tfloat pbrFoot = length( fwidth( vTriPos.xz ) ) / pbrJoint;',
        '\tfloat pbrJ = ( 1.0 - smoothstep( 9.0, 9.0 + pbrFw * 1.5, pbrD ) ) * ( 1.0 - smoothstep( 0.02, 0.07, pbrFoot ) );',
        '\tdiffuseColor.rgb *= 1.0 - 0.58 * pbrJ * ( 1.0 - pbrOrthoA );'
      ].join('\n');
    }
    const roughness = s.rough ? '\troughnessFactor = clamp( mix( roughnessFactor, pbrTap( pbrRough, pbrUvX ).g * pbrW.x + pbrTap( pbrRough, pbrUvY ).g * pbrW.y + pbrTap( pbrRough, pbrUvZ ).g * pbrW.z, pbrRoughMix ), 0.04, 1.0 );' : '';
    const normal = s.nor ? [
      '\tvec3 pbrNX = pbrTapN( pbrUvX );',
      '\tvec3 pbrNY = pbrTapN( pbrUvY );',
      '\tvec3 pbrNZ = pbrTapN( pbrUvZ );',
      '\tpbrNX = vec3( pbrNX.xy + pbrN.zy, abs( pbrNX.z ) * pbrN.x );',
      '\tpbrNY = vec3( pbrNY.xy + pbrN.xz, abs( pbrNY.z ) * pbrN.y );',
      '\tpbrNZ = vec3( pbrNZ.xy + pbrN.xy, abs( pbrNZ.z ) * pbrN.z );',
      '\tvec3 pbrO = normalize( pbrNX.zyx * pbrW.x + pbrNY.xzy * pbrW.y + pbrNZ.xyz * pbrW.z );',
      // Water fills the grooves: a wet surface is flatter.
      '\tpbrO = normalize( mix( pbrO, pbrN, 0.75 * wxW ) );',
      '\tnormal = normalize( vPbrNM * pbrO ) * faceDirection;'
    ].join('\n') : '';
    const R = s.reflect && Wiring.cabinet3dReflect ? Wiring.cabinet3dReflect.CHUNKS : null;
    return {
      vertexPars: `varying mat3 vPbrNM;${R ? `\n${R.vertexPars}` : ''}${O ? `\n${O.vertexPars}` : ''}`,
      vertex: `\tvPbrNM = normalMatrix;${R ? `\n${R.vertex}` : ''}${O ? `\n${O.vertex}` : ''}`,
      fragmentPars: `${COMMON}${R ? `\n${R.fragmentPars}` : ''}${O ? `\n${O.fragmentPars}` : ''}`,
      colour,
      roughness,
      normal,
      output: R ? R.output : '',
      reflect: !!R
    };
  }

  return { SETS, load, ready, always, uniforms, chunks, setDryness };
})();
