#!/usr/bin/env python3
"""한국사 영토 오버레이(korea.geojson) 생성기.

원칙
- 남의 지도를 따라 그리지 않는다. 각 경계는 SOURCES.md에 적은 문헌 서술
  ("아산만에서 죽령·조령을 거쳐 평해", "대동강 하구~중화~상원~곡산~원산만" 등)을
  지명 기준점(ANCHORS)의 순서로 옮긴 것이다.
- 기준점 좌표는 도시·강 하구·고개의 공개된 지리 사실에서 대략(소수 2자리) 잡았다.
- 이웃한 두 나라는 같은 기준점 이름을 공유하므로 경계선이 정확히 겹친다.

실행: python3 build_korea.py  → 같은 폴더에 korea.geojson 생성 + 검증 결과 출력
"""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))

# ---------------------------------------------------------------------------
# 1. 기준점 (경도, 위도)  — NOTES.md에 같은 표가 있다
# ---------------------------------------------------------------------------
A = {
    # --- 요동반도 해안 ---
    "LIAO_MOUTH": (122.23, 40.67),   # 요하 하구(잉커우)
    "GAIZHOU_C": (122.10, 40.35),    # 개주(개현) 해안
    "WAFANG_C": (121.55, 39.75),     # 와방점 해안
    "LUSHUN_C": (121.25, 38.85),     # 여순(요동반도 끝)
    "DALIAN_E": (121.75, 39.05),     # 대련 동쪽
    "ZHUANGHE_C": (122.95, 39.65),   # 장하 해안
    "DONGGANG_C": (123.70, 39.85),   # 동항 해안
    # --- 한반도 서해안(북→남) ---
    "YALU_MOUTH": (124.30, 39.85),   # 압록강 하구
    "CHEOLSAN_C": (124.65, 39.58),   # 철산 해안
    "GWAKSAN_C": (125.05, 39.63),    # 곽산 해안
    "CHEONGCHEON_MOUTH": (125.40, 39.58),  # 청천강(살수) 하구
    "PYEONGWON_C": (125.20, 39.30),  # 평원 해안
    "GWANGRYANG_C": (125.10, 38.95), # 광량만
    "DAEDONG_MOUTH": (125.25, 38.72),# 대동강 하구(남포)
    "EUNYUL_C": (125.05, 38.45),     # 은율 해안
    "JANGSAN_CAPE": (124.73, 38.12), # 장산곶
    "ONGJIN_C": (125.20, 37.88),     # 옹진반도
    "HAEJU_C": (125.70, 37.98),      # 해주만
    "YESEONG_MOUTH": (126.40, 37.82),# 예성강 하구
    "HAN_MOUTH": (126.52, 37.72),    # 한강 하구(강화 북쪽)
    "INCHEON_C": (126.60, 37.45),    # 인천
    "NAMYANG_C": (126.75, 37.18),    # 남양만
    "ASAN_C": (126.88, 36.98),       # 아산만
    "TAEAN_C": (126.15, 36.80),      # 태안반도
    "BORYEONG_C": (126.52, 36.35),   # 보령
    "GEUM_MOUTH": (126.65, 36.00),   # 금강 하구(군산)
    "BYEONSAN_C": (126.47, 35.62),   # 변산
    "YEONGGWANG_C": (126.38, 35.28), # 영광
    "MOKPO_C": (126.35, 34.80),      # 목포
    "HAENAM_C": (126.53, 34.30),     # 해남 땅끝
    # --- 남해안(서→동) ---
    "GANGJIN_C": (126.85, 34.55),    # 강진만
    "GOHEUNG_C": (127.30, 34.52),    # 고흥반도
    "YEOSU_C": (127.70, 34.72),      # 여수
    "SEOMJIN_MOUTH": (127.77, 34.95),# 섬진강 하구(광양만)
    "NAMHAE_C": (127.95, 34.82),     # 남해
    "SACHEON_C": (128.08, 34.95),    # 사천만
    "TONGYEONG_C": (128.42, 34.83),  # 통영
    "GEOJE_C": (128.62, 34.90),      # 거제·창원 해안
    "NAKDONG_MOUTH": (128.95, 35.07),# 낙동강 하구
    "BUSAN_C": (129.10, 35.15),      # 부산
    # --- 동해안(남→북) ---
    "ULSAN_C": (129.40, 35.50),      # 울산
    "HOMIGOT": (129.57, 36.08),      # 영일만 호미곶
    "YEONGDEOK_C": (129.42, 36.42),  # 영덕
    "PYEONGHAE_C": (129.45, 36.73),  # 평해
    "ULJIN_C": (129.42, 36.99),      # 울진
    "SAMCHEOK_C": (129.18, 37.45),   # 삼척(실직)
    "GANGNEUNG_C": (128.92, 37.77),  # 강릉(하슬라·명주)
    "JUMUNJIN_C": (128.83, 37.90),   # 주문진
    "YANGYANG_C": (128.65, 38.08),   # 양양
    "GOSEONG_C": (128.47, 38.40),    # 고성(간성)
    "TONGCHEON_C": (127.98, 38.95),  # 통천
    "HEUPGOK_C": (127.80, 39.00),    # 흡곡
    "ANBYEON_C": (127.62, 39.08),    # 안변(비열홀·등주)
    "WONSAN_C": (127.45, 39.17),     # 원산
    "MUNCHEON_C": (127.38, 39.28),   # 문천·덕원(원산만 안쪽)
    "YONGHEUNG_MOUTH": (127.40, 39.55),  # 용흥강 하구(니하로 비정, 영흥)
    "JEONGPYEONG_C": (127.50, 39.78),# 정평 도련포
    "HAMHEUNG_C": (127.62, 39.83),   # 함흥(흥남)
    "HONGWON_C": (127.95, 40.00),    # 홍원
    "BUKCHEONG_C": (128.40, 40.00),  # 북청(발해 남경)
    "IWON_C": (128.65, 40.28),       # 이원(마운령 아래)
    "DANCHEON_C": (128.95, 40.43),   # 단천
    "SEONGJIN_C": (129.20, 40.66),   # 성진(김책)
    "HWADAE_C": (129.55, 40.85),     # 화대
    "EORANG_C": (129.70, 41.20),     # 어랑(길주 이북)
    "CHEONGJIN_C": (129.80, 41.78),  # 청진
    "NAJIN_C": (130.30, 42.22),      # 나진
    "TUMEN_MOUTH": (130.70, 42.29),  # 두만강 하구
    # --- 연해주 해안 ---
    "POSYET_C": (130.80, 42.65),     # 포시에트
    "VLADIVOSTOK_C": (131.90, 43.10),# 블라디보스토크
    "NAKHODKA_C": (132.90, 42.80),   # 나홋카
    "OLGA_C": (135.30, 43.75),       # 올가
    # --- 압록강(하구→상류) ---
    "SINUIJU": (124.42, 40.08),
    "UIJU": (124.55, 40.20),         # 의주
    "BAKJAKGU": (124.65, 40.32),     # 박작구(압록강 하구 약 130리 위, 대포석하 입구)
    "SUPUNG": (124.95, 40.45),
    "CHANGSEONG": (125.25, 40.48),   # 창성
    "BYEOKDONG": (125.45, 40.62),    # 벽동
    "CHOSAN": (125.80, 40.83),       # 초산
    "WIWON": (126.05, 40.92),        # 위원
    "MANPO": (126.30, 41.15),        # 만포(맞은편 국내성=지안)
    "JASEONG": (126.75, 41.45),      # 자성
    "JUNGGANG": (126.87, 41.78),     # 중강(여연 부근)
    "HUCHANG": (127.50, 41.42),      # 후창
    "HYESAN": (128.18, 41.40),       # 혜산
    "PAEKTU": (128.08, 42.00),       # 백두산
    # --- 두만강(상류→하구) ---
    "MUSAN": (129.20, 42.23),
    "HOERYEONG": (129.75, 42.45),    # 회령
    "JONGSEONG": (129.78, 42.78),    # 종성
    "ONSEONG": (130.00, 42.95),      # 온성
    "GYEONGHEUNG": (130.40, 42.60),  # 경흥
    # --- 청천강 ---
    "ANJU": (125.66, 39.62),
    "GAECHEON": (125.90, 39.70),
    "HUICHEON": (126.27, 40.17),
    # --- 한반도 내륙 ---
    "DEOKCHEON": (126.30, 39.75),
    "YANGDEOK": (126.60, 39.20),
    "MAENGSAN": (126.70, 39.62),
    "YODEOK": (127.03, 39.80),       # 요덕
    "NYEONGWON": (126.55, 39.80),    # 영원
    "UNSAN": (125.80, 40.10),        # 운산
    "SAKJU": (125.05, 40.38),        # 삭주
    "GANGGYE": (126.60, 40.97),      # 강계
    "JANGJIN": (127.25, 40.38),      # 장진
    "NANGNIM_W": (126.60, 40.40),    # 낭림산맥 서쪽
    "HWANGCHO": (127.30, 40.25),     # 황초령
    "MAUN": (128.55, 40.42),         # 마운령
    "YEONGHEUNG_W": (127.15, 39.40), # 영흥 서쪽 산지
    "GAPSAN": (128.29, 41.07),       # 갑산
    "GILJU": (129.33, 40.97),        # 길주
    "BAEKMU": (128.60, 41.50),       # 백무고원
    "PYONGYANG": (125.75, 39.02),
    "JUNGHWA": (125.80, 38.87),      # 중화
    "SANGWON": (126.10, 38.84),      # 상원
    "GOKSAN": (126.67, 38.68),       # 곡산
    "NIHA_W": (127.15, 39.25),       # 곡산~니하 사이 산지
    "SINGYE": (126.53, 38.49),       # 신계(수곡성)
    "YESEONG_UP": (126.45, 38.20),   # 예성강 중류
    "MYEORAK": (125.85, 38.25),      # 멸악산맥
    "CHEOLLYEONG": (127.40, 38.85),  # 철령
    "JABI": (125.95, 38.58),         # 자비령(황주 남쪽, 봉산·서흥 사이) — 1270~1290 고려·원 경계
    "HOEYANG": (127.62, 38.72),      # 회양
    "IMJIN_MOUTH": (126.68, 37.77),  # 임진강·한강 합류(오두산)
    "YEONCHEON": (127.07, 38.10),    # 연천
    "CHEORWON": (127.31, 38.15),     # 철원
    "CHEORWON_N": (127.25, 38.35),   # 철원 북쪽
    "HWACHEON": (127.70, 38.10),     # 화천
    "INJE": (128.17, 38.07),         # 인제
    "ODAESAN": (128.55, 37.80),      # 오대산
    "GANGNEUNG_W": (128.85, 37.60),  # 강릉 서쪽 대관령
    "TAEBAEK": (129.00, 37.20),      # 태백산
    "CHUNCHEON": (127.73, 37.88),    # 춘천
    "HANSEONG": (127.10, 37.53),     # 한성(풍납토성)
    "WONJU": (127.95, 37.35),        # 원주
    "CHUNGJU": (127.93, 36.97),      # 충주(국원성)
    "CHEONAN": (127.15, 36.81),      # 천안
    "JINCHEON": (127.43, 36.85),     # 진천
    "GOESAN": (127.79, 36.81),       # 괴산
    "JORYEONG": (128.07, 36.78),     # 조령
    "JUKRYEONG": (128.43, 36.88),    # 죽령
    "BONGHWA": (128.80, 36.90),      # 봉화
    "CHEONGJU_N": (127.60, 36.75),   # 청주 북쪽
    "CHEONGJU": (127.49, 36.64),     # 청주
    "BOEUN": (127.73, 36.49),        # 보은(삼년산성)
    "SONGNI": (128.00, 36.55),       # 속리산
    "CHUPUNG": (127.99, 36.21),      # 추풍령
    "DEOKYU": (127.75, 35.86),       # 덕유산
    "HAMYANG_W": (127.60, 35.55),    # 함양 서쪽
    "JIRISAN": (127.73, 35.34),      # 지리산
    "HADONG": (127.75, 35.07),       # 하동(섬진강)
    "GEOCHANG_N": (128.10, 35.95),   # 거창 북쪽 가야산 일대
    "GORYEONG_N": (128.35, 35.85),   # 고령 북쪽 낙동강
    "GORYEONG_W": (128.35, 35.75),   # 고령 낙동강 서쪽
    "CHANGNYEONG": (128.44, 35.54),  # 창녕 앞 낙동강
    "SAMNANGJIN": (128.80, 35.38),   # 삼랑진
    "GIMCHEON": (128.15, 36.00),     # 김천(일선군 서쪽)
    "HAPCHEON": (128.16, 35.57),     # 합천(대야성)
    "JINJU_E": (128.15, 35.20),      # 진주 동쪽
    "SANGJU": (128.25, 36.42),       # 상주
    "YEONGJU": (128.62, 36.81),      # 영주
    # --- 만주 ---
    "LIAO_R1": (123.55, 42.55),      # 요하 (철령 북서)
    "LIAO_R2": (122.85, 41.90),      # 요하 (심양 서쪽)
    "LIAO_R3": (122.40, 41.20),      # 요하 하류
    "FENGCHENG": (124.07, 40.45),    # 봉성
    "KUANDIAN": (124.78, 40.73),     # 관전
    "BENXI_E": (124.40, 41.40),      # 본계 동쪽
    "FUSHUN": (123.95, 41.88),       # 무순(신성)
    "XINBIN": (125.03, 41.73),       # 신빈
    "QINGYUAN": (124.92, 42.10),     # 청원
    "KAIYUAN": (124.04, 42.55),      # 개원
    "CHANGTU": (124.11, 42.78),      # 창도
    "LISHU": (124.33, 43.31),        # 이수
    "NONGAN": (125.18, 44.43),       # 농안(부여부)
    "TONGHUA": (125.94, 41.73),      # 통화
    "LIUHE_N": (125.90, 42.50),      # 유하 북쪽
    "HUIFA_UP": (127.00, 42.70),     # 휘발하 상류
    "DUNHUA_W": (127.80, 43.30),     # 돈화 서쪽 위호령
    "BAISHAN_W": (126.60, 41.90),    # 백산 서쪽
    "CHANGCHUN_N": (125.30, 43.60),  # 장춘 북쪽
    "JILIN_N": (126.60, 44.10),      # 길림 북쪽
    "NINGAN": (129.47, 44.34),       # 영안(닝안)
    "WANGQING": (130.00, 43.60),     # 왕청
    "HUNCHUN": (130.37, 42.87),      # 훈춘
    "BY_E": (128.00, 44.60),         # 부여 동쪽 장광재령
    "BY_NE": (127.60, 45.70),        # 부여 북동(하얼빈 동쪽)
    "BY_N": (126.00, 45.80),         # 부여 북쪽(송화강)
    "BY_NW": (124.80, 44.90),        # 부여 북서
    "BY_W": (124.20, 43.60),         # 부여 서쪽
    "HARBIN": (126.63, 45.75),       # 하얼빈(송화강)
    "ACHENG_N": (127.20, 45.95),     # 아성 북쪽(막힐부 일대)
    "YILAN": (129.57, 46.32),        # 의란(송화강·목단강 합류)
    "JIAMUSI": (130.36, 46.80),      # 쟈무쓰(송화강)
    "SONGHUA_LOW": (131.50, 47.30),  # 송화강 하류
    "KHABAROVSK": (135.07, 48.48),   # 흑룡강·우수리강 합류
    "BIKIN": (134.25, 46.80),        # 우수리강 비킨
    "LESOZAVODSK": (133.40, 45.47),  # 우수리강 중류
    "KHANKA_SW": (132.00, 44.80),    # 흥개호 남서
    "USSURIYSK_S": (132.00, 43.40),  # 우수리스크 남쪽
    # 발해 건국 초 핵심(돈화)
    "BH1_A": (127.60, 42.60), "BH1_B": (127.40, 43.60), "BH1_C": (128.20, 44.40),
    "BH1_D": (129.50, 44.70), "BH1_E": (130.50, 44.00), "BH1_F": (131.20, 43.20),
    "BH2_JILIN_W": (126.00, 43.60), "BH2_N": (126.60, 44.90), "BH2_SH": (127.50, 45.80),
    "BH2_E": (131.00, 45.80),
}

