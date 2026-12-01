# Meshy 메시 정리: 떠 있는 조각 삭제, 가시 꼭짓점만 골라 당기기, 찌그러진 면 정리, 작은 구멍 메우기, 법선 재계산.
# UV는 loop 데이터라 꼭짓점을 합쳐도 유지된다(glTF 내보낼 때 다시 갈라짐).
# usage: Blender -b --python clean_mesh.py -- in.glb out.glb SPIKE_T
import bpy, bmesh, sys, math, json, os
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mesh_analyze import load, analyze, islands, where

def spike_scores(bm, gmed):
    """r2 = |v - 이웃평균| / (2-ring 모서리 길이 중앙값). 크면 주변보다 혼자 튀어나온 꼭짓점.
    단, 얇은 판(지붕 처마) 모서리처럼 '선'으로 꺾인 곳도 r2가 커서, 각결손(360°-주변각 합)이 110° 넘는
    '점'으로 뾰족한 곳(또는 움푹한 곳)만 가시로 본다. 직선 모서리 위 꼭짓점은 각결손이 0에 가깝다."""
    n = len(bm.verts); r2 = np.zeros(n); mean = [None] * n; scale = np.zeros(n)
    for v in bm.verts:
        nb = [e.other_vert(v) for e in v.link_edges]
        if len(nb) < 2: continue
        m = sum((x.co for x in nb), v.co * 0) / len(nb)
        ring = [e.calc_length() for x in nb for e in x.link_edges if v not in e.verts]
        s = float(np.median(ring)) if ring else gmed
        r2[v.index] = (v.co - m).length / s; mean[v.index] = m; scale[v.index] = s
        if v.is_manifold and not v.is_boundary:
            defect = 2 * math.pi - sum(l.calc_angle() for l in v.link_loops)
            if abs(defect) < math.radians(110): r2[v.index] = 0
    return r2, mean, scale

def protected(v, zmin, H):
    """진짜 뾰족한 곳(위로 솟은 첨탑·십자가 끝)과 바닥·경계는 건드리지 않는다."""
    if v.is_boundary or not v.is_manifold: return True
    if v.co.z < zmin + 0.01 * H: return True
    nb = [e.other_vert(v) for e in v.link_edges]
    if all(x.co.z < v.co.z for x in nb) and v.normal.z > 0.3: return True
    return False

def clean(o, spike_t, log):
    H = o.dimensions.z
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=H * 1e-4)
    bm.verts.index_update(); bm.faces.index_update(); bm.faces.ensure_lookup_table(); bm.verts.ensure_lookup_table()
    zmin = min(v.co.z for v in bm.verts)
    # 1) 떠 있는 작은 조각 (전체 면의 1% 미만)
    isl = islands(bm); total = len(bm.faces)
    junk = [bm.faces[i] for comp in isl if len(comp) < 0.01 * total for i in comp]
    log['islands_deleted'] = len([c for c in isl if len(c) < 0.01 * total]); log['island_faces_deleted'] = len(junk)
    bmesh.ops.delete(bm, geom=junk, context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    # 2) 찌그러진/바늘 면: 아주 짧은 모서리 없애기
    gmed = float(np.median([e.calc_length() for e in bm.edges]))
    nf = len(bm.faces)
    bmesh.ops.dissolve_degenerate(bm, dist=0.02 * gmed, edges=bm.edges[:])
    log['degenerate_dissolve_faces_removed'] = nf - len(bm.faces)
    # 3) 가시: 표시된 꼭짓점만 이웃 평균 쪽으로 당김 (반복)
    bm.verts.index_update(); bm.normal_update()
    moved = set(); hist = {}
    for it in range(6):
        bm.verts.ensure_lookup_table(); bm.verts.index_update(); bm.normal_update()
        r2, mean, scale = spike_scores(bm, gmed)
        cnt = 0
        for v in bm.verts:
            i = v.index
            if r2[i] > spike_t and not protected(v, zmin, H):
                m = mean[i]; d = (v.co - m).length
                if it == 0:
                    h, s, _ = where(v.co, (0, 0), zmin, H)
                    k = f'{min(int(h*5),4)*20}-{min(int(h*5),4)*20+20}% {s}'; hist[k] = hist.get(k, 0) + 1
                v.co = m + (v.co - m) * (1.0 * scale[i] / d)
                moved.add(v); cnt += 1
        log.setdefault('spike_pull_per_iter', []).append(cnt)
        if cnt == 0: break
    log['spike_verts_moved'] = len(moved); log['spike_moved_by_height_side'] = dict(sorted(hist.items()))
    # 4) 표시된 곳 + 1링만 약하게 라플라시안 (전체를 뭉개지 않음)
    region = set(moved)
    for v in moved:
        for e in v.link_edges: region.add(e.other_vert(v))
    region = [v for v in region if not v.is_boundary and v.co.z > zmin + 0.01 * H]
    for _ in range(2):
        bmesh.ops.smooth_vert(bm, verts=region, factor=0.4, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    log['smoothed_verts'] = len(region)
    # 5) 작은 구멍(경계 고리 ≤ 8변) 메우기, 새 면 UV는 이웃 loop의 UV를 빌림
    uv = bm.loops.layers.uv.active
    before = set(bm.faces)
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=8)
    new = [f for f in bm.faces if f not in before]
    for f in new:
        for l in f.loops:
            other = [x for x in l.vert.link_loops if x.face not in new]
            if other and uv: l[uv].uv = other[0][uv].uv
    log['holes_filled'] = len(new)
    # 6) 법선
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(o.data); bm.free(); o.data.update()
    clear_custom_normals(o)
    return o

def clear_custom_normals(o):
    """가져올 때 붙은 사용자 법선은 편집 후 틀어지므로 지우고 면의 smooth 표시대로 다시 계산."""
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    try: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    except Exception as ex: print('normals clear skipped', ex)
    # 30° 넘게 꺾인 모서리는 각지게, 나머지는 부드럽게 (돌 모서리 유지)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(30), keep_sharp_edges=False)

def export(o, out):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_image_format='AUTO')

if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:]
    src, out, t = argv[0], argv[1], float(argv[2])
    o = load(src); log = {'src': os.path.basename(src)}
    clean(o, t, log)
    print('CLEANLOG ' + json.dumps(log, ensure_ascii=False))
    export(o, out)
    o2 = load(out); analyze(o2, os.path.basename(out))
