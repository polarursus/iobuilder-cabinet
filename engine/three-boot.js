// The three.js modules (vendor/three-0.187.0, named by the page's import map) as the one global
// THREE namespace the engine uses, with the add-ons of the working view. Loaded as an ES module
// by section-3d.js; the rendered view adds its own with three-render-boot.js.
import * as THREE_NS from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

window.THREE = Object.assign({}, THREE_NS, { OrbitControls, GLTFLoader, CSS2DRenderer, CSS2DObject });
