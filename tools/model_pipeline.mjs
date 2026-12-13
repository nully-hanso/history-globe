#!/usr/bin/env node
// 3D 모형 한 줄 공정: 어디서 받은 모형이든 앱의 '집 규칙'(HOUSE)에 맞춰 GLB로 만든다.
//   node tools/model_pipeline.mjs check app/models/*.glb          # 지금 모형이 규칙에 맞는지 보고만
//   node tools/model_pipeline.mjs make 원본.glb|.gltf|.obj app/models/이름.glb [--tris 12000] [--tex 1024]
//                                     [--zup] [--turn 90] [--no-grade] [--no-normal]
//
// 왜: 출처마다 크기·방향·면 수·재질·색감이 달라 같은 화면에 두면 어색하다(2026-12-13 한소쌤 요청).
// 크기·바닥·가운데·조명은 화면(app/model3d.js)이 모든 모형에 똑같이 맞추고, 여기서는 파일 쪽을 맞춘다:
//   1) 방향: 위가 +Y(glTF 규칙). OBJ·스캔이 Z가 위면 --zup, 정면을 돌리려면 --turn 각도
//   2) 면 수: 기존 4개(3천~1만7천 삼각형)에 맞춰 기본 12,000개 안쪽(meshoptimizer 줄이기)
//   3) 텍스처: 색·요철(normal) 1장씩, 1024px JPEG. 금속·거칠기·발광·AO 맵은 뺀다(화면은 모두 무광 돌처럼 그린다)
//   4) 색감: 색 텍스처의 평균 밝기·채도를 기존 4개 평균(HOUSE.grade)으로 끌어당긴다(한 번에 ±40%까지)
//   5) 용량: 2MB를 넘으면 실패로 알린다
// 다운로드 파일은 믿을 수 없는 자료이므로 이 스크립트는 읽기만 하고 실행하지 않는다.

import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, join, flatten, getBounds } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

// 기존 4개(첨성대·다보탑·노트르담·성 바실리)를 재서 정한 기준. 바꾸면 content/review/model-decisions.md에도 적는다.
export const HOUSE = {
  maxBytes: 2 * 1024 * 1024,
  tris: 12000,          // 기본 목표(기존: 3,000 / 6,000 / 16,690 / 6,400)
  maxTris: 20000,       // 이보다 많으면 check가 '많음'
  tex: 1024,            // 만들 때 기본(기존 3개 1024)
  maxTex: 2048,         // check 한도(성 바실리 2048: 탑이 많아 예외로 둠)
  jpegQuality: 85,
  // 보이는 색 평균(0~1). 2026-12-13 check로 기존 4개를 잰 평균(0.465, 0.242)
  grade: { lum: 0.47, sat: 0.24 },
  gradeLimit: 0.4,      // 한 번에 고치는 폭(±40%)
};

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

async function readAny(file) {
  await MeshoptDecoder.ready;
  io.registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const ext = path.extname(file).toLowerCase();
  if (ext === '.obj') {
    const { default: obj2gltf } = await import('obj2gltf');
    const glb = await obj2gltf(file, { binary: true, secure: true });
    return io.readBinary(new Uint8Array(glb));
  }
  if (ext === '.glb' || ext === '.gltf') return io.read(file);
  throw new Error(`${ext} 파일은 못 읽어요. FBX 등은 Blender에서 GLB로 내보낸 뒤 넣어 주세요.`);
}

function countTris(doc) {
  let n = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const p of mesh.listPrimitives()) {
      const idx = p.getIndices();
      const pos = p.getAttribute('POSITION');
      const count = idx ? idx.getCount() : pos ? pos.getCount() : 0;
      if (p.getMode() === 4) n += count / 3;
    }
  }
  return Math.round(n);
}

/** 텍스처의 평균 색(빈 배경으로 보이는 아주 어두운 칸은 뺀다) → [r,g,b] 0~1 */
async function meanRGB(buf) {
  const { data, info } = await sharp(Buffer.from(buf)).resize(256, 256, { fit: 'fill' }).removeAlpha().raw()
    .toBuffer({ resolveWithObject: true });
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    const R = data[i] / 255, G = data[i + 1] / 255, B = data[i + 2] / 255;
    if (Math.max(R, G, B) < 0.03) continue; // 굽고 남은 빈 칸
    r += R; g += G; b += B; n++;
  }
  return n ? [r / n, g / n, b / n] : [1, 1, 1];
}

const lumOf = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const satOf = (c) => { const mx = Math.max(...c), mn = Math.min(...c); return mx > 0 ? (mx - mn) / mx : 0; };

