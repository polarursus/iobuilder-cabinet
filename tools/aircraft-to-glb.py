# Converts an aircraft model (FBX) into the GLB files the rendered 3D view draws (Blender, headless):
#   /opt/blender/blender -b --factory-startup --python tools/aircraft-to-glb.py -- <model.fbx> <out-dir> <name>
# The source is only read. Output, in metres with the nose towards +X, Y up and the origin on the
# ground under the nose gear:
#   <name>.glb      the model for the near range (decimated to NEAR_RATIO), textures at most 2048 px as JPEG
#   <name>-far.glb  a decimated copy for the distance, textures at most 512 px
#   <name>.json     scale, source, size, the gear (wheel centres, tyre diameters) and triangle counts
# The scale makes the length and the span those of the type (TYPE below), the reference the
# lowest point of the nose gear's wheels.
import bpy, bmesh, json, math, os, sys
from mathutils import Matrix, Vector

# Reference dimensions of the type (m): overall length and span, nose to main gear (wheelbase),
# main gear track; the model is scaled by length and span, and its main gear (wheels, legs and the
# lines on them) moved along the fuselage to the type's wheelbase when it sits elsewhere.
TYPE = {'name': 'A320-200', 'length': 37.57, 'span': 35.80, 'wheelbase': 12.64, 'track': 7.59}
NEAR_RATIO = 0.4
# Gear meshes of the source model, found by their place: wheels below the wing (main) and the
# single gear forward (nose); see gear() below.
FAR_RATIO = 0.05

args = sys.argv[sys.argv.index('--') + 1:]
src, out_dir, name = args[0], args[1], args[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src)
scene = bpy.context.scene
meshes = [o for o in scene.objects if o.type == 'MESH' and len(o.data.vertices)]
for o in list(scene.objects):
    if o not in meshes:
        bpy.data.objects.remove(o, do_unlink=True)


def bounds(objs):
    lo = Vector((1e9, 1e9, 1e9))
    hi = Vector((-1e9, -1e9, -1e9))
    for o in objs:
        for c in o.bound_box:
            p = o.matrix_world @ Vector(c)
            lo = Vector(map(min, lo, p))
            hi = Vector(map(max, hi, p))
    return lo, hi


lo, hi = bounds(meshes)
size = hi - lo
# the long axis is the fuselage, the other horizontal one the span; Z is up in the source
long_axis = 0 if size.x > size.y else 1
length, span = size[long_axis], size[1 - long_axis]
scale = 0.5 * (TYPE['length'] / length + TYPE['span'] / span)


def gear_parts():
    # wheels: meshes touching the ground (within 2 % of the height), grouped by side
    h = size.z
    low = [o for o in meshes if bounds([o])[0].z < lo.z + 0.02 * h and (bounds([o])[1] - bounds([o])[0]).z < 0.2 * h]
    out = []
    for o in low:
        a, b = bounds([o])
        out.append({'name': o.name, 'centre': (a + b) / 2, 'lo': a, 'hi': b})
    return out


parts = gear_parts()
mid = (lo[1 - long_axis] + hi[1 - long_axis]) / 2
nose_like = [p for p in parts if abs(p['centre'][1 - long_axis] - mid) < 0.05 * span]
main_like = [p for p in parts if abs(p['centre'][1 - long_axis] - mid) >= 0.05 * span]
# the nose gear is the centre-line gear farthest from the main gear
mains_at = sum(p['centre'][long_axis] for p in main_like) / max(1, len(main_like))
nose = max(nose_like, key=lambda p: abs(p['centre'][long_axis] - mains_at))
nose_dir = 1 if nose['centre'][long_axis] > mains_at else -1

# main gear to the type's wheelbase: the wheels and every small part beside them move together
base_src = abs(mains_at - nose['centre'][long_axis])
shift_src = (base_src - TYPE['wheelbase'] / scale) * (1 if nose_dir > 0 else -1)
moved = []
if abs(shift_src) * scale > 0.05:
    for o in meshes:
        a, b = bounds([o])
        c = (a + b) / 2
        near_wheel = any(abs(c[long_axis] - p['centre'][long_axis]) < 0.12 * length / 8.76 * 2.5 and abs(c[1 - long_axis] - p['centre'][1 - long_axis]) < 0.4 and b.z < lo.z + 0.25 * size.z for p in main_like)
        if near_wheel:
            d = Vector((0, 0, 0))
            d[long_axis] = shift_src
            o.matrix_world = Matrix.Translation(d) @ o.matrix_world
            moved.append(o.name)
    for p in main_like:
        for k in ('centre', 'lo', 'hi'):
            p[k] = p[k].copy()
            p[k][long_axis] += shift_src

