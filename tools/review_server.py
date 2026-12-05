#!/usr/bin/env python3
"""부모 검토 화면(review.html)용 작은 로컬 서버. 표준 라이브러리만 쓴다.

    python3 -I tools/review_server.py            # http://127.0.0.1:8771/review.html
    python3 -I tools/review_server.py --port 8772
    python3 -I tools/review_server.py --selftest # 임시 폴더에서 검사만 하고 끝낸다(진짜 파일은 건드리지 않음)

- 127.0.0.1에만 묶는다(같은 와이파이의 다른 기기에서는 열 수 없다).
- 프로젝트 폴더를 정적으로 보여 준다. 폴더 밖 경로, 숨김 경로(.git, .claude, content/.backup 등)는 거절한다.
- API
    GET  /api/ping                          → {"ok": true, "app": "history-globe-review"}
    POST /api/save?file=descriptions|events|landmarks&base=<sha256>
         본문 = 그 파일 전체(JSON 목록). 모양을 검사하고, 예전 파일을 content/.backup/에 남긴 뒤
         임시 파일 → os.replace 로 한 번에 바꾼다. base는 꼭 있어야 한다(없으면 428).
         base가 지금 파일의 sha256과 다르면 409(그새 바뀜).
         백업은 파일마다 새것 30개만 남기고 오래된 것부터 지운다(merge_reviews.py 백업은 건드리지 않음).
  쓸 수 있는 파일은 content/descriptions.json, content/events.json, content/landmarks.json 세 개뿐이다.
- 다른 웹사이트가 브라우저를 통해 몰래 저장하지 못하게 Host·Origin을 검사한다.
"""

import argparse
import datetime
import hashlib
import http.server
import json
import os
import re
import shutil
import sys
import tempfile
import threading
import urllib.parse

APP_ID = "history-globe-review"
DEFAULT_PORT = 8771
MAX_BODY = 5 * 1024 * 1024
WRITABLE = {"descriptions": "qid", "events": "id", "landmarks": "id"}  # 파일 이름 → 항목 키
QID_RE = re.compile(r"^Q\d+$")
ROOT_DEFAULT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

BACKUP_KEEP = 30  # 파일마다 남길 백업 수

_write_lock = threading.Lock()


