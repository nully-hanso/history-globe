import sys, numpy as np
from PIL import Image, ImageFilter
src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGB')
a = np.asarray(im).astype(np.float32)
r, g, b = a[..., 0], a[..., 1], a[..., 2]
lum = (0.299 * r + 0.587 * g + 0.114 * b)
# 바다 판정(부드러운 가장자리): 파랑이 빨강보다 훨씬 큰 곳
sea = np.clip((b - r - 28) / 30.0, 0, 1)
# 깊이: 원본 바다 밝기(밝을수록 얕다)
d = np.clip((lum - 152) / (178 - 152), 0, 1) ** 1.5
shallow = np.array([0x45, 0xA3, 0xE5], np.float32)
deep = np.array([0x2A, 0x84, 0xD0], np.float32)
ocean = deep + (shallow - deep) * d[..., None]
# 육지 지형 음영: 밝기 / 흐린 밝기 (고주파만) → 최대 15% 곱하기
L = Image.fromarray(np.clip(lum, 0, 255).astype(np.uint8))
blur = np.asarray(L.filter(ImageFilter.GaussianBlur(10))).astype(np.float32)
ratio = lum / np.maximum(blur, 1)
shade = np.clip((ratio - 1.0) * 1.6, -1, 0.4)  # 어두운 사면만 주로
mult = 1 + 0.15 * shade                           # 0.85..1.06
cream = np.array([0xF3, 0xE9, 0xD2], np.float32)
land = cream[None, None, :] * mult[..., None]
# 얼음·눈: 채도 낮고 밝고 푸른 기
mx = a.max(axis=2); mn = a.min(axis=2)
ice = np.clip((lum - 195) / 20, 0, 1) * np.clip((b - r + 4) / 8, 0, 1) * np.clip((30 - (mx - mn)) / 10, 0, 1)
H, W = lum.shape
lat = 90 - (np.arange(H, dtype=np.float32) + 0.5) * 180 / H
polar = np.clip((np.abs(lat) - 56) / 6, 0, 1)[:, None]
ice = ice * polar
icec = np.array([0xF7, 0xFB, 0xFF], np.float32)
land = land + (icec * np.clip(0.97 + 0.15 * shade, 0.88, 1.0)[..., None] - land) * ice[..., None]
out = land + (ocean - land) * sea[..., None]
o = Image.fromarray(np.clip(out + 0.5, 0, 255).astype(np.uint8))
o.save(dst, 'WEBP', quality=int(sys.argv[3]) if len(sys.argv) > 3 else 80, method=6)
o.resize((1024, 512), Image.LANCZOS).save(dst + '.preview.png')