ISLANDS = {
    "JEJU": [(126.16, 33.30), (126.30, 33.20), (126.58, 33.23), (126.85, 33.30),
             (126.95, 33.45), (126.75, 33.56), (126.50, 33.52), (126.25, 33.45)],
    "ULLEUNG": [(130.80, 37.46), (130.92, 37.46), (130.92, 37.55), (130.80, 37.55)],
    "DOKDO": [(131.855, 37.235), (131.875, 37.235), (131.875, 37.250), (131.855, 37.250)],
}

# 해안선: 요하 하구에서 요동반도를 돌아 한반도 서해→남해→동해→연해주 순서
COAST = ["LIAO_MOUTH", "GAIZHOU_C", "WAFANG_C", "LUSHUN_C", "DALIAN_E", "ZHUANGHE_C",
         "DONGGANG_C", "YALU_MOUTH", "CHEOLSAN_C", "GWAKSAN_C", "CHEONGCHEON_MOUTH",
         "PYEONGWON_C", "GWANGRYANG_C", "DAEDONG_MOUTH", "EUNYUL_C", "JANGSAN_CAPE",
         "ONGJIN_C", "HAEJU_C", "YESEONG_MOUTH", "HAN_MOUTH", "INCHEON_C", "NAMYANG_C",
         "ASAN_C", "TAEAN_C", "BORYEONG_C", "GEUM_MOUTH", "BYEONSAN_C", "YEONGGWANG_C",
         "MOKPO_C", "HAENAM_C", "GANGJIN_C", "GOHEUNG_C", "YEOSU_C", "SEOMJIN_MOUTH",
         "NAMHAE_C", "SACHEON_C", "TONGYEONG_C", "GEOJE_C", "NAKDONG_MOUTH", "BUSAN_C",
         "ULSAN_C", "HOMIGOT", "YEONGDEOK_C", "PYEONGHAE_C", "ULJIN_C", "SAMCHEOK_C",
         "GANGNEUNG_C", "JUMUNJIN_C", "YANGYANG_C", "GOSEONG_C", "TONGCHEON_C",
         "HEUPGOK_C", "ANBYEON_C", "WONSAN_C", "MUNCHEON_C", "YONGHEUNG_MOUTH",
         "JEONGPYEONG_C", "HAMHEUNG_C", "HONGWON_C", "BUKCHEONG_C", "IWON_C",
         "DANCHEON_C", "SEONGJIN_C", "HWADAE_C", "EORANG_C", "CHEONGJIN_C", "NAJIN_C",
         "TUMEN_MOUTH", "POSYET_C", "VLADIVOSTOK_C", "NAKHODKA_C", "OLGA_C"]
