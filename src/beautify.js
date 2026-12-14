import { BEAUTIFY } from './config.js';

// 손으로 그린 선을 자연스럽게 다듬는다. 원래 점은 그대로 두고 화면에 그릴 때만 쓴다.
// 1) 일정 간격으로 다시 찍고 살짝 부드럽게 → 자잘한 떨림 제거
// 2) 선 단순화(RDP): 원래 모양에서 tolerance(px) 이상 벗어나지 않는 최소한의 꼭짓점만 남김
//    → 손 떨림으로 생긴 작은 구불거림은 사라지고 큰 모양만 남는다
// 3) 남은 꼭짓점 중 크게 꺾인 곳은 모서리(ㄱ, ㄴ 등)로 보고 그대로 둠
// 4) 모서리 사이를 매끈한 곡선(Catmull-Rom)으로 이음

const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function resample(pts, spacing) {
  const out = [pts[0]];
  let prev = pts[0];
  let carry = 0; // 직전 샘플 이후 지나온 거리
  for (let i = 1; i < pts.length; i++) {
    const cur = pts[i];
    let segLen = dist(prev, cur);
    let start = prev;
    while (carry + segLen >= spacing) {
      const p = lerp(start, cur, (spacing - carry) / segLen);
      out.push(p);
      segLen -= spacing - carry;
      start = p;
      carry = 0;
    }
    carry += segLen;
    prev = cur;
  }
  const last = pts[pts.length - 1];
  if (dist(last, out[out.length - 1]) > 0.5) out.push(last);
  return out;
}

// 가우시안 스무딩. 끝으로 갈수록 창을 대칭으로 줄여 양 끝점은 제자리에 둔다
function gaussian(pts, sigma) {
  if (sigma <= 0) return pts;
  const radius = Math.ceil(sigma * 2.5);
  const n = pts.length;
  return pts.map((_, i) => {
    const r = Math.min(radius, i, n - 1 - i);
    let sx = 0;
    let sy = 0;
    let sw = 0;
    for (let j = -r; j <= r; j++) {
      const w = Math.exp(-(j * j) / (2 * sigma * sigma));
      sx += pts[i + j].x * w;
      sy += pts[i + j].y * w;
      sw += w;
    }
    return { x: sx / sw, y: sy / sw };
  });
}

// 점과 선분 사이 거리
function segDist(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return dist(p, a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

// Ramer-Douglas-Peucker 선 단순화
function simplify(pts, tolerance) {
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let maxD = 0;
    let idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = segDist(pts[i], pts[a], pts[b]);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > tolerance) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

// 꼭짓점에서 진행 방향이 꺾인 각도(도)
function turnAngle(a, b, c) {
  const a1 = Math.atan2(b.y - a.y, b.x - a.x);
  const a2 = Math.atan2(c.y - b.y, c.x - b.x);
  let d = Math.abs(a2 - a1);
  if (d > Math.PI) d = 2 * Math.PI - d;
  return (d * 180) / Math.PI;
}

// centripetal Catmull-Rom: 꼭짓점 간격이 들쭉날쭉해도 고리나 튀는 곡선이 생기지 않는 방식
function catmullRom(p0, p1, p2, p3, t) {
  const tj = (a, b) => Math.sqrt(dist(a, b)) || 1e-4;
  const t1 = tj(p0, p1);
  const t2 = t1 + tj(p1, p2);
  const t3 = t2 + tj(p2, p3);
  const u = t1 + (t2 - t1) * t;
  const mix = (a, b, ta, tb) => lerp(a, b, (u - ta) / (tb - ta));
  const b1 = mix(mix(p0, p1, 0, t1), mix(p1, p2, t1, t2), 0, t2);
  const b2 = mix(mix(p1, p2, t1, t2), mix(p2, p3, t2, t3), t1, t3);
  return mix(b1, b2, t1, t2);
}

// 꼭짓점들을 곡선으로 이어 촘촘한 점 배열로. 양 끝은 바깥으로 연장한 가상의 점을 쓴다
function spline(v, spacing, out) {
  for (let i = 0; i < v.length - 1; i++) {
    const p1 = v[i];
    const p2 = v[i + 1];
    const p0 = v[i - 1] ?? { x: 2 * p1.x - p2.x, y: 2 * p1.y - p2.y };
    const p3 = v[i + 2] ?? { x: 2 * p2.x - p1.x, y: 2 * p2.y - p1.y };
    const n = Math.max(1, Math.ceil(dist(p1, p2) / spacing));
    for (let s = 0; s < n; s++) out.push(catmullRom(p0, p1, p2, p3, s / n));
  }
}

// 조각이 거의 직선인지: 양 끝을 이은 직선에서 가장 먼 꼭짓점까지 거리가 길이의 straightRatio 이하
function isStraight(seg) {
  const a = seg[0];
  const b = seg[seg.length - 1];
  const len = dist(a, b);
  if (len < BEAUTIFY.straightMinLength) return false;
  const maxDev = Math.max(...seg.map((p) => segDist(p, a, b)));
  return maxDev <= len * BEAUTIFY.straightRatio;
}

// 두 점 사이를 spacing 간격의 점들로 곧게 잇는다 (끝점은 넣지 않음)
function line(a, b, spacing, out) {
  const n = Math.max(1, Math.ceil(dist(a, b) / spacing));
  for (let s = 0; s < n; s++) out.push(lerp(a, b, s / n));
}

/**
 * @param points 원본 점 배열
 * @param level { presmooth, tolerance } 보정 강도 (config의 SMOOTH_LEVELS[].beautify)
 * @returns 다듬어진 점 배열
 */
export function beautify(points, { presmooth, tolerance }) {
  if (points.length < 3) return points;
  const { spacing, cornerAngle, cornerMinLength } = BEAUTIFY;

  const clean = gaussian(resample(points, spacing), presmooth / spacing);
  const v = simplify(clean, tolerance);
  if (v.length < 3) return v;

  // 크게 꺾인 꼭짓점에서 나눠, 조각마다 따로 곡선으로 이어 모서리가 둥글게 뭉개지지 않게 한다
  const out = [];
  let start = 0;
  for (let i = 1; i < v.length; i++) {
    const isEnd = i === v.length - 1;
    const isCorner =
      !isEnd &&
      turnAngle(v[i - 1], v[i], v[i + 1]) > cornerAngle &&
      dist(v[i - 1], v[i]) >= cornerMinLength &&
      dist(v[i], v[i + 1]) >= cornerMinLength;
    if (isEnd || isCorner) {
      const seg = v.slice(start, i + 1);
      if (isStraight(seg)) line(seg[0], seg[seg.length - 1], spacing, out);
      else spline(seg, spacing, out);
      start = i;
    }
  }
  out.push(v[v.length - 1]);
  return out;
}
