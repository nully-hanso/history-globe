"""카드 모음집에서 작게 보이는 카드(첫 화면 부채, 계보·사람·같은 때·많은 장 테마)용 작은 그림(폭 300px).

app/bundledata.js에 적힌 카드 id의 대표 그림 → app/thumbs/<id>.webp
어느 그림으로 만들었는지는 app/thumbs/sources.json에 적어 두고, 대표 그림이 바뀌면 --check가 실패한다.
  python3 -I tools/bundle_thumbs.py          만들기(바뀐 것만)
  python3 -I tools/bundle_thumbs.py --check  빠지거나 낡은 작은 그림이 있으면 실패
"""
import hashlib, json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'app/thumbs'
WIDTH = 300

def main_image(card):  # app/card.js mainImage()와 같게
    ims = [im for im in card.get('images') or [] if isinstance(im, dict) and isinstance(im.get('src'), str) and im['src']]
    return next((im for im in ims if im.get('main')), None) or next((im for im in ims if 'gallery' in (im.get('use') or [])), None)

def main():
    check = '--check' in sys.argv
    cards = {c['id']: c for c in json.loads((ROOT / 'data/cards.json').read_text())['cards']}
    ids = sorted(set(re.findall(r"'([a-z]-[a-z0-9-]+)'", (ROOT / 'app/bundledata.js').read_text())) & cards.keys())
    want = {}
    for i in ids:
        im = main_image(cards[i])
        if im:
            src = ROOT / im['src']
            want[i] = im['src'] + ' ' + hashlib.sha1(src.read_bytes()).hexdigest()[:12]
    man_path = OUT / 'sources.json'
    have = json.loads(man_path.read_text()) if man_path.exists() else {}
    stale = [i for i, v in want.items() if have.get(i) != v or not (OUT / f'{i}.webp').exists()]
    if check:
        if stale:
            print('모음집 작은 그림이 없거나 대표 그림과 달라요(python3 -I tools/bundle_thumbs.py):', ', '.join(stale)); sys.exit(1)
        print('모음집 작은 그림:', len(want), '장'); return
    from PIL import Image  # --check에는 필요 없다(CI)
    OUT.mkdir(exist_ok=True)
    for i in stale:
        im = Image.open(ROOT / want[i].rsplit(' ', 1)[0]).convert('RGB')
        if im.width > WIDTH:
            im = im.resize((WIDTH, round(im.height * WIDTH / im.width)), Image.LANCZOS)
        im.save(OUT / f'{i}.webp', 'WEBP', quality=80, method=6)
    for f in OUT.glob('*.webp'):  # 모음집에서 빠진 카드의 작은 그림은 지운다
        if f.stem not in want: f.unlink()
    man_path.write_text(json.dumps(want, ensure_ascii=False, indent=1, sort_keys=True) + '\n')
    print('모음집 작은 그림:', len(want), '장, 새로 만든 것', len(stale))

main()
