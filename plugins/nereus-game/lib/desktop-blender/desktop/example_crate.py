# example_crate.py - sample asset for the Nereus 3D stage: crate prop, tris budget, UV, 1 unit = 1 m, glb + render.
# Run on the desktop:  blender.exe --background --factory-startup --python example_crate.py -- <outdir>
import bpy, bmesh, sys, json, os, math

out = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "."
os.makedirs(out, exist_ok=True)
BUDGET_TRIS = 2000
SIZE_M = 0.6

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.mesh.primitive_cube_add(size=1.0)
obj = bpy.context.active_object
obj.name = "crate"
obj.dimensions = (SIZE_M, SIZE_M, SIZE_M)           # real-world size in metres
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

bev = obj.modifiers.new("bevel", "BEVEL"); bev.width = 0.02; bev.segments = 2
tri = obj.modifiers.new("tri", "TRIANGULATE")
for m in list(obj.modifiers):
    bpy.ops.object.modifier_apply(modifier=m.name)

# origin at bottom centre
bb = [obj.matrix_world @ v.co for v in obj.data.vertices]
low = min(v.z for v in bb)
obj.data.transform(__import__("mathutils").Matrix.Translation((0, 0, -low)))
obj.location = (0, 0, 0)

tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
if tris > BUDGET_TRIS:
    dec = obj.modifiers.new("dec", "DECIMATE"); dec.ratio = BUDGET_TRIS / tris
    bpy.ops.object.modifier_apply(modifier="dec")
    tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)

bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02)
bpy.ops.object.mode_set(mode="OBJECT")

mat = bpy.data.materials.new("crate_wood"); mat.use_nodes = True
mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.45, 0.28, 0.12, 1)
obj.data.materials.append(mat)

dims = [round(d, 4) for d in obj.dimensions]
uv = obj.data.uv_layers.active
uvs = [c.uv for c in uv.data]
uv_ok = all(-1e-6 <= u.x <= 1 + 1e-6 and -1e-6 <= u.y <= 1 + 1e-6 for u in uvs)
report = {"tris": tris, "budget": BUDGET_TRIS, "dimensions_m": dims, "uv_in_0_1": uv_ok,
          "unit_scale": bpy.context.scene.unit_settings.scale_length}
assert tris <= BUDGET_TRIS and uv_ok and abs(dims[0] - SIZE_M) < 1e-3, report

glb = os.path.join(out, "crate.glb")
bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", export_apply=True)
report["glb_bytes"] = os.path.getsize(glb)

# one render: camera + sun + ground, 512x512
sc = bpy.context.scene
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam)
cam.location = (1.4, -1.6, 1.1); cam.rotation_euler = (math.radians(68), 0, math.radians(40)); sc.camera = cam
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN")); sc.collection.objects.link(sun)
sun.rotation_euler = (math.radians(50), 0, math.radians(30)); sun.data.energy = 3
bpy.ops.mesh.primitive_plane_add(size=6); bpy.context.active_object.name = "ground"
sc.world = bpy.data.worlds.new("w"); sc.world.color = (0.6, 0.65, 0.7)
sc.render.resolution_x = sc.render.resolution_y = 512
sc.render.filepath = os.path.join(out, "crate.png")
for eng in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE", "BLENDER_WORKBENCH"):
    try:
        sc.render.engine = eng; break
    except TypeError:
        continue
report["engine"] = sc.render.engine
bpy.ops.render.render(write_still=True)
with open(os.path.join(out, "report.json"), "w") as f:
    json.dump(report, f)
print("REPORT " + json.dumps(report))
