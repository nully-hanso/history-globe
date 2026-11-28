// 오른쪽 설명 패널 (D4, D16, D21). 글은 모두 textContent로만 넣는다.
// 부모용 링크: 길게 눌러(600ms) 막대가 다 차면 '손을 떼면 열려요' → 손을 뗄 때 연다.
// (손을 떼는 순간이 사용자 동작이라 iPad Safari에서 새 창이 막히지 않는다.)

import { LONG_PRESS_MS, ALLOWED_LINK_PREFIX } from './config.js';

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

  /**
   * @param c { kicker, badge, title, period, influence, text, note, link, sources, dev }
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
  }

  const press = bindLongPress(el.link, () => url);
  function resetPress() { press.reset(); }

  return { show };
}
