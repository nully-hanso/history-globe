#!/usr/bin/env python3
"""인물 대표 사진·초상을 카드 images에 넣는다 (content/cards/people.json).

  python3 -I tools/people_images.py <원본 폴더> [<원본 폴더>...] [--apply]

원본 폴더: <id>.<확장자> 파일이 든 폴더(맥의 raw/people-photos/를 가져온 것). 기본은 점검만(--apply 없으면 파일을 쓰지 않는다).
목록: content/korea/people-images.json (소장처·출처·이용 조건·당대/후대).
하는 일
  1. 원본 → app/img/<id>/main.webp (긴 변 1400px 이하, EXIF 제거). 믿을 수 없는 파일이라 Pillow로 열어 확인한 뒤 새로 저장한다.
  2. 인물 카드 images 맨 앞에 이 이미지를 main으로 넣고, 기존 Flow 그림은 main을 내려 갤러리·색칠·스티커로 남긴다.
  3. 이용 조건이 계약 목록 밖이거나 원본이 없으면 건너뛰고 이유를 적는다. skip 인물(이완용)은 이미지를 비운다.
"""
import json
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cards_lib import CARDS, LICENSES, NO_ALTER_LICENSES, ROOT, load, save  # noqa

from PIL import Image  # noqa

Image.MAX_IMAGE_PIXELS = 120_000_000
LIST = os.path.join(ROOT, "content/korea/people-images.json")
PEOPLE = os.path.join(CARDS, "people.json")
STYLE = os.path.join(ROOT, "content/korea/people-style.json")
MAXSIDE = 1400
EXTS = (".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff", ".gif")


def find_raw(folders, pid):
    for folder in folders:
        for fn in sorted(os.listdir(folder)):
            base, ext = os.path.splitext(fn)
            if base == pid and ext.lower() in EXTS:
                return os.path.join(folder, fn)
    return None


def to_webp(src, dst, keep_alpha=False):
    with Image.open(src) as im:
        im.verify()
    with Image.open(src) as im:
        im.seek(0)
        if im.width * im.height > Image.MAX_IMAGE_PIXELS and im.format == "JPEG":
            # 아주 큰 JPEG(대동여지도 등)는 디코드 단계에서 1/8까지 줄여 연다(메모리 절약)
            im.draft("RGB", (max(1, im.width // 8), max(1, im.height // 8)))
        im = im.convert("RGBA" if im.mode in ("RGBA", "LA", "P") else "RGB")
        if im.mode == "RGBA" and not keep_alpha:
            bg = Image.new("RGB", im.size, (255, 255, 255))
            bg.paste(im, mask=im.getchannel("A"))
            im = bg
        w, h = im.size
        s = min(1.0, MAXSIDE / max(w, h))
        if s < 1:
            im = im.resize((round(w * s), round(h * s)), Image.LANCZOS)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        im.save(dst, "WEBP", quality=90 if keep_alpha else 85, method=6)
        return im.size


def credit_of(e):
    lic = e["license"]
    h = e.get("holder") or ""
    if lic.startswith("CC"):
        return (h + " · " if h and h != "미상" else "") + lic
    if h and h != "미상":
        return h + " 소장"
    return "위키미디어 커먼스"


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    apply_ = "--apply" in sys.argv
    if not args:
        print(__doc__)
        return 2
    folders = args
    entries = load(LIST)
    people = load(PEOPLE)
    by_id = {c["id"]: c for c in people}
    skip = {s["id"] for s in load(STYLE, []) if s.get("skip")}
    done, skipped = [], []
    for e in entries:
        pid = e["id"]
        c = by_id.get(pid)
        if c is None:
            skipped.append((pid, "카드 없음"))
            continue
        if e["license"] not in LICENSES:
            skipped.append((pid, "이용 조건 '%s'가 목록 밖(확인 필요)" % e["license"]))
            continue
        gallery = e.get("main") is False  # 갤러리에만 더하는 항목(대표는 그대로)
        stem = e.get("file") or "main"
        raw = find_raw(folders, pid + ("__" + stem if gallery and e.get("file") else ""))
        if not raw:
            skipped.append((pid, "원본 없음"))
            continue
        src = "app/img/%s/%s.webp" % (pid, stem)
        try:
            size = to_webp(raw, os.path.join(ROOT, src), e["license"] in NO_ALTER_LICENSES) if apply_ else None
        except Exception as ex:  # 깨진 파일
            skipped.append((pid, "열 수 없음: %s" % ex))
            continue
        no_alter = e["license"] in NO_ALTER_LICENSES
        img = {"src": src, "main": not gallery, "kind": e["kind"], "made": e["made"], "after": e["after"],
               "caption": e.get("caption") or c["name_ko"], "holder": e.get("holder"), "source": e["source"], "license": e["license"],
               "credit": e.get("credit") or credit_of(e), "face": None, "use": e.get("use") or ["gallery"]}
        if no_alter:
            img["no_alter"] = True
        old = [i for i in (c.get("images") or []) if i.get("src") != src]
        if gallery:
            c["images"] = old + [img]
            done.append((pid, size))
            continue
        for i in old:
            i["main"] = False
            if "gallery" not in (i.get("use") or []):
                i["use"] = ["gallery"] + list(i.get("use") or [])
        c["images"] = [img] + old
        done.append((pid, size))
    for pid in skip:
        if by_id.get(pid) and by_id[pid].get("images"):
            by_id[pid]["images"] = []
            done.append((pid, "이미지 비움(그리지 않기로 한 인물)"))
    if apply_:
        save(PEOPLE, people)
    print("%s: 넣음 %d, 건너뜀 %d" % ("적용" if apply_ else "점검", len(done), len(skipped)))
    for pid, why in skipped:
        print("  건너뜀", pid, "—", why)
    return 0


if __name__ == "__main__":
    sys.exit(main())
