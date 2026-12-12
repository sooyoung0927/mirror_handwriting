import { BEAUTIFY } from './config.js';

// 손으로 그린 구불구불한 선을 자연스럽게 다듬는다.
// 0) 점 사이를 곡선(Catmull-Rom)으로 메우기 → 빠르게 움직여 점이 듬성듬성해도 꺾은선이 아닌 곡선으로
// 1) 일정한 간격으로 다시 찍기 (빠르게/느리게 그린 구간의 점 밀도 차이 제거)
// 2) 꺾인 곳(모서리) 찾기 → ㄱ, ㄴ 같은 꺾임은 둥글게 뭉개지지 않게 남긴다
// 3) 모서리 사이 구간마다 가우시안으로 부드럽게 (양 끝점은 고정)
// 원래 점은 그대로 두고 화면에 그릴 때만 쓰므로, 설정을 바꿔도 원본이 망가지지 않는다.

const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

// centripetal Catmull-Rom: 점 간격이 들쭉날쭉해도 고리나 튀는 곡선이 생기지 않는 방식
function catmullRom(p0, p1, p2, p3, t) {
  const tj = (a, b) => Math.sqrt(Math.hypot(b.x - a.x, b.y - a.y)) || 1e-4;
  const t1 = tj(p0, p1);
  const t2 = t1 + tj(p1, p2);
  const t3 = t2 + tj(p2, p3);
  const u = t1 + (t2 - t1) * t;
  const mix = (a, b, ta, tb) => {
    const w = (u - ta) / (tb - ta);
    return { x: a.x + (b.x - a.x) * w, y: a.y + (b.y - a.y) * w };
  };
  const a1 = mix(p0, p1, 0, t1);
  const a2 = mix(p1, p2, t1, t2);
  const a3 = mix(p2, p3, t2, t3);
  const b1 = mix(a1, a2, 0, t2);
  const b2 = mix(a2, a3, t1, t3);
  return mix(b1, b2, t1, t2);
}

function densify(pts, spacing) {
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const n = Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) / spacing);
    if (n > 1) {
      // 양 끝 구간은 바깥쪽 점을 연장해서 만든다
      const p0 = pts[i - 1] ?? { x: 2 * p1.x - p2.x, y: 2 * p1.y - p2.y };
      const p3 = pts[i + 2] ?? { x: 2 * p2.x - p1.x, y: 2 * p2.y - p1.y };
      for (let s = 1; s < n; s++) out.push(catmullRom(p0, p1, p2, p3, s / n));
    }
    out.push(p2);
  }
  return out;
}

function resample(pts, spacing) {
  const out = [pts[0]];
  let prev = pts[0];
  let carry = 0; // 직전 샘플 이후 지나온 거리
  for (let i = 1; i < pts.length; i++) {
    const cur = pts[i];
    let segLen = Math.hypot(cur.x - prev.x, cur.y - prev.y);
    let start = prev;
    while (carry + segLen >= spacing) {
      const t = (spacing - carry) / segLen;
      const p = lerp(start, cur, t);
      out.push(p);
      segLen -= spacing - carry;
      start = p;
      carry = 0;
    }
    carry += segLen;
    prev = cur;
  }
  const last = pts[pts.length - 1];
  if (Math.hypot(last.x - out[out.length - 1].x, last.y - out[out.length - 1].y) > 0.5) out.push(last);
  return out;
}

// 앞뒤 k개 떨어진 점으로 진행 방향이 얼마나 꺾였는지(도)
function turnAngle(pts, i, k) {
  const a = pts[i - k];
  const b = pts[i];
  const c = pts[i + k];
  const a1 = Math.atan2(b.y - a.y, b.x - a.x);
  const a2 = Math.atan2(c.y - b.y, c.x - b.x);
  let d = Math.abs(a2 - a1);
  if (d > Math.PI) d = 2 * Math.PI - d;
  return (d * 180) / Math.PI;
}

function findCorners(pts, k, minAngle) {
  const corners = [0];
  const angles = pts.map((_, i) => (i >= k && i < pts.length - k ? turnAngle(pts, i, k) : 0));
  for (let i = k; i < pts.length - k; i++) {
    if (angles[i] < minAngle) continue;
    // 주변(±k)에서 가장 많이 꺾인 점만 모서리로
    let isPeak = true;
    for (let j = i - k; j <= i + k; j++) {
      if (angles[j] > angles[i] || (angles[j] === angles[i] && j < i)) {
        isPeak = false;
        break;
      }
    }
    if (isPeak && i - corners[corners.length - 1] >= k) corners.push(i);
  }
  corners.push(pts.length - 1);
  return corners;
}

function smoothSegment(pts, from, to, sigma, out) {
  const radius = Math.ceil(sigma * 2.5);
  for (let i = from; i <= to; i++) {
    // 구간 끝에 가까울수록 창을 대칭으로 줄여 끝점(모서리)이 제자리에 있게 한다
    const r = Math.min(radius, i - from, to - i);
    let sx = 0;
    let sy = 0;
    let sw = 0;
    for (let j = -r; j <= r; j++) {
      const w = Math.exp(-(j * j) / (2 * sigma * sigma));
      sx += pts[i + j].x * w;
      sy += pts[i + j].y * w;
      sw += w;
    }
    out[i] = { x: sx / sw, y: sy / sw };
  }
}

/** @param points 원본 점 배열 @returns 다듬어진 점 배열 */
export function beautify(points) {
  if (points.length < 3) return points;
  const { spacing, smoothness, cornerAngle, cornerSpan } = BEAUTIFY;
  const pts = resample(densify(points, spacing), spacing);
  if (pts.length < 5) return pts;

  const sigma = Math.max(0.5, smoothness / spacing); // 픽셀 단위 → 샘플 수 단위
  const k = Math.max(2, Math.round(cornerSpan / spacing));
  const corners = findCorners(pts, k, cornerAngle);

  const out = new Array(pts.length);
  for (let c = 0; c < corners.length - 1; c++) smoothSegment(pts, corners[c], corners[c + 1], sigma, out);
  return out;
}