/** 모형 전체의 '보이는 색' 평균: 재질마다 (텍스처 평균 × baseColorFactor)를 삼각형 수로 가중 */
async function colorStats(doc) {
  const cache = new Map();
  let L = 0, S = 0, W = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const p of mesh.listPrimitives()) {
      const m = p.getMaterial();
      if (!m) continue;
      const idx = p.getIndices();
      const w = (idx ? idx.getCount() : p.getAttribute('POSITION').getCount()) / 3;
      let c = [1, 1, 1];
      const t = m.getBaseColorTexture();
      if (t) { if (!cache.has(t)) cache.set(t, await meanRGB(t.getImage())); c = cache.get(t); }
      const f = m.getBaseColorFactor();
      c = [c[0] * f[0], c[1] * f[1], c[2] * f[2]];
      L += lumOf(c) * w; S += satOf(c) * w; W += w;
    }
  }
  return W ? { lum: L / W, sat: S / W } : null;
}

function colorTextures(doc) {
  const set = new Set();
  for (const m of doc.getRoot().listMaterials()) if (m.getBaseColorTexture()) set.add(m.getBaseColorTexture());
  return [...set];
}

async function report(file, doc) {
  const bytes = fs.statSync(file).size;
  const tris = countTris(doc);
  const tex = doc.getRoot().listTextures().map((t) => {
    const size = t.getSize() || [0, 0];
    return `${t.getMimeType().replace('image/', '')} ${size[0]}`;
  });
  const exts = doc.getRoot().listExtensionsUsed().map((e) => e.extensionName);
  const avg = await colorStats(doc);
  const notes = [];
  if (bytes > HOUSE.maxBytes) notes.push('용량 초과');
  if (tris > HOUSE.maxTris) notes.push('면 많음');
  if (tex.some((t) => Number(t.split(' ')[1]) > HOUSE.maxTex)) notes.push(`텍스처 ${HOUSE.maxTex}px 초과`);
  if (exts.length) notes.push(`확장 ${exts.join(',')}`);
  return { file: path.basename(file), mb: (bytes / 1048576).toFixed(2), tris, tex: tex.join(' / '),
    lum: avg ? avg.lum.toFixed(2) : '-', sat: avg ? avg.sat.toFixed(2) : '-', notes: notes.join(', ') || '맞음', avg };
}

