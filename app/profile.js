// 예전 '어른 테스트' 기록 치우기 (2026-12-16). 어른 테스트 모드는 뺐다: 틈틈의 세계(tt.js)가 'hg' 칸을 사람마다
// 바꿔 끼우고 올리는데, 테스트 칸('hg...~test')이 아이 진도로 함께 올라갔다. 이제 어른은 틈틈의 세계에서 자기 프로필로 연다.
// 남은 '~test' 칸과 'hg-profile'을 지운다. tt.js 다음에 읽어서 지금 사람 칸에서 지우고, 보관함에서 돌아온 칸도 열 때마다 지운다.
(function () {
  try {
    var ls = window.localStorage, gone = [];
    for (var i = 0; i < ls.length; i++) {
      var k = ls.key(i);
      if (k && k.indexOf('hg') === 0 && (k === 'hg-profile' || k.slice(-5) === '~test')) gone.push(k);
    }
    gone.forEach(function (k) { ls.removeItem(k); });
  } catch (e) { /* 저장소가 없으면 할 일 없음 */ }
})();
