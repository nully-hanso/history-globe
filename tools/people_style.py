#!/usr/bin/env python3
"""인물 그림 특징표(content/korea/people-style.json) 검사·설명문 생성.

  python3 tools/people_style.py check          # 칸·id 검사, 같은 state 안 겹침 검사
  python3 tools/people_style.py prompts [id..] # Flow 설명문 한 줄씩 (id 없으면 skip 아닌 전원)

규칙은 content/korea/PEOPLE-STYLE.md. 표준 라이브러리만 쓴다.
"""
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STYLE = ROOT / "content/korea/people-style.json"
PEOPLE = ROOT / "content/korea/people.json"

STATES = ["gojoseon", "yeoreo", "goguryeo", "baekje", "silla", "gaya", "usilla", "balhae",
          "goryeo", "joseon1", "joseon2", "gaehang", "ilje", "modern"]
AGES = ["child", "teen", "young", "adult", "middle", "old"]
BUILDS = ["small", "slim", "average", "sturdy", "round"]
PERSONAS = ["gentle", "brave", "wise", "cheerful", "stern", "curious"]
SEXES = ["m", "f", "group"]
FIELDS = {"id": str, "en": str, "sex": str, "state": str, "age": str, "build": str, "heads": int, "face": str,
          "color": str, "prop": str, "pose": str, "persona": str, "bg": str, "count": int, "skip": bool, "note": str}
PERSONA_MAX_SHARE = 0.40   # 한 state 안 한 성격 최대 비율 (5명 이상인 state만)
STERN_MAX_SHARE = 0.20     # 단호(stern)는 더 적게
SHARE_MIN_GROUP = 5
PROMPT_MAX = 1200  # Flow는 1093자 테스트 설명문도 잘 받음 (2026-12-07)

# 그림체: 손그림 동화책, 불투명 과슈 (2026-12-07 결정: 수채 → 과슈). 머리 위 8%, 얼굴 20% 높이 → 썸네일 고정 자르기.
SUFFIX = ("Hand-drawn storybook illustration, about {heads} heads tall{heroic}, full body standing, slightly uneven "
          "pencil-and-ink outlines, rich opaque gouache painting with visible brush strokes and matte layered color, gentle paper texture, warm colors, "
          "plain soft cream background, head top 8% from top, face at 20% height, {who}, "
          "no text, no writing on any object, not copied from any portrait")

# 얼굴 설정 시트: 성격 → 눈·눈썹·입 (PEOPLE-STYLE.md '얼굴 설정 시트')
PERSONA_FACE = {
    # 2026-12-07 부모 선택: 온화 A (처진 눈은 우울해 보여서 뺌)
    "gentle": "warm gentle eyes with softly lifted outer corners, relaxed curved eyebrows, "
              "warm smile with lifted rosy cheeks",
    "brave": "large bright eyes with a steady forward gaze, thick straight eyebrows slanting slightly upward, "
             "firm confident closed mouth",
    # 2026-12-07 부모 선택: 사려 깊음 A
    "wise": "calm almond eyes smiling at the corners, long smooth eyebrows, gentle knowing smile",
    "cheerful": "crescent smiling eyes, high arched eyebrows, wide open happy smile showing a little teeth",
    "stern": "slightly upturned focused eyes, thick eyebrows, straight calm mouth, resolute, not angry",
    "curious": "wide round sparkling eyes, raised eyebrows, small open mouth, a small surprised-happy look",
}
# 등신(heads): 기본 4. 건장한 장군은 5 (2026-12-07 이순신 테스트: 5가 가장 건장, 6은 차이 작음).
HEADS = (4, 5)
BODY_5 = "with broad shoulders, a broad chest, long legs and a small head"
BODY_5_F = "tall and strong with long legs and a small head"

