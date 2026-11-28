// 연도 규칙: 정수, 기원전은 음수, 0년은 없다 (…, -2, -1, 1, 2, …).
// "인덱스"는 0을 건너뛴 연속 축이다: 기원전 1년 = -1, 1년 = 0, 2년 = 1.

export const MIN_YEAR = -3400;
export const MAX_YEAR = 2024;

/** 연도 → 연속 인덱스 (0년 없음) */
export function toIndex(year) {
  return year > 0 ? year - 1 : year;
}

/** 연속 인덱스 → 연도 */
export function fromIndex(index) {
  return index >= 0 ? index + 1 : index;
}

/** 정수이고 0이 아니면 올바른 연도 */
export function isValidYear(y) {
  return Number.isInteger(y) && y !== 0;
}

/** 실수 인덱스를 반올림해 연도로 */
export function yearFromFloatIndex(f) {
  return fromIndex(Math.round(f));
}

/** 두 연도 사이 햇수 (b - a, 0년 건너뜀) */
export function yearDiff(a, b) {
  return toIndex(b) - toIndex(a);
}

/** y에서 n년 더하기 (0년 건너뜀) */
export function addYears(y, n) {
  return fromIndex(toIndex(y) + n);
}

export function clampYear(y, min = MIN_YEAR, max = MAX_YEAR) {
  if (y === 0) y = 1;
  return y < min ? min : y > max ? max : y;
}

/** 화면 표기: "기원전 57년", "918년" */
export function formatYear(y) {
  return y < 0 ? `기원전 ${-y}년` : `${y}년`;
}

/** 눈금용 짧은 표기: "기원전 3000", "500" */
export function formatYearShort(y) {
  return y < 0 ? `기원전 ${-y}` : `${y}`;
}

/** 기간 표기: "기원전 37년 ~ 668년". 끝이 현재면 "지금" */
export function formatRange(from, to, max = MAX_YEAR) {
  const end = to >= max ? '지금' : formatYear(to);
  return `${formatYear(from)} ~ ${end}`;
}

// ---- 전체 막대: 비선형 눈금 ----
// x ∝ -log(지금으로부터 햇수 + K). K가 클수록 현대가 덜 넓어진다.
export const OVERVIEW_K = 200;

function overviewLog(y, max, k) {
  const age = toIndex(max) - toIndex(y) + 1; // max년 = 1
  return Math.log(age + k);
}

/** 연도 → 전체 막대 위치 0..1 (0 = 가장 옛날) */
export function overviewPos(y, min = MIN_YEAR, max = MAX_YEAR, k = OVERVIEW_K) {
  const lMin = overviewLog(min, max, k);
  const lMax = overviewLog(max, max, k);
  return (lMin - overviewLog(y, max, k)) / (lMin - lMax);
}

/** 전체 막대 위치 0..1 → 연도 (정수, 0년 없음) */
export function overviewYear(p, min = MIN_YEAR, max = MAX_YEAR, k = OVERVIEW_K) {
  const q = p < 0 ? 0 : p > 1 ? 1 : p;
  const lMin = overviewLog(min, max, k);
  const lMax = overviewLog(max, max, k);
  const age = Math.exp(lMin - q * (lMin - lMax)) - k;
  const idx = toIndex(max) + 1 - age;
  return clampYear(yearFromFloatIndex(idx), min, max);
}

// ---- 확대 막대: 선형 (인덱스 기준) ----
export function detailPos(y, from, to) {
  const span = toIndex(to) - toIndex(from);
  return span <= 0 ? 0 : (toIndex(y) - toIndex(from)) / span;
}

export function detailYear(p, from, to) {
  const q = p < 0 ? 0 : p > 1 ? 1 : p;
  const i0 = toIndex(from);
  return clampYear(yearFromFloatIndex(i0 + q * (toIndex(to) - i0)), from, to);
}

/** 확대 막대 눈금 간격: 라벨 사이가 minPx 이상이 되는 가장 작은 '좋은' 간격 */
const NICE_STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000];
export function niceStep(spanYears, widthPx, minPx) {
  const pxPerYear = widthPx / Math.max(1, spanYears);
  for (const s of NICE_STEPS) if (s * pxPerYear >= minPx) return s;
  return NICE_STEPS[NICE_STEPS.length - 1];
}

/** from..to 안의 눈금 연도 목록. step의 배수이고, 0 자리는 1년으로 바꾼다 */
export function tickYears(from, to, step) {
  const out = [];
  const k0 = Math.ceil(from / step);
  const k1 = Math.floor(to / step);
  for (let k = k0; k <= k1; k++) {
    let v = k * step;
    if (v === 0) {
      if (step === 1) continue; // 0년은 없다
      v = 1;
    }
    if (v >= from && v <= to) out.push(v);
  }
  return out;
}

/** 전체 막대 눈금 후보 (라벨이 겹치면 그리는 쪽에서 거른다) */
export const OVERVIEW_TICKS = [
  -3000, -2500, -2000, -1500, -1000, -500, 1, 500, 1000, 1200, 1400, 1600, 1700, 1800, 1900, 1950, 2000,
];

/** 구간 창 정규화: 최소 폭(햇수)을 지키고 범위 안에 넣는다 */
export function normalizeWindow(from, to, minSpan = 20, min = MIN_YEAR, max = MAX_YEAR) {
  let a = toIndex(clampYear(from, min, max));
  let b = toIndex(clampYear(to, min, max));
  if (b < a) [a, b] = [b, a];
  const iMin = toIndex(min);
  const iMax = toIndex(max);
  if (b - a < minSpan) {
    const mid = (a + b) / 2;
    a = Math.round(mid - minSpan / 2);
    b = a + minSpan;
  }
  if (a < iMin) { b += iMin - a; a = iMin; }
  if (b > iMax) { a -= b - iMax; b = iMax; }
  if (a < iMin) a = iMin;
  return { from: fromIndex(a), to: fromIndex(b) };
}