YALU = ["YALU_MOUTH", "SINUIJU", "UIJU", "BAKJAKGU", "SUPUNG", "CHANGSEONG", "BYEOKDONG",
        "CHOSAN", "WIWON", "MANPO", "JASEONG", "JUNGGANG", "HUCHANG", "HYESAN", "PAEKTU"]
TUMEN = ["PAEKTU", "MUSAN", "HOERYEONG", "JONGSEONG", "ONSEONG", "GYEONGHEUNG", "TUMEN_MOUTH"]
CHEONGCHEON = ["CHEONGCHEON_MOUTH", "ANJU", "GAECHEON", "HUICHEON"]


def seg(path, a, b):
    """path에서 a→b 구간(양 끝 포함). b가 앞이면 거꾸로."""
    i, j = path.index(a), path.index(b)
    return path[i:j + 1] if i <= j else list(reversed(path[j:i + 1]))


# ---------------------------------------------------------------------------
# 2. 공유 경계선 (두 나라가 같이 쓰는 선)
# ---------------------------------------------------------------------------
# 고구려(475~550) 남쪽 = 신라·백제 북쪽: "아산만에서 죽령·조령을 거쳐 평해" (강역)
L_GOG475_S = ["ASAN_C", "CHEONAN", "JINCHEON", "GOESAN", "JORYEONG", "JUKRYEONG",
              "BONGHWA", "PYEONGHAE_C"]
