#!/usr/bin/env python3
"""옛 내용 파일 → 카드 원본(content/cards/*.json) 한 번 옮기기.

    python3 -I tools/migrate_cards.py            # content/cards/ 를 새로 쓴다 (이미 있으면 멈춤)
    python3 -I tools/migrate_cards.py --force    # 덮어쓰기

입력(읽기만): content/events.json, content/korea/events.json, content/korea/people.json,
             content/descriptions.json, content/quiz/countries.json, content/landmarks.json,
             content/korea/eras.json, data/chunks/*.json, data/korea/korea.geojson
출력: content/cards/{events,people,nations,places,tags}.json
      content/cards/_legacy/*.json   옛 형식 파일을 똑같이 다시 만들기 위한 나머지 칸(옮기는 동안만)
      content/cards/_legacy/MIGRATION-REPORT.md   손으로 확인할 것

글·근거·검토 표시는 고치지 않는다. 필드 이름과 자리만 바뀐다.
"""
import os
import re
import sys

sys.dont_write_bytecode = True

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cards_lib import (CARDS, LEGACY, ROOT, load, norm_source, point_in_geom, region_of, save,  # noqa: E402
                       year_text)

C = os.path.join(ROOT, "content")

# ── 나라 id (영문 이름) ────────────────────────────────────────────────
NATION_SLUG = {
    "Q28405": "gojoseon", "Q28511": "buyeo", "Q28370": "goguryeo", "Q28428": "baekje", "Q28456": "silla",
    "Q28084": "gaya", "Q28322": "balhae", "Q715257": "unified-silla", "Q28208": "goryeo", "Q28179": "joseon",
    "Q28233": "korean-empire", "Q884": "korea", "Q423": "north-korea", "Q7183": "qin", "Q7209": "han",
    "Q7405": "sui", "Q9683": "tang", "Q7462": "song", "Q12557": "mongol-empire", "Q7313": "yuan",
    "Q9903": "ming", "Q8733": "qing", "Q736839": "kamakura", "Q205662": "edo", "Q177819": "egypt-old-kingdom",
    "Q389688": "achaemenid", "Q2277": "roman-empire", "Q12544": "byzantine", "Q12560": "ottoman",
    "Q28573": "inca", "Q698239": "hubaekje", "Q699871": "taebong", "Q188836": "xiongnu",
    "Q15146034": "gokturk", "Q205466": "gokturk-east-west", "Q2431480": "tibetan-empire", "Q4958": "liao",
    "Q5066": "jin-jurchen", "Q7427": "western-xia", "Q430309": "dai-viet", "Q1154406": "muromachi",
    "Q188712": "empire-of-japan", "Q128938": "shang", "Q62943": "maurya", "Q11774": "gupta",
    "Q33296": "mughal", "Q201705": "khmer", "Q234197": "srivijaya", "Q35355": "sumer",
    "Q10914393": "neo-assyria", "Q47690": "babylonia", "Q180568": "egypt-new-kingdom", "Q241790": "kush",
    "Q139377": "aksum", "Q184536": "mali-empire", "Q12536": "abbasid", "Q8575586": "umayyad",
    "Q161205": "safavid", "Q83958": "macedon", "Q17167": "roman-republic", "Q146246": "francia",
    "Q12548": "holy-roman-empire", "Q179876": "kingdom-of-england", "Q174193": "uk-1801",
    "Q70972": "kingdom-of-france", "Q80702": "spanish-empire", "Q34266": "russian-empire",
    "Q15180": "soviet-union", "Q28567": "maya", "Q2608489": "aztec", "Q30": "usa",
    "Q503585": "japanese-occupation", "Q484104": "usamgi", "Q15242873": "soviet-civil-admin",
}
# 오늘의 나라: iso → (id, 위키데이터 번호들). 둘째 번호는 지구본 2020~2024 조각이 쓰는 번호(공화국 이름 등)
ISO_NATION = {
    "KR": ("korea", ["Q884"]), "JP": ("japan", ["Q17"]), "CN": ("china", ["Q148"]), "MN": ("mongolia", ["Q711"]),
    "VN": ("vietnam", ["Q881"]), "TH": ("thailand", ["Q869"]), "PH": ("philippines", ["Q928"]),
    "ID": ("indonesia", ["Q252"]), "MY": ("malaysia", ["Q833"]), "IN": ("india", ["Q668"]),
    "PK": ("pakistan", ["Q843"]), "NP": ("nepal", ["Q837"]), "IR": ("iran", ["Q794"]), "IQ": ("iraq", ["Q796"]),
    "SA": ("saudi-arabia", ["Q851"]), "TR": ("turkiye", ["Q43"]), "KZ": ("kazakhstan", ["Q232"]),
    "GB": ("united-kingdom", ["Q145"]), "FR": ("france", ["Q142", "Q200686"]), "DE": ("germany", ["Q183"]),
    "IT": ("italy", ["Q38"]), "ES": ("spain", ["Q29"]), "PT": ("portugal", ["Q45"]),
    "GR": ("greece", ["Q41", "Q17765809"]), "RU": ("russia", ["Q159"]), "UA": ("ukraine", ["Q212"]),
    "PL": ("poland", ["Q36"]), "CZ": ("czechia", ["Q213"]), "HU": ("hungary", ["Q28"]),
    "AT": ("austria", ["Q40", "Q187830"]), "BE": ("belgium", ["Q31"]), "NL": ("netherlands", ["Q55"]),
    "DK": ("denmark", ["Q35"]), "SE": ("sweden", ["Q34"]), "NO": ("norway", ["Q20"]), "FI": ("finland", ["Q33"]),
    "IE": ("ireland", ["Q27"]), "EG": ("egypt", ["Q79"]), "MA": ("morocco", ["Q1028"]), "KE": ("kenya", ["Q114"]),
    "ET": ("ethiopia", ["Q115"]), "NG": ("nigeria", ["Q1033"]), "GH": ("ghana", ["Q117"]), "US": ("usa", ["Q30"]),
    "CA": ("canada", ["Q16"]), "MX": ("mexico", ["Q96"]), "CU": ("cuba", ["Q241"]), "BR": ("brazil", ["Q155"]),
    "AR": ("argentina", ["Q414"]), "CL": ("chile", ["Q298"]), "PE": ("peru", ["Q419"]),
    "CO": ("colombia", ["Q739"]), "AU": ("australia", ["Q408"]), "NZ": ("new-zealand", ["Q664"]),
}
# 교과서가 계보로 가르치는 나라만 (사용자 결정 2026-12-08: 한국·중국)
LINEAGE = {
    "n-korea": ["n-gojoseon", "n-buyeo", "n-goguryeo", "n-baekje", "n-silla", "n-gaya", "n-balhae",
                "n-unified-silla", "n-hubaekje", "n-taebong", "n-goryeo", "n-joseon", "n-korean-empire",
                "n-japanese-occupation", "n-usamgi"],
    "n-china": ["n-shang", "n-qin", "n-han", "n-sui", "n-tang", "n-song", "n-yuan", "n-ming", "n-qing"],
}
# 한국사 인물 활동지 기본값: 시대 도읍 (사용자 결정 2026-12-08). 삼국·여러 나라는 도읍이 여럿이라 비워 두고 손으로 채운다.
ERA_SEAT = {
    "gojoseon": (39.02, 125.75, "평양 부근(고조선 도읍으로 보는 곳)"),
    "nambuk": (35.84, 129.21, "경주(통일 신라 도읍)"),
    "goryeo": (37.97, 126.55, "개경(고려 도읍)"),
    "joseon1": (37.57, 126.98, "한양(조선 도읍)"), "joseon2": (37.57, 126.98, "한양(조선 도읍)"),
    "gaehang": (37.57, 126.98, "서울"), "daehan": (37.57, 126.98, "서울"),
    "ilje": (37.57, 126.98, "서울"), "gwangbok": (37.57, 126.98, "서울"),
}
# 삼국·여러 나라 시대 인물: 나라 도읍(또는 이름난 활동지)을 손으로 정함 (대체로 확실)
PERSON_SEAT = {
    "p-jumong": (41.32, 125.42, "졸본(오녀산성 부근, 고구려 첫 도읍)"),
    "p-onjo": (37.53, 127.12, "위례성(서울 풍납토성 부근, 백제 첫 도읍)"),
    "p-bak-hyeokgeose": (35.84, 129.21, "경주(신라 도읍)"),
    "p-geunchogo": (37.53, 127.12, "한성(서울, 백제 도읍)"),
    "p-gimsuro": (35.23, 128.88, "김해(금관가야)"),
    "p-jangsu": (39.02, 125.75, "평양(427년에 옮긴 고구려 도읍)"),
    "p-gwanggaeto": (41.13, 126.18, "국내성(중국 지안, 고구려 도읍)"),
    "p-isabu": (35.84, 129.21, "경주(신라 도읍)"),
    "p-baekgyeol": (35.84, 129.21, "경주(신라 도읍)"),
    "p-eulji-mundeok": (39.02, 125.75, "평양(고구려 도읍)"),
    "p-jinheung": (35.84, 129.21, "경주(신라 도읍)"),
    "p-ureuk": (35.73, 128.26, "고령(대가야)"),
    "p-muryeong": (36.46, 127.12, "웅진(공주, 백제 도읍)"),
    "p-seondeok": (35.84, 129.21, "경주(신라 도읍)"),
    "p-taejong-muyeol": (35.84, 129.21, "경주(신라 도읍)"),
    "p-uija": (36.28, 126.91, "사비(부여, 백제 도읍)"),
    "p-gyebaek": (36.28, 126.91, "사비(부여, 백제 도읍)"),
    "p-gwanchang": (35.84, 129.21, "경주(신라 도읍)"),
    "p-gim-yusin": (35.84, 129.21, "경주(신라 도읍)"),
    # 글에 활동지가 분명히 나오는 사람 (대체로 확실, '대략'은 추정)
    "p-jang-bogo": (34.31, 126.75, "완도 청해진"),
    "p-dae-joyeong": (43.37, 128.2, "동모산(중국 둔화 부근, 발해 첫 도읍)"),
    "p-gim-yunhu": (37.17, 127.23, "처인성(용인)"),
    "p-jinul": (35.0, 127.27, "순천 송광사"),
    "p-ilyeon": (36.24, 128.66, "군위 인각사"),
    "p-i-hwang": (36.73, 128.84, "안동 도산"),
    "p-sin-saimdang": (37.75, 128.88, "강릉"),
    "p-im-kkeokjeong": (38.4, 125.9, "황해도(대략)"),
    "p-hwang-jini": (37.97, 126.55, "개성"),
    "p-gwak-jaeu": (35.32, 128.26, "의령"),
    "p-jo-heon": (36.1, 127.49, "금산"),
    "p-gim-simin": (35.19, 128.08, "진주성"),
    "p-nongae": (35.19, 128.08, "진주"),
    "p-i-sunsin": (34.75, 128.43, "한산도 앞바다"),
    "p-gwon-yul": (37.6, 126.82, "행주산성"),
    "p-an-yongbok": (35.2, 129.08, "부산 동래"),
    "p-gim-mandeok": (33.51, 126.52, "제주"),
    "p-jeong-yakyong": (34.64, 126.77, "강진(오래 머문 곳)"),
    "p-hong-gyeongnae": (39.69, 125.21, "평안도 정주 부근"),
    "p-choe-jeu": (35.84, 129.21, "경주"),
    "p-jeon-bongjun": (35.57, 126.86, "고부(정읍)"),
    "p-an-junggeun": (45.76, 126.63, "하얼빈"),
    "p-sin-dolseok": (36.41, 129.37, "영덕"),
    "p-yu-gwansun": (36.76, 127.3, "천안 아우내 장터"),
    "p-i-hoeyeong": (42.28, 125.75, "만주 삼원보(대략)"),
    "p-i-sangnyong": (42.28, 125.75, "만주 삼원보(대략)"),
    "p-hong-beomdo": (42.9, 129.8, "봉오동(대략)"),
    "p-gim-jwajin": (42.47, 128.98, "청산리(대략)"),
    "p-ji-cheongcheon": (29.56, 106.55, "충칭(한국광복군)"),
    "p-gim-gu": (31.22, 121.48, "상하이(임시 정부)"),
    "p-i-bongchang": (31.22, 121.48, "상하이"),
    "p-yun-bonggil": (31.27, 121.48, "상하이 훙커우 공원"),
    "p-na-seokju": (31.22, 121.48, "상하이"),
    "p-jo-maria": (31.22, 121.48, "상하이"),
    "p-jeong-jeonghwa": (31.22, 121.48, "상하이(임시 정부)"),
    "p-nam-jahyeon": (43.84, 126.55, "만주(대략)"),
    "p-yun-dongju": (42.62, 129.38, "북간도 명동촌(대략)"),
    "p-choe-yongsin": (37.32, 126.83, "샘골(안산)"),
    "p-jang-gi-ryeo": (35.1, 129.04, "부산"),
    "p-u-jangchun": (35.2, 129.08, "부산"),
    "p-baek-namjun": (40.71, -74.0, "뉴욕(대략)"),
}

