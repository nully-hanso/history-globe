#!/usr/bin/env python3
"""Supabase의 카드 확인 체크(card_checks 표)를 저장소 파일로 가져온다.

    python3 -I tools/pull_checks.py          # content/cards/review-state.json의 checked를 새로 쓴다
    python3 -I tools/pull_checks.py --dry    # 쓰지 않고 바뀔 수만 보인다

- 설정은 app/account-config.json(공개 주소·공개 키)을 쓴다. 비밀 키는 쓰지 않는다(표는 누구나 읽을 수 있다).
- hide(뺄 카드)와 _about은 그대로 둔다. checked는 Supabase에서 checked=true인 카드로 통째로 바꾼다.
- 뒤이어 python3 -I tools/build_card_docs.py 로 카드 목록·내용 문서를 다시 만든다.
"""
import json
import os
import sys
import urllib.request

sys.dont_write_bytecode = True
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONFIG = os.path.join(ROOT, "app", "account-config.json")
STATE = os.path.join(ROOT, "content", "cards", "review-state.json")


def fetch_rows(url, key):
    rows, start = [], 0
    while True:
        req = urllib.request.Request(
            f"{url}/rest/v1/card_checks?select=card_id,checked,checked_at&order=card_id",
            headers={"apikey": key, "Range": f"{start}-{start + 999}", "Range-Unit": "items",
                     "Accept": "application/json", "User-Agent": "history-globe-pull-checks"})
        with urllib.request.urlopen(req, timeout=30) as r:
            part = json.load(r)
        rows += part
        if len(part) < 1000:
            return rows
        start += 1000


def main():
    with open(CONFIG, encoding="utf-8") as f:
        cfg = json.load(f)
    url = (cfg.get("supabaseUrl") or "").strip().rstrip("/")
    key = (cfg.get("supabaseKey") or "").strip()
    if not url.startswith("https://") or not key:
        sys.exit("app/account-config.json에 supabaseUrl·supabaseKey가 없어요(supabase/README.md 4단계).")
    rows = fetch_rows(url, key)
    with open(STATE, encoding="utf-8") as f:
        state = json.load(f)
    checked = {r["card_id"]: {"at": r.get("checked_at")} for r in sorted(rows, key=lambda r: r["card_id"])
               if r.get("checked") is True}
    before = set((state.get("checked") or {}).keys())
    after = set(checked)
    print(f"확인 {len(after)}장 (새로 {len(after - before)}, 거둠 {len(before - after)})")
    if "--dry" in sys.argv:
        return
    state["checked"] = checked
    with open(STATE, "w", encoding="utf-8") as f:
        json.dump(state, f, ensure_ascii=False, indent=2)
        f.write("\n")


if __name__ == "__main__":
    main()