async function check(files) {
  const rows = [];
  for (const f of files) rows.push(await report(f, await readAny(f)));
  console.log('| 파일 | MB | 삼각형 | 텍스처 | 밝기 | 채도 | 규칙 |');
  console.log('|---|---|---|---|---|---|---|');
  for (const r of rows) console.log(`| ${r.file} | ${r.mb} | ${r.tris.toLocaleString()} | ${r.tex} | ${r.lum} | ${r.sat} | ${r.notes} |`);
  const st = rows.map((r) => r.avg).filter(Boolean);
  if (st.length) {
    const lum = st.reduce((a, s) => a + s.lum, 0) / st.length, sat = st.reduce((a, s) => a + s.sat, 0) / st.length;
    console.log(`\n평균 밝기 ${lum.toFixed(3)}, 평균 채도 ${sat.toFixed(3)} (HOUSE.grade = ${HOUSE.grade.lum}, ${HOUSE.grade.sat})`);
  }
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

async function make(src, out, opt) {
  const doc = await readAny(src);
  const root = doc.getRoot();
  const before = await report(src, doc);

  // 방향: 장면의 맨 위 노드들을 한 노드로 감싸 돌린다(화면이 상자 크기로 다시 세우므로 위치는 상관없음)
  const rot = [];
  if (opt.zup) rot.push([-Math.SQRT1_2, 0, 0, Math.SQRT1_2]);
  if (opt.turn) { const a = (opt.turn * Math.PI) / 360; rot.push([0, Math.sin(a), 0, Math.cos(a)]); }
  if (rot.length) {
    const q = rot.reduce((a, b) => [ // a 다음 b (b*a)
      b[3] * a[0] + b[0] * a[3] + b[1] * a[2] - b[2] * a[1],
      b[3] * a[1] - b[0] * a[2] + b[1] * a[3] + b[2] * a[0],
      b[3] * a[2] + b[0] * a[1] - b[1] * a[0] + b[2] * a[3],
      b[3] * a[3] - b[0] * a[0] - b[1] * a[1] - b[2] * a[2]]);
    for (const scene of root.listScenes()) {
      const wrap = doc.createNode('turn').setRotation(q);
      for (const child of scene.listChildren()) { scene.removeChild(child); wrap.addChild(child); }
      scene.addChild(wrap);
    }
  }

  // 재질: 모두 무광(금속 0, 거칠기 1), 발광·금속거칠기·AO 맵 빼기, 불투명(잎처럼 구멍 난 것만 MASK 유지)
  for (const m of root.listMaterials()) {
    m.setMetallicFactor(0).setRoughnessFactor(1).setMetallicRoughnessTexture(null)
      .setEmissiveFactor([0, 0, 0]).setEmissiveTexture(null).setOcclusionTexture(null).setDoubleSided(true);
    if (opt.noNormal) m.setNormalTexture(null);
    if (m.getAlphaMode() === 'BLEND') m.setAlphaMode('OPAQUE');
    for (const ext of m.listExtensions()) m.setExtension(ext.extensionName, null); // unlit·clearcoat 등
  }
  for (const ext of root.listExtensionsUsed()) {
    if (!['KHR_mesh_quantization', 'KHR_texture_transform'].includes(ext.extensionName)) ext.dispose();
  }

  // 면 줄이기
  await doc.transform(dedup(), flatten(), join(), weld());
  const tris0 = countTris(doc);
  const target = opt.tris || HOUSE.tris;
  if (tris0 > target) {
    await MeshoptSimplifier.ready;
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: target / tris0, error: 0.01, lockBorder: false }));
  }

  // 색감: 모형 전체의 보이는 색 평균을 HOUSE.grade 쪽으로 끌어당길 배율(한 번에 ±40%까지)
  let gain = null;
  if (!opt.noGrade) {
    const s = await colorStats(doc);
    if (s) {
      const k = HOUSE.gradeLimit;
      gain = { brightness: clamp(HOUSE.grade.lum / Math.max(s.lum, 1e-3), 1 - k, 1 + k),
        saturation: clamp(HOUSE.grade.sat / Math.max(s.sat, 1e-3), 1 - k, 1 + k) };
    }
  }
  // 텍스처가 없는 재질은 색(baseColorFactor)으로, 회색 텍스처(AO를 구운 것 등)에 색을 입힌 재질은 색의 채도만
  for (const m of root.listMaterials()) {
    if (!gain) break;
    const f = m.getBaseColorFactor();
    const c = [f[0], f[1], f[2]];
    const mx = Math.max(...c), mean = (c[0] + c[1] + c[2]) / 3;
    const sat = (v) => mean + (v - mean) * gain.saturation;
    const t = m.getBaseColorTexture();
    let n = mx - Math.min(...c) > 0.02 ? c.map(sat) : c;
    if (!t) n = n.map((v) => v * gain.brightness);
    m.setBaseColorFactor([...n.map((v) => clamp(v, 0, 1)), f[3]]);
  }
  // 텍스처: 크기 맞추고(색 텍스처는 색감도), JPEG로(투명 쓰는 MASK 재질의 색 텍스처만 PNG)
  const maskTex = new Set(root.listMaterials().filter((m) => m.getAlphaMode() === 'MASK').map((m) => m.getBaseColorTexture()));
  const colorSet = new Set(colorTextures(doc));
  const size = opt.tex || HOUSE.tex;
  for (const t of root.listTextures()) {
    let img = sharp(Buffer.from(t.getImage())).resize(size, size, { fit: 'inside', withoutEnlargement: true });
    if (colorSet.has(t) && gain) img = img.modulate(gain);
    if (maskTex.has(t)) { t.setImage(new Uint8Array(await img.png().toBuffer())).setMimeType('image/png'); }
    else { t.setImage(new Uint8Array(await img.jpeg({ quality: HOUSE.jpegQuality, mozjpeg: true }).toBuffer())).setMimeType('image/jpeg'); }
  }
  await doc.transform(prune(), dedup());

  const box = getBounds(root.listScenes()[0]);
  await io.write(out, doc);
  const after = await report(out, await io.read(out));
  console.log('| | MB | 삼각형 | 텍스처 | 밝기 | 채도 | 규칙 |\n|---|---|---|---|---|---|---|');
  for (const [k, r] of [['원본', before], ['결과', after]]) console.log(`| ${k} | ${r.mb} | ${r.tris.toLocaleString()} | ${r.tex} | ${r.lum} | ${r.sat} | ${r.notes} |`);
  const h = box.max[1] - box.min[1], w = Math.max(box.max[0] - box.min[0], box.max[2] - box.min[2]);
  console.log(`높이:폭 = ${(h / Math.max(w, 1e-6)).toFixed(2)} (1보다 아주 작으면 눕혀졌을 수 있어요: --zup 확인)`);
  if (after.notes !== '맞음') { console.error(`규칙에 안 맞아요: ${after.notes}`); process.exitCode = 1; }
}

function parse(argv) {
  const o = { files: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--tris') o.tris = Number(argv[++i]);
    else if (a === '--tex') o.tex = Number(argv[++i]);
    else if (a === '--turn') o.turn = Number(argv[++i]);
    else if (a === '--zup') o.zup = true;
    else if (a === '--no-grade') o.noGrade = true;
    else if (a === '--no-normal') o.noNormal = true;
    else o.files.push(a);
  }
  return o;
}

const [cmd, ...rest] = process.argv.slice(2);
const opt = parse(rest);
if (cmd === 'check' && opt.files.length) await check(opt.files);
else if (cmd === 'make' && opt.files.length === 2) await make(opt.files[0], opt.files[1], opt);
else {
  console.error('쓰는 법: node tools/model_pipeline.mjs check 파일.glb … | make 원본 결과.glb [--tris N] [--tex N] [--zup] [--turn 도] [--no-grade] [--no-normal]');
  process.exitCode = 2;
}