# ── 링크 관계(rel) 정리 (Claude 검증, 2026-12-08) ─────────────────────
# 옛 인물→사건 목록은 관계 이름이 없어 모두 took_part(함께했어요)로 옮긴 뒤 여기서 바꾼다.
REL_FIX = {
    "led": [("p-dangun", "e-gojoseon-founding-2333"), ("p-jumong", "e-goguryeo-founding-37bc"),
            ("p-onjo", "e-baekje-founding-18bc"), ("p-bak-hyeokgeose", "e-silla-founding-57bc"),
            ("p-geunchogo", "e-pyeongyang-371"), ("p-gimsuro", "e-gaya-founding-42"),
            ("p-jangsu", "e-pyeongyang-move-427"), ("p-isabu", "e-usanguk-512"), ("p-isabu", "e-daegaya-562"),
            ("p-eulji-mundeok", "e-salsu-612"), ("p-jinheung", "e-hangang-553"), ("p-jinheung", "e-daegaya-562"),
            ("p-taejong-muyeol", "e-baekje-fall-660"), ("p-gyebaek", "e-hwangsanbeol-660"),
            ("p-gim-yusin", "e-hwangsanbeol-660"), ("p-munmu", "e-samguk-unification-676"),
            ("p-dae-joyeong", "e-balhae-698"), ("p-jang-bogo", "e-cheonghaejin-828"),
            ("p-wang-geon", "e-goryeo-unification-936"), ("p-seohui", "e-seohui-talk-993"),
            ("p-gang-gamchan", "e-gwiju-1019"), ("p-yun-gwan", "e-yungwan-9seong-1107"),
            ("p-jeong-jungbu", "e-mushin-1170"), ("p-gim-yunhu", "e-cheoinseong-1232"),
            ("p-gongmin", "e-gongmin-reform-1356"), ("p-mun-ikjeom", "e-cotton-1363"),
            ("p-choe-yeong", "e-hongsan-1376"), ("p-taejo", "e-wihwado-1388"), ("p-taejo", "e-joseon-founding-1392"),
            ("p-taejong", "e-first-princes-1398"), ("p-i-jongmu", "e-daemado-1419"), ("p-sejo", "e-gyeyu-1453"),
            ("p-sejo", "e-danjong-yeongwol-1457"), ("p-jo-heon", "e-geumsan-1592"), ("p-gim-simin", "e-jinju-1592"),
            ("p-i-sunsin", "e-hansando-1592"), ("p-i-sunsin", "e-myeongnyang-1597"), ("p-gwon-yul", "e-haengju-1593"),
            ("p-an-yongbok", "e-ulleungdo-1693"), ("p-gim-mandeok", "e-jeju-famine-1795"),
            ("p-hong-gyeongnae", "e-hongkyeongnae-1811"), ("p-gojong", "e-daehan-empire-1897"),
            ("p-gojong", "e-hague-1907"), ("p-jeon-bongjun", "e-donghak-1894"), ("p-gim-okgyun", "e-gapsin-1884"),
            ("p-ji-seogyeong", "e-jongdu-1879"), ("p-an-junggeun", "e-harbin-1909"),
            ("p-son-byeonghui", "e-samil-1919"), ("p-yu-gwansun", "e-ainae-1919"),
            ("p-hong-beomdo", "e-bongodong-1920"), ("p-gim-jwajin", "e-cheongsanri-1920"),
            ("p-ji-cheongcheon", "e-liberation-army-1940"), ("p-gim-gu", "e-liberation-army-1940"),
            ("p-i-bongchang", "e-ibongchang-1932"), ("p-yun-bonggil", "e-yun-bonggil-1932"),
            ("p-na-seokju", "e-dongyang-1926")],
    "made": [("p-jangsu", "e-gwanggaeto-stele-414"), ("p-seondeok", "e-cheomseongdae-632"),
             ("p-gim-busik", "e-samguk-sagi-1145"), ("p-uicheon", "e-cheontae-1097"),
             ("p-choe-museon", "e-hwatong-1377"), ("p-sejong", "e-hunminjeongeum-1446"),
             ("p-jang-yeongsil", "e-jagyeongnu-1434"), ("p-i-cheon", "e-jagyeongnu-1434"),
             ("p-heo-jun", "e-donguibogam-1610"), ("p-jeongjo", "e-gyujanggak-1776"),
             ("p-jeong-seon", "e-ingwangjesaekdo-1751"), ("p-gim-jeongho", "e-daedongyeojido-1861"),
             ("p-choe-jeu", "e-donghak-1860"), ("p-seo-jaepil", "e-independent-newspaper-1896"),
             ("p-an-changho", "e-sinminhoe-1907"), ("p-bang-jeonghwan", "e-eorinal-1922"),
             ("p-sin-chaeho", "e-doksasinron-1908"), ("p-i-hoeyeong", "e-sinheung-1911"),
             ("p-na-un-gyu", "e-arirang-1926"), ("p-jang-gi-ryeo", "e-bokeum-hospital-1951"),
             ("p-yu-ilhan", "e-yuhan-1926")],
}
# '함께했어요'가 사실과 맞지 않던 링크 → 사실에 맞는 관계로 (사용자 결정 2026-12-08: 빼지 말고 잇는 방식을 늘림)
# 값: (새 rel, note) — rel이 None이면 근거가 없어 뺀다
LINK_FIX = {
    ("p-gwanggaeto", "e-gwanggaeto-stele-414"): ("honored_in", "414년 아들 장수왕이 아버지의 업적을 새겨 세운 비석"),
    ("p-myeongseong-hwanghu", "e-daehan-empire-1897"): ("honored_in", "1895년에 세상을 떠났고, 1897년 대한제국을 세울 때 '황후'로 올려짐"),
    ("p-jeon-hyeongpil", "e-hunminjeongeum-1446"): ("kept", "훈민정음을 만든 뜻과 원리를 적은 『훈민정음 해례본』을 모아 지킴"),
    ("p-ureuk", "e-daegaya-562"): (None, "대가야가 합쳐지기 전에 신라로 감 → 가야 사람(from), 신라에 힘을 보탬(served)으로 이음"),
    ("p-uija", "e-hwangsanbeol-660"): ("in_reign", "의자왕 때의 싸움. 싸움터에서 백제군을 이끈 사람은 계백"),
    ("p-choe-yeong", "e-wihwado-1388"): ("opposed", "요동 정벌을 이끌었고, 이성계의 회군에 맞서다 물러남"),
    ("p-saengyuksin", "e-danjong-restoration-1456"): ("related", "복위 시도가 실패한 뒤 벼슬을 하지 않고 단종에 대한 의리를 지킨 여섯 사람"),
    ("p-gim-hongdo", "e-gyujanggak-1776"): ("served", "1804년에 규장각 차비대령화원이 됨(한국민족문화대백과사전 「김홍도」)"),
    ("p-bak-jega", "e-gyujanggak-1776"): ("served", "1779년부터 규장각 검서관으로 책을 바로잡고 펴냄"),
    ("p-gim-byeongyeon", "e-hongkyeongnae-1811"): ("related", "할아버지 김익순이 홍경래의 난 때 항복한 일로 집안이 어려워짐"),
    ("p-samyeong", "e-haengju-1593"): (None, "행주 싸움 승병은 처영이 이끎. 사명 대사가 함께했다는 기록을 찾지 못해 뺌"),
    ("p-choe-ikhyeon", "e-eulsa-1905"): ("opposed", "을사늑약에 반대하고 의병을 일으킴"),
    ("p-gim-gu", "e-moscow-conference-1945"): ("opposed", "회의에서 정한 신탁 통치에 반대함"),
    ("p-i-bongchang", "e-provisional-government-1919"): ("served", "1931년 임시 정부의 한인 애국단에 들어가 활동"),
    ("p-jo-maria", "e-provisional-government-1919"): ("served", "상하이에서 임시 정부 독립운동가 가족들을 돌봄"),
    ("p-i-jungseop", "e-korean-war-1950"): ("lived_through", "전쟁 때 피란을 다니며 그림을 그림"),
    ("p-danjong", "e-gyeyu-1453"): ("lived_through", "계유정난으로 삼촌 수양대군에게 임금 자리를 빼앗김"),
}
LINK_SOURCE = {
    ("p-gim-hongdo", "e-gyujanggak-1776"): {"title": "한국민족문화대백과사전 「김홍도」", "url": "https://encykorea.aks.ac.kr/Article/E0011079"},
}
# 사실은 맞지만 연도 검사에 걸리는 링크: 설명을 붙여 경고로만
LINK_NOTE = {
    ("p-gim-yusin", "e-samguk-unification-676"): "삼국 통일 전쟁을 이끌고 673년에 세상을 떠남. 통일 완성(676) 전",
}
# 새 링크: 나라를 세우고 다스린 임금 (교과서 기본 사실)
NEW_LINKS = {
    "founded": [("p-dangun", "n-gojoseon"), ("p-jumong", "n-goguryeo"), ("p-onjo", "n-baekje"),
                ("p-bak-hyeokgeose", "n-silla"), ("p-gimsuro", "n-gaya"), ("p-dae-joyeong", "n-balhae"),
                ("p-wang-geon", "n-goryeo"), ("p-taejo", "n-joseon"), ("p-gojong", "n-korean-empire")],
    "ruled": [("p-geunchogo", "n-baekje"), ("p-muryeong", "n-baekje"), ("p-uija", "n-baekje"),
              ("p-jangsu", "n-goguryeo"), ("p-gwanggaeto", "n-goguryeo"), ("p-jinheung", "n-silla"),
              ("p-seondeok", "n-silla"), ("p-taejong-muyeol", "n-silla"), ("p-munmu", "n-silla"),
              ("p-gongmin", "n-goryeo"), ("p-jeongjong", "n-joseon"), ("p-taejong", "n-joseon"),
              ("p-sejong", "n-joseon"), ("p-munjong", "n-joseon"), ("p-danjong", "n-joseon"), ("p-sejo", "n-joseon"),
              ("p-yeongjo", "n-joseon"), ("p-jeongjo", "n-joseon"), ("p-gojong", "n-joseon")],
    "from": [("p-ureuk", "n-gaya")],
    "served": [("p-ureuk", "n-silla")],
}
# 링크 대신(또는 링크와 함께) 가릴 말로 잇기
HIDDEN_ADD = {
    "p-gwanggaeto": [("광개토 대왕릉비", "e-gwanggaeto-stele-414")],
    "p-jeon-hyeongpil": [("훈민정음 해례본", "e-hunminjeongeum-1446")],
    "p-bak-jega": [("규장각", "e-gyujanggak-1776")],
    "p-i-jungseop": [("6·25 전쟁", "e-korean-war-1950")],
}

