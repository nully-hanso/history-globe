#!/usr/bin/env python3
"""빌드 번호를 한 곳(version.json)에서 정해 모든 화면 HTML에 퍼뜨린다.

  python3 -I tools/bump_build.py            # 다음 번호로 올리기 (한국 날짜. 같은 날이면 -N+1, 새 날이면 -1)
  python3 -I tools/bump_build.py --set 2026.12.09-40   # 이 번호로
  python3 -I tools/bump_build.py --sync     # version.json의 번호를 HTML에 다시 퍼뜨리기만
  python3 -I tools/bump_build.py --check    # version.json과 HTML이 모두 같은지 (다르면 실패, CI가 돌림)

왜: HTML의 `const BUILD`는 import map을 만들기 전에 동기로 있어야 해서 version.json을 읽어 올 수 없다.
그래서 값은 version.json 하나만 원본으로 두고, HTML은 이 도구가 고쳐 쓴다.
한 곳이라도 빠지면 아이패드가 옛 모듈을 계속 보여 주므로 CI가 --check로 막는다.
대상 HTML = 저장소 맨 위의 .html 가운데 `const BUILD = "…"`나 `window.HG_BUILD = BUILD`가 있는 파일(새 화면도 저절로 들어온다).
"""
import datetime
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VERSION = os.path.join(ROOT, "version.json")
CONST_RE = re.compile(r'(const BUILD = ")([^"]*)(";)')
FORMAT_RE = re.compile(r"^\d{4}\.\d{2}\.\d{2}-\d+$")
KST = datetime.timezone(datetime.timedelta(hours=9))


def targets():
    out = []
    for name in sorted(os.listdir(ROOT)):
        if not name.endswith(".html"):
            continue
        path = os.path.join(ROOT, name)
        with open(path, encoding="utf-8") as f:
            text = f.read()
        if "window.HG_BUILD = BUILD" in text or CONST_RE.search(text):
            out.append((name, path, text))
    return out


def read_version():
    with open(VERSION, encoding="utf-8") as f:
        return json.load(f)["build"]


def next_build(cur, today=None):
    today = today or datetime.datetime.now(KST).strftime("%Y.%m.%d")
    day, _, n = cur.partition("-")
    if day == today and n.isdigit():
        return f"{today}-{int(n) + 1}"
    return f"{today}-1"


def check():
    want = read_version()
    bad = []
    if not FORMAT_RE.match(want):
        bad.append(f"version.json: '{want}'는 YYYY.MM.DD-N 모양이 아니에요")
    found = targets()
    if not found:
        bad.append("BUILD를 쓰는 HTML을 하나도 못 찾았어요")
    for name, _, text in found:
        vals = CONST_RE.findall(text)
        if len(vals) != 1:
            bad.append(f"{name}: const BUILD 줄이 {len(vals)}개(1개여야 해요)")
        elif vals[0][1] != want:
            bad.append(f"{name}: BUILD {vals[0][1]} ≠ version.json {want}")
    return want, [n for n, _, _ in found], bad


def write(build):
    if not FORMAT_RE.match(build):
        sys.exit(f"'{build}'는 YYYY.MM.DD-N 모양이 아니에요")
    with open(VERSION, "w", encoding="utf-8") as f:
        f.write(json.dumps({"build": build}, ensure_ascii=False).replace("{", "{ ").replace("}", " }") + "\n")
    for name, path, text in targets():
        new, k = CONST_RE.subn(lambda m: m.group(1) + build + m.group(3), text)
        if k != 1:
            sys.exit(f"{name}: const BUILD 줄이 {k}개라 고치지 않았어요")
        if new != text:
            with open(path, "w", encoding="utf-8") as f:
                f.write(new)


def main(argv):
    if "--check" in argv:
        want, names, bad = check()
        for b in bad:
            print("오류:", b)
        if bad:
            print("고치기: python3 -I tools/bump_build.py --sync (또는 인자 없이 돌려 다음 번호로)")
            sys.exit(1)
        print(f"빌드 {want}: version.json과 {', '.join(names)} 모두 같아요")
        return
    if "--set" in argv:
        i = argv.index("--set")
        build = argv[i + 1] if i + 1 < len(argv) else sys.exit("--set 뒤에 번호를 적어 주세요")
    elif "--sync" in argv:
        build = read_version()
    else:
        build = next_build(read_version())
    write(build)
    _, names, bad = check()
    if bad:
        sys.exit("\n".join(bad))
    print(f"빌드 {build}: version.json, {', '.join(names)}")


if __name__ == "__main__":
    main(sys.argv[1:])
