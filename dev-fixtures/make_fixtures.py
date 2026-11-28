"""개발용 견본 데이터 만들기. 실행: python3 dev-fixtures/make_fixtures.py

진짜 데이터(data/, content/)가 생기기 전에 화면을 돌려 보기 위한 '대충 그린' 상자들이다.
역사적으로 정확하지 않다. 바깥 고리는 일부러 반시계(RFC 7946)로 저장해 d3 방향 처리도 시험한다.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
CONTENT = ROOT / "content"

CHUNKS = [
    (-3400, 300, "chunks/m3400_p300.json"),
    (301, 1000, "chunks/p301_p1000.json"),
    (1001, 2024, "chunks/p1001_p2024.json"),
]


def ring_ccw(pts):
    """닫힌 고리, 반시계 방향(평면 기준 넓이 > 0)"""
    pts = [list(map(float, p)) for p in pts]
    area = sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts)))
    if area < 0:
        pts.reverse()
    return pts + [pts[0]]


def feat(fid, qid, name, typ, frm, to, pts):
    return {
        "type": "Feature",
        "properties": {"id": fid, "qid": qid, "name": name, "type": typ, "from": frm, "to": to},
        "geometry": {"type": "Polygon", "coordinates": [ring_ccw(pts)]},
    }


FEATURES = [
    feat("fx-egypt", "Q11768", "Ancient Egypt", "POLITY", -3100, -30,
         [[25, 31.5], [32, 31.5], [34, 29], [33, 24], [33, 22], [31, 22], [29, 24], [29, 29]]),
    feat("fx-xiongnu", "Q188836", "Xiongnu", "POLITY", -209, 91,
         [[88, 42], [100, 41], [112, 42], [120, 44], [118, 50], [105, 52], [92, 50]]),
    feat("fx-han", "Q7209", "Han Dynasty", "POLITY", -202, 220,
         [[98, 24], [108, 21], [117, 23], [121, 29], [121, 32], [119, 37], [118, 39.5], [112, 40.5], [104, 38], [96, 40], [92, 39], [98, 31]]),
    feat("fx-rel-han-xiongnu", None, "(Alliance between Han Dynasty and Xiongnu)", "RELATION", -50, 13,
         [[90, 38], [118, 38.5], [120, 47], [104, 51], [90, 48]]),
    feat("fx-goguryeo", "Q28370", "Goguryeo", "POLITY", -37, 668,
         [[122, 39.5], [124.3, 38.6], [127, 37.6], [129.5, 38.6], [130.5, 42.5], [128, 44.5], [124, 44], [121.5, 41.5]]),
    feat("fx-baekje", "Q28428", "Baekje", "POLITY", -18, 660,
         [[125.8, 37.5], [127.4, 37.4], [127.8, 36], [127.5, 34.5], [126.3, 34.3], [126.2, 35.8]]),
    feat("fx-silla", "Q28456", "Silla", "POLITY", -57, 935,
         [[127.5, 37.3], [129.4, 37.3], [129.5, 35.3], [128.8, 35.0], [127.7, 34.7], [127.9, 36]]),
    feat("fx-rome", "Q2277", "Roman Empire", "POLITY", -27, 395,
         [[-9, 37], [-9, 43], [-2, 48], [2, 51], [7, 50], [15, 48], [22, 45], [29, 45], [36, 42], [42, 40], [40, 34],
          [34, 30], [30, 31], [20, 31], [10, 33], [0, 35], [-6, 35]]),
    feat("fx-sasanian", "Q83891", "Sasanian Empire", "POLITY", 224, 651,
         [[42, 40], [48, 42], [56, 40], [64, 38], [68, 35], [66, 26], [57, 25], [50, 28], [45, 30], [40, 34]]),
    feat("fx-aksum", "Q139377", "Kingdom of Aksum", "POLITY", 100, 940,
         [[36, 17], [39, 18], [42, 15], [43, 12], [40, 11], [37, 12]]),
    feat("fx-byzantine", "Q12544", "Byzantine Empire", "POLITY", 395, 1453,
         [[19, 40], [20, 45], [29, 45], [36, 42], [42, 40], [40, 34], [34, 30], [30, 31], [25, 32], [20, 36]]),
    feat("fx-tang", "Q9683", "Tang Dynasty", "POLITY", 618, 907,
         [[97, 23], [106, 21], [110, 20], [117, 23], [121, 28], [122, 31], [120.5, 34], [119, 37], [118, 39], [121.3, 40.8],
          [118, 43], [112, 42], [104, 40], [96, 41], [90, 40], [80, 40], [75, 38], [80, 35], [90, 32], [97, 28]]),
    feat("fx-turk", "Q2607292", "Eastern Turkic Khaganate", "POLITY", 552, 744,
         [[90, 43], [101, 42.5], [113, 43], [119, 45], [117, 50], [104, 52], [92, 50]]),
    feat("fx-rel-turk-tang", None, "(Eastern Turkic Khaganate nominally subject to Tang Dynasty)", "RELATION", 630, 682,
         [[89, 42.5], [114, 42.3], [120, 45], [117.5, 50.5], [104, 52.5], [91, 50.5]]),
    feat("fx-balhae", "Q28322", "Balhae", "POLITY", 698, 926,
         [[124, 41], [127.5, 40.2], [129.6, 40.4], [131.5, 42.5], [134, 45], [131, 48], [126, 47], [123, 44]]),
    feat("fx-goryeo", "Q28208", "Goryeo", "POLITY", 918, 1392,
         [[124.5, 40.0], [126, 40.3], [128.5, 39.8], [129.6, 38.6], [129.4, 35.3], [127, 34.4], [126.2, 34.4], [126, 37], [124.8, 37.8]]),
    feat("fx-yuan", "Q7313", "Yuan Dynasty", "POLITY", 1271, 1368,
         [[75, 38], [80, 48], [90, 52], [110, 53], [122, 53], [133, 48], [130, 43.5], [124.4, 40.4], [121, 39], [122, 31],
          [120, 25], [110, 20], [100, 21], [97, 25], [90, 30], [80, 33]]),
    feat("fx-rel-goryeo-yuan", None, "(Goryeo nominally subject to Yuan Dynasty)", "RELATION", 1270, 1356,
         [[124.2, 40.3], [126, 40.7], [128.8, 40.1], [130, 38.6], [129.7, 35.1], [127, 34.1], [126, 34.1], [125.7, 37], [124.5, 37.9]]),
    feat("fx-ottoman", "Q12560", "Ottoman Empire", "POLITY", 1299, 1922,
         [[20, 40], [19, 44], [26, 46], [30, 45], [36, 42], [42, 41], [44, 37], [38, 35], [34, 36], [27, 36], [23, 37]]),
    feat("fx-joseon", "Q28179", "Joseon", "POLITY", 1392, 1897,
         [[124.3, 40], [126, 41.6], [128, 41.8], [130, 42.8], [130.7, 42.3], [129.7, 40.8], [129.4, 35.3], [127, 34.4],
          [126.2, 34.4], [126, 37], [124.8, 37.8]]),
    feat("fx-aztec", "Q12542", "Aztec Empire", "POLITY", 1428, 1521,
         [[-101, 20], [-98, 22], [-96, 19.5], [-94, 17], [-98, 16], [-101, 17.5]]),
    feat("fx-inca", "Q28573", "Inca Empire", "POLITY", 1438, 1533,
         [[-80, -2], [-76, -3], [-70, -14], [-67, -20], [-68, -30], [-71, -34], [-72, -30], [-71, -18], [-76, -14], [-81, -5]]),
    feat("fx-tonga", None, "Tu'i Tonga Empire", "POLITY", 950, 1865,
         [[-176.5, -22], [-173.5, -22], [-173.5, -18], [-176.5, -18]]),
]

KOREA = {
    "type": "FeatureCollection",
    "features": [
        {
            "type": "Feature",
            "properties": {
                "id": "k-goguryeo-475", "qid": "Q28370", "name_ko": "고구려", "from": 427, "to": 551,
                "sources": [{"title": "(견본) 고구려의 전성기", "publisher": "국사편찬위원회 우리역사넷",
                             "url": "https://contents.history.go.kr/", "note": "견본 데이터: 실제 근거가 아님"}],
                "confidence": "low",
            },
            "geometry": {"type": "Polygon", "coordinates": [ring_ccw(
                [[121.5, 40.5], [124, 38.2], [126.6, 37.1], [128.6, 37.3], [129.6, 38.6], [131, 42.5], [128.5, 45], [124, 45], [121.5, 42.5]])]},
        }
    ],
}

NAMES = {
    "Q11768": "고대 이집트", "Q188836": "흉노", "Q7209": "한나라", "Q28370": "고구려", "Q28428": "백제",
    "Q28456": "신라", "Q2277": "로마 제국", "Q83891": "사산 제국", "Q12544": "동로마 제국", "Q9683": "당나라",
    "Q28322": "발해", "Q28208": "고려", "Q7313": "원나라", "Q12560": "오스만 제국", "Q28179": "조선",
    "Q12542": "아스테카", "Q28573": "잉카 제국",
    # Q2607292(동돌궐), Q139377(악숨)은 일부러 뺐다: 영어 이름으로 보이는지 시험
}

DESCRIPTIONS = [
    {"qid": "Q28370", "name_ko": "고구려", "period": "기원전 37년 ~ 668년",
     "kid_text": "말을 잘 타는 용감한 사람들이 세운 나라예요. 넓은 만주 땅까지 다스렸고, 광개토대왕이 아주 유명해요.",
     "wiki_ko": "https://ko.wikipedia.org/wiki/고구려", "influence_note": None, "reviewed": True, "_fixture": True},
    {"qid": "Q28428", "name_ko": "백제", "period": "기원전 18년 ~ 660년",
     "kid_text": "한반도 서남쪽에 있던 나라예요. 솜씨 좋은 장인이 많아서 아름다운 물건을 많이 만들었어요.",
     "wiki_ko": "https://ko.wikipedia.org/wiki/백제", "influence_note": None, "reviewed": False, "_fixture": True},
    {"qid": "Q28456", "name_ko": "신라", "period": "기원전 57년 ~ 935년",
     "kid_text": "한반도 동남쪽 경주에 있던 나라예요. 나중에 삼국을 하나로 모았어요.",
     "wiki_ko": "https://ko.wikipedia.org/wiki/신라", "influence_note": None, "reviewed": True, "_fixture": True},
    {"qid": "Q9683", "name_ko": "당나라", "period": "618년 ~ 907년",
     "kid_text": "중국에 있던 아주 큰 나라예요. 시와 그림이 발달했고, 비단길로 먼 나라와 물건을 사고팔았어요.",
     "wiki_ko": "https://ko.wikipedia.org/wiki/당나라", "influence_note": None, "reviewed": True, "_fixture": True},
    {"qid": "Q28208", "name_ko": "고려", "period": "918년 ~ 1392년",
     "kid_text": "왕건이 세운 나라예요. 고려청자와 금속활자가 유명하고, '코리아'라는 이름이 고려에서 나왔어요.",
     "wiki_ko": "https://ko.wikipedia.org/wiki/고려", "influence_note": None, "reviewed": True, "_fixture": True},
    {"qid": "Q28179", "name_ko": "조선", "period": "1392년 ~ 1897년",
     "kid_text": "이성계가 세운 나라예요. 세종대왕이 한글을 만들었고, 500년 넘게 이어졌어요.",
     "wiki_ko": "https://ko.wikipedia.org/wiki/조선", "influence_note": None, "reviewed": True, "_fixture": True},
    {"qid": "Q2277", "name_ko": "로마 제국", "period": "기원전 27년 ~ 395년",
     "kid_text": "지중해를 빙 둘러싼 넓은 땅을 다스린 나라예요. 길과 다리를 아주 잘 만들었어요.",
     "wiki_ko": "https://ko.wikipedia.org/wiki/로마_제국", "influence_note": None, "reviewed": True, "_fixture": True},
    # 링크 검사 시험: ko.wikipedia.org가 아닌 주소는 화면에 링크가 나오지 않아야 한다
    {"qid": "Q12544", "name_ko": "동로마 제국", "period": "395년 ~ 1453년",
     "kid_text": "로마 제국의 동쪽 절반이 이어진 나라예요. 수도 콘스탄티노폴리스는 아주 큰 도시였어요.",
     "wiki_ko": "https://ko.wikipedia.org.evil.example/wiki/x", "influence_note": None, "reviewed": True, "_fixture": True},
]

EVENTS = [
    {"id": "e-rome-27bc", "name_ko": "로마 제국의 시작", "year": -27, "lat": 41.9, "lng": 12.5,
     "kid_text": "로마가 황제가 다스리는 큰 나라가 되었어요.", "sources": ["견본"], "reviewed": True},
    {"id": "e-salsu-612", "name_ko": "살수 대첩", "year": 612, "lat": 39.6, "lng": 125.6,
     "kid_text": "고구려의 을지문덕 장군이 살수에서 수나라 군대를 크게 물리쳤어요.", "sources": ["견본"], "reviewed": True},
    {"id": "e-tang-618", "name_ko": "당나라가 세워짐", "year": 618, "lat": 34.27, "lng": 108.9,
     "kid_text": "장안을 수도로 당나라가 세워졌어요.", "sources": ["견본"], "reviewed": True},
    {"id": "e-silla-676", "name_ko": "신라의 삼국 통일", "year": 676, "lat": 35.84, "lng": 129.21,
     "kid_text": "신라가 삼국을 하나로 모았어요.", "sources": ["견본"], "reviewed": True},
    {"id": "e-goryeo-918", "name_ko": "고려 건국", "year": 918, "lat": 37.97, "lng": 126.55,
     "kid_text": "왕건이 고려를 세웠어요.", "sources": ["견본"], "reviewed": True},
    {"id": "e-hangeul-1443", "name_ko": "훈민정음 창제", "year": 1443, "lat": 37.57, "lng": 126.98,
     "kid_text": "세종대왕이 한글을 만들었어요.", "sources": ["견본"], "reviewed": False},
]

ERAS = [
    {"name": "고조선", "from": -2333, "to": -108, "color": "#9fb7d9"},
    {"name": "삼국", "from": -57, "to": 676, "color": "#e6b980"},
    {"name": "남북국", "from": 677, "to": 917, "color": "#e39a9a"},
    {"name": "고려", "from": 918, "to": 1392, "color": "#9fd0a0"},
    {"name": "조선", "from": 1393, "to": 1897, "color": "#c3a6dc"},
    {"name": "근현대", "from": 1898, "to": 2024, "color": "#8fcfd0"},
]


def dump(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def main():
    manifest = {
        "dataset": "dev-fixtures (손으로 그린 견본)",
        "minYear": -3400, "maxYear": 2024,
        "chunks": [{"from": a, "to": b, "file": f} for a, b, f in CHUNKS],
        "korea": "korea/korea.geojson",
    }
    dump(DATA / "manifest.json", manifest)
    for a, b, f in CHUNKS:
        feats = [x for x in FEATURES if x["properties"]["from"] <= b and x["properties"]["to"] >= a]
        dump(DATA / f, {"type": "FeatureCollection", "features": feats})
    dump(DATA / "korea" / "korea.geojson", KOREA)
    dump(DATA / "names.json", NAMES)
    dump(CONTENT / "descriptions.json", DESCRIPTIONS)
    dump(CONTENT / "events.json", EVENTS)
    dump(CONTENT / "eras.json", ERAS)
    print("견본 데이터를 만들었어요:", DATA, CONTENT)


if __name__ == "__main__":
    main()
