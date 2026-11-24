# Cleans and decimates a 3D scan (STL) in Blender, headless, for the site models:
#   /opt/blender/blender -b --factory-startup --python tools/scan-clean.py -- <scan.stl> <out-dir> <name> <near-tris> <light-tris>
# The source is only read. It welds the triangle soup (0.01 mm), counts the holes (boundary edge
# loops) and the loose islands, drops islands under 0.5 % of the faces (scan noise), and writes
# two decimated copies in the scan frame as binary STL (<name>-near.stl, <name>-light.stl) plus
# <name>-clean.json with the facts. tools/scan-to-glb.js places them and writes the GLB files.
import bpy, bmesh, json, os, sys, time

args = sys.argv[sys.argv.index('--') + 1:]
src, out_dir, name, near_n, light_n = args[0], args[1], args[2], int(args[3]), int(args[4])
os.makedirs(out_dir, exist_ok=True)
t0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.stl_import(filepath=src)
obj = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
facts = {'source': src, 'triangles_in': len(obj.data.polygons), 'vertices_in': len(obj.data.vertices)}

bm = bmesh.new()
bm.from_mesh(obj.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.01)
bm.edges.ensure_lookup_table()
boundary = [e for e in bm.edges if e.is_boundary]
facts['vertices_welded'] = len(bm.verts)
facts['boundary_edges'] = len(boundary)
facts['non_manifold_edges'] = sum(1 for e in bm.edges if not e.is_manifold and not e.is_boundary)
# hole loops: connected components of the boundary edges
seen = set()
loops = []
for e in boundary:
    if e.index in seen:
        continue
    stack = [e]
    seen.add(e.index)
    length = 0.0
    count = 0
    while stack:
        x = stack.pop()
        count += 1
        length += x.calc_length()
        for v in x.verts:
            for y in v.link_edges:
                if y.is_boundary and y.index not in seen:
                    seen.add(y.index)
                    stack.append(y)
    loops.append((length, count))
loops.sort(reverse=True)
facts['holes'] = len(loops)
facts['largest_holes_mm'] = [round(l, 1) for l, c in loops[:8]]
# loose islands
bm.faces.ensure_lookup_table()
island = {}
sizes = []
for f in bm.faces:
    if f.index in island:
        continue
    k = len(sizes)
    stack = [f]
    island[f.index] = k
    n = 0
    while stack:
        g = stack.pop()
        n += 1
        for e in g.edges:
            for h in e.link_faces:
                if h.index not in island:
                    island[h.index] = k
                    stack.append(h)
    sizes.append(n)
total = len(bm.faces)
keep = {k for k, n in enumerate(sizes) if n >= 0.005 * total}
drop = [f for f in bm.faces if island[f.index] not in keep]
facts['islands'] = len(sizes)
facts['islands_kept'] = len(keep)
facts['faces_dropped_as_noise'] = len(drop)
bmesh.ops.delete(bm, geom=drop, context='FACES')
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
bm.to_mesh(obj.data)
bm.free()
facts['triangles_clean'] = len(obj.data.polygons)


def export(target, path):
    o = obj.copy()
    o.data = obj.data.copy()
    bpy.context.scene.collection.objects.link(o)
    ratio = min(1.0, target / max(1, len(o.data.polygons)))
    m = o.modifiers.new('dec', 'DECIMATE')
    m.ratio = ratio
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier='dec')
    n = len(o.data.polygons)
    bpy.ops.wm.stl_export(filepath=path, ascii_format=False, export_selected_objects=True, apply_modifiers=True)
    bpy.data.objects.remove(o, do_unlink=True)
    return n


facts['triangles_near'] = export(near_n, os.path.join(out_dir, f'{name}-near.stl'))
facts['triangles_light'] = export(light_n, os.path.join(out_dir, f'{name}-light.stl'))
facts['seconds'] = round(time.time() - t0, 1)
with open(os.path.join(out_dir, f'{name}-clean.json'), 'w') as fh:
    json.dump(facts, fh, indent=1)
print(json.dumps(facts))