# 나이 → 얼굴
AGE_FACE = {
    "child": "age 7, round chubby face, big eyes",
    "teen": "age 15, slimmer face",
    "young": "age 25, smooth face",
    "adult": "age 40, fuller face",
    "middle": "age 55, smile and forehead lines, some gray hair",
    "old": "age 75, wrinkled face, white hair",
}

AGE_WORD = {"child": "little", "teen": "teenage", "young": "young", "adult": "adult",
            "middle": "middle-aged", "old": "elderly"}
BUILD_WORD = {"small": "small", "slim": "slim", "average": "average-build", "sturdy": "sturdy",
              "round": "round chubby"}
NUM_WORD = {2: "two", 3: "three", 4: "four", 5: "five", 6: "six", 7: "seven", 8: "eight"}

# 시대 옷 기준 (가이드 1절 '시대 옷 기준'에서). state → 역할 → 옷.
# 색은 따로 "in <color> tones"로 붙으므로 여기엔 색을 넣지 않는다(황제의 노란 곤룡포 빼고).
JOSEON = {
    "king": "a royal dragon robe and a black winged ikseongwan crown",
    "official": "an official dallyeong robe with a chest badge and a black samo hat",
    "scholar": "a scholar's dopo robe and a black gat hat",
    "woman": "a jeogori jacket and long chima skirt",
    "general": "Joseon armor and a helmet",
    "monk": "a Buddhist monk robe and kasaya",
    "commoner": "a commoner's hemp jacket and trousers",
}
CLOTHES = {
    "gojoseon": {"default": "plain hemp clothes with a topknot and bronze ornaments"},
    "yeoreo": {"default": "plain hemp clothes with a topknot and bronze ornaments"},
    "goguryeo": {"king": "a Goguryeo royal robe and a feathered bird-wing crown",
                 "general": "Goguryeo scale armor and a feathered helmet",
                 "default": "a dotted Goguryeo jacket, wide trousers and a feathered cap"},
    "baekje": {"king": "a Baekje royal robe and a black silk crown with gold flower ornaments",
               "general": "Baekje lamellar armor and a helmet",
               "default": "a Baekje robe and a black silk cap"},
    "silla": {"king": "a Silla royal robe, a tree-shaped gold crown and comma-shaped jade beads",
              "general": "Silla armor and a plumed helmet",
              "default": "a Silla robe with comma-shaped jade beads"},
    "gaya": {"king": "a simple Gaya royal robe and a gold crown",
             "default": "a simple Gaya robe with a topknot"},
    "usilla": {"king": "a Silla royal robe and a gold crown",
               "monk": "a Buddhist monk robe",
               "default": "a Unified Silla official robe and a black cloth cap"},
    "balhae": {"default": "a Goguryeo-style royal robe with fur trim and a fur hat"},
    "goryeo": {"king": "a Goryeo royal robe and crown",
               "monk": "a Buddhist monk robe and kasaya",
               "general": "Goryeo armor and a helmet",
               "default": "a Goryeo official robe and a black bokdu hat with long side wings"},
    "joseon1": JOSEON,
    "joseon2": JOSEON,
    "gaehang": {"king": "a yellow imperial dragon robe and crown",
                "woman": "an elegant royal hanbok",
                "official": "a Korean robe mixed with an early Western coat",
                "default": "a hanbok with a black gat or an early Western suit"},
    "ilje": {"woman": "a 1920s white jeogori and long skirt",
             "general": "a plain padded cotton Korean independence army jacket with cloth buttons, "
                        "cloth leg wraps and a soft round cloth cap",
             "monk": "a Buddhist monk robe",
             "default": "a 1920s-30s Western suit or durumagi coat"},
    "modern": {"default": "a 1950s Western suit"},
}
ROLE_KEY = {"임금": "king", "장군": "general", "스님": "monk", "신하·관리": "official",
            "학자": "scholar", "예술가": "scholar", "과학자·발명가": "official"}
