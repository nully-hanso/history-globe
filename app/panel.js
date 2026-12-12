// 오른쪽 설명 패널 (D4, D16, D21). 글은 모두 textContent로만 넣는다.
// 부모용 링크: 길게 눌러(600ms) 막대가 다 차면 '손을 떼면 열려요' → 손을 뗄 때 연다.
// (손을 떼는 순간이 사용자 동작이라 iPad Safari에서 새 창이 막히지 않는다.)

import { LONG_PRESS_MS, ALLOWED_LINK_PREFIX, MORE_LINK_HOSTS } from './config.js';

const MORE_HOSTS = new Set(MORE_LINK_HOSTS);
const MORE_KINDS = { official: '공식', paper: '논문', encyclopedia: '사전', view: '다른 관점' };
const MORE_MAX = 8;

export function safeLink(url) {
  if (typeof url !== 'string' || !url.startsWith(ALLOWED_LINK_PREFIX)) return null;
  try {
    const u = new URL(url);
    return u.origin === 'https://ko.wikipedia.org' ? u.href : null;
  } catch (e) {
    return null;
  }
}

/**
 * '더 볼거리'·근거 링크 주소 검사: https, 허용 목록(config.js MORE_LINK_HOSTS)의 사이트 이름과 정확히 같을 때만.
 * 아이디·비밀번호·다른 포트가 붙은 주소는 막는다. 통과하면 정리된 주소, 아니면 null.
 */
export function allowedLink(url) {
  if (typeof url !== 'string' || !url.startsWith('https://')) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
    return MORE_HOSTS.has(u.hostname) ? u.href : null;
  } catch (e) {
    return null;
  }
}

/**
 * more 칸 정리: [{ title, url, kind, note }] 중 제목이 있는 것만, 최대 8개.
 * 돌려주는 항목의 href는 허용된 주소일 때만 있다(없으면 링크 없이 제목·설명만).
 */
export function normalizeMore(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const m of list) {
    if (!m || typeof m !== 'object' || typeof m.title !== 'string' || !m.title.trim()) continue;
    out.push({
      title: m.title.trim(),
      note: typeof m.note === 'string' ? m.note.trim() : '',
      kind: Object.prototype.hasOwnProperty.call(MORE_KINDS, m.kind) ? m.kind : null,
      kindLabel: Object.prototype.hasOwnProperty.call(MORE_KINDS, m.kind) ? MORE_KINDS[m.kind] : '',
      href: allowedLink(m.url),
    });
    if (out.length >= MORE_MAX) break;
  }
  return out;
}

const URL_RE = /https?:\/\/\S+/g;