# source -> target: nose gear contact to the origin, the nose to +X, scale to the type
ref = Vector((0, 0, lo.z))
ref[long_axis] = nose['centre'][long_axis]
ref[1 - long_axis] = mid
T = Matrix.Translation(-ref)
# turn so that the nose direction becomes +X
src_nose = Vector((0, 0, 0))
src_nose[long_axis] = nose_dir
ang = math.atan2(src_nose.y, src_nose.x)
R = Matrix.Rotation(-ang, 4, 'Z')
S = Matrix.Scale(scale, 4)
M = S @ R @ T
for o in meshes:
    o.matrix_world = M @ o.matrix_world
bpy.ops.object.select_all(action='DESELECT')
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def wheel(p):
    a = M @ p['lo']
    b = M @ p['hi']
    lo3 = Vector(map(min, a, b))
    hi3 = Vector(map(max, a, b))
    c = (lo3 + hi3) / 2
    # glTF: x, z_blender (up), -y_blender
    return {'mesh': p['name'], 'centre': [round(c.x, 3), round(c.z, 3), round(-c.y, 3)], 'diameter': round(hi3.z - lo3.z, 3)}


gear = {'nose': wheel(nose), 'main': sorted([wheel(p) for p in main_like], key=lambda w: w['centre'][2])}

# images: missing ones dropped, big ones scaled down
for img in list(bpy.data.images):
    if not img.has_data and not os.path.exists(bpy.path.abspath(img.filepath)):
        for m in bpy.data.materials:
            if m.use_nodes:
                for n in list(m.node_tree.nodes):
                    if n.type == 'TEX_IMAGE' and n.image == img:
                        m.node_tree.nodes.remove(n)
        bpy.data.images.remove(img)


# Opaque surfaces: the model's colour textures carry an alpha channel wired to the shader's alpha
# (unused texture space is transparent), which the glTF export turns into blended materials that
# write no depth, so the aircraft is drawn see-through. The alpha links are cut and the materials
# made opaque (the model has no glass that needs blending).
for m in bpy.data.materials:
    if not m.use_nodes or not m.node_tree:
        continue
    for n in m.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED' and 'Alpha' in n.inputs:
            for link in list(n.inputs['Alpha'].links):
                m.node_tree.links.remove(link)
            n.inputs['Alpha'].default_value = 1.0
    for attr, value in (('blend_method', 'OPAQUE'), ('surface_render_method', 'DITHERED')):
        if hasattr(m, attr):
            try:
                setattr(m, attr, value)
            except (TypeError, ValueError):
                pass


def cap(px):
    for img in bpy.data.images:
        w, h = img.size
        if max(w, h) > px:
            k = px / max(w, h)
            img.scale(max(1, int(w * k)), max(1, int(h * k)))


def export(path, px):
    cap(px)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_apply=True,
        export_image_format='JPEG', export_jpeg_quality=85, export_yup=True, export_animations=False,
        export_cameras=False, export_lights=False)


def triangles():
    n = 0
    for o in bpy.context.selected_objects:
        n += sum(len(p.vertices) - 2 for p in o.data.polygons)
    return n


bpy.ops.object.select_all(action='DESELECT')
for o in meshes:
    o.select_set(True)
bpy.ops.object.join()
body = bpy.context.view_layer.objects.active
mod = body.modifiers.new('near', 'DECIMATE')
mod.ratio = NEAR_RATIO
bpy.ops.object.modifier_apply(modifier=mod.name)
near_tris = triangles()
os.makedirs(out_dir, exist_ok=True)
export(os.path.join(out_dir, name + '.glb'), 2048)
mod = body.modifiers.new('far', 'DECIMATE')
mod.ratio = FAR_RATIO / NEAR_RATIO
bpy.ops.object.modifier_apply(modifier=mod.name)
far_tris = triangles()
export(os.path.join(out_dir, name + '-far.glb'), 512)
lo2, hi2 = bounds([body])
info = {
    'type': TYPE['name'], 'source': os.path.basename(src), 'scale': round(scale, 5),
    'length': round(hi2.x - lo2.x, 3), 'span': round(hi2.y - lo2.y, 3), 'height': round(hi2.z - lo2.z, 3),
    'gear': gear, 'mainGearMoved': {'by': round(-shift_src * nose_dir * scale, 3), 'meshes': moved},
    'triangles': {'near': near_tris, 'far': far_tris}
}
json.dump(info, open(os.path.join(out_dir, name + '.json'), 'w'), indent=1)
print('AIRCRAFT', json.dumps(info))
