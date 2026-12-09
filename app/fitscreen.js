// 홈 화면 앱(아이패드)에서 화면 아래에 빈 띠가 남는 것 고치기(2026-12-09 사용자 아이패드 캡처).
// 홈 화면 앱 + 상태 막대 'black-translucent'에서 iPadOS가 화면 높이를 상태 막대만큼 짧게 알려 주는 일이 있다.
// 그러면 position:fixed; inset:0 인 틀이 화면 끝까지 닿지 않고 아래에 바탕색 띠가 보인다.
// 홈 화면 앱이고, 창이 화면 폭을 다 쓰고(나눠 보기 아님), 모자란 높이가 60px 이하일 때만 화면 높이를 --app-h로 쓴다.
(function () {
  var standalone = window.navigator.standalone === true ||
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  if (!standalone || !window.screen) return;
  var root = document.documentElement;
  function fit() {
    var land = window.innerWidth > window.innerHeight;
    var a = window.screen.width, b = window.screen.height;
    var sw = land ? Math.max(a, b) : Math.min(a, b);
    var sh = land ? Math.min(a, b) : Math.max(a, b);
    var gap = sh - window.innerHeight;
    if (Math.abs(sw - window.innerWidth) <= 1 && gap > 0 && gap <= 60) {
      root.style.setProperty('--app-h', sh + 'px');
      root.classList.add('fit-screen');
    } else {
      root.style.removeProperty('--app-h');
      root.classList.remove('fit-screen');
    }
  }
  fit();
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', function () { setTimeout(fit, 350); });
})();
