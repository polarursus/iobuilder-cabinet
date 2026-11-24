// The path tracer of the Photo mode (three-gpu-pathtracer with three-mesh-bvh, named by the
// page's import map), added to the global THREE namespace of three-boot.js.
import { WebGLPathTracer } from 'three-gpu-pathtracer';

Object.assign(window.THREE, { WebGLPathTracer });