# 사람별 옷 예외 (역할만으로는 맞지 않는 사람)
CLOTHES_ID = {
    "p-gwanchang": "bright colorful hwarang clothes with a feather headband",
    "p-baekgyeol": "plain robes covered in neat sewn patches",
    "p-jang-bogo": "a sturdy sea captain's robe",
    "p-gim-yunhu": "a monk robe under light armor",
    "p-gangjwa-chilhyeon": "flowing Goryeo scholar robes",
    "p-mun-ikjeom": "a Goryeo scholar's robe",
    "p-choe-museon": "Goryeo working clothes and a cap",
    "p-sayuksin": "scholars' dopo robes and black gat hats",
    "p-saengyuksin": "simple hermit robes and straw hats",
    "p-samhaksa": "scholars' dopo robes and black gat hats",
    "p-jang-yeongsil": "simple Joseon working clothes",
    "p-im-kkeokjeong": JOSEON["commoner"],
    "p-honggildong": "a hero's hanbok with a sash",
    "p-hwang-jini": "an elegant jeogori and long chima skirt",
    "p-gwak-jaeu": "a flowing robe over light Joseon armor",
    "p-jo-heon": JOSEON["scholar"],
    "p-an-yongbok": "a fisherman's hemp clothes and headband",
    "p-gim-mandeok": "a Jeju merchant woman's jeogori and skirt",
    "p-bak-munsu": "shabby traveler's clothes and a worn gat",
    "p-gim-byeongyeon": "a worn traveler's robe",
    "p-hong-gyeongnae": JOSEON["commoner"],
    "p-gim-daegeon": "a priest's black cassock over a hanbok",
    "p-choe-jeu": "a plain scholar's robe and gat",
    "p-heungseon-daewongun": "a royal regent's robe and a black gat",
    "p-jeon-bongjun": "a farmer's hemp clothes and headband",
    "p-myeongseong-hwanghu": "an elegant royal hanbok",
    "p-choe-ikhyeon": JOSEON["scholar"],
    "p-gim-okgyun": "a Korean robe mixed with an early Western coat",
    "p-yu-gilgyun": "an 1890s Western suit",
    "p-seo-jaepil": "an 1890s Western suit and tie",
    "p-ju-sigyeong": "a white durumagi coat",
    "p-ji-seogyeong": "a hanbok and a black gat",
    "p-bak-eseuteo": "a long 1900s Western dress",
    "p-heobeoteu": "an 1890s Western suit",
    "p-i-jun": "a 1900s Western suit",
    "p-i-sangseol": "a 1900s Western suit",
    "p-an-junggeun": "a 1900s Western suit",
    "p-i-wijong": "a 1900s Western suit",
    "p-sin-dolseok": "a militia hemp jacket and headband",
    "p-yu-gwansun": "a 1919 school hanbok uniform",
    "p-son-byeonghui": "a durumagi coat",
    "p-gwon-giok": "a 1920s pilot's flight jacket",
    "p-na-hyeseok": "a 1920s modern dress",
    "p-yun-dongju": "a 1940s student uniform",
    "p-son-gijeong": "a plain running shirt with no emblem",
    "p-isuil-simsunae": "a 1910s student uniform and a hanbok",
    "p-jang-gi-ryeo": "a doctor's white coat",
    "p-baek-namjun": "a casual modern jacket",
    "p-i-jungseop": "a painter's simple jacket",
}
RAW_PROP_PREFIX = ("beside ", "with ", "next to ", "riding ")
EYE_WORDS = re.compile(r"\b(eyes?|eyebrows?|brows?|gaze)\b", re.I)


def load():
    rows = json.loads(STYLE.read_text(encoding="utf-8"))
    people = json.loads(PEOPLE.read_text(encoding="utf-8"))
    return rows, people


