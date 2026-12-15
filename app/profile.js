// 누구 기록인지 나누기: 아이 / 어른 테스트 (2026-12-10 사용자 요청).
// 같은 아이패드에서 아이가 한 퀴즈·카드 긁기 기록과 어른이 시험해 본 기록이 섞이지 않게 한다.
//
// 방법: 어른 테스트일 때는 이 앱의 localStorage 칸('hg'로 시작하는 이름) 전부를 '이름~test' 칸으로 돌려 쓴다.
//   퀴즈(hg-quiz, hg-quiz-cards), 카드 긁기(hg.cards.v1), 화면 설정(이름표·갈래 켜기 등)까지 모두 따로라서
//   테스트하다 바꾼 것이 아이 화면에 남지 않는다. sessionStorage는 그대로.
//   각 화면 모듈은 고칠 필요가 없다(새 화면도 저절로 따른다). 그래서 모듈보다 먼저, 일반 스크립트로 읽는다.
// 바꾸기: 첫 화면 제목 '세계사 지구본'을 길게 누르기(1.2초) → 어른 창. 테스트 중에는 모든 화면 위 가운데
//   '테스트 중' 표와 귤색 테두리가 보이고, 표를 누르면 같은 창이 열린다. 바꾸면 그 화면을 다시 읽는다.
(function () {
  var PKEY = 'hg-profile';
  var SUF = '~test';
  var HOLD_MS = 1200;
  var P = window.Storage && window.Storage.prototype;
  if (!P) return;
  var rawGet = P.getItem, rawSet = P.setItem, rawRm = P.removeItem;
  var local = null;
  try { local = window.localStorage; } catch (e) { local = null; }
  if (!local) return;

  var mode = 'child';
  try { if (rawGet.call(local, PKEY) === 'test') mode = 'test'; } catch (e) { /* 아이로 */ }

  function mapKey(store, k) {
    k = String(k);
    if (mode === 'test' && store === local && k.indexOf('hg') === 0 && k !== PKEY && k.slice(-SUF.length) !== SUF) return k + SUF;
    return k;
  }
  P.getItem = function (k) { return rawGet.call(this, mapKey(this, k)); };
  P.setItem = function (k, v) { return rawSet.call(this, mapKey(this, k), v); };
  P.removeItem = function (k) { return rawRm.call(this, mapKey(this, k)); };

  // 아이 '배운 기록'(퀴즈·카드 긁기). 화면 설정은 넣지 않는다.
  var PROGRESS = ['hg-quiz', 'hg-quiz-cards', 'hg.cards.v1', 'hg-card-hint-n', 'hg.puzzle.v1'];
  function allKeys() {
    var out = [];
    try { for (var i = 0; i < local.length; i++) out.push(local.key(i)); } catch (e) { /* 그만 */ }
    return out;
  }
  function clearTest() {
    allKeys().forEach(function (k) { if (k && k.indexOf('hg') === 0 && k.slice(-SUF.length) === SUF) rawRm.call(local, k); });
  }
  function clearChild() {
    PROGRESS.forEach(function (k) { rawRm.call(local, k); });
  }
  function setMode(m) {
    try { if (m === 'test') rawSet.call(local, PKEY, 'test'); else rawRm.call(local, PKEY); } catch (e) { /* 못 바꿈 */ }
    location.reload();
  }

  window.HGProfile = { get: function () { return mode; }, set: setMode, clearTest: clearTest, open: function () { openPanel(); } };
  if (mode === 'test') document.documentElement.classList.add('hg-test');

  // ---------- 화면 ----------
  var CSS = '' +
    'html.hg-test::after{content:"";position:fixed;inset:0;border:4px solid #F2994A;pointer-events:none;z-index:2147483000}' +
    '.hgp-badge{position:fixed;left:50%;top:0;transform:translateX(-50%);z-index:2147483001;margin-top:env(safe-area-inset-top);' +
    'font:700 12px/1 system-ui,-apple-system,sans-serif;color:#1B2140;background:#F2994A;border:0;border-radius:0 0 9px 9px;padding:3px 12px 5px;' +
    '-webkit-tap-highlight-color:transparent;cursor:pointer}' +
    '.hgp-back{position:fixed;inset:0;z-index:2147483002;background:rgba(8,12,32,.72);display:flex;align-items:center;justify-content:center;padding:20px}' +
    '.hgp-box{width:min(420px,100%);background:#FBF6EC;color:#1B2140;border-radius:20px;padding:22px 20px 16px;font-family:system-ui,-apple-system,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.45)}' +
    '.hgp-box h2{margin:0 0 4px;font-size:20px}' +
    '.hgp-box p{margin:0 0 14px;font-size:14px;color:#4A5070;line-height:1.45}' +
    '.hgp-opt{display:block;width:100%;text-align:left;margin:0 0 10px;padding:14px 16px;border-radius:14px;border:2px solid #D9D2C3;background:#fff;color:inherit;font:inherit;cursor:pointer}' +
    '.hgp-opt b{display:block;font-size:17px;margin-bottom:3px}' +
    '.hgp-opt span{font-size:13.5px;color:#4A5070}' +
    '.hgp-opt.on{border-color:#F2994A;background:#FFF1E2}' +
    '.hgp-opt.on b::after{content:"  · 지금";color:#D9731E;font-weight:700}' +
    '.hgp-row{display:flex;gap:8px;flex-wrap:wrap;justify-content:space-between;align-items:center;margin-top:6px}' +
    '.hgp-link{border:0;background:none;color:#4A5070;font:inherit;font-size:13.5px;text-decoration:underline;padding:8px 2px;cursor:pointer;position:relative}' +
    '.hgp-link.hold{color:#B3261E}' +
    '.hgp-link .bar{position:absolute;left:0;bottom:2px;height:3px;width:0;background:#B3261E;border-radius:2px}' +
    '.hgp-close{border:0;background:#1B2140;color:#fff;font:inherit;font-weight:700;border-radius:999px;padding:10px 18px;cursor:pointer}' +
    '.hgp-done{font-size:13px;color:#2E7D32;min-height:1em;margin-top:6px}';

  function addStyle() {
    if (document.getElementById('hgp-style')) return;
    var s = document.createElement('style');
    s.id = 'hgp-style';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }

  // 길게 눌러야 하는 단추(되돌릴 수 없는 지우기)
  function holdButton(btn, ms, done) {
    var bar = el('i', 'bar');
    btn.appendChild(bar);
    var start = 0, raf = 0;
    function tick() {
      var p = Math.min(1, (Date.now() - start) / ms);
      bar.style.width = (p * 100) + '%';
      if (p >= 1) { stop(); done(); return; }
      raf = requestAnimationFrame(tick);
    }
    function begin(e) { e.preventDefault(); start = Date.now(); raf = requestAnimationFrame(tick); }
    function stop() { cancelAnimationFrame(raf); bar.style.width = '0'; }
    btn.addEventListener('pointerdown', begin);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { btn.addEventListener(ev, stop); });
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  var panel = null;
  function openPanel() {
    if (panel) return;
    addStyle();
    panel = el('div', 'hgp-back');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    var box = el('div', 'hgp-box');
    box.appendChild(el('h2', null, '누구 기록으로 쓸까요?'));
    box.appendChild(el('p', null, '어른이 시험해 볼 때는 ‘어른 테스트’로 바꿔 두세요. 퀴즈·카드 기록과 화면 설정이 따로 남고, 아이 기록은 그대로예요.'));

    var kid = el('button', 'hgp-opt' + (mode === 'child' ? ' on' : ''), '<b>아이</b><span>아이가 푼 퀴즈, 긁어 본 카드가 쌓여요</span>');
    var test = el('button', 'hgp-opt' + (mode === 'test' ? ' on' : ''), '<b>어른 테스트</b><span>따로 기록해요. 모든 화면에 귤색 테두리가 보여요</span>');
    kid.type = test.type = 'button';
    kid.addEventListener('click', function () { if (mode !== 'child') setMode('child'); else closePanel(); });
    test.addEventListener('click', function () { if (mode !== 'test') setMode('test'); else closePanel(); });
    box.appendChild(kid);
    box.appendChild(test);

    var row = el('div', 'hgp-row');
    var left = el('div');
    var done = el('div', 'hgp-done');
    if (mode === 'test') {
      var clr = el('button', 'hgp-link', '테스트 기록 지우기');
      clr.type = 'button';
      clr.addEventListener('click', function () { clearTest(); setMode('test'); });
      left.appendChild(clr);
    } else {
      var wipe = el('button', 'hgp-link hold', '아이 기록 처음부터 (길게 누르기)');
      wipe.type = 'button';
      holdButton(wipe, 2000, function () { clearChild(); done.textContent = '아이 퀴즈·카드 기록을 지웠어요.'; setTimeout(function () { location.reload(); }, 900); });
      left.appendChild(wipe);
    }
    var close = el('button', 'hgp-close', '닫기');
    close.type = 'button';
    close.addEventListener('click', closePanel);
    row.appendChild(left);
    row.appendChild(close);
    box.appendChild(row);
    box.appendChild(done);
    panel.appendChild(box);
    panel.addEventListener('click', function (e) { if (e.target === panel) closePanel(); });
    document.body.appendChild(panel);
  }
  function closePanel() { if (panel) { panel.remove(); panel = null; } }

  // 길게 누르면 어른 창(첫 화면 제목 등 data-profile-hold가 붙은 곳)
  function wireHold(target) {
    var timer = null;
    target.addEventListener('pointerdown', function () {
      clearTimeout(timer);
      timer = setTimeout(function () { timer = null; openPanel(); }, HOLD_MS);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) {
      target.addEventListener(ev, function () { clearTimeout(timer); timer = null; });
    });
    target.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    target.style.webkitUserSelect = 'none';
    target.style.userSelect = 'none';
    target.style.webkitTouchCallout = 'none';
  }

  function ready() {
    addStyle();
    var holds = document.querySelectorAll('[data-profile-hold]');
    for (var i = 0; i < holds.length; i++) wireHold(holds[i]);
    if (mode === 'test') {
      var b = el('button', 'hgp-badge', '테스트 중');
      b.type = 'button';
      b.setAttribute('aria-label', '어른 테스트 중. 눌러서 바꾸기');
      b.addEventListener('click', openPanel);
      document.body.appendChild(b);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})();
