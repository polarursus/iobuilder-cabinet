// The three.js WebGPU modules (vendor/three-0.187.0, named by the page's import map: three/webgpu,
// three/tsl and the node add-ons) for the experimental WebGPU renderer of the cabinet 3D view
// (cabinet3d-webgpu.js), as window.THREE_GPU. Loaded only when that renderer is chosen. The core
// classes are the same as the global THREE's (both bundles share three.core.js), so the scene
// built by the engine renders with either.
import * as WGPU from 'three/webgpu';
import * as TSL from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { denoise } from 'three/addons/tsl/display/DenoiseNode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { SunLightNode } from 'three/addons/lights/SunLightNode.js';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';

SunLight.registerNode(SunLightNode);
window.THREE_GPU = { WGPU, TSL, ao, denoise, bloom, fxaa, traa, SunLight, SkyMesh };
