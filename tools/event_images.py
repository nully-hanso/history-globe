#!/usr/bin/env python3
"""사건 카드에 당대 기록·유물 그림을 넣는다 (content/cards/events.json).

  python3 -I tools/event_images.py <원본 폴더> [--apply]

원본 폴더: 맥의 raw/event-images/를 가져온 것. 안에 manifest.json(파일마다 이용 조건·출처)과
<사건 id>.<확장자>, 보조는 <사건 id>__2.<확장자>.
빌리기: content/cards/event-image-borrow.json — 다른 카드(인물·장소)의 이미지를 같은 파일 그대로 가리킨다.
기본은 점검만(--apply 없으면 파일을 쓰지 않는다).

하는 일
  1. 원본 → app/img/<사건 id>/main.webp(보조는 2.webp). 긴 변 1400px 이하, EXIF 제거.
  2. 사건 카드 images를 이 목록으로 바꾼다(첫 장이 main). 손으로 넣은 생성 그림(kind illustration)은 남긴다.
  3. 이용 조건이 계약 목록 밖이거나 원본이 없으면 건너뛰고 이유를 적는다.
"""
import json
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cards_lib import CARDS, LICENSES, NO_ALTER_LICENSES, ROOT, load, save  # noqa
from people_images import to_webp, credit_of  # noqa

EVENTS = os.path.join(CARDS, "events.json")
BORROW = os.path.join(CARDS, "event-image-borrow.json")
KINDS = {"photo", "portrait", "artwork", "relic", "map"}


def commons_title(t):
    return t if t.startswith("File:") else "File:" + t


def from_manifest(folder, m, apply_):
    """manifest 항목 하나 → (이미지 dict, 오류)"""
    if m.get("license") not in LICENSES:
        return None, "이용 조건 '%s'가 목록 밖" % m.get("license")
    if m.get("kind") not in KINDS:
        return None, "kind '%s'가 목록 밖" % m.get("kind")
    raw = os.path.join(folder, os.path.basename(m["file"]))
    if not os.path.isfile(raw):
        return None, "원본 없음 %s" % m["file"]
    stem = "2" if "__2" in os.path.basename(m["file"]) else "main"
    src = "app/img/%s/%s.webp" % (m["id"], stem)
    no_alter = m["license"] in NO_ALTER_LICENSES
    if apply_:
        try:
            to_webp(raw, os.path.join(ROOT, src), no_alter)
        except Exception as ex:  # 깨진 파일
            return None, "열 수 없음: %s" % ex
    title = commons_title(m["commons_title"]) if m.get("commons_title") else None
    img = {"src": src, "main": stem == "main", "kind": m["kind"],
           "made": {"year": m.get("made_year"), "text": m.get("made_text")},
           "after": m.get("after"), "caption": m.get("caption"), "holder": m.get("holder"),
           "source": {"title": "위키미디어 커먼스 " + title if title else m.get("source_title"), "url": m["url"]},
           "license": m["license"], "credit": m.get("credit") or credit_of(m), "face": None, "use": ["gallery"]}
    if m.get("artist") and m["license"].startswith("CC"):
        img["credit"] = "%s · %s" % (m["artist"], m["license"])
    if no_alter:
        img["no_alter"] = True
    return img, None


def borrowed(b, cards):
    """다른 카드 이미지를 같은 파일로 가리킨다."""
    c = cards.get(b["from"])
    if not c:
        return None, "빌릴 카드 %s 없음" % b["from"]
    pick = [i for i in c.get("images") or [] if i["src"] == b["src"]]
    if not pick:
        return None, "%s에 %s 없음" % (b["from"], b["src"])
    img = json.loads(json.dumps(pick[0]))
    img["main"] = False
    img["use"] = ["gallery"]
    if b.get("caption"):
        img["caption"] = b["caption"]
    if b.get("after") is not None:
        img["after"] = b["after"]
    img["borrowed_from"] = b["from"]
    return img, None


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    apply_ = "--apply" in sys.argv
    if not args:
        print(__doc__)
        return 2
    folder = args[0]
    manifest = load(os.path.join(folder, "manifest.json"), [])
    borrow = load(BORROW, [])
    events = load(EVENTS)
    by_id = {c["id"]: c for c in events}
    cards = {}
    for name in ("people.json", "places.json", "nations.json"):
        for c in load(os.path.join(CARDS, name), []):
            cards[c["id"]] = c
    new, skipped = {}, []
    for m in sorted(manifest, key=lambda m: ("__2" in m["file"], m["id"])):
        if m["id"] not in by_id:
            skipped.append((m["id"], "사건 카드 없음"))
            continue
        img, err = from_manifest(folder, m, apply_)
        if err:
            skipped.append((m["id"], err))
            continue
        new.setdefault(m["id"], []).append(img)
    for b in borrow:
        img, err = borrowed(b, cards)
        if err:
            skipped.append((b["event"], err))
            continue
        new.setdefault(b["event"], []).append(img)
    for eid, imgs in new.items():
        keep = [i for i in by_id[eid].get("images") or [] if i.get("kind") == "illustration" and not i.get("borrowed_from")]
        imgs = imgs + keep
        for i in imgs:
            i["main"] = False
        imgs[0]["main"] = True
        by_id[eid]["images"] = imgs
    if apply_:
        save(EVENTS, events)
    print("%s: 사건 %d장에 넣음, 건너뜀 %d" % ("적용" if apply_ else "점검", len(new), len(skipped)))
    for eid, why in skipped:
        print("  건너뜀", eid, "—", why)
    empty = [c["id"] for c in events if c["id"] not in new and not c.get("images")]
    print("그림 없는 사건 %d: %s" % (len(empty), " ".join(empty)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
