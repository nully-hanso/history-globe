# 굽기 결과 위에 러시아 정교회 십자가(세로대·위 짧은 가로대·주 가로대·비스듬한 발판)를 새 메시로 얹음.
# 각 십자가 면은 중앙탑 축에서 바깥(방사) 방향을 보고, 모든 부재는 정사각 단면(주 가로대 길이의 1/6)이라 옆에서도 보임.
# 발판: 앞에서 볼 때 왼쪽 끝이 높고 오른쪽 끝이 낮음.  usage: -- tips.json bake.glb out.glb
import bpy, bmesh, sys, json, math
from mathutils import Vector, Matrix
tj, src, out = sys.argv[sys.argv.index('--')+1:][:3]
tips = json.load(open(tj))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
lo = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
zs = [(lo.matrix_world @ v.co).z for v in lo.data.vertices]; H = max(zs) - min(zs)
H0 = tips[0]['tip'][2] - min(zs)   # 참고용
cx, cy = tips[0]['tip'][0], tips[0]['tip'][1]          # 중앙 탑 축 = 건물 중심
me = bpy.data.meshes.new('crosses'); cr = bpy.data.objects.new('crosses', me); bpy.context.collection.objects.link(cr)
m = bpy.data.materials.new('gold'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
b.inputs['Base Color'].default_value = (0.658, 0.392, 0.056, 1)   # #d4a843 (선형값)
b.inputs['Metallic'].default_value = 0.0; b.inputs['Roughness'].default_value = 0.5
me.materials.append(m)
bm = bmesh.new()
def box(center, ax_len, length, t):
    """ax_len 방향으로 length, 나머지 두 축은 t인 상자. ax_len은 (u, n, z) 프레임에서 정한 단위 벡터."""
    g = bmesh.ops.create_cube(bm, size=1.0); vs = g['verts']
    a = ax_len.normalized(); n2 = fwd.copy(); c = a.cross(n2).normalized()
    R = Matrix((a, n2, c)).transposed().to_4x4()
    bmesh.ops.transform(bm, matrix=Matrix.Translation(center) @ R @ Matrix.Diagonal((length, t, t, 1)), verts=vs)
log = []
for i, tp in enumerate(tips):
    x, y = tp['tip'][0], tp['tip'][1]; z0 = tp['z_base']; h = tp['height']
    rad = Vector((x - cx, y - cy, 0))
    fwd = rad.normalized() if rad.length > 0.02 * H else Vector((0, -1, 0))   # 중앙 첨탑은 정면(-Y)
    right = (-fwd).cross(Vector((0, 0, 1))).normalized()                      # 앞에서 본 사람의 오른쪽
    L = 2 * tp['arm_half']; t = L / 6; up = Vector((0, 0, 1)); base = Vector((x, y, z0))
    sink = 0.012 * H                                                         # 아래쪽은 공/뾰족 끝 속으로 묻음
    box(base + up * ((h - sink) / 2), up, h + sink, t)                       # 세로대
    box(base + up * (0.86 * h), right, 0.55 * L, t)                          # 위 짧은 가로대(명패)
    box(base + up * (0.68 * h), right, L, t)                                 # 주 가로대
    a = math.radians(25)
    box(base + up * (0.36 * h), right * math.cos(a) - up * math.sin(a), 0.65 * L, t)   # 발판: 오른쪽(관찰자) 끝 낮게
    log.append({'i': i, 'fwd': [round(fwd.x, 2), round(fwd.y, 2)], 'h_pctH': round(100 * h / H, 2), 'L_pctH': round(100 * L / H, 2)})
for f in bm.faces: f.smooth = False
bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
ct = len(bm.faces) * 2; bm.to_mesh(me); bm.free()
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_image_format='AUTO')
print('CROSSLOG ' + json.dumps({'crosses': len(tips), 'cross_tris': ct, 'bake_tris': sum(len(p.vertices) - 2 for p in lo.data.polygons), 'detail': log}))
