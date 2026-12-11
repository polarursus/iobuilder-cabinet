# A rigged avatar (FBX with colour textures, for example a Microsoft Rocketbox avatar) as a
# static, textured GLB placed in a site assembly's frame (mm, Y up), run headless in Blender:
#   /opt/blender/blender -b --factory-startup --python tools/avatar-to-glb.py -- \
#     <avatar.fbx> <out.glb> --height <mm> --at <x>,<z> --face <deg> [--tex 1024] [--arms 10]
#     [--recolour <h0>,<h1>,<#rrggbb>[,<x0>,<y0>,<x1>,<y1>]]
# --height: body height without headwear (the top of the faces that carry no helmet material);
# --at: where it stands on the ground (assembly x, z); --face: the direction it looks in (degrees,
# 0 = +z, 90 = +x); --arms: the upper arms hang this many degrees out from the vertical (the
# avatar's A or T pose is turned down at the shoulders, the forearms follow); --tex: largest
# texture side, written as JPEG; --recolour: in the body colour map (its file name holds 'body'),
# the strongly coloured pixels whose hue lies between h0 and h1 degrees take the hue of the given
# colour, their saturation and brightness scaled so that the median pixel gets the colour's own
# (the painted folds and shadows stay); x0..y1 limit it to a part of the map (fractions, from the
# top left). The pose is baked into the mesh and the armature dropped.
# Prints the placed bounding box (assembly frame, mm) and writes it to <out>.json.
import bpy, sys, os, math, json
import numpy as np
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:]
src, out = argv[0], argv[1]
opt = {'--height': '1750', '--at': '0,0', '--face': '0', '--tex': '1024', '--arms': '10', '--recolour': ''}
for i in range(2, len(argv) - 1, 2):
    opt[argv[i]] = argv[i + 1]
height = float(opt['--height'])
at = [float(v) for v in opt['--at'].split(',')]
face = float(opt['--face'])
tex = int(opt['--tex'])
arms = math.radians(float(opt['--arms']))
recolour = opt['--recolour'].split(',') if opt['--recolour'] else None


def hsv(rgb):
    mx, mn = rgb.max(axis=1), rgb.min(axis=1)
    d = mx - mn
    r, g, b = rgb[:, 0], rgb[:, 1], rgb[:, 2]
    h = np.zeros_like(mx)
    safe = np.where(d > 0, d, 1.0)
    h = np.where(mx == r, ((g - b) / safe) % 6.0, h)
    h = np.where(mx == g, (b - r) / safe + 2.0, h)
    h = np.where(mx == b, (r - g) / safe + 4.0, h)
    h = np.where(d > 0, h * 60.0, 0.0)
    s = np.where(mx > 0, d / np.where(mx > 0, mx, 1.0), 0.0)
    return h, s, mx


def from_hsv(h, s, v):
    c = v * s
    hp = (h / 60.0) % 6.0
    x = c * (1 - np.abs(hp % 2 - 1))
    z = np.zeros_like(h)
    k = np.floor(hp).astype(int)
    r = np.choose(k, [c, x, z, z, x, c])
    g = np.choose(k, [x, c, c, x, z, z])
    b = np.choose(k, [z, z, x, c, c, x])
    m = v - c
    return np.stack([r + m, g + m, b + m], axis=1)