# 고구려(396~474) 남쪽: 임진강 유역 (광개토왕) → 동쪽은 오대산~주문진(하슬라 북쪽)
L_GOG396_S = ["IMJIN_MOUTH", "YEONCHEON", "CHEORWON", "HWACHEON", "INJE", "ODAESAN",
              "JUMUNJIN_C"]
# 백제(475~660) 북·동쪽 경계 (고구려/신라와 공유)
L_BJ475_NE = ["ASAN_C", "CHEONAN", "JINCHEON", "CHEONGJU_N", "BOEUN", "CHUPUNG", "DEOKYU"]
# 가야 서·북쪽 경계: 섬진강~지리산~덕유산~가야산~고령 북쪽 낙동강
L_GAYA_WN = ["SEOMJIN_MOUTH", "HADONG", "JIRISAN", "HAMYANG_W", "DEOKYU", "GEOCHANG_N",
             "GORYEONG_N"]
# 낙동강(가야–신라): "동쪽으로는 낙동강을 경계로 삼아 신라와 대립" (가야)
L_NAKDONG = ["GORYEONG_N", "GORYEONG_W", "CHANGNYEONG", "SAMNANGJIN", "NAKDONG_MOUTH"]
# 진흥왕기 신라 북쪽(551~): 한강 하구~임진강~철원~철령(고현)
L_SILLA551_N = ["HAN_MOUTH", "IMJIN_MOUTH", "YEONCHEON", "CHEORWON_N", "CHEOLLYEONG"]
# 568 황초령·마운령
L_SILLA562_NE = ["CHEOLLYEONG", "YEONGHEUNG_W", "HWANGCHO", "MAUN", "IWON_C"]
# 통일신라 북쪽: "대동강 하구에서 중화·상원·곡산을 거쳐 … 원산만", 니하(용흥강)
L_NAMBUK = ["DAEDONG_MOUTH", "JUNGHWA", "SANGWON", "GOKSAN", "NIHA_W", "YONGHEUNG_MOUTH"]
# 고려 태조 말: "청천강 하류에서 영흥 지방"
L_GR936 = ["CHEONGCHEON_MOUTH", "ANJU", "GAECHEON", "MAENGSAN", "YODEOK", "YONGHEUNG_MOUTH"]
# 천리장성: 압록강 하구 ~ 정평 도련포
L_CHEOLLI = ["YALU_MOUTH", "SINUIJU", "UIJU", "SAKJU", "CHANGSEONG", "UNSAN", "NYEONGWON",
             "YODEOK", "JEONGPYEONG_C"]
# 후삼국: 후백제 북·동쪽
L_HB = ["ASAN_C", "CHEONAN", "CHEONGJU", "BOEUN", "CHUPUNG", "GIMCHEON", "GORYEONG_W",
        "HAPCHEON", "JINJU_E", "SACHEON_C"]
# 태봉/고려(918~935)–신라 경계
L_TB_SL = ["CHUPUNG", "SANGJU", "YEONGJU", "ULJIN_C"]
# 부여 남쪽 = 고구려(396~) 북쪽: "북으로는 개원에서 영안" (광개토왕)
L_BY_S = ["KAIYUAN", "CHANGCHUN_N", "JILIN_N", "BY_E", "NINGAN"]


def ring(*parts):
    out = []
    for p in parts:
        for n in p:
            if not out or out[-1] != n:
                out.append(n)
    if out[0] == out[-1]:
        out.pop()
    return out


R = {}
# 고조선
R["k-gojoseon-300"] = ring(CHEONGCHEON, ["DEOKCHEON", "YANGDEOK", "GOKSAN", "SINGYE", "MYEORAK"],
                           seg(COAST, "JANGSAN_CAPE", "CHEONGCHEON_MOUTH"))
R["k-gojoseon-194"] = ring(["DONGGANG_C", "FENGCHENG", "KUANDIAN"], ["CHOSAN"] , seg(YALU, "CHOSAN", "MANPO"),
                           ["GANGGYE", "JANGJIN"], seg(COAST, "HONGWON_C", "TONGCHEON_C"),
                           ["HOEYANG", "HWACHEON", "CHUNCHEON", "HANSEONG"],
                           seg(COAST, "HAN_MOUTH", "DONGGANG_C"))
# 부여
R["k-buyeo"] = ring(L_BY_S, ["BY_NE", "BY_N", "BY_NW", "BY_W"])
# 고구려
R["k-goguryeo-37bc"] = ring(["KUANDIAN", "XINBIN", "LIUHE_N", "BAISHAN_W", "JUNGGANG"],
                            seg(YALU, "JUNGGANG", "MANPO"), ["GANGGYE"], seg(YALU, "CHOSAN", "SUPUNG"))
R["k-goguryeo-53"] = ring(["KUANDIAN", "XINBIN", "LIUHE_N", "HUIFA_UP", "PAEKTU", "BAEKMU"],
                          seg(COAST, "DANCHEON_C", "YONGHEUNG_MOUTH"), ["YODEOK", "HUICHEON"],
                          seg(CHEONGCHEON, "HUICHEON", "CHEONGCHEON_MOUTH"),
                          seg(COAST, "CHEONGCHEON_MOUTH", "YALU_MOUTH"), seg(YALU, "YALU_MOUTH", "BAKJAKGU"))
