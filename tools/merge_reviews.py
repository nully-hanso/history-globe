"""검증 결과 합치기: content/review/*.json → content/descriptions.json, events.json, eras.json

실행: python3 -I tools/merge_reviews.py [--dry-run]

- verdict ok/fixed: changes를 적용하고 reviewed:true로 공개한다. hold는 reviewed:false로 둔다.
- more, review_note는 항목에 그대로 붙인다(빈 값이면 지움). evidence는 사건이면 sources가 비었을 때
  {title,url}로 채운다. 나라는 evidence를 'evidence' 필드로 남긴다(검토 화면에서 보임).
- 설명에 없는 qid(desc)가 오면 새 항목으로 더한다(필수: name_ko, period, kid_text).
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


def main():
    dry = '--dry-run' in sys.argv
    descs, events, eras = load('descriptions.json'), load('events.json'), load('eras.json')
    dby = {d['qid']: d for d in descs}
    eby = {e['id']: e for e in events}
    rby = {r['name']: r for r in eras}
    log, problems = [], []
    counts = {'ok': 0, 'fixed': 0, 'hold': 0, 'new': 0}

    for path in sorted(glob.glob(os.path.join(CONTENT, 'review', '*.json'))):
        try:
            rev = json.load(open(path, encoding='utf-8'))
        except Exception as e:  # 쓰다 만 파일 등
            problems.append(f'{os.path.basename(path)}: 읽기 실패 {e}')
            continue
        for it in rev.get('items', []):
            kind, key, verdict = it.get('kind'), it.get('key'), it.get('verdict')
            ch = it.get('changes') or {}
            if verdict not in ('ok', 'fixed', 'hold'):
                problems.append(f'{key}: verdict 이상 {verdict}')
                continue
            if kind == 'desc':
                tgt = dby.get(key)
                if tgt is None:
                    if not all(isinstance(ch.get(k), str) and ch[k].strip() for k in ('name_ko', 'period', 'kid_text')):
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
                if k == 'year' and v == 0:
                    problems.append(f'{key}: 0년')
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

    for line in log:
        print(line)
    print('합계', counts)
    print('공개(reviewed:true): 나라', sum(1 for d in descs if d.get('reviewed')), '/', len(descs),
          '· 사건', sum(1 for e in events if e.get('reviewed')), '/', len(events))
    if problems:
        print('\n문제:', *problems, sep='\n - ')
    if dry:
        print('(--dry-run: 저장하지 않음)')
        return 0
    bdir = os.path.join(CONTENT, '.backup')
    os.makedirs(bdir, exist_ok=True)
    stamp = time.strftime('%Y%m%d-%H%M%S')
    for name in ('descriptions.json', 'events.json', 'eras.json'):
        shutil.copy2(os.path.join(CONTENT, name), os.path.join(bdir, f'{name[:-5]}-merge-{stamp}.json'))
    save('descriptions.json', descs)
    save('events.json', events)
    save('eras.json', eras)
    print('저장함. 백업:', bdir)
    return 0


if __name__ == '__main__':
    sys.exit(main())
