#!/usr/bin/env python3
"""data/chunks/*.json 을 훑어 나라(QID)마다 존속 기간을 모아 data/spans.json 으로 쓴다.

화면의 "대략 X ~ Y" 줄에 쓴다. 조각 파일의 from/to는 '그 모양이 쓰인 기간'이라
(예: 고려 993~1257) 나라 전체 기간이 아니다. 그래서 같은 QID의 POLITY feature를 모두 모아
가장 이른 from 과 가장 늦은 to 를 고른다. RELATION(속국·동맹·묶음)은 넣지 않는다.

실행 (프로젝트 폴더에서, 표준 라이브러리만 씀):
    python3 -I tools/build_spans.py

출력: {"Q28208": [918, 1392], ...}  (키 순서 정렬, 한 줄 JSON)
"""

import glob
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHUNKS = os.path.join(ROOT, "data", "chunks", "*.json")
OUT = os.path.join(ROOT, "data", "spans.json")
QID_RE = re.compile(r"^Q\d+$")


def valid_year(y):
    return isinstance(y, int) and not isinstance(y, bool) and y != 0


def main():
    files = sorted(glob.glob(CHUNKS))
    if not files:
        print("data/chunks/*.json 이 없어요. 먼저 tools/build_data.py 를 실행하세요.", file=sys.stderr)
        return 1
    spans = {}
    features = 0
    skipped = 0
    for path in files:
        with open(path, encoding="utf-8") as f:
            fc = json.load(f)
        for ft in fc.get("features") or []:
            p = (ft or {}).get("properties") or {}
            if p.get("type") != "POLITY":
                continue
            qid = p.get("qid")
            a, b = p.get("from"), p.get("to")
            if not (isinstance(qid, str) and QID_RE.match(qid)) or not valid_year(a) or not valid_year(b) or a > b:
                skipped += 1
                continue
            features += 1
            cur = spans.get(qid)
            if cur is None:
                spans[qid] = [a, b]
            else:
                if a < cur[0]:
                    cur[0] = a
                if b > cur[1]:
                    cur[1] = b
    out = {k: spans[k] for k in sorted(spans, key=lambda q: int(q[1:]))}
    tmp = OUT + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    os.replace(tmp, OUT)
    print(f"조각 {len(files)}개 · POLITY feature {features}개 · QID {len(out)}개 → data/spans.json "
          f"({os.path.getsize(OUT):,} bytes), 건너뜀 {skipped}개")
    return 0


if __name__ == "__main__":
    sys.exit(main())