R["k-goguryeo-313"] = ring(["FUSHUN", "QINGYUAN", "LIUHE_N", "HUIFA_UP", "PAEKTU", "BAEKMU"],
                           seg(COAST, "DANCHEON_C", "TONGCHEON_C"), ["HOEYANG", "GOKSAN", "SINGYE", "YESEONG_UP"],
                           seg(COAST, "YESEONG_MOUTH", "YALU_MOUTH"), ["BAKJAKGU", "KUANDIAN", "BENXI_E"])
_g_north = ["NINGAN", "WANGQING", "HUNCHUN"]
R["k-goguryeo-396"] = ring(["LIAO_R1"], L_BY_S, _g_north, seg(COAST, "TUMEN_MOUTH", "JUMUNJIN_C"),
                           list(reversed(L_GOG396_S)), seg(COAST, "HAN_MOUTH", "LIAO_MOUTH"),
                           ["LIAO_R3", "LIAO_R2"])
R["k-goguryeo-475"] = ring(["LIAO_R1"], L_BY_S, _g_north, seg(COAST, "TUMEN_MOUTH", "PYEONGHAE_C"),
                           list(reversed(L_GOG475_S)), seg(COAST, "ASAN_C", "LIAO_MOUTH"),
                           ["LIAO_R3", "LIAO_R2"])
R["k-goguryeo-551"] = ring(["LIAO_R1"], L_BY_S, _g_north, seg(COAST, "TUMEN_MOUTH", "ANBYEON_C"),
                           ["CHEOLLYEONG"], list(reversed(L_SILLA551_N)), seg(COAST, "HAN_MOUTH", "LIAO_MOUTH"),
                           ["LIAO_R3", "LIAO_R2"])
R["k-goguryeo-562"] = ring(["LIAO_R1"], L_BY_S, _g_north, seg(COAST, "TUMEN_MOUTH", "IWON_C"),
                           list(reversed(L_SILLA562_NE)), list(reversed(L_SILLA551_N)),
                           seg(COAST, "HAN_MOUTH", "LIAO_MOUTH"), ["LIAO_R3", "LIAO_R2"])
# 2차 결정: 568년 신라가 비열홀주(안변)를 폐하고 달홀주(고성)로 물러남 → 고구려 568~668은 551 모양(안변·철령)
R["k-goguryeo-568"] = list(R["k-goguryeo-551"])
# 백제
_bj_south = seg(COAST, "ASAN_C", "SEOMJIN_MOUTH")
_bj_east = ["HADONG", "JIRISAN", "HAMYANG_W", "DEOKYU", "CHUPUNG", "SONGNI", "JORYEONG", "CHUNGJU",
            "WONJU", "CHUNCHEON"]
R["k-baekje-346"] = ring(seg(COAST, "YESEONG_MOUTH", "SEOMJIN_MOUTH"), _bj_east,
                         ["HWACHEON", "CHEORWON", "SINGYE", "YESEONG_UP"])
R["k-baekje-396"] = ring(seg(COAST, "HAN_MOUTH", "SEOMJIN_MOUTH"), _bj_east,
                         ["HWACHEON", "CHEORWON", "YEONCHEON", "IMJIN_MOUTH"])
R["k-baekje-475"] = ring(_bj_south, seg(L_GAYA_WN, "HADONG", "DEOKYU"), list(reversed(L_BJ475_NE)))
# 가야
R["k-gaya"] = ring(L_GAYA_WN, L_NAKDONG, seg(COAST, "NAKDONG_MOUTH", "SEOMJIN_MOUTH"))
# 신라
R["k-silla-356"] = ring(seg(COAST, "NAKDONG_MOUTH", "JUMUNJIN_C"), ["GANGNEUNG_W", "TAEBAEK", "JUKRYEONG",
                        "JORYEONG", "SONGNI", "CHUPUNG", "DEOKYU", "GEOCHANG_N"], L_NAKDONG)
R["k-silla-475"] = ring(seg(COAST, "NAKDONG_MOUTH", "PYEONGHAE_C"),
                        ["BONGHWA", "JUKRYEONG", "JORYEONG", "GOESAN", "JINCHEON", "CHEONGJU_N", "BOEUN",
                         "CHUPUNG", "DEOKYU", "GEOCHANG_N"], L_NAKDONG)
R["k-silla-551"] = ring(seg(COAST, "NAKDONG_MOUTH", "ANBYEON_C"), ["CHEOLLYEONG"], list(reversed(L_SILLA551_N)),
                        seg(COAST, "HAN_MOUTH", "ASAN_C"), L_BJ475_NE[1:], ["GEOCHANG_N"], L_NAKDONG)
R["k-silla-562"] = ring(seg(COAST, "SEOMJIN_MOUTH", "IWON_C"), list(reversed(L_SILLA562_NE)),
                        list(reversed(L_SILLA551_N)), seg(COAST, "HAN_MOUTH", "ASAN_C"), L_BJ475_NE[1:],
                        ["HAMYANG_W", "JIRISAN", "HADONG"])
# 신라 568~675: 함흥~이원을 빼고 북쪽은 안변·철령(551선)
R["k-silla-568"] = ring(seg(COAST, "SEOMJIN_MOUTH", "ANBYEON_C"), ["CHEOLLYEONG"],
                        list(reversed(L_SILLA551_N)), seg(COAST, "HAN_MOUTH", "ASAN_C"), L_BJ475_NE[1:],
                        ["HAMYANG_W", "JIRISAN", "HADONG"])
R["k-silla-676"] = ring(seg(COAST, "DAEDONG_MOUTH", "YONGHEUNG_MOUTH"), list(reversed(L_NAMBUK)))
# 신라 900: 울진→(태봉선 역순)→추풍령→(후백제선: 추풍령…사천)
R["k-silla-900"] = ring(seg(COAST, "SACHEON_C", "ULJIN_C"), list(reversed(L_TB_SL)),
                        seg(L_HB, "CHUPUNG", "SACHEON_C"))
# 발해
R["k-balhae-698"] = ring(["BH1_A", "BH1_B", "BH1_C", "BH1_D", "BH1_E", "BH1_F", "POSYET_C"],
                         seg(TUMEN, "TUMEN_MOUTH", "PAEKTU"))