def recolour_image(img, spec):
    h0, h1 = float(spec[0]), float(spec[1])
    t = spec[2].lstrip('#')
    th, ts, tv = (a[0] for a in hsv(np.array([[int(t[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]])))
    x0, y0, x1, y1 = [float(v) for v in spec[3:7]] if len(spec) >= 7 else [0.0, 0.0, 1.0, 1.0]
    w, hgt = img.size
    px = np.empty(w * hgt * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(hgt, w, 4)
    # Blender's rows run from the bottom; the box is given from the top.
    rows = slice(int((1 - y1) * hgt), int((1 - y0) * hgt))
    cols = slice(int(x0 * w), int(x1 * w))
    part = px[rows, cols, :3].reshape(-1, 3)
    h, s, v = hsv(part)
    # Strongly coloured only: skin and the reflective stripes have the same hue but little colour.
    sel = (h >= h0) & (h <= h1) & (s > 0.5)
    if not sel.any():
        print('RECOLOUR nothing in', img.name, flush=True)
        return
    ms, mv = np.median(s[sel]), np.median(v[sel])
    ns = np.clip(s[sel] * ts / ms, 0, 1)
    nv = np.clip(v[sel] * tv / mv, 0, 1)
    part[sel] = from_hsv(np.full(int(sel.sum()), th), ns, nv)
    px[rows, cols, :3] = part.reshape(px[rows, cols, :3].shape)
    img.pixels.foreach_set(px.ravel())
    img.update()
    print('RECOLOUR %s: %d px, median s %.2f v %.2f' % (img.name, int(sel.sum()), ms, mv), flush=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
mesh = next(o for o in bpy.data.objects if o.type == 'MESH')

# Arms down: each upper arm turns about its head so that it points down, tilted out by --arms.
bpy.context.view_layer.update()
M = arm.matrix_world
R3 = M.to_3x3().normalized()
for side in ('L', 'R'):
    pb = arm.pose.bones.get('Bip01 %s UpperArm' % side)
    elbow = arm.pose.bones.get('Bip01 %s Forearm' % side)
    if not pb or not elbow:
        continue
    # The arm's direction is shoulder to elbow (a biped bone's own axis need not follow it).
    head = M @ pb.head
    d = (M @ elbow.head - head).normalized()
    out_x = 1.0 if d.x > 0 else -1.0
    target = Vector((out_x * math.sin(arms), 0.0, -math.cos(arms)))
    q = d.rotation_difference(target)
    r_arm = (R3.inverted() @ q.to_matrix() @ R3).to_4x4()
    h = pb.head.copy()
    pb.matrix = Matrix.Translation(h) @ r_arm @ Matrix.Translation(-h) @ pb.matrix
    bpy.context.view_layer.update()

# Bake the pose, drop the armature and the helpers.
bpy.ops.object.select_all(action='DESELECT')
mesh.select_set(True)
bpy.context.view_layer.objects.active = mesh
for m in list(mesh.modifiers):
    if m.type == 'ARMATURE':
        bpy.ops.object.modifier_apply(modifier=m.name)
mesh.parent = None
mesh.matrix_world = mesh.matrix_world.copy()
for o in list(bpy.data.objects):
    if o != mesh:
        bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# Materials: the colour maps that exist on disk stay (shrunk), the missing maps go.
for mat in mesh.data.materials:
    if not mat or not mat.use_nodes:
        continue
    nt = mat.node_tree
    for n in list(nt.nodes):
        if n.type == 'TEX_IMAGE' and (not n.image or not os.path.exists(bpy.path.abspath(n.image.filepath))):
            nt.nodes.remove(n)
    for n in nt.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            n.inputs['Roughness'].default_value = 0.85
            if 'Metallic' in n.inputs:
                n.inputs['Metallic'].default_value = 0.0
        if n.type == 'TEX_IMAGE' and n.image:
            w, h = n.image.size
            s = min(1.0, tex / max(w, h))
            if s < 1.0:
                n.image.scale(max(1, int(w * s)), max(1, int(h * s)))
            if recolour and 'body' in os.path.basename(n.image.filepath).lower() and not n.image.get('recoloured'):
                recolour_image(n.image, recolour)
                n.image['recoloured'] = True

# Height without headwear, then into the assembly frame: Blender (x, y, z) is glTF (x, z, -y).
helmet = {i for i, m in enumerate(mesh.data.materials) if m and 'helmet' in m.name.lower()}
vs = mesh.data.vertices
body = set()
for p in mesh.data.polygons:
    if p.material_index not in helmet:
        body.update(p.vertices)
zs = [vs[i].co.z for i in body]
z0, z1 = min(v.co.z for v in vs), max(zs)
xs = [v.co.x for v in vs]
ys = [v.co.y for v in vs]
cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
k = height / (z1 - z0)
# The avatar looks along -y; turning by face about z makes it look towards (sin, -cos) in
# Blender, which is the assembly direction face.
T = Matrix.Translation((at[0], -at[1], 0.0)) @ Matrix.Rotation(math.radians(face), 4, 'Z') @ Matrix.Scale(k, 4) @ Matrix.Translation((-cx, -cy, -z0))
mesh.data.transform(T)
mesh.data.update()

mn = [min(v.co[i] for v in vs) for i in range(3)]
mx = [max(v.co[i] for v in vs) for i in range(3)]
box = [[mn[0], mn[2], -mx[1]], [mx[0], mx[2], -mn[1]]]
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='JPEG', export_yup=True,
                          export_apply=True, export_animations=False, export_skins=False, export_morph=False)
info = {'source': os.path.basename(src), 'height_mm': height, 'at': at, 'face': face, 'bbox': [[round(v, 1) for v in box[0]], [round(v, 1) for v in box[1]]],
        'vertices': len(vs), 'faces': len(mesh.data.polygons)}
with open(os.path.splitext(out)[0] + '.json', 'w') as f:
    json.dump(info, f, indent=1)
print('AVATAR', json.dumps(info), flush=True)