MODELS = {"cheomseongdae", "dabotap", "stbasil", "notredame"}

report = []


def note(msg):
    report.append(msg)


# ── 기간 글 → 숫자 ─────────────────────────────────────────────────────
def parse_point(s, end):
    s = s.strip()
    if s in ("현재", ""):
        return None
    bc = s.startswith("기원전")
    m = re.search(r"(\d+)\s*년", s)
    if m:
        y = int(m.group(1))
        return -y if bc else y
    m = re.search(r"(\d+)\s*세기", s)
    if m:
        c = int(m.group(1))
        # 세기의 처음·끝 (기원전 c세기는 -c*100 ~ -(c-1)*100-1, 시간 순서로)
        lo, hi = ((c - 1) * 100 + 1, c * 100) if not bc else (-c * 100, -(c - 1) * 100 - 1)
        if "초" in s:
            hi = lo + 29
        elif "중반" in s or "중엽" in s:
            lo, hi = lo + 30, lo + 69
        elif "말" in s:
            lo = hi - 29
        return hi if end else lo
    return None


def parse_period(text):
    a, _, b = text.partition("~")
    a = re.sub(r"\(.*?\)", "", a)
    b = re.sub(r"\(.*?\)", "", b)
    return parse_point(a, False), parse_point(b, True)


