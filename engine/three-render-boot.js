// The three.js add-ons of the rendered view (cabinet3d-render.js), added to the global THREE
// namespace of three-boot.js: passes, the cascaded sun light and the geometry merge helpers.
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { CopyShader } from 'three/addons/shaders/CopyShader.js';
import { SunLight } from 'three/addons/lights/SunLight.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

Object.assign(window.THREE, { Pass, FullScreenQuad, ShaderPass, GTAOPass, UnrealBloomPass, FXAAShader, CopyShader, SunLight, BufferGeometryUtils });