/** 글 속 주소의 끝에 붙은 문장 부호를 뗀다. 닫는 괄호는 여는 괄호보다 많을 때만(위키 주소의 '(왕조)' 등은 지킨다) */
function trimUrl(u) {
  let out = u.replace(/[.,;:!?」』>"'\]]+$/, '');
  while (out.endsWith(')') && (out.match(/\)/g) || []).length > (out.match(/\(/g) || []).length) out = out.slice(0, -1);
  return out;
}

/**
 * 근거(evidence)·사건 근거(sources) 정리: 글자 하나 또는 { title, url, publisher } 를 같은 모양으로.
 * 글자면 그 안의 https?:// 주소를 화면 글에서 빼고, 첫 주소가 허용 목록을 지나면 링크(href)로 쓴다.
 * @returns [{ title, publisher, href(허용된 주소 또는 null), url(원래 주소) }] 최대 max개
 */
export function normalizeSources(list, max = 4) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const s of list) {
    let title = '';
    let publisher = '';
    let url = '';
    if (typeof s === 'string') {
      const m = s.match(URL_RE);
      url = m ? trimUrl(m[0]) : '';
      title = s.replace(URL_RE, ' ').replace(/\s+/g, ' ').trim().replace(/[\s:·(\-—]+$/, '').trim();
    } else if (s && typeof s === 'object') {
      title = typeof s.title === 'string' ? s.title.trim() : '';
      publisher = typeof s.publisher === 'string' ? s.publisher.trim() : '';
      url = typeof s.url === 'string' ? s.url.trim() : '';
    } else continue;
    if (!title) { title = publisher; publisher = ''; }
    if (publisher === title) publisher = '';
    const href = allowedLink(url) || safeLink(url);
    if (!title && !href) continue;
    out.push({ title: title || '자료', publisher, href, url });
    if (out.length >= max) break;
  }
  return out;
}

/** 길게 눌러 여는 '자료 보기' 버튼 하나(더 볼거리·근거 목록이 같이 쓴다). href는 검사를 지난 주소만 */
export function makeLongPressLink(href, labelText = '자료 보기', cls = 'parent-link more-link') {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = cls;
  const prog = document.createElement('span');
  prog.className = 'parent-progress';
  prog.setAttribute('aria-hidden', 'true');
  const label = document.createElement('span');
  label.className = 'parent-label';
  label.textContent = labelText;
  const hint = document.createElement('span');
  hint.className = 'parent-hint';
  hint.textContent = '길게 누르세요';
  btn.append(prog, label, hint);
  bindLongPress(btn, () => href);
  return btn;
}

/**
 * 길게 눌러 여는 링크 버튼 (부모용 링크, 출처 시트 링크가 같이 쓴다).
 * 버튼 안에 .parent-progress / .parent-hint 가 있으면 진행 막대와 안내 글을 바꾼다.
 * 600ms 누르면 '손을 떼면 열려요' → 손을 뗄 때 새 창(손 떼는 순간이 사용자 동작이라 Safari가 막지 않음).
 * 16px 넘게 미끄러지면 취소. 짧게 누르면 아무 일도 없다.
 * @param btn 버튼
 * @param getUrl () => 열 주소 또는 null (부르는 쪽이 검사한 주소만 돌려줄 것)
 */
export function bindLongPress(btn, getUrl) {
  const hint = btn.querySelector('.parent-hint');
  const HINT = hint ? hint.textContent : '';
  let timer = 0;
  let armed = false;
  let press = null;

  function reset() {
    clearTimeout(timer);
    timer = 0;
    armed = false;
    press = null;
    btn.classList.remove('pressing', 'armed');
    if (hint) hint.textContent = HINT;
  }

  btn.addEventListener('pointerdown', (e) => {
    if (!getUrl() || press) return;
    e.preventDefault();
    press = { id: e.pointerId, x: e.clientX, y: e.clientY };
    try { btn.setPointerCapture(e.pointerId); } catch (err) { /* 오래된 Safari */ }
    btn.classList.add('pressing');
    if (hint) hint.textContent = '계속 누르고 있어요…';
    timer = setTimeout(() => {
      armed = true;
      btn.classList.add('armed');
      if (hint) hint.textContent = '손을 떼면 열려요';
    }, LONG_PRESS_MS);
  });
  btn.addEventListener('pointermove', (e) => {
    if (!press || e.pointerId !== press.id) return;
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 16) reset(); // 미끄러지면 취소
  });
  btn.addEventListener('pointerup', (e) => {
    if (!press || e.pointerId !== press.id) return;
    const target = armed ? getUrl() : null;
    reset();
    if (target) window.open(target, '_blank', 'noopener,noreferrer');
  });
  btn.addEventListener('pointercancel', reset);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  btn.addEventListener('click', (e) => e.preventDefault()); // 짧게 누르면 아무 일도 없다
  return { reset };
}