# ---------------------------------------------------------------- 검사
class Refused(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status
        self.message = message


def file_hash(data: bytes) -> str:
    """파일 sha256. 앞의 UTF-8 BOM은 빼고 센다(브라우저 res.text()가 BOM을 지우므로)."""
    if data.startswith(b"\xef\xbb\xbf"):
        data = data[3:]
    return hashlib.sha256(data).hexdigest()


def validate_list(name, items, current=None):
    """새 내용 검사. 틀리면 Refused. current(지금 파일 목록)가 있으면 항목이 빠지지 않았는지도 본다."""
    if name not in WRITABLE:
        raise Refused(400, "쓸 수 없는 파일이에요")
    key = WRITABLE[name]
    if not isinstance(items, list):
        raise Refused(400, "내용이 목록(JSON 배열)이 아니에요")
    seen = set()
    for i, it in enumerate(items):
        if not isinstance(it, dict):
            raise Refused(400, f"{i + 1}번째 항목이 객체가 아니에요")
        k = it.get(key)
        if not isinstance(k, str) or not k.strip():
            raise Refused(400, f"{i + 1}번째 항목에 {key}가 없어요")
        if key == "qid" and not QID_RE.match(k):
            raise Refused(400, f"{i + 1}번째 항목의 qid가 이상해요: {k}")
        if k in seen:
            raise Refused(400, f"{key} {k}가 두 번 나와요")
        seen.add(k)
        for field in ("name_ko", "kid_text", "period"):
            if field in it and it[field] is not None and not isinstance(it[field], str):
                raise Refused(400, f"{k}의 {field}가 글자가 아니에요")
        for field in ("name_ko", "kid_text"):
            if field in it and isinstance(it[field], str) and not it[field].strip():
                raise Refused(400, f"{k}의 {field}가 비어 있어요")
        if "reviewed" in it and not isinstance(it["reviewed"], bool):
            raise Refused(400, f"{k}의 reviewed가 true/false가 아니에요")
        if name == "landmarks":
            for field in ("name", "line", "note", "yearText", "fact", "era", "place", "country"):
                if field in it and it[field] is not None and not isinstance(it[field], str):
                    raise Refused(400, f"{k}의 {field}가 글자가 아니에요")
            for field in ("name", "line"):
                if not isinstance(it.get(field), str) or not it[field].strip():
                    raise Refused(400, f"{k}의 {field}가 비어 있어요")
            if it.get("kind") not in ("built", "nature"):
                raise Refused(400, f"{k}의 kind는 built 또는 nature여야 해요")
            y = it.get("year")
            if y is not None and (not isinstance(y, int) or isinstance(y, bool) or y == 0):
                raise Refused(400, f"{k}의 year가 정수가 아니거나 0이에요")
        if name == "events" and "year" in it and (not isinstance(it["year"], int) or isinstance(it["year"], bool) or it["year"] == 0):
            raise Refused(400, f"{k}의 year가 정수가 아니거나 0이에요")
    if current is not None:
        old = {it.get(key) for it in current if isinstance(it, dict)}
        missing = sorted(x for x in old - seen if isinstance(x, str))
        if missing:
            raise Refused(400, f"항목이 빠졌어요(이 화면에서는 지울 수 없어요): {', '.join(missing[:5])}")
    return True


def prune_backups(backup_dir, name, keep=BACKUP_KEEP):
    """이 서버가 만든 백업(<name>-YYYYmmdd-HHMMSS-ffffff.json) 중 새것 keep개만 남긴다. 지운 개수를 돌려준다."""
    pat = re.compile(r"^" + re.escape(name) + r"-\d{8}-\d{6}-\d{6}\.json$")
    try:
        mine = sorted(n for n in os.listdir(backup_dir) if pat.match(n))  # 이름 = 시각 순
    except FileNotFoundError:
        return 0
    removed = 0
    for n in mine[:-keep] if keep > 0 else mine:
        try:
            os.unlink(os.path.join(backup_dir, n))
            removed += 1
        except OSError:
            pass
    return removed


def save_file(root, name, body: bytes, base=None, now=None):
    """검사 → 백업 → 원자적 쓰기. 새 파일의 sha256을 돌려준다. base(읽었을 때의 sha256)는 꼭 있어야 한다."""
    if name not in WRITABLE:
        raise Refused(400, "쓸 수 없는 파일이에요")
    if not base:
        raise Refused(428, "처음 읽은 파일 정보(base)가 없어요. 화면을 새로 고친 뒤 다시 해 주세요(고친 내용은 내려받아 두세요)")
    if len(body) > MAX_BODY:
        raise Refused(413, "내용이 너무 커요")
    try:
        items = json.loads(body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as e:
        raise Refused(400, f"JSON을 읽을 수 없어요: {e}")
    content_dir = os.path.join(root, "content")
    path = os.path.join(content_dir, f"{name}.json")
    with _write_lock:
        try:
            with open(path, "rb") as f:
                old_bytes = f.read()
        except FileNotFoundError:
            raise Refused(404, f"content/{name}.json이 없어요")
        if base != file_hash(old_bytes):
            raise Refused(409, "파일이 그사이 바뀌었어요. 화면을 새로 고친 뒤 다시 해 주세요(고친 내용은 내려받아 두세요)")
        try:
            current = json.loads(old_bytes.decode("utf-8-sig"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            current = None  # 지금 파일이 깨져 있으면 빠짐 검사는 건너뛴다
        validate_list(name, items, current if isinstance(current, list) else None)
        text = json.dumps(items, ensure_ascii=False, indent=2) + "\n"
        data = text.encode("utf-8")
        # 백업
        backup_dir = os.path.join(content_dir, ".backup")
        os.makedirs(backup_dir, exist_ok=True)
        stamp = (now or datetime.datetime.now()).strftime("%Y%m%d-%H%M%S-%f")
        shutil.copy2(path, os.path.join(backup_dir, f"{name}-{stamp}.json"))
        prune_backups(backup_dir, name)
        # 같은 폴더의 임시 파일에 쓰고 한 번에 바꾼다
        fd, tmp = tempfile.mkstemp(prefix=f".{name}.", suffix=".tmp", dir=content_dir)
        try:
            with os.fdopen(fd, "wb") as f:
                f.write(data)
                f.flush()
                os.fsync(f.fileno())
            try:
                os.chmod(tmp, os.stat(path).st_mode & 0o777)
            except OSError:
                pass
            os.replace(tmp, path)
        except BaseException:
            try:
                os.unlink(tmp)
            except OSError:
                pass
            raise
    return file_hash(data)


def safe_static_path(root, url_path):
    """주소 경로 → 프로젝트 안의 실제 파일 경로. 밖이거나 숨김 경로면 None."""
    path = urllib.parse.unquote(urllib.parse.urlsplit(url_path).path)
    if "\x00" in path:
        return None
    parts = [p for p in path.split("/") if p not in ("", ".")]
    if any(p == ".." or p.startswith(".") for p in parts):
        return None
    real_root = os.path.realpath(root)
    full = os.path.realpath(os.path.join(real_root, *parts))
    if full != real_root and not full.startswith(real_root + os.sep):
        return None  # 심볼릭 링크로 밖을 가리키는 경우 포함
    return full


def host_ok(host, port):
    return host in (f"127.0.0.1:{port}", f"localhost:{port}")


def origin_ok(origin, port):
    """쓰기 요청의 Origin: 없거나(같은 사이트 일부 브라우저) 이 서버 주소일 때만"""
    if origin is None:
        return True
    return origin in (f"http://127.0.0.1:{port}", f"http://localhost:{port}")


# ---------------------------------------------------------------- 서버
def make_handler(root, port):
    class Handler(http.server.SimpleHTTPRequestHandler):
        server_version = "HistoryGlobeReview/1"

        def __init__(self, *a, **kw):
            super().__init__(*a, directory=root, **kw)

        def end_headers(self):
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            super().end_headers()

        def _json(self, status, obj):
            data = json.dumps(obj, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def _guard_host(self):
            if not host_ok(self.headers.get("Host", ""), port):
                self._json(403, {"ok": False, "error": "이 주소로는 열 수 없어요(127.0.0.1만)"})
                return False
            return True

        def translate_path(self, path):
            full = safe_static_path(root, path)
            # 거절할 경로는 없는 파일 이름으로 바꿔 404가 나게 한다
            return full if full else os.path.join(root, "__refused__", "none")

        def do_GET(self):
            if not self._guard_host():
                return
            p = urllib.parse.urlsplit(self.path).path
            if p == "/api/ping":
                return self._json(200, {"ok": True, "app": APP_ID})
            if p.startswith("/api/"):
                return self._json(404, {"ok": False, "error": "없는 주소예요"})
            if safe_static_path(root, self.path) is None:
                return self.send_error(404)
            return super().do_GET()

        def do_HEAD(self):
            if not self._guard_host():
                return
            if safe_static_path(root, self.path) is None:
                return self.send_error(404)
            return super().do_HEAD()

        def do_POST(self):
            if not self._guard_host():
                return
            u = urllib.parse.urlsplit(self.path)
            if u.path != "/api/save":
                return self._json(404, {"ok": False, "error": "없는 주소예요"})
            if not origin_ok(self.headers.get("Origin"), port):
                return self._json(403, {"ok": False, "error": "다른 사이트에서 온 요청이에요"})
            ctype = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
            if ctype != "application/json":
                return self._json(415, {"ok": False, "error": "JSON으로 보내 주세요"})
            q = urllib.parse.parse_qs(u.query)
            name = (q.get("file") or [""])[0]
            base = (q.get("base") or [""])[0] or None
            try:
                length = int(self.headers.get("Content-Length") or "0")
            except ValueError:
                length = -1
            if length < 0 or length > MAX_BODY:
                return self._json(413, {"ok": False, "error": "내용 크기가 이상해요"})
            body = self.rfile.read(length)
            try:
                h = save_file(root, name, body, base)
            except Refused as e:
                return self._json(e.status, {"ok": False, "error": e.message})
            except OSError as e:
                return self._json(500, {"ok": False, "error": f"파일을 쓰지 못했어요: {e}"})
            self.log_message("saved content/%s.json", name)
            return self._json(200, {"ok": True, "file": name, "hash": h})

    return Handler


def serve(root, port):
    handler = make_handler(root, port)
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    print(f"검토 화면: http://127.0.0.1:{port}/review.html  (끄려면 Ctrl+C)")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()


# ---------------------------------------------------------------- 자체 검사
def selftest():
    """임시 폴더에 작은 content/를 만들어 검사·저장·백업·충돌·경로 막기를 확인한다. 진짜 파일은 건드리지 않는다."""
    import contextlib

    ok = 0

    def check(cond, label):
        nonlocal ok
        if not cond:
            raise AssertionError(label)
        ok += 1

    def refused(fn, status):
        try:
            fn()
        except Refused as e:
            return e.status == status
        return False

    with tempfile.TemporaryDirectory() as tmp:
        content = os.path.join(tmp, "content")
        os.makedirs(content)
        # 진짜 파일이 있으면 그 복사본으로, 없으면 작은 견본으로
        for name, sample in (
            ("descriptions", [{"qid": "Q1", "name_ko": "가", "kid_text": "글", "reviewed": False}]),
            ("events", [{"id": "e-a-1", "name_ko": "가", "year": 1, "lat": 0, "lng": 0, "kid_text": "글", "reviewed": False}]),
        ):
            real = os.path.join(ROOT_DEFAULT, "content", f"{name}.json")
            dst = os.path.join(content, f"{name}.json")
            if os.path.exists(real):
                shutil.copy2(real, dst)
            else:
                with open(dst, "w", encoding="utf-8") as f:
                    json.dump(sample, f, ensure_ascii=False, indent=2)
        with open(os.path.join(tmp, "review.html"), "w") as f:
            f.write("x")
        os.makedirs(os.path.join(tmp, ".git"))

        # 1) 모양 검사
        check(refused(lambda: validate_list("descriptions", {"a": 1}), 400), "목록이 아니면 거절")
        check(refused(lambda: validate_list("descriptions", [1]), 400), "객체가 아니면 거절")
        check(refused(lambda: validate_list("descriptions", [{"name_ko": "x"}]), 400), "qid 없으면 거절")
        check(refused(lambda: validate_list("descriptions", [{"qid": "X1"}]), 400), "qid 모양 틀리면 거절")
        check(refused(lambda: validate_list("descriptions", [{"qid": "Q1"}, {"qid": "Q1"}]), 400), "qid 중복 거절")
        check(refused(lambda: validate_list("events", [{"id": ""}]), 400), "id 빈칸 거절")
        check(refused(lambda: validate_list("events", [{"id": "a", "year": 0}]), 400), "0년 거절")
        check(refused(lambda: validate_list("events", [{"id": "a", "reviewed": "yes"}]), 400), "reviewed 글자 거절")
        check(refused(lambda: validate_list("events", [{"id": "a", "kid_text": "  "}]), 400), "빈 글 거절")
        check(refused(lambda: validate_list("eras", []), 400), "다른 파일 거절")
        check(refused(lambda: validate_list("events", [{"id": "a"}], [{"id": "a"}, {"id": "b"}]), 400), "항목 빠짐 거절")
        check(validate_list("events", [{"id": "a"}, {"id": "b"}], [{"id": "a"}]), "항목 추가는 허용")
        lm = {"id": "x", "name": "가", "line": "글", "kind": "built", "year": 1}
        check(validate_list("landmarks", [lm]), "랜드마크 허용")
        check(refused(lambda: validate_list("landmarks", [dict(lm, line=" ")]), 400), "랜드마크 빈 글 거절")
        check(refused(lambda: validate_list("landmarks", [dict(lm, year=0)]), 400), "랜드마크 0년 거절")
        check(refused(lambda: validate_list("landmarks", [dict(lm, kind="x")]), 400), "랜드마크 kind 거절")
        check(validate_list("landmarks", [dict(lm, kind="nature", year=None)]), "자연 year null 허용")

        # 2) 저장: 백업 + 원자적 쓰기 + 해시
        path = os.path.join(content, "descriptions.json")
        with open(path, "rb") as f:
            before = f.read()
        items = json.loads(before.decode("utf-8-sig"))
        items[0]["reviewed"] = True
        items[0]["kid_text"] = "고친 글이에요."
        body = json.dumps(items, ensure_ascii=False).encode("utf-8")
        h = save_file(tmp, "descriptions", body, base=file_hash(before))
        with open(path, "rb") as f:
            after = f.read()
        check(h == file_hash(after), "돌려준 해시 = 새 파일 해시")
        check(json.loads(after.decode("utf-8"))[0]["kid_text"] == "고친 글이에요.", "고친 글이 들어감")
        check(after.endswith(b"\n") and "고친".encode("utf-8") in after, "UTF-8 그대로(이스케이프 없음)·줄바꿈 끝")
        backups = os.listdir(os.path.join(content, ".backup"))
        check(len(backups) == 1 and backups[0].startswith("descriptions-"), "백업 하나 생김")
        with open(os.path.join(content, ".backup", backups[0]), "rb") as f:
            check(f.read() == before, "백업 = 예전 내용")
        check(not [n for n in os.listdir(content) if n.endswith(".tmp")], "임시 파일이 남지 않음")

        # 3) 충돌: 예전 해시로 다시 저장하면 409, 파일은 그대로
        check(refused(lambda: save_file(tmp, "descriptions", body, base=file_hash(before)), 409), "base 다르면 409")
        with open(path, "rb") as f:
            check(f.read() == after, "409 뒤 파일 그대로")
        # 틀린 JSON·틀린 파일 이름·너무 큰 내용
        hb = file_hash(after)
        check(refused(lambda: save_file(tmp, "descriptions", body), 428), "base 없으면 428")
        check(refused(lambda: save_file(tmp, "descriptions", body, base=""), 428), "base 빈칸이면 428")
        check(refused(lambda: save_file(tmp, "descriptions", b"{not json", base=hb), 400), "깨진 JSON 거절")
        check(refused(lambda: save_file(tmp, "eras", b"[]", base=hb), 400), "eras 쓰기 거절")
        check(refused(lambda: save_file(tmp, "../x", b"[]", base=hb), 400), "경로 이름 거절")
        check(refused(lambda: save_file(tmp, "descriptions", b"[" + b" " * MAX_BODY + b"]", base=hb), 413), "큰 내용 거절")
        check(refused(lambda: save_file(tmp, "descriptions", b"[]", base=hb), 400), "모두 지우기 거절")
        with open(path, "rb") as f:
            check(f.read() == after, "거절 뒤 파일 그대로")
        # 쓰는 중 실패하면 임시 파일을 지우고 원래 파일은 그대로
        real_replace = os.replace

        def boom(*a, **kw):
            raise OSError("가짜 실패")

        os.replace = boom
        try:
            with contextlib.suppress(OSError):
                save_file(tmp, "descriptions", body, base=hb)
        finally:
            os.replace = real_replace
        with open(path, "rb") as f:
            check(f.read() == after, "쓰기 실패해도 원래 파일 그대로")
        check(not [n for n in os.listdir(content) if n.endswith(".tmp")], "실패 뒤 임시 파일 정리")

        # 3b) 백업 정리: 여러 번 저장해도 파일마다 새것 BACKUP_KEEP개만 남고, 다른 이름(merge 백업)은 그대로
        bdir = os.path.join(content, ".backup")
        merge_bak = os.path.join(bdir, "descriptions-merge-20000101-000000.json")
        with open(merge_bak, "w") as f:
            f.write("[]")
        cur = hb
        base_time = datetime.datetime(2030, 1, 1)
        for n in range(BACKUP_KEEP + 5):
            items[0]["kid_text"] = f"고친 글 {n}"
            b = json.dumps(items, ensure_ascii=False).encode("utf-8")
            cur = save_file(tmp, "descriptions", b, base=cur, now=base_time + datetime.timedelta(seconds=n))
        pat = re.compile(r"^descriptions-\d{8}-\d{6}-\d{6}\.json$")
        mine = sorted(n for n in os.listdir(bdir) if pat.match(n))
        check(len(mine) == BACKUP_KEEP, f"백업은 {BACKUP_KEEP}개만 남음")
        check(mine[-1].startswith("descriptions-20300101-000034"), "가장 새 백업이 남음")
        check(os.path.exists(merge_bak), "merge 백업은 지우지 않음")
        check(not any(n.startswith("events-") for n in os.listdir(bdir)), "다른 파일 백업은 건드리지 않음")

        # 4) 정적 경로 막기
        check(safe_static_path(tmp, "/review.html") == os.path.realpath(os.path.join(tmp, "review.html")), "정상 경로")
        check(safe_static_path(tmp, "/../etc/passwd") is None, "위로 올라가기 거절")
        check(safe_static_path(tmp, "/%2e%2e/x") is None, "인코딩한 .. 거절")
        check(safe_static_path(tmp, "/.git/config") is None, "숨김 폴더 거절")
        check(safe_static_path(tmp, "/content/.backup/x.json") is None, "백업 폴더 거절")
        check(safe_static_path(tmp, "/a%00b") is None, "NUL 거절")
        outside = tempfile.mkdtemp()
        try:
            os.symlink(outside, os.path.join(tmp, "link"))
            check(safe_static_path(tmp, "/link/x") is None, "밖을 가리키는 링크 거절")
        finally:
            shutil.rmtree(outside, ignore_errors=True)

        # 5) Host·Origin
        check(host_ok("127.0.0.1:8771", 8771) and host_ok("localhost:8771", 8771), "Host 허용")
        check(not host_ok("evil.example:8771", 8771) and not host_ok("127.0.0.1:80", 8771), "다른 Host 거절")
        check(origin_ok(None, 8771) and origin_ok("http://127.0.0.1:8771", 8771), "Origin 허용")
        check(not origin_ok("https://evil.example", 8771) and not origin_ok("null", 8771), "다른 Origin 거절")

        # 6) 진짜 content/ 파일이 이 검사로 바뀌지 않았는지
        real = os.path.join(ROOT_DEFAULT, "content", "descriptions.json")
        if os.path.exists(real):
            check(os.path.realpath(real) != os.path.realpath(path), "임시 폴더에서만 썼음")

    print(f"selftest ok ({ok} checks)")
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description="부모 검토 화면용 로컬 서버 (127.0.0.1 전용)")
    ap.add_argument("--port", type=int, default=DEFAULT_PORT)
    ap.add_argument("--selftest", action="store_true", help="임시 폴더에서 검사만 하고 끝낸다")
    args = ap.parse_args(argv)
    if args.selftest:
        return selftest()
    serve(ROOT_DEFAULT, args.port)
    return 0


if __name__ == "__main__":
    sys.exit(main())