def clothes(row, person):
    if row["id"] in CLOTHES_ID:
        return CLOTHES_ID[row["id"]]
    table = CLOTHES[row["state"]]
    key = ROLE_KEY.get(person.get("role", ""), "default")
    if row["sex"] == "f" and person.get("role") != "임금":
        key = "woman"
    if key == "monk" and "monk" not in table:
        key = "default"
    return table.get(key) or table.get("scholar") or table["default"]


def article(word):
    return "an" if word[0].lower() in "aeiou" else "a"


def figure(row):
    age, build, n = AGE_WORD[row["age"]], BUILD_WORD[row["build"]], row["count"]
    if row["sex"] == "group":
        noun = "characters" if n == 2 else "men"
        return f"{NUM_WORD.get(n, n)} {age} {build} {noun}" if n == 2 else \
            f"a group of {NUM_WORD.get(n, n)} {age} {build} {noun}"
    kid = row["age"] in ("child", "teen")
    noun = {"m": "boy" if kid else "man", "f": "girl" if kid else "woman"}[row["sex"]]
    return f"{article(age)} {age} {build} {noun}"


def prompt(row, person):
    prop = row["prop"]
    with_prop = prop if prop.startswith(RAW_PROP_PREFIX) else "holding " + prop
    body = ""
    if row["heads"] == 5:
        body = (BODY_5_F if row["sex"] == "f" else BODY_5) + ", "
    parts = [f"Character {row['id']}: {row['en']}",
             f"{figure(row)} {body}{AGE_FACE[row['age']]}, wearing {clothes(row, person)} in {row['color']} tones",
             row["face"], PERSONA_FACE[row["persona"]],
             f"commanding pose: {row['pose']}" if row["pose"] else with_prop]
    if row["bg"]:
        parts.append(f"{row['bg']} in the background")
    n = row["count"]
    who = "single character" if n == 1 else ("two characters" if n == 2 else
                                             f"small group of {NUM_WORD.get(n, n)} characters")
    heroic = ", heroic build, realistic tall adult proportions, not chibi, not childlike" if row["heads"] == 5 else ""
    text = ", ".join(parts) + ". " + SUFFIX.format(who=who, heads=row["heads"], heroic=heroic)
    if row["pose"]:  # 자세가 있으면 '그냥 서 있기' 대신 힘 있는 자세
        text = text.replace("full body standing,", "full body standing in a bold heroic stance,")
    return text