# ── 지구본 영토에서 나라 자리 계산 ────────────────────────────────────
def ring_area_centroid(ring):
    a = cx = cy = 0.0
    for i in range(len(ring) - 1):
        x0, y0 = ring[i][0], ring[i][1]
        x1, y1 = ring[i + 1][0], ring[i + 1][1]
        cr = x0 * y1 - x1 * y0
        a += cr
        cx += (x0 + x1) * cr
        cy += (y0 + y1) * cr
    if abs(a) < 1e-12:
        return 0.0, ring[0][0], ring[0][1]
    return abs(a) / 2, cx / (3 * a), cy / (3 * a)


def polys_of(geom):
    return geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]


def territory_points():
    """qid → (가장 넓은 조각의 대표점 lat, lng, 그 해). 영토 자료에서 계산."""
    best = {}
    feats = []
    man = load(os.path.join(ROOT, "data", "manifest.json"))
    for ch in man["chunks"]:
        for f in load(os.path.join(ROOT, "data", ch["file"]))["features"]:
            if f["properties"].get("type") == "POLITY" and f["properties"].get("qid"):
                feats.append(f)
    kg = load(os.path.join(ROOT, "data", "korea", "korea.geojson"), {"features": []})
    for f in kg["features"]:
        if f["properties"].get("qid"):
            feats.append(f)
    for f in feats:
        q = f["properties"]["qid"]
        geom = f["geometry"]
        if not geom:
            continue
        for poly in polys_of(geom):
            if not poly:
                continue
            area, x, y = ring_area_centroid(poly[0])
            if area > best.get(q, (0,))[0]:
                best[q] = (area, poly, geom, f["properties"].get("from"))
    out = {}
    for q, (area, poly, geom, yr) in best.items():
        _, x, y = ring_area_centroid(poly[0])
        if not point_in_geom(x, y, {"type": "Polygon", "coordinates": poly}):
            xs = [p[0] for p in poly[0]]
            ys = [p[1] for p in poly[0]]
            cand = []
            for i in range(1, 20):
                for j in range(1, 20):
                    px = min(xs) + (max(xs) - min(xs)) * i / 20
                    py = min(ys) + (max(ys) - min(ys)) * j / 20
                    if point_in_geom(px, py, {"type": "Polygon", "coordinates": poly}):
                        cand.append(((px - x) ** 2 + (py - y) ** 2, px, py))
            if cand:
                _, x, y = min(cand)
        out[q] = (round(y, 2), round(x, 2), yr)
    return out


