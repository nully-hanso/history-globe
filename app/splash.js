// 시작 그림(로딩 화면). 세션마다 한 번, home.html(첫 화면)이나 바로가기로 연 index.html에서 보인다.
// 보일지 말지는 각 페이지 <head>의 짧은 일반 스크립트가 정한다(hgSplashSeen 표시가 없을 때만 이 파일을 부른다).
// 그 스크립트가 html에 'hg-splash' 클래스를 붙여 남색 가림막을 먼저 깔고, 이 파일이 그림과 진짜 막대를 올린다.
//
// 진행률
//  - home 모드: 첫 화면(페이지 load) + 지구본 화면의 큰 파일들(지형 그림, 데이터 목록·이름·기간·설명·사건,
//    처음 해(645년)의 데이터 조각, globe.gl·d3 스크립트)을 같은 ?v= 주소로 미리 받아 캐시를 데운다.
//    파일마다 대략 크기를 무게로 두고, 같은 사이트 파일은 받은 바이트 비율까지 센다.
//  - globe 모드(index.html): main.js가 보내는 신호(window.__hgProgress + 'hg:progress',
//    window.__hgGlobeReady + 'hg:ready')를 따른다. 신호가 없어도 최대 시간이 지나면 닫힌다.
//  최소 1.2초 보이고, 최대 6초 뒤에는 무조건 닫는다. 아무 데나 누르면 바로 닫힌다.
//  그림을 못 읽으면 조용히 건너뛴다(표시도 남기지 않음).
(function () {
  'use strict';
  var root = document.documentElement;
  var me = document.currentScript;
  var mode = (me && me.dataset.mode) || 'home';
  var BUILD = window.HG_BUILD || 'dev';
  function ver(url) { return url + (url.indexOf('?') >= 0 ? '&' : '?') + 'v=' + encodeURIComponent(BUILD); }

  var MIN_MS = 1200;
  var MAX_MS = 6000;
  var IMG_WAIT_MS = 3000; // 그림이 이만큼 안 오면 건너뛴다
  var FADE_MS = 300;
  // 그림(1152×864) 위 막대 안쪽 홈: x 340–812, y 801–822 (픽셀을 재서 정함)
  var IMG_W = 1152, IMG_H = 864;
  var BAR = { x: 340, y: 801, w: 472, h: 21 };
  // 화면을 꽉 채우려고 잘라 낼 때도 꼭 보여야 하는 부분(제목·막대): 가로 12–88%, 세로 3–97%
  var SAFE_W = 0.76, SAFE_H = 0.94;
  var reduce = false;
  try { reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* 그대로 */ }

  var t0 = Date.now();
  var shownAt = 0;
  var closed = false;
  var real = 0; // 실제 진행(0–1)
  var shown = 0; // 막대에 보이는 값
  var ready = false;
  var el = null, fill = null, stage = null, bar = null;
  var tick = 0;

  function unhideCover() { root.classList.remove('hg-splash'); }

  function finish() {
    closed = true;
    clearInterval(tick);
    unhideCover();
    if (el && el.parentNode) el.parentNode.removeChild(el);
    window.removeEventListener('resize', layout);
  }

  var closing = false;
  function close(instant) {
    if (closing || closed) return;
    closing = true;
    clearInterval(tick);
    if (!el || instant || reduce) { finish(); return; }
    el.classList.add('out');
    el.style.pointerEvents = 'none';
    setTimeout(finish, FADE_MS + 30);
  }

  function setBar(p) {
    shown = Math.max(shown, Math.min(1, p));
    if (fill) fill.style.width = (shown * 100).toFixed(1) + '%';
    if (bar) bar.setAttribute('aria-valuenow', String(Math.round(shown * 100)));
  }

  // 그림 상자: 꽉 채우기(cover)를 바라되 제목·막대가 잘리지 않을 만큼만 키운다. 남는 곳은 흐린 그림이 채운다
  function layout() {
    if (!stage) return;
    var W = window.innerWidth, H = window.innerHeight;
    var contain = Math.min(W / IMG_W, H / IMG_H);
    var cover = Math.max(W / IMG_W, H / IMG_H);
    var safe = Math.min(W / (SAFE_W * IMG_W), H / (SAFE_H * IMG_H));
    var s = Math.max(contain, Math.min(cover, safe));
    var w = IMG_W * s, h = IMG_H * s;
    stage.style.width = w + 'px';
    stage.style.height = h + 'px';
    stage.style.left = ((W - w) / 2) + 'px';
    stage.style.top = ((H - h) / 2) + 'px';
    // 흐린 그림과 맞닿는 가장자리는 부드럽게 녹인다(제목·막대는 가장자리에서 떨어져 있다)
    stage.classList.toggle('lb-y', h < H - 1);
    stage.classList.toggle('lb-x', w < W - 1);
  }

  function step() {
    if (closing || closed || !el) return;
    var now = Date.now();
    if (mode === 'globe' && !ready) {
      // 다음 신호까지 조금씩만 차오르게(신호보다 10% 넘게 앞서지 않음, 끝나기 전엔 95%까지)
      var target = Math.min(0.95, real + 0.1);
      setBar(shown + (target - shown) * 0.04);
    }
    setBar(real);
    var minDone = shownAt && now - shownAt >= MIN_MS;
    if ((ready && minDone) || now - t0 >= MAX_MS) {
      setBar(1);
      clearInterval(tick);
      setTimeout(function () { close(false); }, reduce ? 0 : 220);
    }
  }

  function mount(src) {
    el = document.createElement('div');
    el.className = 'hg-splash-layer' + (reduce ? ' still' : '');
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', '지구로 보는 세계사 불러오는 중. 누르면 넘어가요');
    el.innerHTML =
      '<img class="hg-splash-blur" alt="" aria-hidden="true">' +
      '<div class="hg-splash-stage">' +
        '<img class="hg-splash-img" alt="지구로 보는 세계사">' +
        '<div class="hg-splash-bar" role="progressbar" aria-label="불러오는 중" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">' +
          '<div class="hg-splash-fill"></div>' +
        '</div>' +
      '</div>';
    el.querySelector('.hg-splash-blur').src = src;
    el.querySelector('.hg-splash-img').src = src;
    stage = el.querySelector('.hg-splash-stage');
    bar = el.querySelector('.hg-splash-bar');
    fill = el.querySelector('.hg-splash-fill');
    bar.style.left = (BAR.x / IMG_W * 100) + '%';
    bar.style.top = (BAR.y / IMG_H * 100) + '%';
    bar.style.width = (BAR.w / IMG_W * 100) + '%';
    bar.style.height = (BAR.h / IMG_H * 100) + '%';
    // 아무 데나 누르면 넘어간다(click으로 받아서 아래 카드가 눌리지 않게)
    el.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); close(false); });
    document.addEventListener('keydown', function onKey(e) {
      if (closing || closed) { document.removeEventListener('keydown', onKey); return; }
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') close(false);
    });
    // body가 아직 없을 수 있다(index.html은 무거운 defer 스크립트를 기다린다). html 바로 아래에 붙인다
    root.appendChild(el);
    window.__hgSplashMounted = true;
    layout();
    window.addEventListener('resize', layout);
    unhideCover(); // 이제 이 층이 가린다
    setBar(real);
  }

  // ---- home 모드: 지구본 화면의 큰 파일을 미리 받는다 ----
  var items = [];
  function track(weight) {
    var it = { w: weight, f: 0 };
    items.push(it);
    return it;
  }
  function recompute() {
    var sum = 0, got = 0;
    for (var i = 0; i < items.length; i++) { sum += items[i].w; got += items[i].w * items[i].f; }
    real = sum ? got / sum : 0;
    ready = items.length > 0 && items.every(function (it) { return it.f >= 1; });
  }
  function done(it) { it.f = 1; recompute(); }

  /** 같은 사이트 파일: 받은 바이트 비율까지 센다. 실패해도 '끝남'으로 친다(진행을 막지 않게) */
  function warm(url, weight, then, sri) {
    var it = track(weight);
    var cross = /^https?:/.test(url);
    var called = false;
    var cb = then && function (j) { if (called) return; called = true; then(j); };
    // 바깥 스크립트는 index.html의 <script integrity crossorigin="anonymous">와 같은 요청이어야 두 번 받지 않는다
    var opts = cross ? { mode: 'cors', credentials: 'omit', integrity: sri || '' } : {};
    try { opts.priority = 'low'; } catch (e) { /* 모르면 그만 */ }
    fetch(url, opts).then(function (res) {
      if (cross || !res.ok || !res.body || !res.body.getReader) {
        if (cb && res.ok && !cross) return res.json().then(cb, function () {});
        return res.arrayBuffer ? res.arrayBuffer().catch(function () {}) : null;
      }
      var total = Number(res.headers.get('content-length')) || 0;
      var reader = res.body.getReader();
      var got = 0;
      var chunks = cb ? [] : null;
      function pump() {
        return reader.read().then(function (r) {
          if (r.done) return;
          got += r.value.length;
          if (chunks) chunks.push(r.value);
          if (total) { it.f = Math.min(0.99, got / total); recompute(); }
          return pump();
        });
      }
      return pump().then(function () {
        if (!chunks) return;
        var buf = new Uint8Array(got), off = 0;
        chunks.forEach(function (c) { buf.set(c, off); off += c.length; });
        var j = null;
        try { j = JSON.parse(new TextDecoder().decode(buf)); } catch (e) { /* 목록이 틀리면 조각은 건너뛴다 */ }
        cb(j);
      });
    }).catch(function () {}).then(function () {
      done(it);
      if (cb) cb(null); // 실패했으면 null로 한 번 알린다(이미 불렸으면 무시)
    });
    return it;
  }

  function startHomeWarmup() {
    // 첫 화면 자체(그림·CSS·모듈)
    var page = track(60);
    if (document.readyState === 'complete') done(page);
    else window.addEventListener('load', function () { done(page); });
    // 지구본 화면(index.html·app/config.js·app/data.js·app/main.js)과 같은 주소들
    warm(ver('data/relief_toy.webp'), 340);
    warm(ver('data/names.json'), 40);
    warm(ver('data/spans.json'), 32);
    warm(ver('data/cards.json'), 920); // data.js와 같은 주소(?v=BUILD 포함)라야 지구본 화면이 캐시에서 읽는다. gzip 약 920KB
    warm(ver('content/eras.json'), 2);
    warm('https://cdn.jsdelivr.net/npm/globe.gl@2.46.2/dist/globe.gl.min.js', 500, null, 'sha384-1uolMBZ25k3zJcNwCLEv49+L+m2dZudqAzsoSAJfQTzDCSBxJzrMuZ2dkp/5JKiT');
    warm('https://cdn.jsdelivr.net/npm/d3-array@3.2.4/dist/d3-array.min.js', 15, null, 'sha384-VpKMdU+TlpggHFip46tJ/xkFUs8NFBwLqUMo3+3uiu411lU6eUQYsHVU+JFpA5ja');
    warm('https://cdn.jsdelivr.net/npm/d3-geo@3.1.1/dist/d3-geo.min.js', 25, null, 'sha384-VNiKRUXp0MmglFfqDwkfuk+Y78C3WTJShdKSaFwOacLR3UmamxHIJLBTD3BadIXD');
    // 데이터 목록 → 처음 해(config.js START.year = 645)의 조각. 조각은 크니 무게를 따로 잡아 둔다
    var chunk = track(1100);
    warm(ver('data/manifest.json'), 16, function (m) {
      var START_YEAR = 645;
      var list = m && Array.isArray(m.chunks) ? m.chunks : [];
      var c = list.filter(function (x) { return x && x.from <= START_YEAR && START_YEAR <= x.to; })[0];
      if (!c || typeof c.file !== 'string' || !/^[\w\-./]+$/.test(c.file) || c.file.indexOf('..') >= 0) { done(chunk); return; }
      var sub = warm(ver('data/' + c.file), 0);
      // 조각의 진행을 미리 잡아 둔 무게로 옮긴다
      var watch = setInterval(function () {
        chunk.f = sub.f;
        recompute();
        if (sub.f >= 1 || closing || closed) clearInterval(watch);
      }, 100);
    });
    recompute();
  }

  // ---- globe 모드: main.js 신호 ----
  function startGlobeSignals() {
    function read() {
      real = Math.max(real, Number(window.__hgProgress) || 0);
      if (window.__hgGlobeReady) { ready = true; real = 1; }
    }
    read();
    window.addEventListener('hg:progress', read);
    window.addEventListener('hg:ready', read);
  }

  // ---- 시작 ----
  var styleId = 'hg-splash-style';
  if (!document.getElementById(styleId)) {
    var st = document.createElement('style');
    st.id = styleId;
    st.textContent =
      '.hg-splash-layer{position:fixed;inset:0;z-index:2147483600;overflow:hidden;background:#0d1a3a;' +
        'opacity:1;transition:opacity ' + FADE_MS + 'ms ease;cursor:pointer;-webkit-tap-highlight-color:transparent;' +
        'touch-action:manipulation;-webkit-user-select:none;user-select:none}' +
      '.hg-splash-layer.out{opacity:0}' +
      '.hg-splash-layer.still,.hg-splash-layer.still *{transition:none!important;animation:none!important}' +
      '.hg-splash-blur{position:absolute;inset:-6%;width:112%;height:112%;object-fit:cover;' +
        'filter:blur(28px) brightness(.72) saturate(1.1);-webkit-filter:blur(28px) brightness(.72) saturate(1.1)}' +
      '.hg-splash-stage{position:absolute}' +
      '.hg-splash-img{position:absolute;inset:0;width:100%;height:100%;display:block;' +
        '-webkit-user-drag:none;pointer-events:none}' +
      '.lb-y .hg-splash-img{-webkit-mask-image:linear-gradient(transparent,#000 4%,#000 97.5%,transparent);' +
        'mask-image:linear-gradient(transparent,#000 4%,#000 97.5%,transparent)}' +
      '.lb-x .hg-splash-img{-webkit-mask-image:linear-gradient(90deg,transparent,#000 4%,#000 96%,transparent);' +
        'mask-image:linear-gradient(90deg,transparent,#000 4%,#000 96%,transparent)}' +
      // 그림에 칠해진 막대를 가리는 빈 홈 색(재 본 갈색) + 진짜로 차오르는 금색→얼음색 채움
      '.hg-splash-bar{position:absolute;border-radius:999px;overflow:hidden;' +
        'background:linear-gradient(#6c4323,#8f5d40 45%,#a06e4b);box-shadow:inset 0 2px 3px rgba(40,20,5,.55)}' +
      '.hg-splash-fill{position:absolute;left:0;top:0;bottom:0;width:0;border-radius:999px;' +
        'background:linear-gradient(90deg,#e8b54e,#f5d27a 40%,#bfe9ec 72%,#7fd9e8);' +
        'box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 -2px 3px rgba(120,80,20,.25),0 0 8px rgba(160,235,255,.6);' +
        'transition:width .25s ease-out}' +
      '.hg-splash-fill::after{content:"";position:absolute;left:6%;right:6%;top:14%;height:30%;border-radius:999px;' +
        'background:rgba(255,255,255,.45)}';
    document.head.appendChild(st);
  }

  var img = new Image();
  try { img.fetchPriority = 'high'; } catch (e) { /* 모르면 그만 */ }
  img.decoding = 'async';
  var src = ver('app/splash/loading-december.jpg');
  var gaveUp = false;
  var waitImg = setTimeout(function () { gaveUp = true; close(true); }, IMG_WAIT_MS);
  img.onerror = function () { clearTimeout(waitImg); close(true); };
  img.onload = function () {
    clearTimeout(waitImg);
    if (gaveUp || closing || closed) return;
    try { sessionStorage.setItem('hgSplashSeen', '1'); } catch (e) { /* 저장소가 없으면 그만 */ }
    mount(src);
    shownAt = Date.now();
    tick = setInterval(step, 50);
  };
  img.src = src;

  if (mode === 'globe') startGlobeSignals();
  else startHomeWarmup();
})();