def check():
    rows, people = load()
    pmap = {p["id"]: p for p in people}
    errors, dups, warns = [], [], []
    ids = [r.get("id") for r in rows]
    if ids != [p["id"] for p in people]:
        missing = set(pmap) - set(ids)
        extra = set(ids) - set(pmap)
        errors.append(f"id 목록/순서가 people.json과 다름 (빠짐 {sorted(missing)}, 남음 {sorted(extra)})")
    for i, r in enumerate(rows):
        tag = r.get("id", f"#{i}")
        if set(r) != set(FIELDS):
            errors.append(f"{tag}: 칸이 다름 (빠짐 {sorted(set(FIELDS)-set(r))}, 남음 {sorted(set(r)-set(FIELDS))})")
            continue
        for k, t in FIELDS.items():
            if not isinstance(r[k], t) or (t is int and isinstance(r[k], bool)):
                errors.append(f"{tag}: {k} 형식이 {t.__name__}이 아님")
        for k, allowed in (("heads", HEADS), ("state", STATES), ("age", AGES), ("build", BUILDS), ("persona", PERSONAS), ("sex", SEXES)):
            if r[k] not in allowed:
                errors.append(f"{tag}: {k}={r[k]!r} 허용값 아님")
        for k in ("en", "face", "color", "prop"):
            if isinstance(r[k], str) and not r[k].strip():
                errors.append(f"{tag}: {k} 빈칸")
        if r["sex"] == "group" and r["count"] < 2:
            errors.append(f"{tag}: group인데 count<2")
        if r["sex"] != "group" and r["count"] != 1:
            errors.append(f"{tag}: count>1이면 sex는 group")
        if isinstance(r["face"], str) and EYE_WORDS.search(r["face"]):
            errors.append(f"{tag}: face에 눈·눈썹 말이 있음 (persona가 정함): {r['face']!r}")
        if r["id"] in pmap and not r["skip"]:
            n = len(prompt(r, pmap[r["id"]]))
            if n > PROMPT_MAX:
                errors.append(f"{tag}: 설명문 {n}자 > {PROMPT_MAX}")
    if errors:
        print("오류:")
        for e in errors:
            print("  " + e)
        return 1

    by_state = defaultdict(list)
    for r in rows:
        if not r["skip"]:
            by_state[r["state"]].append(r)
    for st in STATES:
        group = by_state.get(st, [])
        if not group:
            continue
        for k in ("color", "prop", "face"):
            c = Counter(r[k].strip().lower() for r in group)
            for v, n in c.items():
                if n > 1:
                    who = [r["id"] for r in group if r[k].strip().lower() == v]
                    dups.append(f"[{st}] {k} 겹침 {v!r}: {', '.join(who)}")
        pers = Counter(r["persona"] for r in group)
        if len(group) >= SHARE_MIN_GROUP:
            for m, n in pers.items():
                cap = STERN_MAX_SHARE if m == "stern" else PERSONA_MAX_SHARE
                if n / len(group) > cap:
                    dups.append(f"[{st}] persona {m!r}가 {n}/{len(group)}명 (>{int(cap*100)}%)")
        key_of = lambda r: (r["sex"], r["age"], r["persona"], r["build"])
        same = Counter(key_of(r) for r in group)
        for key, n in same.items():
            if n > 1:
                who = [r["id"] for r in group if key_of(r) == key]
                dups.append(f"[{st}] 성별·나이·성격·체격 같음 {'/'.join(key)}: {', '.join(who)}")
        ab = Counter((r["sex"], r["age"], r["persona"]) for r in group)
        for key, n in ab.items():
            if n > 1:
                who = [r["id"] for r in group if (r["sex"], r["age"], r["persona"]) == key]
                warns.append(f"[{st}] 성별·나이·성격 같음(체격만 다름) {'/'.join(key)}: {', '.join(who)}")
        print(f"{st:9s} {len(group):3d}명  persona " +
              ", ".join(f"{m} {n}" for m, n in pers.most_common()))
    print(f"\n전체 {len(rows)}줄, 그림 만들 사람 {sum(len(v) for v in by_state.values())}명, "
          f"skip {sum(r['skip'] for r in rows)}명")
    total = Counter(r["persona"] for v in by_state.values() for r in v)
    print("persona 전체: " + ", ".join(f"{m} {n}" for m, n in total.most_common()))
    if warns:
        print("\n참고(실패 아님):")
        for w in warns:
            print("  " + w)
    if dups:
        print("\n겹침(실패):")
        for d in dups:
            print("  " + d)
        return 1
    print("\n겹침 없음: 통과")
    return 0


def prompts(ids):
    rows, people = load()
    pmap = {p["id"]: p for p in people}
    rmap = {r["id"]: r for r in rows}
    if ids:
        bad = [i for i in ids if i not in rmap]
        if bad:
            print("없는 id: " + ", ".join(bad), file=sys.stderr)
            return 1
        sel = [rmap[i] for i in ids]
    else:
        sel = [r for r in rows if not r["skip"]]
    for r in sel:
        if r["skip"]:
            print(f"# {r['id']}: skip (그림 만들지 않음)", file=sys.stderr)
            continue
        print(prompt(r, pmap[r["id"]]))
    return 0


def main(argv):
    if len(argv) < 2 or argv[1] not in ("check", "prompts"):
        print(__doc__)
        return 2
    return check() if argv[1] == "check" else prompts(argv[2:])


if __name__ == "__main__":
    sys.exit(main(sys.argv))