R["k-balhae-719"] = ring(["TONGHUA", "LIUHE_N", "BH2_JILIN_W", "BH2_N", "BH2_SH", "YILAN", "BH2_E",
                          "KHANKA_SW", "USSURIYSK_S"], seg(COAST, "VLADIVOSTOK_C", "YONGHEUNG_MOUTH"),
                         ["YODEOK", "NANGNIM_W", "GANGGYE", "MANPO"])
R["k-balhae-818"] = ring(seg(YALU, "YALU_MOUTH", "BAKJAKGU"), ["KUANDIAN", "XINBIN", "QINGYUAN", "KAIYUAN",
                         "CHANGTU", "LISHU", "NONGAN", "HARBIN", "ACHENG_N", "YILAN", "JIAMUSI", "SONGHUA_LOW",
                         "KHABAROVSK", "BIKIN", "LESOZAVODSK"], seg(COAST, "OLGA_C", "YONGHEUNG_MOUTH"),
                         list(reversed(L_NAMBUK)), seg(COAST, "DAEDONG_MOUTH", "YALU_MOUTH"))
# 후삼국
R["k-hubaekje-900"] = ring(L_HB, seg(COAST, "SACHEON_C", "ASAN_C"))
R["k-taebong-901"] = ring(seg(COAST, "DAEDONG_MOUTH", "ASAN_C"), seg(L_HB, "ASAN_C", "CHUPUNG"), L_TB_SL,
                          seg(COAST, "ULJIN_C", "YONGHEUNG_MOUTH"), list(reversed(L_NAMBUK)))
R["k-goryeo-918"] = list(R["k-taebong-901"])
# 고려
R["k-goryeo-936"] = ring(L_GR936, seg(COAST, "YONGHEUNG_MOUTH", "CHEONGCHEON_MOUTH"))
R["k-goryeo-993"] = ring(L_CHEOLLI, seg(COAST, "JEONGPYEONG_C", "YALU_MOUTH"))
R["k-goryeo-1258"] = ring(seg(L_CHEOLLI, "YALU_MOUTH", "NYEONGWON"), ["YANGDEOK", "CHEOLLYEONG"],
                          seg(COAST, "HEUPGOK_C", "YALU_MOUTH"))
# 2차 결정: 동녕부(1270~1289) — 자비령 이북 서북면을 뺀 고려. 서쪽은 대동강 하구 남안에서 자비령, 동쪽은 곡산~철령
R["k-goryeo-1270"] = ring(["DAEDONG_MOUTH", "JABI", "GOKSAN", "CHEOLLYEONG"],
                          seg(COAST, "HEUPGOK_C", "DAEDONG_MOUTH"))
R["k-goryeo-1273"] = list(R["k-goryeo-1270"])   # + 탐라총관부(1273~1293): 제주 뺌
R["k-goryeo-1290"] = list(R["k-goryeo-1258"])   # 동녕부 반환, 제주는 아직 원
R["k-goryeo-1294"] = list(R["k-goryeo-1258"])   # 탐라 반환(1294)
R["k-goryeo-1356"] = ring(seg(YALU, "YALU_MOUTH", "BYEOKDONG"), ["CHOSAN", "GANGGYE", "JANGJIN", "GAPSAN",
                          "GILJU"], seg(COAST, "EORANG_C", "YALU_MOUTH"))
# 조선·대한제국
R["k-joseon-1392"] = list(R["k-goryeo-1356"])
R["k-joseon-1443"] = ring(YALU, TUMEN, seg(COAST, "TUMEN_MOUTH", "YALU_MOUTH"))
R["k-korean-empire"] = list(R["k-joseon-1443"])
# 일제 강점기·미소 군정: 땅의 테두리는 대한제국과 같다(빼앗긴 우리 땅). 군정은 38도선으로 자른다(clip)
R["k-colonial"] = list(R["k-joseon-1443"])
R["k-usamgi"] = list(R["k-joseon-1443"])
R["k-sogun"] = list(R["k-joseon-1443"])
PARALLEL_38 = 38.0

# ---------------------------------------------------------------------------
# 3. 속성
# ---------------------------------------------------------------------------
S = json.load(open(os.path.join(HERE, "sources.json"), encoding="utf-8"))

