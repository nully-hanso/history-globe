"""세계 명소 지구본 스티커용 작은 그림 만들기(56px 칸, 화면 2배 → 긴 쪽 128px).

app/landmarks/cand/*.webp → app/landmarks/sticker-128/*.webp
작은 그림이 없으면 화면은 원본(480px)으로 대신 쓴다(globe.js). 새 스티커를 넣은 뒤 한 번 돌리면 된다.
  python3 -I tools/sticker_thumbs.py          만들기(이미 있으면 건너뜀)
  python3 -I tools/sticker_thumbs.py --check  빠진 작은 그림이 있으면 실패
"""
import pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / 'app/landmarks/cand'
OUT = ROOT / 'app/landmarks/sticker-128'
MAX = 128

def main():
    check = '--check' in sys.argv
    OUT.mkdir(exist_ok=True)
    missing = []
    for f in sorted(SRC.glob('*.webp')):
        t = OUT / f.name
        # --check는 있기만 보면 된다(git이 받은 파일의 수정 시각은 믿을 수 없어서)
        if t.exists() and (check or t.stat().st_mtime >= f.stat().st_mtime):
            continue
        if check:
            missing.append(f.name); continue
        from PIL import Image  # --check에는 필요 없다(CI)
        im = Image.open(f).convert('RGBA')
        im.thumbnail((MAX, MAX), Image.LANCZOS)
        im.save(t, 'WEBP', quality=88, method=6)
    if check and missing:
        print('작은 스티커 그림이 없어요:', ', '.join(missing)); sys.exit(1)
    print('스티커 작은 그림:', len(list(OUT.glob('*.webp'))), '장')

main()