export function createPanel(root) {
  const $ = (sel) => root.querySelector(sel);
  const el = {
    kicker: $('.panel-kicker'),
    badge: $('.panel-badge'),
    title: $('.panel-title'),
    period: $('.panel-period'),
    influence: $('.panel-influence'),
    more: $('.more'),
    moreList: $('.more-list'),
    text: $('.panel-text'),
    note: $('.panel-note'),
    parent: $('.parent'),
    link: $('.parent-link'),
    sources: $('.parent-sources'),
    evidence: $('.evidence'),
    evidenceList: $('.evidence-list'),
    dev: $('.panel-dev'),
  };
  let url = null;
  let lastKey = null; // 같은 나라·사건을 다시 보일 때는 더 볼거리·근거 목록을 다시 그리지 않는다(펼친 채로 둔다)

  function setText(node, value) {
    const v = value == null ? '' : String(value);
    node.textContent = v;
    node.hidden = v === '';
  }

  /** 더 볼거리: 늘 접힌 채로 시작한다. 링크는 허용된 주소만, 길게 눌러야 열린다 */
  function renderMore(list) {
    const items = normalizeMore(list);
    el.moreList.textContent = '';
    el.more.open = false;
    el.more.hidden = items.length === 0;
    for (const m of items) {
      const li = document.createElement('li');
      li.className = 'more-item';
      const head = document.createElement('div');
      head.className = 'more-head';
      if (m.kindLabel) {
        const tag = document.createElement('span');
        tag.className = `more-kind k-${m.kind}`;
        tag.textContent = m.kindLabel;
        head.appendChild(tag);
      }
      const title = document.createElement('span');
      title.className = 'more-title';
      title.textContent = m.title;
      head.appendChild(title);
      li.appendChild(head);
      if (m.note) {
        const note = document.createElement('p');
        note.className = 'more-note';
        note.textContent = m.note;
        li.appendChild(note);
      }
      if (m.href) li.appendChild(makeLongPressLink(m.href));
      el.moreList.appendChild(li);
    }
  }

  /** 근거 자료(부모용, 작은 글씨): 늘 접힌 채로 시작. 제목 · 펴낸 곳, 허용된 주소면 길게 눌러 '자료 보기' */
  function renderEvidence(list) {
    const items = normalizeSources(list, 4);
    if (!el.evidence) return 0;
    el.evidenceList.textContent = '';
    el.evidence.open = false;
    el.evidence.hidden = items.length === 0;
    for (const s of items) {
      const li = document.createElement('li');
      li.className = 'more-item';
      const head = document.createElement('div');
      head.className = 'more-head';
      const title = document.createElement('span');
      title.className = 'more-title';
      title.textContent = s.title;
      head.appendChild(title);
      li.appendChild(head);
      if (s.publisher) {
        const pub = document.createElement('p');
        pub.className = 'more-note';
        pub.textContent = s.publisher;
        li.appendChild(pub);
      }
      if (s.href) li.appendChild(makeLongPressLink(s.href));
      el.evidenceList.appendChild(li);
    }
    return items.length;
  }

  /**
   * @param c { key, kicker, badge, peek(작은 카드 요소), title, period, influence, text, note, more, evidence, link, sources, dev, actions }
   *   actions: [{ label, onClick, primary }] 글 아래 큰 단추(카드로 보기, 3D로 돌려 보기 등)
   *   key: 같은 key로 다시 부르면 더 볼거리·근거 목록은 그대로 둔다(펼친 상태 유지). 없으면 늘 새로 그린다.
   * @param animate false면 살짝 깜빡이는 효과 없이 바꾼다(연도를 끄는 동안)
   */
  function show(c, animate = true) {
    root.classList.toggle('is-idle', !!c.idle); // 아무것도 고르지 않은 안내(좁은 화면 연표에서 작게)
    setText(el.kicker, c.peek ? '' : c.kicker); // 작은 카드에 종류 표시가 있다
    setText(el.badge, c.badge);
    // 카드가 있으면 작은 카드(이름·때·글이 들어 있다)가 제목·기간·글 자리를 대신한다
    renderPeek(c.peek);
    setText(el.title, c.peek ? '' : c.title);
    setText(el.period, c.peek ? '' : c.period);
    setText(el.influence, c.influence);
    setText(el.text, c.peek ? '' : c.text);
    setText(el.note, c.note);
    renderActions(c.actions, c.peek);
    const same = c.key != null && c.key === lastKey;
    lastKey = c.key != null ? c.key : null;
    if (!same) {
      root.scrollTop = 0; // 새 나라·사건은 위에서부터 읽는다
      renderMore(c.more);
      renderEvidence(c.evidence);
    }
    setText(el.sources, c.sources);
    setText(el.dev, c.dev);
    url = safeLink(c.link);
    el.link.hidden = !url;
    const hasEvidence = !!el.evidence && !el.evidence.hidden;
    el.parent.hidden = !url && !c.sources && !hasEvidence;
    resetPress();
    if (!animate) return;
    root.classList.remove('fade');
    void root.offsetWidth; // 부드럽게 다시 나타나기
    root.classList.add('fade');
    // 앱이 뒤로 가 있으면 애니메이션이 멈춰 흐린 채 남을 수 있다 → 끝나면(또는 0.5초 뒤) 반드시 뗀다
    clearTimeout(fadeTimer);
    fadeTimer = setTimeout(() => root.classList.remove('fade'), 500);
  }
  // 작은 카드 자리(제목 앞). 없으면 비운다
  let peekEl = null;
  function renderPeek(node) {
    if (!peekEl) {
      peekEl = document.createElement('div');
      peekEl.className = 'panel-peek';
      el.title.before(peekEl);
    }
    peekEl.replaceChildren(...(node ? [node] : []));
    peekEl.hidden = !node;
  }
  // 글 아래 큰 단추 줄(없으면 숨김). 요소가 없으면 글 바로 뒤에 만든다
  // 2026-12-12 사용자: 작은 카드에서 '큰 카드로 보기'가 글 아래에 있어 내려야 보여 불편 →
  //   작은 카드가 있으면 주 단추(primary)는 작은 카드 안 글 위(이름·때 바로 아래)로, 나머지 단추는 그대로 글 아래
  let actionsEl = root.querySelector('.panel-actions');
  const topEl = document.createElement('div');
  topEl.className = 'panel-actions peek-acts';
  topEl.hidden = true;
  function actionBtn(a) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = a.primary ? 'panel-action primary' : 'panel-action';
    b.textContent = a.label;
    b.addEventListener('click', a.onClick);
    return b;
  }
  function renderActions(list, peekNode) {
    if (!actionsEl) {
      actionsEl = document.createElement('div');
      actionsEl.className = 'panel-actions';
      el.text.after(actionsEl);
    }
    const all = list || [];
    const peekText = peekNode && peekNode.querySelector('.peek-text');
    const top = peekText ? all.filter((a) => a.primary) : [];
    const rest = all.filter((a) => !top.includes(a));
    topEl.replaceChildren(...top.map(actionBtn));
    topEl.hidden = !top.length;
    if (top.length) peekText.before(topEl);
    else topEl.remove();
    actionsEl.textContent = '';
    actionsEl.hidden = !rest.length;
    for (const a of rest) actionsEl.appendChild(actionBtn(a));
  }
  let fadeTimer = 0;
  root.addEventListener('animationend', () => root.classList.remove('fade'));

  const press = bindLongPress(el.link, () => url);
  function resetPress() { press.reset(); }

  // 같은 때 다른 곳에서는
  const relRoot = $('.related');
  const relList = $('.related-list');
  /**
   * @param items [{ tag, title, sub, kind:'event'|'polity' }]
   * @param onPick (index) => void
   */
  function setRelated(items, onPick) {
    if (!relRoot) return;
    relList.textContent = '';
    relRoot.hidden = !items || items.length === 0;
    (items || []).forEach((it, i) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `related-item k-${it.kind}`;
      const tag = document.createElement('span');
      tag.className = 'related-tag';
      tag.textContent = it.tag;
      const title = document.createElement('span');
      title.className = 'related-title';
      title.textContent = it.title;
      btn.append(tag, title);
      if (it.sub) {
        const sub = document.createElement('span');
        sub.className = 'related-sub';
        sub.textContent = it.sub;
        btn.appendChild(sub);
      }
      btn.addEventListener('click', () => onPick(i));
      li.appendChild(btn);
      relList.appendChild(li);
    });
  }

  return { show, setRelated };
}
