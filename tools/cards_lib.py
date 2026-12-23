"""카드 도구 공용 함수 (migrate_cards / build_cards / validate_cards).

CONTRACT.md '카드' 절이 형식의 기준이다.
"""
import json
import os
import re

TOOLS = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(TOOLS)
CARDS = os.path.join(ROOT, "content", "cards")
LEGACY = os.path.join(CARDS, "_legacy")
KINDS = {"event": "events", "person": "people", "nation": "nations", "place": "places", "relic": "relics"}
# 한 종류를 여러 파일로 나눠 둘 때 덧붙는 파일(2026-12-12: 유네스코 세계유산으로 새로 넣은 장소)
EXTRA_FILES = {"place": ["places-heritage"]}
# 세계유산 표시(카드 id → 등재 사실). CONTRACT.md '세계유산' 절
HERITAGE = os.path.join(CARDS, "heritage.json")
WHC_CRITERIA = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"]
WHC_CATEGORIES = {"cultural", "natural", "mixed"}
PREFIX = {"event": "e-", "person": "p-", "nation": "n-", "place": "l-",
          "relic": "l-relic-"}  # 확인 표(Supabase)의 id 규칙이 e·l·n·p만 받아서 l- 아래에 둔다
REGIONS = ["korea", "east-asia", "south-asia", "middle-east", "europe", "africa", "americas", "oceania"]

# rel: (적는 쪽 종류들, 가리키는 쪽 종류들, 화면 말, 반대쪽 화면 말)
RELS = {
    "founded": ({"person"}, {"nation"}, "세웠어요", "세운 사람"),
    "ruled": ({"person"}, {"nation"}, "다스렸어요", "다스린 사람"),
    "led": ({"person"}, {"event"}, "이끌었어요", "이끈 사람"),
    "took_part": ({"person"}, {"event"}, "함께했어요", "함께한 사람"),
    "made": ({"person"}, {"event"}, "만들었어요", "만든 사람"),
    "built": ({"person", "nation"}, {"place"}, "지었어요", "지은 사람·나라"),
    "happened_at": ({"event"}, {"place"}, "여기서 일어났어요", "여기서 일어난 일"),
    "met": ({"person"}, {"person"}, "만났어요·겨뤘어요", "만났어요·겨뤘어요"),
    # 2026-12-08 추가: 정보를 빼지 않고 사실에 맞는 관계로 잇기 (사용자 결정)
    "opposed": ({"person"}, {"event"}, "맞섰어요", "맞선 사람"),
    "lived_through": ({"person"}, {"event"}, "겪었어요", "겪은 사람"),
    "in_reign": ({"person"}, {"event"}, "이 임금 때 일어났어요", "그때 임금"),
    "served": ({"person"}, {"event", "place", "nation"}, "힘을 보탰어요", "힘을 보탠 사람"),
    "kept": ({"person"}, {"event", "place"}, "지켰어요", "지킨 사람"),
    "honored_in": ({"person"}, {"event", "place"}, "기려졌어요", "기린 사람"),
    "from": ({"person"}, {"nation"}, "이 나라 사람이에요", "이 나라 사람"),
    "relic_of": ({"relic"}, {"nation"}, "이 나라 유물이에요", "이 나라 유물"),
    # 2026-12-09 추가: 사건이 끝나기 전에 세상을 떠난 인물을 빼지 않고 잇기
    "paved": ({"person"}, {"event"}, "바탕을 놓았어요", "바탕을 놓은 사람"),
    "began": ({"person"}, {"event"}, "처음에 이끌었어요", "처음에 이끈 사람"),
    "related": ({"person", "event", "place", "nation", "relic"}, {"person", "event", "place", "nation", "relic"},
                "이어져 있어요", "이어져 있어요"),
}
# 인물이 살아 있을 때 일어난 일이어야 하는 관계
ALIVE_RELS = {"led", "took_part", "made", "opposed", "lived_through", "in_reign"}
# 사건(카드의 해)보다 먼저 세상을 떠난 인물만 쓰는 관계. 살아 있었으면 led·took_part를 쓴다
BEFORE_DEATH_RELS = {"paved", "began"}
LICENSES = {"public-domain", "CC0", "CC BY 4.0", "CC BY-SA 4.0", "CC BY 3.0", "CC BY-SA 3.0", "CC BY 2.0",
            "CC BY-SA 2.0", "CC BY-ND 4.0", "CC BY-NC-ND 4.0", "공공누리 제1유형", "공공누리 제2유형",
            "공공누리 제3유형", "공공누리 제4유형", "Attribution only", "own"}
# 고치지 말고 그대로 써야 하는 이용 조건(변경 금지): 이미지에 no_alter: true가 있어야 쓸 수 있다
NO_ALTER_LICENSES = {"공공누리 제3유형", "공공누리 제4유형", "CC BY-ND 4.0", "CC BY-NC-ND 4.0"}
IMAGE_KINDS = {"photo", "portrait", "artwork", "relic", "map", "illustration"}
IMAGE_USES = {"gallery", "coloring", "sticker"}
MORE_KINDS = {"encyclopedia", "museum", "heritage", "official", "video", "view", "map", "paper", "wiki"}


def load(path, default=None):
    if not os.path.exists(path):
        return default
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def save(path, data, indent=2):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=indent)
        f.write("\n")


REVIEW_STATE = os.path.join(CARDS, "review-state.json")
REVIEW_ID_RE = re.compile(r"^[elnp]-[a-z0-9-]+$")


