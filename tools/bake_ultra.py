# (ultra판) UV: smart project 66° → 섬 크기 맞춤 → CONCAVE 포장(여백 0.1% 고정비율, 임의 회전). 4096 굽기 → 2048 축소.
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
bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.0)
bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.pack_islands(margin=0.001, margin_method='FRACTION', rotate=True, rotate_method='ANY', shape_method='CONCAVE')
bpy.ops.object.mode_set(mode='OBJECT')
_bm = bmesh.new(); _bm.from_mesh(lo.data); _uv = _bm.loops.layers.uv.active; uvcov = 0.0
for f in _bm.faces:
    p = [l[_uv].uv for l in f.loops]; uvcov += sum(abs((p[k]-p[0]).cross(p[k+1]-p[0]))/2 for k in range(1, len(p)-1))
_bm.free()

# 3) 굽기용 재질
# 디스크 여유가 적어 4096 한 장을 바로 굽지 못함 → UV를 2배로 늘려 2048 네 조각(사분면)으로 굽고 4096으로 이어 붙인 뒤 2x2 평균으로 2048 축소
import numpy as np
Q = TEX // 2
part = bpy.data.images.new('part', Q, Q, float_buffer=True)
mat = bpy.data.materials.new('cheom'); mat.use_nodes = True; nt = mat.node_tree
bsdf = nt.nodes['Principled BSDF']; bsdf.inputs['Metallic'].default_value = 0; bsdf.inputs['Roughness'].default_value = 1
tp = nt.nodes.new('ShaderNodeTexImage'); tp.image = part
lo.data.materials.append(mat)
scn = bpy.context.scene; scn.render.engine = 'CYCLES'; scn.cycles.device = 'CPU'; scn.cycles.samples = 4
bk = scn.render.bake; bk.use_selected_to_active = True; bk.use_cage = False
bk.cage_extrusion = H * 0.02; bk.max_ray_distance = H * 0.05; bk.margin = 8
bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo
for nd in nt.nodes: nd.select = False
tp.select = True; nt.nodes.active = tp
uvl = lo.data.uv_layers.active
uv0 = np.empty(len(uvl.data) * 2, dtype=np.float32); uvl.data.foreach_get('uv', uv0)
outs = {}
for kind in ('DIFFUSE', 'NORMAL'):
    part.colorspace_settings.name = 'Non-Color'   # 굽기 값을 변환 없이(선형) 받음
    full = np.zeros((TEX, TEX, 4), dtype=np.float32)
    for qy in (0, 1):
        for qx in (0, 1):
            u = uv0.copy().reshape(-1, 2); u[:, 0] = u[:, 0] * 2 - qx; u[:, 1] = u[:, 1] * 2 - qy
            uvl.data.foreach_set('uv', u.ravel()); lo.data.update()
            part.generated_color = (0, 0, 0, 1)
            if kind == 'DIFFUSE': bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'})
            else: bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT')
            px = np.empty(Q * Q * 4, dtype=np.float32); part.pixels.foreach_get(px)
            full[qy*Q:(qy+1)*Q, qx*Q:(qx+1)*Q] = px.reshape(Q, Q, 4)
    uvl.data.foreach_set('uv', uv0); lo.data.update()
    f = TEX // OUTTEX
    outs[kind] = full.reshape(OUTTEX, f, OUTTEX, f, 4).mean(axis=(1, 3))
col = bpy.data.images.new('color', OUTTEX, OUTTEX); nrm = bpy.data.images.new('normal', OUTTEX, OUTTEX); nrm.colorspace_settings.name = 'Non-Color'
# byte 이미지의 pixels는 색 관리 없이 저장값 그대로 → color는 선형→sRGB 직접 변환
lin = np.clip(outs['DIFFUSE'][..., :3], 0, 1)
srgb = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(lin, 1 / 2.4) - 0.055)
cpx = outs['DIFFUSE'].copy(); cpx[..., :3] = srgb; cpx[..., 3] = 1
col.pixels.foreach_set(cpx.ravel()); nrm.pixels.foreach_set(outs['NORMAL'].ravel())
nt.nodes.remove(tp)
tc = nt.nodes.new('ShaderNodeTexImage'); tc.image = col
tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = nrm
nm_node = nt.nodes.new('ShaderNodeNormalMap')
nt.links.new(tc.outputs['Color'], bsdf.inputs['Base Color'])
nt.links.new(tn.outputs['Color'], nm_node.inputs['Color'])
nt.links.new(nm_node.outputs['Normal'], bsdf.inputs['Normal'])
col.pack(); nrm.pack()

# 4) 내보내기
bpy.data.objects.remove(hi)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=85, use_selection=True)
tris = sum(len(p.vertices) - 2 for p in lo.data.polygons)
print('RESULT', mode, 'uvcov_pct', round(100*uvcov, 1), 'tris', tris, 'boundary', holes, 'nonmanifold', nm, 'sec', round(time.time() - t0))
