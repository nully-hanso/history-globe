// 첫 화면(테마 고르기). 카드는 그냥 링크라서 여기서는 새 판 확인과 '곧 열려요' 카드 흔들기만 한다.
// 세션 표시(hgEntered)는 home.html 안의 일반 스크립트가 맡는다(이 모듈을 못 읽어도 되게).

import { checkVersion, preventPageGestures } from './shell.js';

preventPageGestures();
checkVersion();
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(); });

// 아직 없는 테마: 누르면 살짝 흔들리기만 한다
const soon = document.getElementById('soonCard');
if (soon) {
  const wiggle = () => {
    soon.classList.remove('wiggle');
    void soon.offsetWidth; // 애니메이션 다시 시작
    soon.classList.add('wiggle');
  };
  soon.addEventListener('click', wiggle);
  soon.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); wiggle(); } });
  soon.addEventListener('animationend', () => soon.classList.remove('wiggle'));
}
