# basil_ultra: 돔 꼭대기의 얇은 십자가(+늘어진 사슬)를 지우고 공(구슬)·받침대는 남김. 십자가 다시 얹을 자리를 json으로 저장.
# usage: -- in.glb out.glb tips.json
import bpy, bmesh, sys, os, json, math
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mesh_analyze import load, islands
from basil_detail import find_peaks
from clean_mesh import export, clear_custom_normals
src, out, tj = sys.argv[sys.argv.index('--')+1:][:3]
o = load(src); H = o.dimensions.z
bm = bmesh.new(); bm.from_mesh(o.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=H*1e-4)
bm.faces.ensure_lookup_table(); bm.normal_update()
co = np.array([v.co[:] for v in bm.verts]); zmin = co[:,2].min(); c2 = co.copy(); c2[:,2] -= zmin
cx, cy = (co[:,0].min()+co[:,0].max())/2, (co[:,1].min()+co[:,1].max())/2
pk = [co[j] for j in find_peaks(c2, H)]
bvh = BVHTree.FromBMesh(bm)
def thick(f):
    c = f.calc_center_median(); h = bvh.ray_cast(c - f.normal*1e-5*H, -f.normal, 0.2*H)
    return (h[3] if h[0] else 1.0) / H
cent = {f: f.calc_center_median() for f in bm.faces}
tips = []; dele = set(); log = []
for i, p in enumerate(pk):
    near = [f for f in bm.faces if p[2]-0.25*H < cent[f].z <= p[2]+1e-6 and math.hypot(cent[f].x-p[0], cent[f].y-p[1]) < 0.12*H]
    data = [(f, (p[2]-cent[f].z)/H, math.hypot(cent[f].x-p[0], cent[f].y-p[1])/H, None) for f in near]
    axis_f = [(f, d, r) for f, d, r, _ in data if r < 0.012 and d < 0.10]
    tk = {f: thick(f) for f, d, r in axis_f}
    # 공 꼭대기: 깊이 1.5%H 아래에서 축 근처 면 두께 중앙값이 처음 0.8%H 넘는 0.25%H 띠
    ball = None
    for d0 in np.arange(0.015, 0.09, 0.0025):
        s = [tk[f] for f, d, r in axis_f if d0 <= d < d0+0.0025]
        if len(s) >= 3 and np.median(s) >= 0.008: ball = d0; break
    z_cut = p[2] - ball*H
    # 팔 반폭: 깊이 0.25~1.25%H 의 최대 반경
    arm = max(r for f, d, r in axis_f if 0.0025 <= d < 0.0125)
    # 사슬 있는지: 공보다 아래, 반경>1.5%H 의 얇은 면 수
    cand_top = [f for f, d, r, _ in data if cent[f].z > z_cut + 0.0005*H and r < 0.03]
    # 사슬: 십자가 면에서 출발해 '얇은 면'만 따라 번지는 영역(원뿔 안, 공 아래 18%H까지). 돔 표면(두꺼움)에서 멈춤.
    info = {f: (d, r) for f, d, r, _ in data}
    top = set(cand_top); chain = set(); front = list(top); tcache = {}
    def ok(f):
        if f in top or f in chain or f not in info: return False
        d, r = info[f]
        if d > ball + 0.18 or r > 0.012 + 0.5 * d: return False
        if f not in tcache: tcache[f] = thick(f)
        return tcache[f] < 0.0045
    while front:
        f = front.pop()
        for e in f.edges:
            for g in e.link_faces:
                if ok(g): chain.add(g); front.append(g)
    has_chain = len([f for f in chain if info[f][0] > ball + 0.02]) > 20
    dele |= set(cand_top) | set(chain)
    rad = Vector((p[0]-cx, p[1]-cy, 0))
    fwd = rad.normalized() if rad.length > 0.05*H else Vector((0, -1, 0))
    tips.append({'tip': [float(x) for x in p], 'z_base': float(z_cut), 'height': float(p[2]-z_cut), 'arm_half': float(arm*H),
                 'forward': [fwd.x, fwd.y, 0.0]})
    log.append({'i': i, 'ball_depth_pctH': round(ball*100, 2), 'arm_half_pctH': round(arm*100, 2), 'top_faces': len(cand_top), 'chain_faces': len(chain), 'chains': has_chain})
nf = len(bm.faces)
bmesh.ops.delete(bm, geom=list(dele), context='FACES')
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
# 지우고 남은 사슬 부스러기(작은 섬) 제거
bm.verts.ensure_lookup_table(); bm.verts.index_update(); bm.faces.index_update(); bm.faces.ensure_lookup_table()
isl = islands(bm); small = [bm.faces[k] for c in isl[1:] if len(c) < 0.005*len(bm.faces) for k in c]
bmesh.ops.delete(bm, geom=small, context='FACES')
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
before = set(bm.faces); uv = bm.loops.layers.uv.active
bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=12)
new = [f for f in bm.faces if f not in before]
for f in new:
    for l in f.loops:
        oth = [x for x in l.vert.link_loops if x.face not in new]
        if oth and uv: l[uv].uv = oth[0][uv].uv
bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
res = {'faces_before': nf, 'deleted': len(dele), 'fragment_faces': len(small), 'holes_filled': len(new), 'faces_after': len(bm.faces), 'tips': log}
bm.to_mesh(o.data); bm.free(); o.data.update(); clear_custom_normals(o)
print('STRIPLOG ' + json.dumps(res))
json.dump(tips, open(tj, 'w'), indent=1)
export(o, out)
