# Reduces a manufacturer's glTF model (GLB) for the cabinet 3D view (Blender, headless):
#   /opt/blender/blender -b --factory-startup --python tools/glb-reduce.py -- <in.glb> <out.glb> <triangles>
# The source is only read. Every mesh is decimated (collapse) by one ratio so the whole model
# keeps about <triangles> triangles; textures and images are dropped (the view draws each mesh in
# a surface preset by its base colour), the base colours and the model's own frame and units are
# kept. Writes <out.glb> and prints the facts (triangles in and out, extent) as JSON.
import bpy, json, os, sys
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
src, out, target = args[0], args[1], int(args[2])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
scene = bpy.context.scene
meshes = [o for o in scene.objects if o.type == 'MESH' and len(o.data.polygons)]


def triangles():
    dg = bpy.context.evaluated_depsgraph_get()
    n = 0
    for o in meshes:
        m = o.evaluated_get(dg).to_mesh()
        m.calc_loop_triangles()
        n += len(m.loop_triangles)
        o.evaluated_get(dg).to_mesh_clear()
    return n


before = triangles()
ratio = min(1.0, target / max(1, before))
for o in meshes:
    if ratio < 1.0:
        mod = o.modifiers.new('reduce', 'DECIMATE')
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
after = triangles()
for mat in bpy.data.materials:
    if not mat.use_nodes:
        continue
    for node in list(mat.node_tree.nodes):
        if node.type == 'TEX_IMAGE':
            mat.node_tree.nodes.remove(node)
for img in list(bpy.data.images):
    bpy.data.images.remove(img)

lo = Vector((1e9, 1e9, 1e9))
hi = Vector((-1e9, -1e9, -1e9))
for o in meshes:
    for c in o.bound_box:
        p = o.matrix_world @ Vector(c)
        lo = Vector(map(min, lo, p))
        hi = Vector(map(max, hi, p))
os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_apply=True, export_image_format='NONE',
                          export_texcoords=False, export_yup=True)
# Blender is Z up; glTF (and the source) Y up: the extent is given in the glTF frame.
facts = {
    'source': os.path.basename(src), 'triangles_in': before, 'triangles_out': after, 'ratio': round(ratio, 4),
    'min_gltf': [round(lo.x, 2), round(lo.z, 2), round(-hi.y, 2)], 'max_gltf': [round(hi.x, 2), round(hi.z, 2), round(-lo.y, 2)]
}
print('FACTS ' + json.dumps(facts))
