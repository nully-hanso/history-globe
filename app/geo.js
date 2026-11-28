// d3-geo는 구면 기준이라 고리 방향을 따진다(바깥 고리 = 시계 방향).
// RFC 7946(반시계) 데이터를 그대로 넣으면 "지구 전체 - 그 나라"로 읽혀 화면이 다 칠해진다.
// 그래서 d3와 globe.gl에 넘길 때 반구보다 큰 폴리곤의 고리를 뒤집은 사본을 쓴다.
// (globe.gl도 같은 규칙으로 읽는다는 것을 브라우저에서 확인함)

export function d3Geometry(item) {
  if (item._d3g) return item._d3g;
  const d3 = globalThis.d3;
  const fix = (poly) => {
    const area = d3.geoArea({ type: 'Polygon', coordinates: poly });
    return area > 2 * Math.PI ? poly.map((ring) => ring.slice().reverse()) : poly;
  };
  const g = item.geometry;
  item._d3g = g.type === 'Polygon'
    ? { type: 'Polygon', coordinates: fix(g.coordinates) }
    : { type: 'MultiPolygon', coordinates: g.coordinates.map(fix) };
  return item._d3g;
}

// ---- 경계 상자([서, 남, 동, 북]; 날짜변경선을 넘으면 서 > 동) ----

/** 항목의 경계 상자. 처음 한 번만 계산해 item._bbox에 둔다 */
export function itemBBox(item) {
  if (!item._bbox) {
    const [[w, s], [e, n]] = globalThis.d3.geoBounds(d3Geometry(item));
    item._bbox = [w, s, e, n];
  }
  return item._bbox;
}

/** 항목 넓이(스테라디안). 처음 한 번만 계산해 item._area에 둔다 */
export function itemArea(item) {
  if (item._area === undefined) item._area = globalThis.d3.geoArea(d3Geometry(item));
  return item._area;
}

const EPS = 1e-6;

/** 점(경도, 위도)이 상자 안(경계 포함)인가. 날짜변경선을 넘는 상자(서 > 동)도 다룬다 */
export function bboxContainsPoint(b, lng, lat) {
  const [w, s, e, n] = b;
  if (lat < s - EPS || lat > n + EPS) return false;
  if (w <= e) return lng >= w - EPS && lng <= e + EPS;
  return lng >= w - EPS || lng <= e + EPS;
}

function lngOverlap(a0, a1, b0, b1) {
  return a0 <= b1 && b0 <= a1;
}

/** 항목 상자 b가 대륙 상자 box(서>동 아님)와 겹치는가. margin도만큼 대륙 상자를 넓혀 본다 */
export function bboxIntersects(b, box, margin = 0) {
  const [w, s, e, n] = b;
  const [bw, bs, be, bn] = [box[0] - margin, box[1] - margin, box[2] + margin, box[3] + margin];
  if (n < bs || s > bn) return false;
  if (w <= e) return lngOverlap(w, e, bw, be);
  return lngOverlap(w, 180, bw, be) || lngOverlap(-180, e, bw, be);
}