FEATURES = [
    # id, qid, name_ko, from, to, confidence, source keys, islands
    ("k-gojoseon-300", "Q28405", "고조선", -300, -195, "low", ["gojoseon", "gangyeok_gojoseon"], []),
    ("k-gojoseon-194", "Q28405", "고조선", -194, -108, "low", ["gojoseon", "gangyeok_gojoseon"], []),
    ("k-buyeo", "Q28511", "부여", -200, 494, "low", ["buyeo", "gwanggaeto"], []),
    ("k-goguryeo-37bc", "Q28370", "고구려", -37, 52, "low", ["taejo"], []),
    ("k-goguryeo-53", "Q28370", "고구려", 53, 312, "low", ["taejo", "gangyeok_goguryeo"], []),
    ("k-goguryeo-313", "Q28370", "고구려", 313, 395, "low", ["gangyeok_goguryeo"], []),
    ("k-goguryeo-396", "Q28370", "고구려", 396, 474, "medium", ["gwanggaeto", "gangyeok_goguryeo", "nh5_silla"], []),
    ("k-goguryeo-475", "Q28370", "고구려", 475, 550, "medium", ["gangyeok_goguryeo", "nh5_baekje", "nh5_silla", "gwanggaeto"], []),
    ("k-goguryeo-551", "Q28370", "고구려", 551, 561, "medium", ["nh5_late", "jinheung", "gwanggaeto"], []),
    ("k-goguryeo-562", "Q28370", "고구려", 562, 567, "medium", ["nh5_late", "jinheung", "sunsu", "gwanggaeto"], []),
    ("k-goguryeo-568", "Q28370", "고구려", 568, 668, "medium", ["nh5_late", "biyeolhol", "biriseong", "jang2018", "gwanggaeto"], []),
    ("k-baekje-346", "Q28428", "백제", 346, 395, "medium", ["geunchogo", "baekje", "gangyeok_baekje"], []),
    ("k-baekje-396", "Q28428", "백제", 396, 474, "medium", ["geunchogo", "baekje", "gwanggaeto"], []),
    ("k-baekje-475", "Q28428", "백제", 475, 660, "medium", ["baekje", "gangyeok_goguryeo", "gaya"], []),
    ("k-gaya", "Q28084", "가야", 42, 561, "medium", ["gaya"], []),
    ("k-silla-356", "Q28456", "신라", 356, 474, "low", ["gangyeok_silla", "gaya"], []),
    ("k-silla-475", "Q28456", "신라", 475, 550, "medium", ["gangyeok_silla", "gangyeok_goguryeo", "nh5_silla", "gaya"], []),
    ("k-silla-551", "Q28456", "신라", 551, 561, "medium", ["jinheung", "nh5_late", "gangyeok_silla"], []),
    ("k-silla-562", "Q28456", "신라", 562, 567, "medium", ["jinheung", "sunsu", "gangyeok_silla", "gaya"], []),
    ("k-silla-568", "Q28456", "신라", 568, 675, "medium", ["biyeolhol", "biriseong", "jang2018", "jinheung", "gaya"], []),
    ("k-silla-676", "Q715257", "통일신라", 676, 899, "high", ["gangyeok_unified", "balhae", "nh10"], []),
    ("k-silla-900", "Q715257", "통일신라", 900, 935, "low", ["hubaekje", "taebong"], []),
    ("k-balhae-698", "Q28322", "발해", 698, 718, "low", ["balhae"], []),
    ("k-balhae-719", "Q28322", "발해", 719, 817, "low", ["balhae", "gangyeok_unified"], []),
    ("k-balhae-818", "Q28322", "발해", 818, 926, "medium", ["balhae", "nh10", "seonwang", "gangyeok_balhae"], []),
    ("k-hubaekje-900", "Q698239", "후백제", 900, 935, "low", ["hubaekje"], []),
    ("k-taebong-901", "Q699871", "태봉", 901, 917, "low", ["taebong", "gangyeok_unified"], []),
    ("k-goryeo-918", "Q28208", "고려", 918, 935, "low", ["taebong", "hubaekje"], []),
    ("k-goryeo-936", "Q28208", "고려", 936, 992, "medium", ["bukjin", "textbook3_goryeo"], []),
    ("k-goryeo-993", "Q28208", "고려", 993, 1257, "high", ["cheolli", "bukjin", "gangyeok_goryeo"], ["JEJU", "ULLEUNG"]),
    ("k-goryeo-1258", "Q28208", "고려", 1258, 1269, "medium", ["ssangseong", "cheolli"], ["JEJU", "ULLEUNG"]),
    ("k-goryeo-1270", "Q28208", "고려", 1270, 1272, "medium", ["dongnyeong", "jabiryeong", "ssangseong"], ["JEJU", "ULLEUNG"]),
    ("k-goryeo-1273", "Q28208", "고려", 1273, 1289, "medium", ["dongnyeong", "jabiryeong", "tamna_chonggwan", "ssangseong"], ["ULLEUNG"]),
    ("k-goryeo-1290", "Q28208", "고려", 1290, 1293, "medium", ["dongnyeong", "tamna_manho", "ssangseong", "cheolli"], ["ULLEUNG"]),
    ("k-goryeo-1294", "Q28208", "고려", 1294, 1355, "medium", ["tamna_manho", "ssangseong", "cheolli"], ["JEJU", "ULLEUNG"]),
    ("k-goryeo-1356", "Q28208", "고려", 1356, 1391, "medium", ["gangyeok_goryeo", "ssangseong", "bukjin", "nh22"], ["JEJU", "ULLEUNG"]),
    ("k-joseon-1392", "Q28179", "조선", 1392, 1442, "medium", ["nh22", "gangyeok_goryeo"], ["JEJU", "ULLEUNG", "DOKDO"]),
    ("k-joseon-1443", "Q28179", "조선", 1443, 1896, "high", ["sagun", "yukjin", "nh22", "gangyeok_joseon"], ["JEJU", "ULLEUNG", "DOKDO"]),
    ("k-korean-empire", "Q28233", "대한제국", 1897, 1909, "high", ["gangyeok_joseon", "nh22"], ["JEJU", "ULLEUNG", "DOKDO"]),
    # 1910~1945: 지도 자료(Cliopatria)는 이 땅을 일본 제국으로 칠하지만, 우리나라 기준으로 '일제 강점기의 우리 땅'으로 따로 보인다
    ("k-colonial", "Q503585", "일제 강점기", 1910, 1945, "high", ["gangyeok_joseon", "colonial"], ["JEJU", "ULLEUNG", "DOKDO"]),
    # 1946~1947: 38도선 남쪽 미군정, 북쪽 소련군정(지도 자료의 연 단위에 맞춤. 1945년 8월 광복은 사건 핀으로)
    ("k-usamgi", "Q484104", "미군정", 1946, 1947, "high", ["parallel38", "usamgi"], ["JEJU", "ULLEUNG", "DOKDO"], "S"),
    ("k-sogun", "Q15242873", "소련군정", 1946, 1947, "high", ["parallel38", "sogun"], [], "N"),
]


def clip_lat(ring, lat0, keep):
    """링을 위도 lat0 선으로 자른다(Sutherland-Hodgman). keep='N'이면 북쪽, 'S'면 남쪽을 남긴다"""
    inside = (lambda p: p[1] >= lat0) if keep == "N" else (lambda p: p[1] <= lat0)
    out = []
    pts = ring[:-1] if ring[0] == ring[-1] else ring
    for i in range(len(pts)):
        cur, prev = pts[i], pts[i - 1]
        if inside(cur):
            if not inside(prev):
                t = (lat0 - prev[1]) / (cur[1] - prev[1])
                out.append([round(prev[0] + t * (cur[0] - prev[0]), 4), lat0])
            out.append(list(cur))
        elif inside(prev):
            t = (lat0 - prev[1]) / (cur[1] - prev[1])
            out.append([round(prev[0] + t * (cur[0] - prev[0]), 4), lat0])
    # 같은 점이 이어지면 하나로
    ded = [p for i, p in enumerate(out) if i == 0 or p != out[i - 1]]
    return ded


def signed_area(pts):
    a = 0.0
    for i in range(len(pts)):
        x1, y1 = pts[i]; x2, y2 = pts[(i + 1) % len(pts)]
        a += x1 * y2 - x2 * y1
    return a / 2


def ccw_closed(pts):
    pts = [list(p) for p in pts]
    if signed_area(pts) < 0:
        pts.reverse()
    return pts + [pts[0]]


