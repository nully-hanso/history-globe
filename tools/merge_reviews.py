"""검증 결과 합치기: content/review/*.json → content/descriptions.json, events.json, eras.json, landmarks.json

실행: python3 -I tools/merge_reviews.py [--dry-run] [--reapply]

- 한 번만 적용한다: 적용을 마친 검증 파일은 content/review/applied/<이름>-<시각>.json으로 옮긴다.
  그래서 다시 실행해도 부모가 검토 화면에서 고친 내용을 예전 검증 결과로 덮어쓰지 않는다.
  --reapply: applied/ 안의 파일까지 다시 적용한다(일부러 덮어쓸 때만).
- 바꿀 값의 모양을 검사한다: year는 0이 아닌 정수, lat은 -90~90, lng는 -180~180, 글 필드는 빈칸이 아닌 글자.
  틀린 값은 적용하지 않고 '문제'로 알린다(그 파일은 applied/로 옮기지 않는다).

- verdict ok/fixed: changes를 적용하고 reviewed:true로 공개한다. hold는 reviewed:false로 둔다.
- more, review_note는 항목에 그대로 붙인다(빈 값이면 지움). evidence는 사건이면 sources가 비었을 때
  {title,url}로 채운다. 나라는 evidence를 'evidence' 필드로 남긴다(검토 화면에서 보임).
- 설명에 없는 qid(desc)가 오면 새 항목으로 더한다(필수: name_ko, period, kid_text).
- new_events: 새 사건 핀 목록. id가 이미 있으면 건너뛴다(덮어쓰지 않음). 필수: id(e-로 시작), name_ko, year, lat, lng, kid_text.
- kind 'landmark'(key = landmarks.json의 id): 아래 LANDMARK_FIELDS만 바꾼다. 새 랜드마크는 만들지 않는다.
- 원본은 content/.backup/에 백업하고, 바꾼 내용 요약을 출력한다.
"""
import glob
import json
import os
import shutil
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTENT = os.path.join(ROOT, 'content')
DESC_FIELDS = {'name_ko', 'period', 'kid_text', 'influence_note', 'wiki_ko'}
EVENT_FIELDS = {'name_ko', 'year', 'lat', 'lng', 'kid_text', 'sources'}
ERA_FIELDS = {'name', 'from', 'to', 'color'}
LANDMARK_FIELDS = {'name', 'country', 'place', 'year', 'yearText', 'era', 'fact', 'note', 'line', 'lat', 'lon', 'sources'}
TEXT_FIELDS = {'name_ko', 'period', 'kid_text', 'name', 'line'}  # 빈칸이 아닌 글자여야 한다
NULLABLE_TEXT = {'influence_note', 'wiki_ko', 'yearText', 'era', 'fact', 'note', 'place', 'country'}  # 글자 또는 null
REVIEW_DIR = os.path.join(CONTENT, 'review')
APPLIED_DIR = os.path.join(REVIEW_DIR, 'applied')


def is_int(v):
    return isinstance(v, int) and not isinstance(v, bool)


def is_num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and v == v  # NaN 빼기


def check_value(k, v):
    """바꿀 값 검사. 틀리면 이유(글자), 맞으면 None"""
    if k in ('year', 'from', 'to'):
        if not is_int(v) or v == 0:
            return f'{k}는 0이 아닌 정수여야 해요({v!r})'
    elif k == 'lat':
        if not is_num(v) or not -90 <= v <= 90:
            return f'lat은 -90~90 숫자여야 해요({v!r})'
    elif k in ('lng', 'lon'):
        if not is_num(v) or not -180 <= v <= 180:
            return f'{k}는 -180~180 숫자여야 해요({v!r})'
    elif k in TEXT_FIELDS:
        if not isinstance(v, str) or not v.strip():
            return f'{k}는 빈칸이 아닌 글자여야 해요'
    elif k in NULLABLE_TEXT:
        if v is not None and not (isinstance(v, str) and v.strip()):
            return f'{k}는 글자 또는 null이어야 해요'
    elif k == 'sources':
        if not isinstance(v, list) or not all(isinstance(x, str) and x.strip() or isinstance(x, dict) and (x.get('title') or x.get('url')) for x in v):
            return 'sources는 글자 또는 {title,url} 목록이어야 해요'
    elif k == 'color':
        if not isinstance(v, str) or not v.startswith('#'):
            return 'color는 #으로 시작하는 색이어야 해요'
    return None


def load(name):
    with open(os.path.join(CONTENT, name), encoding='utf-8') as f:
        return json.load(f)


def save(name, data):
    path = os.path.join(CONTENT, name)
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write('\n')
    os.replace(tmp, path)


