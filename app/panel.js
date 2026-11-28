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
    dev: $('.panel-dev'),
  };
  let url = null;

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
      if (m.href) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'parent-link more-link';
        const prog = document.createElement('span');
        prog.className = 'parent-progress';
        prog.setAttribute('aria-hidden', 'true');
        const label = document.createElement('span');
        label.className = 'parent-label';
        label.textContent = '자료 보기';
        const hint = document.createElement('span');
        hint.className = 'parent-hint';
        hint.textContent = '길게 누르세요';
        btn.append(prog, label, hint);
        const href = m.href;
        bindLongPress(btn, () => href);
        li.appendChild(btn);
      }
      el.moreList.appendChild(li);
    }
  }

  /**
   * @param c { kicker, badge, title, period, influence, text, note, more, link, sources, dev }
   * @param animate false면 살짝 깜빡이는 효과 없이 바꾼다(연도를 끄는 동안)
   */
  function show(c, animate = true) {
    setText(el.kicker, c.kicker);
    setText(el.badge, c.badge);
    setText(el.title, c.title);
    setText(el.period, c.period);
    setText(el.influence, c.influence);
    setText(el.text, c.text);
    setText(el.note, c.note);
    renderMore(c.more);
    setText(el.sources, c.sources);
    setText(el.dev, c.dev);
    url = safeLink(c.link);
    el.link.hidden = !url;
    el.parent.hidden = !url && !c.sources;
    resetPress();
    if (!animate) return;
    root.classList.remove('fade');
    void root.offsetWidth; // 부드럽게 다시 나타나기
    root.classList.add('fade');
    // 앱이 뒤로 가 있으면 애니메이션이 멈춰 흐린 채 남을 수 있다 → 끝나면(또는 0.5초 뒤) 반드시 뗀다
    clearTimeout(fadeTimer);
    fadeTimer = setTimeout(() => root.classList.remove('fade'), 500);
  }
  let fadeTimer = 0;
  root.addEventListener('animationend', () => root.classList.remove('fade'));

  const press = bindLongPress(el.link, () => url);
  function resetPress() { press.reset(); }

  return { show };
}