def load_review_state():
    """content/cards/review-state.json → {"checked": {id: {...}}, "hide": {id: 까닭}}. 없으면 빈 표.

    2026-12-12 한소쌤: 모든 카드를 '미확인'으로 보이게 하고, 관리자 화면에서 하나씩 확인한다.
    카드 글 파일의 reviewed 칸은 화면에 쓰지 않는다(숨김은 hide, 확인은 checked)."""
    st = load(REVIEW_STATE, {}) or {}
    return {"checked": st.get("checked") or {}, "hide": st.get("hide") or {}}


def validate_review_state(cards):
    """확인 상태 파일 검사 → (오류, 경고)."""
    E, W = [], []
    raw = load(REVIEW_STATE, None)
    if raw is None:
        return E, W
    ids = {c.get("id") for c in cards}
    for key in ("checked", "hide"):
        v = raw.get(key, {})
        if not isinstance(v, dict):
            E.append(f"review-state.json: {key}는 {{카드 id: …}} 모양이어야 해요")
            continue
        for cid, val in v.items():
            if not REVIEW_ID_RE.match(cid):
                E.append(f"review-state.json {key}: 카드 id 모양이 아니에요: {cid}")
            elif cid not in ids:
                W.append(f"review-state.json {key}: 없는 카드예요: {cid}")
            if key == "hide" and not (isinstance(val, str) and val.strip()):
                E.append(f"review-state.json hide {cid}: 뺀 까닭을 글로 적어 주세요")
            if key == "checked" and not isinstance(val, dict):
                E.append(f"review-state.json checked {cid}: {{\"at\": 시각}} 모양이어야 해요")
    return E, W


def hide_reason(card, hide=None):
    """숨길 카드면 까닭 글, 아니면 None.
    숨김 = review-state.json hide에 있거나, 'hide:'로 시작하는 꼬리표가 있음(예: hide:priority, 카드 개선 6단계에서 뺀 인물)."""
    hide = load_review_state()["hide"] if hide is None else hide
    if card.get("id") in hide:
        return hide[card["id"]]
    tag = next((t for t in card.get("tags") or [] if isinstance(t, str) and t.startswith("hide:")), None)
    return f"꼬리표 {tag}" if tag else None


def apply_review_state(cards):
    """화면용 사본: reviewed = 숨김이 아님(보여도 됨). 원본 카드는 건드리지 않는다."""
    hide = load_review_state()["hide"]
    return [dict(c, reviewed=hide_reason(c, hide) is None) for c in cards]


def load_cards():
    """content/cards/*.json → 카드 목록(파일 순서)."""
    out = []
    for kind, name in KINDS.items():
        for n in [name] + EXTRA_FILES.get(kind, []):
            for c in load(os.path.join(CARDS, n + ".json"), []) or []:
                out.append(c)
    return out


def load_heritage():
    """content/cards/heritage.json → {criteria: {i: 이름표}, sites: [...]}. 없으면 빈 것."""
    return load(HERITAGE, None) or {"criteria": {}, "sites": []}


def region_of(lat, lng):
    """좌표 → 지역 id. 손으로 고친 값이 있으면 그것을 쓴다(이 함수는 처음 채울 때만)."""
    if lat is None or lng is None:
        return None
    if 33 <= lat <= 43.5 and 124 <= lng <= 131.5:
        return "korea"
    if lng < -30:
        return "americas"
    if (lat < -10 and lng >= 110) or lng >= 165 or lng <= -150:
        return "oceania"
    if 26 <= lng <= 66 and 12 <= lat <= 44 and not ((lng < 34.25 or (lng < 34.9 and lat < 29.6)) and lat < 31.6) and not (lng < 38.6 and lat < 22.5) and not (lng < 43.3 and lat < 15.5) and not (lat > 41.2 and lng < 41):
        return "middle-east"
    # 지중해 북쪽 기슭(이베리아 남부, 시칠리아, 몰타, 크레타)은 유럽
    if (lat >= 36 and -20 <= lng < -5.3) or (lat >= 36.6 and -5.3 <= lng < -0.5) or \
            (lat >= 36.6 and 12 <= lng <= 16) or (lat >= 35.8 and 14 <= lng <= 14.6) or \
            (lat >= 34.8 and 23 <= lng <= 26.5):
        return "europe"
    if lat < 37.5 and -20 <= lng < 52:
        return "africa"
    if lat >= 35 and -25 <= lng < 60:
        return "europe"
    if 60 <= lng < 100 and lat < 37:
        return "south-asia"
    if 92 <= lng <= 128 and (lat < 21.5 if lng < 116 else lat < 19.5) and lat > -11:
        return "south-asia"
    return "east-asia"


def year_text(y):
    if y is None:
        return None
    return f"기원전 {-y}년" if y < 0 else f"{y}년"


URL_RE = re.compile(r"https?://\S+")


def norm_source(s):
    """옛 근거(글자 또는 dict) → {title, url[, publisher]}."""
    if isinstance(s, dict):
        out = {"title": s.get("title") or "", "url": s.get("url")}
        if s.get("publisher"):
            out["publisher"] = s["publisher"]
        for k, v in s.items():
            if k not in out and k not in ("title", "url", "publisher"):
                out[k] = v
        return out
    m = URL_RE.search(s)
    url = m.group(0) if m else None
    title = (s[: m.start()] + s[m.end():]).strip() if m else s.strip()
    return {"title": title, "url": url}


def point_in_ring(lng, lat, ring):
    inside = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if (yi > lat) != (yj > lat) and lng < (xj - xi) * (lat - yi) / ((yj - yi) or 1e-12) + xi:
            inside = not inside
        j = i
    return inside


def point_in_geom(lng, lat, geom):
    polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    for poly in polys:
        if poly and point_in_ring(lng, lat, poly[0]) and not any(point_in_ring(lng, lat, h) for h in poly[1:]):
            return True
    return False