def clean_more(more):
    out = []
    for m in more or []:
        if isinstance(m, dict) and isinstance(m.get('title'), str) and m['title'].strip():
            out.append({k: m[k] for k in ('title', 'url', 'kind', 'note') if m.get(k)})
    return out


def review_files(reapply):
    """적용할 검증 파일 목록: content/review/*.json (+ --reapply면 applied/*.json)"""
    files = sorted(glob.glob(os.path.join(REVIEW_DIR, '*.json')))
    if reapply:
        files += sorted(glob.glob(os.path.join(APPLIED_DIR, '*.json')))
    return files


def move_applied(path, stamp):
    """적용을 마친 파일을 applied/<이름>-<시각>.json으로 옮긴다(이미 applied/ 안이면 그대로)"""
    if os.path.dirname(os.path.abspath(path)) == os.path.abspath(APPLIED_DIR):
        return None
    os.makedirs(APPLIED_DIR, exist_ok=True)
    base = os.path.splitext(os.path.basename(path))[0]
    dst = os.path.join(APPLIED_DIR, f'{base}-{stamp}.json')
    n = 1
    while os.path.exists(dst):
        n += 1
        dst = os.path.join(APPLIED_DIR, f'{base}-{stamp}-{n}.json')
    shutil.move(path, dst)
    return dst