def build():
    feats = []
    for row in FEATURES:
        fid, qid, name, fr, to, conf, skeys, isl = row[:8]
        clip = row[8] if len(row) > 8 else None
        names = R[fid]
        pts = [A[n] for n in names]
        if clip:
            pts = clip_lat(pts, PARALLEL_38, clip)
        outer = ccw_closed(pts)
        polys = [[outer]] + [[ccw_closed(ISLANDS[i])] for i in isl]
        geom = ({"type": "Polygon", "coordinates": polys[0]} if len(polys) == 1
                else {"type": "MultiPolygon", "coordinates": polys})
        feats.append({"type": "Feature",
                      "properties": {"id": fid, "qid": qid, "name_ko": name, "from": fr, "to": to,
                                     "sources": [S[k] for k in skeys], "confidence": conf,
                                     "anchors": names},
                      "geometry": geom})
    return {"type": "FeatureCollection", "features": feats}


# ---------------------------------------------------------------------------
# 4. 검증
# ---------------------------------------------------------------------------
def seg_intersect(p1, p2, p3, p4):
    def orient(a, b, c):
        v = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        return (v > 1e-12) - (v < -1e-12)
    o1, o2, o3, o4 = orient(p1, p2, p3), orient(p1, p2, p4), orient(p3, p4, p1), orient(p3, p4, p2)
    return o1 * o2 < 0 and o3 * o4 < 0


def self_intersects(r):
    n = len(r) - 1
    for i in range(n):
        for j in range(i + 2, n):
            if i == 0 and j == n - 1:
                continue
            if seg_intersect(r[i], r[i + 1], r[j], r[j + 1]):
                return (i, j)
    return None


def pip(x, y, r):
    inside = False
    for i in range(len(r) - 1):
        x1, y1 = r[i]; x2, y2 = r[i + 1]
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
            inside = not inside
    return inside


def outer_rings(f):
    g = f["geometry"]
    return [g["coordinates"][0]] if g["type"] == "Polygon" else [p[0] for p in g["coordinates"]]


def validate(fc):
    ok = True
    feats = fc["features"]
    ids = [f["properties"]["id"] for f in feats]
    assert len(ids) == len(set(ids)), "중복 id"
    for f in feats:
        p = f["properties"]
        if p["from"] == 0 or p["to"] == 0 or p["from"] > p["to"]:
            print("연도 오류", p["id"]); ok = False
        for r in outer_rings(f):
            if r[0] != r[-1]:
                print("닫히지 않음", p["id"]); ok = False
            if signed_area(r[:-1]) <= 0:
                print("시계방향", p["id"]); ok = False
            si = self_intersects(r)
            if si:
                print("자기교차", p["id"], si, p["anchors"][si[0]], p["anchors"][si[1]]); ok = False
    # 같은 나라(이름 기준) 시기 연속·비중복
    by = {}
    for f in feats:
        by.setdefault(f["properties"]["name_ko"], []).append(f["properties"])
    for n, ps in by.items():
        ps.sort(key=lambda p: p["from"])
        for a, b in zip(ps, ps[1:]):
            nxt = a["to"] + 1 if a["to"] != -1 else 1
            if b["from"] != nxt:
                print(f"시기 불연속/겹침: {n} {a['id']}({a['to']}) → {b['id']}({b['from']})"); ok = False
    # 같은 해, 서로 다른 나라 겹침 (0.05° 격자 표본)
    years = sorted({y for f in feats for y in (f["properties"]["from"], f["properties"]["to"])} |
                   {-200, 400, 500, 565, 600, 700, 800, 1000, 1100, 1108, 1260, 1280, 1291, 1295, 1360, 1400, 1500, 1900})
    for y in years:
        act = [f for f in feats if f["properties"]["from"] <= y <= f["properties"]["to"]]
        for i in range(len(act)):
            for j in range(i + 1, len(act)):
                ri, rj = outer_rings(act[i])[0], outer_rings(act[j])[0]
                bx = (max(min(p[0] for p in ri), min(p[0] for p in rj)), min(max(p[0] for p in ri), max(p[0] for p in rj)))
                by_ = (max(min(p[1] for p in ri), min(p[1] for p in rj)), min(max(p[1] for p in ri), max(p[1] for p in rj)))
                if bx[0] >= bx[1] or by_[0] >= by_[1]:
                    continue
                cnt = 0
                x = bx[0] + 0.025
                while x < bx[1]:
                    yy = by_[0] + 0.025
                    while yy < by_[1]:
                        if pip(x, yy, ri) and pip(x, yy, rj):
                            cnt += 1
                        yy += 0.05
                    x += 0.05
                if cnt:
                    print(f"겹침 {y}: {act[i]['properties']['id']} × {act[j]['properties']['id']} ≈ {cnt} 칸(0.05°)"); ok = False
    return ok


def summary(fc):
    print("\n연도별 활성 feature")
    for y in [-200, 400, 500, 565, 600, 700, 800, 1000, 1100, 1108, 1260, 1280, 1291, 1295, 1360, 1391, 1392, 1400, 1500, 1900, 1910]:
        act = [f["properties"] for f in fc["features"] if f["properties"]["from"] <= y <= f["properties"]["to"]]
        names = [p["name_ko"] for p in act]
        dup = {n for n in names if names.count(n) > 1}
        print(f"{y:>6}: " + ", ".join(f"{p['id']}" for p in act) + (f"   !!중복 {dup}" if dup else ""))
    print("\nfeature 목록")
    for f in fc["features"]:
        p = f["properties"]
        nv = sum(len(r) - 1 for r in outer_rings(f))
        print(f"{p['id']:<18} {p['name_ko']:<6} {p['from']:>5}~{p['to']:<5} 꼭짓점 {nv:>3}  {p['confidence']}")


if __name__ == "__main__":
    fc = build()
    good = validate(fc)
    # anchors 는 검토용 내부 필드: 파일에는 빼고 저장 (CONTRACT 속성만)
    out = {"type": "FeatureCollection", "features": []}
    for f in fc["features"]:
        props = {k: v for k, v in f["properties"].items() if k != "anchors"}
        out["features"].append({"type": "Feature", "properties": props, "geometry": f["geometry"]})
    with open(os.path.join(HERE, "korea.geojson"), "w", encoding="utf-8") as fh:
        json.dump(out, fh, ensure_ascii=False, indent=1)
    summary(fc)
    print("\n검증:", "통과" if good else "문제 있음")
    sys.exit(0 if good else 1)
