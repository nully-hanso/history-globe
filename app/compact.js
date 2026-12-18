// 지구본 화면 단순하게(2026-12-16 부모 결정 '지구본은 보는 곳, 단추는 필요할 때만'). 짝: app/compact.css
// 새 기능을 만들지 않고 있던 요소를 옮기기만 한다. 옮겨도 main.js·shell.js·eventbar.js가 붙인 핸들러는 그대로 따라간다.
// main.js가 맨 먼저 import한다: main.js 본문보다 먼저 돌고, #kindbar·#cards 속은 나중에 main.js가 채운다.
import { currentSession, cachedSession, onAccountChange } from './account.js';
import { lineIcon } from './lineicon.js';

const $ = (id) => document.getElementById(id);
const app = $('app'), panel = $('panel'), cards = $('cards');
app.classList.add('compact');

// 1. ⋯ 메뉴: 처음으로 → 나라 이름 → 종류 다섯(#kindbar 통째로, '보이기' 단추는 CSS로 숨김) → 카드 확인(관리자만) → 출처 → 판 번호
const home = document.querySelector('a.home-btn');
home.className = 'more-item more-home';
document.querySelector('.more-menu').prepend(home);
$('moreLabels').after($('kindbar'));
// 관리자에게만 '카드 확인'(2026-12-18). 로그인이 없으면 Supabase에 묻지 않고, 관리자 여부는 기억해 둔 값을 쓴다(account.js)
const checkLink = document.createElement('a');
checkLink.className = 'more-item more-home';
checkLink.href = 'admin.html';
checkLink.hidden = true;
const checkLabel = document.createElement('span');
checkLabel.textContent = '카드 확인';
checkLink.append(lineIcon('check', false, 'home-ico'), checkLabel);
$('moreSheet').before(checkLink);
const showCheck = (s) => { checkLink.hidden = !(s && s.admin); };
currentSession().then(showCheck).catch(() => {});
onAccountChange(() => showCheck(cachedSession()));

// 2. 그해 목록: 무언가를 고르면 '목록 N ▾' 칩 하나로 접고(옆 창은 오른쪽 그대로), 칩을 누르면 다시 편다.
// 다시 펼 때는 고른 것이 든 무리만 열고 나머지 무리는 닫는다(eventbar.js의 무리 제목 접기를 그대로 눌러서. 접힌 상태 기억도 같이)
const chip = document.createElement('button');
chip.type = 'button';
chip.className = 'list-chip';
chip.setAttribute('aria-controls', 'cards');
cards.after(chip);
const syncChip = () => { chip.textContent = `목록 ${cards.querySelectorAll('.evbtn').length} ▾`; }; // 사건·장소·자연·인물 모두
const setFolded = (on) => {
  app.classList.toggle('list-folded', on);
  chip.setAttribute('aria-expanded', on ? 'false' : 'true');
  if (on) syncChip();
};
chip.addEventListener('click', () => {
  for (const g of cards.querySelectorAll('.evgroup')) {
    const want = !!g.querySelector('.evbtn.selected');
    const head = g.querySelector('.evgroup-head');
    if (head && (head.getAttribute('aria-expanded') === 'true') !== want) head.click();
  }
  setFolded(false);
  cards.querySelector('.evbtn.selected')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
});
new MutationObserver(syncChip).observe(cards, { childList: true, subtree: true });
// 옆 창 제목이 바뀌면(새로 고름) 접고, 안내 상태(is-idle)로 돌아가면 편다. 같은 제목을 다시 그리는 것은 무시
const title = panel.querySelector('.panel-title');
let lastTitle = '', lastIdle = true;
new MutationObserver(() => {
  const idle = panel.classList.contains('is-idle');
  const t = title.textContent;
  if (idle) { if (!lastIdle) setFolded(false); }
  else if (lastIdle || t !== lastTitle) setFolded(true);
  lastIdle = idle;
  lastTitle = t;
}).observe(panel, { attributes: true, attributeFilter: ['class'], childList: true, subtree: true, characterData: true });

// 3. 연도 막대: 확대 막대(눈금자)만. ◀▶는 CSS로 숨김(막대를 누른 자리로 해가 옮겨 가는 것은 timeline.js에 이미 있음).
// 전체 막대는 '넓게 보기'를 눌러야 보인다. 막대 높이가 바뀌면 main.js의 ResizeObserver(#stage)가 캔버스를 다시 그린다
const wide = document.createElement('button');
wide.type = 'button';
wide.className = 'tl-wide-btn';
wide.setAttribute('aria-pressed', 'false');
wide.textContent = '넓게 보기';
document.querySelector('.timeline').appendChild(wide);
wide.addEventListener('click', () => {
  const on = app.classList.toggle('tl-wide');
  wide.setAttribute('aria-pressed', on ? 'true' : 'false');
  wide.textContent = on ? '좁게 보기' : '넓게 보기';
});