# ── 옛 형식 보존용 나머지 ───────────────────────────────────────────────
def snapshot(items, key, derived_keys):
    order, extra, keys = [], {}, {}
    for it in items:
        k = it[key]
        order.append(k)
        keys[k] = list(it.keys())
        extra[k] = {f: v for f, v in it.items() if f not in derived_keys}
        if "sources" in it and "sources" in derived_keys:
            extra[k]["__orig_sources"] = it["sources"]
        if "evidence" in it and "evidence" in derived_keys:
            extra[k]["__orig_sources"] = it["evidence"]
    return {"order": order, "keys": keys, "extra": extra}


def base(cid, typ, name, when, where, kid, sources, more, reviewed, review_note, tags=None):
    return {
        "id": cid, "type": typ, "name_ko": name, "when": when, "where": where, "kid_text": kid,
        "hidden": [], "images": [], "links": [], "tags": tags or [],
        "sources": [norm_source(s) for s in sources or []], "more": more or [],
        "reviewed": bool(reviewed), "review_note": review_note,
    }


def main():
    force = "--force" in sys.argv
    if os.path.exists(os.path.join(CARDS, "events.json")) and not force:
        sys.exit("content/cards/events.json 이 이미 있어요. 덮어쓰려면 --force")

    world_ev = load(os.path.join(C, "events.json"))
    korea_ev = load(os.path.join(C, "korea", "events.json"))
    people = load(os.path.join(C, "korea", "people.json"))
    descs = load(os.path.join(C, "descriptions.json"))
    quiz = load(os.path.join(C, "quiz", "countries.json"))
    marks = load(os.path.join(C, "landmarks.json"))
    keras = load(os.path.join(C, "korea", "eras.json"))
    eras = keras["eras"]

    def era_of(y):
        for e in eras:
            if y is not None and e["from"] <= y <= e["to"]:
                return e["id"]
        return None

    merged = {lm["event"]: "l-" + lm["id"] for lm in marks if lm.get("event")}
    ev_by = {e["id"]: e for e in world_ev + korea_ev}

    # ── 사건 ──
    events = []
    korea_set = {e["id"] for e in korea_ev}
    globe_korea = set(keras.get("globe_events", []))
    for e in world_ev + korea_ev:
        if e["id"] in merged:
            continue
        tags = []
        if e["id"] in korea_set or e["id"] in globe_korea:
            er = era_of(e["year"])
            if er:
                tags.append("era:" + er)
        if e["id"] in korea_set:
            tags.append("page:korea")
        reg = "korea" if e["id"] in korea_set else region_of(e["lat"], e["lng"])
        events.append(base(
            e["id"], "event", e["name_ko"],
            {"from": e["year"], "to": e["year"], "text": year_text(e["year"]), "basis": None},
            {"lat": e["lat"], "lng": e["lng"], "region": reg, "text": None},
            e["kid_text"], e.get("sources"), e.get("more"), e.get("reviewed"), e.get("review_note"), tags))

    # ── 장소 ──
    places = []
    for lm in marks:
        built = lm["kind"] == "built"
        tags = []
        aliases = [lm["event"]] if lm.get("event") else []
        if built and lm["region"] == "korea":
            er = era_of(lm["year"])
            if er:
                tags.append("era:" + er)
        c = base(
            "l-" + lm["id"], "place", lm["name"],
            ({"from": lm["year"], "to": lm["year"], "text": lm["yearText"], "basis": lm["yearBasis"]} if built else None),
            {"lat": lm["lat"], "lng": lm["lon"], "region": lm["region"], "text": None},
            lm["line"], lm.get("sources"), [], lm.get("reviewed"), lm.get("check"), tags)
        pic = f"app/landmarks/cand/{lm['id']}.webp"
        if os.path.exists(os.path.join(ROOT, pic)):
            c["images"] = [{"src": pic, "main": True, "kind": "illustration",
                            "made": {"year": 2026, "text": "Flow로 만든 장난감 모형 그림"}, "after": True,
                            "caption": lm["name"], "license": "own", "face": None, "use": ["gallery", "sticker"]}]
        c.update({"kind": lm["kind"], "fact": lm.get("fact"), "note": lm.get("note"),
                  "place_text": lm.get("place"), "iso": lm.get("iso"),
                  "model": f"app/models/{lm['id']}.glb" if lm["id"] in MODELS else None,
                  "aliases": aliases})
        if aliases:
            ev = ev_by[aliases[0]]
            if ev["kid_text"] != lm["line"]:
                note(f"- 장소로 합친 {aliases[0]}: 사건 글과 장소 글이 달라요. 장소 글을 남겼어요.")
            if ev["year"] != lm["year"]:
                note(f"- 장소로 합친 {aliases[0]}: 사건 연도 {ev['year']}와 장소 연도 {lm['year']}가 달라요. 장소 연도를 썼어요.")
            for s in ev.get("sources") or []:
                ns = norm_source(s)
                if ns["url"] and ns["url"] not in {x["url"] for x in c["sources"]}:
                    c["sources"].append(ns)
            for m in ev.get("more") or []:
                c["more"].append(m)
            if not ev.get("reviewed") and lm.get("reviewed"):
                note(f"- {aliases[0]}: 사건은 검토 전, 장소는 검토 끝이에요. 장소 표시를 따랐어요.")
        places.append(c)

    # ── 인물 ──
    persons = []
    defaulted, empty_where = [], []
    for p in people:
        tags = ["era:" + p["era"]] + ["song:" + s for s in p.get("songs", [])] + ["page:korea"]
        seat = PERSON_SEAT.get(p["id"]) or ERA_SEAT.get(p["era"])
        where = {"lat": seat[0], "lng": seat[1], "region": region_of(seat[0], seat[1]), "text": seat[2]} if seat else None
        (empty_where if not seat else (defaulted if p["id"] not in PERSON_SEAT else [])).append(f"{p['name_ko']}({p['id']})")
        c = base(p["id"], "person", p["name_ko"],
                 {"from": p.get("born"), "to": p.get("died"), "text": p["life"], "basis": None},
                 where, p["kid_text"], p.get("sources"), p.get("more"), p.get("reviewed"), p.get("review_note"), tags)
        links = []
        for eid in p.get("events", []):
            if eid in merged:
                links.append({"to": merged[eid], "rel": "built"})
            else:
                links.append({"to": eid, "rel": "took_part"})
        relmap = {(pid, to): rel for rel, pairs in REL_FIX.items() for pid, to in pairs}
        kept = []
        for ln in links:
            key = (p["id"], ln["to"])
            ln["rel"] = relmap.get(key, ln["rel"])
            if key in LINK_FIX:
                rel, why = LINK_FIX[key]
                if rel is None:
                    note(f"- 링크를 뺐어요: {p['name_ko']} → {ln['to']} ({why})")
                    continue
                ln["rel"], ln["note"] = rel, why
            if key in LINK_NOTE:
                ln["note"] = LINK_NOTE[key]
            if key in LINK_SOURCE:
                ln["source"] = LINK_SOURCE[key]
            kept.append(ln)
        links = kept
        for rel, pairs in NEW_LINKS.items():
            links += [{"to": to, "rel": rel} for pid, to in pairs if pid == p["id"]]
        c["links"] = links
        if p.get("pic"):  # 당대 그림이 없으면 Flow 그림을 대표로 (사용자 결정 2026-12-08)
            c["images"] = [{"src": p["pic"], "main": True, "kind": "illustration",
                            "made": {"year": 2026, "text": "Flow로 만든 그림"}, "after": True,
                            "caption": p["name_ko"], "license": "own", "face": p.get("face"),
                            "use": ["gallery", "coloring", "sticker"]}]
        c.update({"hanja": p.get("hanja"), "role": p.get("role"), "members": p.get("members")})
        persons.append(c)
    note(f"- 인물 활동지를 시대 도읍 기본값으로 채운 사람 {len(defaulted)}명. 분명히 다른 곳에서 활동한 사람은 손으로 고쳐야 해요.")
    note(f"- 인물 활동지를 비워 둔 사람 {len(empty_where)}명: " + ", ".join(empty_where)) if empty_where else None
    note(f"- 삼국 시대 인물과, 글에 활동지가 분명한 사람 {len(PERSON_SEAT)}명은 손으로 정했어요(PERSON_SEAT). 나머지는 시대 도읍 기본값.")

    # ── 나라 ──
    terr = territory_points()
    nations, by_qid = [], {}
    for d in descs:
        slug = NATION_SLUG[d["qid"]]
        f, t = parse_period(d["period"])
        tp = terr.get(d["qid"])
        where = ({"lat": tp[0], "lng": tp[1], "region": region_of(tp[0], tp[1]), "text": "영토 가운데(지구본 영토로 계산)"}
                 if tp else None)
        if not tp:
            note(f"- 나라 {d['name_ko']}({d['qid']}): 지구본 영토가 없어 자리를 비워 뒀어요.")
        if f is None:
            note(f"- 나라 {d['name_ko']}: 기간 '{d['period']}'에서 시작 해를 못 읽었어요.")
        more = list(d.get("more") or [])
        if d.get("wiki_ko"):
            more.append({"title": f"{d['name_ko']} (위키백과)", "url": d["wiki_ko"], "kind": "wiki", "note": None})
        c = base("n-" + slug, "nation", d["name_ko"],
                 {"from": f, "to": t, "text": d["period"],
                  "basis": "기간 글(period)에서 읽은 숫자. '무렵'·세기는 대략" if re.search(r"무렵|세기", d["period"]) else None},
                 where, d["kid_text"], d.get("evidence"), more, d.get("reviewed"), d.get("review_note"))
        c.update({"qids": [d["qid"]], "iso": None, "capital_ko": None, "period": d["period"],
                  "influence_note": d.get("influence_note"), "lineage": None})
        nations.append(c)
        by_qid[d["qid"]] = c
    for q in quiz["countries"]:
        slug, qids = ISO_NATION[q["iso"]]
        lat, lng = q["center"]
        hit = next((by_qid[x] for x in qids if x in by_qid), None)
        if hit:
            hit["iso"] = q["iso"]
            hit["capital_ko"] = q["capital_ko"]
            hit["qids"] = sorted(set(hit["qids"]) | set(qids), key=lambda x: (x not in hit["qids"], x))
            hit["where"] = {"lat": lat, "lng": lng, "region": region_of(lat, lng), "text": "나라 가운데(대략)"}
            note(f"- {q['name_ko']}: 역사 나라 설명과 퀴즈 나라를 한 카드로 합쳤어요. 카드 글은 나라 설명 글이고, "
                 f"퀴즈 글은 옛 퀴즈 파일에만 남아요: \"{q['kid_text']}\"")
            continue
        c = base("n-" + slug, "nation", q["name_ko"], None,
                 {"lat": lat, "lng": lng, "region": region_of(lat, lng), "text": "나라 가운데(대략)"},
                 q["kid_text"], [], [], False, "퀴즈 나라 자료에서 옮김. 검토 표시가 없던 항목이에요.")
        c.update({"qids": qids, "iso": q["iso"], "capital_ko": q["capital_ko"], "period": None,
                  "influence_note": None, "lineage": None})
        nations.append(c)
    for nid, lin in LINEAGE.items():
        next(n for n in nations if n["id"] == nid)["lineage"] = lin

    # ── 가릴 말 후보(다른 카드 이름이 글에 그대로 나오면) ──
    all_cards = events + persons + nations + places
    names = sorted(((c["name_ko"], c["id"]) for c in all_cards if len(c["name_ko"]) >= 2),
                   key=lambda x: -len(x[0]))
    hangul = re.compile(r"[가-힣]")
    by_id = {c["id"]: c for c in all_cards}

    def same_time(nm, cid, card):
        """오늘의 나라 이름(몽골)이 옛 글에 나오면 그때의 나라(몽골 제국)를 가리키게."""
        tgt = by_id[cid]
        w0 = card.get("when") or {}
        lo = w0.get("from") if w0.get("from") is not None else w0.get("to")
        hi = w0.get("to") if w0.get("to") is not None else lo
        if lo is None:
            er = next((t[4:] for t in card.get("tags", []) if t.startswith("era:")), None)
            e = next((e for e in eras if e["id"] == er), None)
            lo, hi = (e["from"], e["to"]) if e else (None, None)
        if tgt["type"] != "nation" or tgt.get("when") or lo is None:
            return cid
        for n in nations:
            w = n.get("when") or {}
            if (n["name_ko"].startswith(nm + " ") or n["name_ko"].startswith(nm + "(")) and \
                    w.get("from") is not None and w["from"] <= hi and lo <= (w.get("to") or 9999):
                return n["id"]
        return cid
    filled = 0
    for c in all_cards:
        text, taken, hid = c["kid_text"], [], []
        for nm, cid in names:
            if cid == c["id"] or len(hid) >= 3:
                continue
            i = text.find(nm)  # 화면과 검사는 처음 나오는 자리를 가린다
            before = text[i - 1] if i > 0 else ""
            if i >= 0 and not hangul.match(before) and not any(a < i + len(nm) and i < b for a, b in taken):
                taken.append((i, i + len(nm)))
                hid.append({"text": nm, "to": same_time(nm, cid, c)})
        for ht, hto in HIDDEN_ADD.get(c["id"], []):
            i = text.find(ht)
            if i >= 0:
                hid = [h for h in hid if not (text.find(h["text"]) < i + len(ht) and i < text.find(h["text"]) + len(h["text"]))]
                hid.append({"text": ht, "to": hto})
        hid = hid[:3] if len(hid) <= 3 else sorted(hid, key=lambda h: h["to"] in [t for _, t in HIDDEN_ADD.get(c["id"], [])], reverse=True)[:3]
        c["hidden"] = sorted(hid, key=lambda h: text.find(h["text"]))
        filled += bool(hid)
    note(f"- 가릴 말 후보를 자동으로 고른 카드 {filled}/{len(all_cards)}장. 나머지는 손으로 채워요.")

    # ── 쓰기 ──
    save(os.path.join(CARDS, "events.json"), events)
    save(os.path.join(CARDS, "people.json"), persons)
    save(os.path.join(CARDS, "nations.json"), nations)
    save(os.path.join(CARDS, "places.json"), places)
    save(os.path.join(CARDS, "tags.json"), {
        "note": "카드 tags에 쓸 수 있는 말. era:는 content/korea/eras.json의 id를 그대로 쓴다.",
        "prefixes": {"era": "한국사 시대", "song": "노래(100명, 40명)", "page": "지금 그 화면에 나오는 것(옮기는 동안)"},
        "values": {"song": ["100", "40"], "page": ["korea"]},
    })
    # 장소로 합친 사건은 글(kid_text)만 장소 카드에서 받는다
    lw = snapshot(world_ev, "id", {"id", "name_ko", "year", "lat", "lng", "kid_text", "sources", "reviewed",
                                   "review_note", "more"})
    for e in world_ev:
        if e["id"] in merged:
            lw["extra"][e["id"]] = {f: v for f, v in e.items() if f not in ("id", "kid_text")}
    save(os.path.join(LEGACY, "events.json"), lw)
    save(os.path.join(LEGACY, "korea-events.json"), snapshot(korea_ev, "id",
         {"id", "name_ko", "year", "lat", "lng", "kid_text", "sources", "reviewed", "review_note", "more"}))
    save(os.path.join(LEGACY, "korea-people.json"), snapshot(people, "id",
         {"id", "name_ko", "hanja", "life", "era", "role", "songs", "kid_text", "events", "sources", "more",
          "review_note", "reviewed", "pic", "face", "born", "died", "members"}))
    save(os.path.join(LEGACY, "descriptions.json"), snapshot(descs, "qid",
         {"qid", "name_ko", "period", "kid_text", "wiki_ko", "influence_note", "reviewed", "more", "review_note",
          "evidence"}))
    lq = snapshot(quiz["countries"], "iso", {"iso", "name_ko", "capital_ko", "kid_text", "center"})
    for q in quiz["countries"]:
        if any(x in by_qid for x in ISO_NATION[q["iso"]][1]):
            lq["extra"][q["iso"]]["kid_text"] = q["kid_text"]
            lq["extra"][q["iso"]]["center"] = q["center"]
    lq["top"] = {k: v for k, v in quiz.items() if k != "countries"}
    lq["top_keys"] = list(quiz.keys())
    save(os.path.join(LEGACY, "quiz-countries.json"), lq)
    ll = snapshot(marks, "id", {"id", "name", "place", "iso", "region", "lat", "lon", "kind", "year", "yearText",
                                "yearBasis", "fact", "note", "line", "sources", "reviewed", "check", "event"})
    for lm in marks:  # 사건에서 들어온 근거는 옛 랜드마크 파일에 넣지 않는다
        if lm.get("event"):
            own = {norm_source(x)["url"] for x in lm.get("sources") or []}
            ll["extra"][lm["id"]]["__event_only_urls"] = sorted(
                {norm_source(x)["url"] for x in ev_by[lm["event"]].get("sources") or []} - own)
    save(os.path.join(LEGACY, "landmarks.json"), ll)
    with open(os.path.join(LEGACY, "MIGRATION-REPORT.md"), "w", encoding="utf-8") as f:
        f.write("# 카드 옮기기 보고 (migrate_cards.py)\n\n손으로 확인할 것.\n\n" + "\n".join(report) + "\n")
    print(f"사건 {len(events)}, 인물 {len(persons)}, 나라 {len(nations)}, 장소 {len(places)}")
    print("\n".join(report))


if __name__ == "__main__":
    main()
