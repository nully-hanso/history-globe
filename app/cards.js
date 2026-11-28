// 대륙 카드 6장 (D9): 작은 평면 지도 + 카메라 버튼.
// 배경은 지구본과 같은 음영 지형 그림을 잘라 어둡게 깔고(정거원통도법이라 그대로 잘린다),
// 그 위에 그해 나라를 차분한 색으로 그린다. 다시 그리기는 손을 뗄 때(D15),
// 한 프레임이 길어지지 않게 rAF 3번에 2장씩 나눠 그린다.

import { colorFor, colorKey, rgba } from './colors.js';
import { d3Geometry, itemBBox, bboxIntersects } from './geo.js';

const MARGIN = 8; // bbox 바깥 몇 도까지 그릴지
const CARDS_PER_FRAME = 2;

function intersects(item, box) {
  return bboxIntersects(itemBBox(item), box, MARGIN);
}

export function createCards(listEl, continents, handlers) {
  const cards = continents.map((c) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'card';
    btn.dataset.id = c.id;
    const canvas = document.createElement('canvas');
    canvas.className = 'card-map';
    canvas.setAttribute('aria-hidden', 'true');
    const name = document.createElement('span');
    name.className = 'card-name';
    name.textContent = c.name;
    btn.append(canvas, name);
    btn.addEventListener('click', () => handlers.onSelect(c));
    listEl.appendChild(btn);
    return { c, btn, canvas, bg: null, proj: null, w: 0, h: 0 };
  });

  let texture = null;
  let items = [];
  let raf = 0;

  function layout(card) {
    const d3 = globalThis.d3;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = card.canvas.clientWidth;
    const h = card.canvas.clientHeight;
    if (!w || !h) return false;
    if (w === card.w && h === card.h && card.bg) return true;
    card.w = w;
    card.h = h;
    card.canvas.width = Math.round(w * dpr);
    card.canvas.height = Math.round(h * dpr);
    const [W, S, E, N] = card.c.bbox;
    card.proj = d3.geoEquirectangular().fitExtent([[3, 3], [w - 3, h - 3]], {
      type: 'MultiPoint', coordinates: [[W, S], [E, N], [W, N], [E, S]],
    });
    // 정거원통도법은 곧은 선이라 다시 찍기(적응형 표본)가 필요 없다. 카드 밖은 잘라 그리지 않는다
    card.proj.precision(0).clipExtent([[0, 0], [w, h]]);
    // 배경(지형) 한 번만 그려 둔다
    const bg = document.createElement('canvas');
    bg.width = card.canvas.width;
    bg.height = card.canvas.height;
    const b = bg.getContext('2d');
    b.setTransform(dpr, 0, 0, dpr, 0, 0);
    b.fillStyle = '#132a48';
    b.fillRect(0, 0, w, h);
    if (texture) {
      const [x0, y0] = card.proj([-180, 90]);
      const [x1, y1] = card.proj([180, -90]);
      b.drawImage(texture, x0, y0, x1 - x0, y1 - y0);
      b.fillStyle = 'rgba(9, 18, 38, 0.5)'; // 어둡게 눌러서 지구본보다 튀지 않게
      b.fillRect(0, 0, w, h);
    }
    card.bg = bg;
    return true;
  }

  function drawCard(card) {
    if (!layout(card)) return;
    const d3 = globalThis.d3;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const ctx = card.canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, card.canvas.width, card.canvas.height);
    ctx.drawImage(card.bg, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const path = d3.geoPath(card.proj, ctx);
    ctx.lineJoin = 'round';
    for (const it of items) {
      if (!intersects(it, card.c.bbox)) continue;
      const col = colorFor(colorKey(it));
      ctx.beginPath();
      path(d3Geometry(it));
      if (it.type === 'RELATION') {
        ctx.setLineDash([2.5, 2]);
        ctx.strokeStyle = 'rgba(240, 228, 205, 0.7)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle = rgba(col, 0.62, true);
        ctx.fill();
        ctx.strokeStyle = rgba(col, 0.95, false);
        ctx.lineWidth = 0.6;
        ctx.stroke();
      }
    }
  }

  let queue = []; // 아직 안 그린 카드

  function drawSome() {
    raf = 0;
    for (const card of queue.splice(0, CARDS_PER_FRAME)) drawCard(card);
    if (queue.length) raf = requestAnimationFrame(drawSome);
  }

  /** 6장을 처음부터 다시 그리도록 줄 세운다(그리는 중이면 처음부터 다시) */
  function redrawAll() {
    queue = cards.slice();
    if (!raf) raf = requestAnimationFrame(drawSome);
  }

  return {
    /** 손을 뗄 때 부른다: rAF 3번에 나눠 6장을 다시 그린다 */
    requestRedraw(nextItems) {
      items = nextItems;
      redrawAll();
    },
    setTexture(img) {
      texture = img;
      for (const card of cards) card.bg = null;
      redrawAll();
    },
    setSelected(id) {
      for (const card of cards) {
        const on = card.c.id === id;
        card.btn.classList.toggle('selected', on);
        card.btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    },
    resize() {
      for (const card of cards) card.bg = null;
      redrawAll();
    },
  };
}