def main():
    dry = '--dry-run' in sys.argv
    reapply = '--reapply' in sys.argv
    descs, events, eras = load('descriptions.json'), load('events.json'), load('eras.json')
    dby = {d['qid']: d for d in descs}
    eby = {e['id']: e for e in events}
    rby = {r['name']: r for r in eras}
    has_lm = os.path.exists(os.path.join(CONTENT, 'landmarks.json'))
    landmarks = load('landmarks.json') if has_lm else []
    lby = {x['id']: x for x in landmarks}
    log, problems = [], []
    counts = {'ok': 0, 'fixed': 0, 'hold': 0, 'new': 0}
    applied_ok = []  # 문제 없이 적용한 파일(저장 뒤 applied/로 옮긴다)

    files = review_files(reapply)
    if not files:
        print('적용할 검증 파일이 없어요 (content/review/*.json). 이미 적용한 파일은 content/review/applied/에 있어요.')
        if not reapply and glob.glob(os.path.join(APPLIED_DIR, '*.json')):
            print('일부러 다시 적용하려면 --reapply 를 붙이세요(부모가 고친 내용을 덮어쓸 수 있어요).')
        return 0

    for path in files:
        try:
            with open(path, encoding='utf-8') as f:
                rev = json.load(f)
        except Exception as e:  # 쓰다 만 파일 등
            problems.append(f'{os.path.basename(path)}: 읽기 실패 {e}')
            continue
        if not isinstance(rev, dict) or not isinstance(rev.get('items', []), list):
            problems.append(f'{os.path.basename(path)}: 모양이 이상함(items 목록 없음)')
            continue
        before = len(problems)
        for ne in rev.get('new_events') or []:
            if not isinstance(ne, dict) or not isinstance(ne.get('id'), str) or not ne['id'].startswith('e-'):
                problems.append(f'{os.path.basename(path)}: new_events 항목 id 이상'); continue
            if ne['id'] in eby:
                log.append(f'event {ne["id"]} 이미 있음 → 건너뜀'); continue
            bad = [why for k in ('name_ko', 'year', 'lat', 'lng', 'kid_text') for why in [check_value(k, ne.get(k))] if why]
            if 'sources' in ne:
                why = check_value('sources', ne['sources'])
                if why: bad.append(why)
            if bad:
                problems.extend(f'{ne["id"]}: {w}' for w in bad); continue
            ev = {k: ne[k] for k in ('id', 'name_ko', 'year', 'lat', 'lng', 'kid_text', 'sources') if k in ne}
            more = clean_more(ne.get('more'))
            if more: ev['more'] = more
            if isinstance(ne.get('review_note'), str) and ne['review_note'].strip(): ev['review_note'] = ne['review_note'].strip()
            ev['reviewed'] = ne.get('reviewed', True) is True
            events.append(ev); eby[ev['id']] = ev
            counts['new'] += 1
            log.append(f'event {ev["id"]} new')
        for it in rev.get('items', []):
            if not isinstance(it, dict):
                problems.append(f'{os.path.basename(path)}: 항목이 객체가 아님')
                continue
            kind, key, verdict = it.get('kind'), it.get('key'), it.get('verdict')
            ch = it.get('changes') or {}
            if not isinstance(ch, dict):
                problems.append(f'{key}: changes가 객체가 아님')
                continue
            bad = [(k, why) for k, v in ch.items() for why in [check_value(k, v)] if why]
            if bad:
                problems.extend(f'{key}: {why}' for _, why in bad)
                ch = {k: v for k, v in ch.items() if k not in {b[0] for b in bad}}
            if verdict not in ('ok', 'fixed', 'hold'):
                problems.append(f'{key}: verdict 이상 {verdict}')
                continue
            if kind == 'desc':
                tgt = dby.get(key)
                if tgt is None:
                    if not all(isinstance(ch.get(k), str) and ch[k].strip() for k in ('name_ko', 'period', 'kid_text')):
                        # (틀린 값은 위에서 이미 빠졌다)
                        problems.append(f'{key}: 새 설명인데 필수 필드가 없음')
                        continue
                    tgt = {'qid': key, 'name_ko': '', 'period': '', 'kid_text': '', 'wiki_ko': None,
                           'influence_note': None, 'reviewed': False}
                    descs.append(tgt)
                    dby[key] = tgt
                    counts['new'] += 1
                allowed = DESC_FIELDS
            elif kind == 'event':
                tgt = eby.get(key)
                if tgt is None:
                    problems.append(f'{key}: 없는 사건')
                    continue
                allowed = EVENT_FIELDS
            elif kind == 'landmark':
                tgt = lby.get(key)
                if tgt is None:
                    problems.append(f'{key}: 없는 랜드마크')
                    continue
                allowed = LANDMARK_FIELDS
            elif kind == 'era':
                tgt = rby.get(key)
                if tgt is None:
                    problems.append(f'{key}: 없는 시대 띠')
                    continue
                for k, v in ch.items():
                    if k in ERA_FIELDS:
                        tgt[k] = v
                log.append(f'era {key}: {sorted(ch)}')
                continue
            else:
                problems.append(f'{key}: kind 이상 {kind}')
                continue
            for k, v in ch.items():
                if k not in allowed:
                    problems.append(f'{key}: 바꿀 수 없는 필드 {k}')
                    continue
                tgt[k] = v
            more = clean_more(it.get('more'))
            if more:
                tgt['more'] = more
            elif 'more' in tgt:
                del tgt['more']
            note = it.get('review_note')
            if isinstance(note, str) and note.strip():
                tgt['review_note'] = note.strip()
            ev = [e for e in (it.get('evidence') or []) if isinstance(e, dict) and e.get('url')]
            if kind == 'event' and not tgt.get('sources') and ev:
                tgt['sources'] = [{'title': e.get('title') or e['url'], 'url': e['url']} for e in ev[:2]]
            if kind == 'desc' and ev:
                tgt['evidence'] = [{k: e[k] for k in ('title', 'publisher', 'url') if e.get(k)} for e in ev[:4]]
            tgt['reviewed'] = verdict != 'hold'
            counts[verdict] += 1
            log.append(f'{kind} {key} {verdict} {sorted(ch)}{" +more" if more else ""}')
        if len(problems) == before:
            applied_ok.append(path)

    for line in log:
        print(line)
    print('합계', counts)
    print('공개(reviewed:true): 나라', sum(1 for d in descs if d.get('reviewed')), '/', len(descs),
          '· 사건', sum(1 for e in events if e.get('reviewed')), '/', len(events),
          '· 랜드마크', sum(1 for x in landmarks if x.get('reviewed')), '/', len(landmarks))
    if problems:
        print('\n문제:', *problems, sep='\n - ')
    if dry:
        print('(--dry-run: 저장하지 않음)')
        return 0
    bdir = os.path.join(CONTENT, '.backup')
    os.makedirs(bdir, exist_ok=True)
    stamp = time.strftime('%Y%m%d-%H%M%S')
    for name in ('descriptions.json', 'events.json', 'eras.json') + (('landmarks.json',) if has_lm else ()):
        shutil.copy2(os.path.join(CONTENT, name), os.path.join(bdir, f'{name[:-5]}-merge-{stamp}.json'))
    save('descriptions.json', descs)
    save('events.json', events)
    save('eras.json', eras)
    if has_lm:
        save('landmarks.json', landmarks)
    print('저장함. 백업:', bdir)
    # 문제 없이 적용한 파일만 applied/로 옮긴다(다음 실행에서 다시 적용하지 않게). 문제 있던 파일은 고친 뒤 다시.
    for path in applied_ok:
        dst = move_applied(path, stamp)
        if dst:
            print('적용 끝 → 옮김:', os.path.relpath(dst, ROOT))
    left = [p for p in files if p not in applied_ok and os.path.dirname(os.path.abspath(p)) != os.path.abspath(APPLIED_DIR)]
    if left:
        print('문제가 있어 옮기지 않은 파일(고친 뒤 다시 실행):', *[os.path.basename(p) for p in left])
    return 0


if __name__ == '__main__':
    sys.exit(main())
