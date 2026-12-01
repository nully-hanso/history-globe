# A(고품질)를 형태가 깨지지 않게 로우폴리로 줄이고, A의 색과 요철을 텍스처로 구워 입힌다.
import bpy, bmesh, sys, time
argv = sys.argv[sys.argv.index('--')+1:]
src, out, mode = argv[0], argv[1], argv[2]          # mode: merge | remesh
TRIS = int(argv[3]); TEX = int(argv[4]); OUTTEX = int(argv[5])
t0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
hi = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
bpy.context.view_layer.objects.active = hi; hi.select_set(True)
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in list(bpy.context.scene.objects):
    if o.type != 'MESH': bpy.data.objects.remove(o)
H = hi.dimensions.z

# 1) 로우폴리 만들기
lo = hi.copy(); lo.data = hi.data.copy(); lo.name = 'low'
bpy.context.collection.objects.link(lo)
lo.data.materials.clear()
bm = bmesh.new(); bm.from_mesh(lo.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=H * 1e-4)   # UV 때문에 갈라진 꼭짓점 붙이기
bm.to_mesh(lo.data); bm.free()
bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo
if mode == 'remesh':
    m = lo.modifiers.new('rm', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = H / 300; m.use_smooth_shade = False
    bpy.ops.object.modifier_apply(modifier='rm')
n = sum(len(p.vertices) - 2 for p in lo.data.polygons)
m = lo.modifiers.new('dec', 'DECIMATE'); m.ratio = TRIS / n; m.use_collapse_triangulate = True
bpy.ops.object.modifier_apply(modifier='dec')
bm = bmesh.new(); bm.from_mesh(lo.data)
holes = sum(1 for e in bm.edges if e.is_boundary); nm = sum(1 for e in bm.edges if not e.is_manifold)
bm.free()
for p in lo.data.polygons: p.use_smooth = True
lo.data.shade_smooth() if hasattr(lo.data, 'shade_smooth') else None

# 2) 새 UV 펼치기
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.004)
bpy.ops.object.mode_set(mode='OBJECT')

# 3) 굽기용 재질
col = bpy.data.images.new('color', TEX, TEX); nrm = bpy.data.images.new('normal', TEX, TEX); nrm.colorspace_settings.name = 'Non-Color'
mat = bpy.data.materials.new('cheom'); mat.use_nodes = True; nt = mat.node_tree
bsdf = nt.nodes['Principled BSDF']; bsdf.inputs['Metallic'].default_value = 0; bsdf.inputs['Roughness'].default_value = 1
tc = nt.nodes.new('ShaderNodeTexImage'); tc.image = col
tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = nrm
nm_node = nt.nodes.new('ShaderNodeNormalMap')
lo.data.materials.append(mat)
scn = bpy.context.scene; scn.render.engine = 'CYCLES'; scn.cycles.device = 'CPU'; scn.cycles.samples = 4
bk = scn.render.bake; bk.use_selected_to_active = True; bk.use_cage = False
bk.cage_extrusion = H * 0.02; bk.max_ray_distance = H * 0.05; bk.margin = 8
bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo
for target, kind in ((tc, 'DIFFUSE'), (tn, 'NORMAL')):
    for nd in nt.nodes: nd.select = False
    target.select = True; nt.nodes.active = target
    if kind == 'DIFFUSE': bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'})
    else: bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT')
nt.links.new(tc.outputs['Color'], bsdf.inputs['Base Color'])
nt.links.new(tn.outputs['Color'], nm_node.inputs['Color'])
nt.links.new(nm_node.outputs['Normal'], bsdf.inputs['Normal'])
if OUTTEX != TEX:
    col.scale(OUTTEX, OUTTEX); nrm.scale(OUTTEX, OUTTEX)
col.pack(); nrm.pack()

# 4) 내보내기
bpy.data.objects.remove(hi)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=85, use_selection=True)
tris = sum(len(p.vertices) - 2 for p in lo.data.polygons)
print('RESULT', mode, 'tris', tris, 'boundary', holes, 'nonmanifold', nm, 'sec', round(time.time() - t0))
