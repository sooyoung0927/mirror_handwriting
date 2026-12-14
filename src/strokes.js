import { NEON, BRUSH } from './config.js';
import { beautify } from './beautify.js';

// 획 저장과 그리기. 획 = { color, lineWidth, neon, smooth, brush, points: [{x, y, t}] } (캔버스 픽셀 좌표, t는 초)
// - points는 원본 그대로 저장하고, smooth(보정 강도 { presmooth, tolerance }, 없으면 null)가 있으면 그릴 때만 다듬은 모양을 쓴다.
// - 끝난 획은 그림 캔버스에 한 번만 그려 둔다.
// - 그리는 중인 획은 매 프레임 위쪽 캔버스에 통째로 다시 그린다.
//   (네온 빛 번짐을 조각조각 그리면 이음새마다 얼룩이 생기기 때문)

// '#rrggbb' → [r, g, b]
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
// 네온 빛 번짐 색 (선 색을 옅게)
const glowColor = (hex) => `rgba(${rgb(hex).join(',')},${NEON.glowAlpha})`;
// 네온 심지 색 (선 색에 흰색을 조금 섞어 밝게)
const coreColor = (hex) =>
  `rgb(${rgb(hex)
    .map((c) => Math.round(c + (255 - c) * NEON.coreWhiteMix))
    .join(',')})`;

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

// 점들을 중점 기준 2차 곡선으로 잇는 경로
function tracePath(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  if (pts.length === 1) {
    ctx.lineTo(pts[0].x + 0.01, pts[0].y); // 점 하나도 둥근 끝으로 보이게
    return;
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const m = mid(pts[i], pts[i + 1]);
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, m.x, m.y);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
}

/** 획 하나를 그린다. extra(점 배열)가 있으면 끝에 이어 붙여 그린다(보류 중인 점, 손끝까지 선을 잇기 위해). */
function displayPoints(stroke, extra) {
  if (extra?.length) {
    const raw = [...stroke.points, ...extra];
    return stroke.smooth ? beautify(raw, stroke.smooth) : raw;
  }
  if (!stroke.smooth) return stroke.points;
  // 점 개수가 바뀌지 않았으면 지난번 계산 결과를 재사용
  if (stroke._cacheLen !== stroke.points.length) {
    stroke._cache = beautify(stroke.points, stroke.smooth);
    stroke._cacheLen = stroke.points.length;
  }
  return stroke._cache;
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function cumulative(pts) {
  const acc = [0];
  for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + dist(pts[i - 1], pts[i]));
  return acc;
}

// 원래 점마다 '붓 누르는 힘'(0~1): 빠르게 움직인 곳일수록 가늘게. 시각(t)이 없으면 모두 1
function rawPressures(raw) {
  const { thinning, fastSpeed, minRatio, pressureSmoothing } = BRUSH;
  const out = [];
  let p = 1;
  for (let i = 0; i < raw.length; i++) {
    let target = 1;
    if (i > 0 && raw[i].t != null && raw[i - 1].t != null) {
      const dt = Math.max(raw[i].t - raw[i - 1].t, 1e-3);
      const speed = dist(raw[i], raw[i - 1]) / dt;
      target = Math.max(minRatio, 1 - thinning * Math.min(speed / fastSpeed, 1));
    }
    // 굵기가 갑자기 바뀌지 않게 서서히 따라감
    p = i === 0 ? target : p + (target - p) * pressureSmoothing;
    out.push(p);
  }
  if (out.length > 1) out[0] = out[1];
  return out;
}

// 다듬어진 점마다의 굵기(반지름). 원래 점의 힘을 길이 비율로 옮기고, 획 양 끝은 붓처럼 뾰족하게
function brushRadii(raw, pts, lineWidth, live) {
  const pr = rawPressures(raw);
  const rawAcc = cumulative(raw);
  const acc = cumulative(pts);
  const rawTotal = rawAcc[rawAcc.length - 1] || 1;
  const total = acc[acc.length - 1] || 1;
  const { taperStart, taperMin } = BRUSH;
  // 쓰는 중인 획은 끝을 뾰족하게 하지 않는다 (펜 끝까지 선이 바로 보여야 손과 어긋나 보이지 않음)
  const taperEnd = live ? 0 : BRUSH.taperEnd;
  let k = 0;
  return pts.map((_, j) => {
    const s = (acc[j] / total) * rawTotal;
    while (k < raw.length - 2 && rawAcc[k + 1] < s) k++;
    const span = rawAcc[k + 1] - rawAcc[k];
    const f = span > 0 ? Math.min(1, (s - rawAcc[k]) / span) : 0;
    const pressure = raw.length > 1 ? pr[k] + (pr[k + 1] - pr[k]) * f : 1;
    const ease = (len, taper) => (taper > 0 ? taperMin + (1 - taperMin) * Math.min(1, len / taper) : 1);
    const taper = Math.min(ease(acc[j], taperStart), ease(total - acc[j], taperEnd));
    return (lineWidth / 2) * pressure * taper;
  });
}

// 진행 방향이 이 각도보다 크게 꺾이는 곳에서 띠를 나누고 원으로 이음새를 메운다.
// 너무 크면 급하게 휘는 곳의 안쪽이 접혀 얼룩이 생기고, 너무 작으면 조각이 많아져 느려짐
const SPLIT_TURN = (20 * Math.PI) / 180;

function turnAt(pts, i) {
  const a1 = Math.atan2(pts[i].y - pts[i - 1].y, pts[i].x - pts[i - 1].x);
  const a2 = Math.atan2(pts[i + 1].y - pts[i].y, pts[i + 1].x - pts[i].x);
  let d = Math.abs(a2 - a1);
  if (d > Math.PI) d = 2 * Math.PI - d;
  return d;
}

// s~e번 점을 잇는 굵기가 변하는 띠 하나 (왼쪽 가장자리는 앞으로, 오른쪽은 뒤로 돌아오는 닫힌 도형)
function traceRibbon(ctx, pts, radius, s, e) {
  const left = [];
  const right = [];
  let nx = 0;
  let ny = 1;
  for (let i = s; i <= e; i++) {
    const a = pts[Math.max(s, i - 1)];
    const b = pts[Math.min(e, i + 1)];
    const len = dist(a, b);
    if (len > 1e-6) {
      nx = -(b.y - a.y) / len;
      ny = (b.x - a.x) / len;
    }
    const { x, y } = pts[i];
    const r = radius(i);
    left.push(x + nx * r, y + ny * r);
    right.push(x - nx * r, y - ny * r);
  }
  ctx.moveTo(left[0], left[1]);
  for (let k = 2; k < left.length; k += 2) ctx.lineTo(left[k], left[k + 1]);
  for (let k = right.length - 2; k >= 0; k -= 2) ctx.lineTo(right[k], right[k + 1]);
  ctx.closePath();
}

// 굵기가 변하는 선의 모양을 경로로 만든다: 부드럽게 이어지는 구간은 띠 하나로, 크게 꺾이는 곳과 양 끝엔 원.
// 조각마다 따로 그리던 예전 방식보다 경로가 훨씬 단순해서 네온 빛 번짐을 그리는 게 빠르다.
// 모든 띠와 원을 같은 방향(반시계)으로 그려서 겹쳐도 구멍이 나지 않고, 한 번에 채워 네온 얼룩이 없다
function traceBrush(ctx, pts, radii) {
  const radius = (i) => Math.max(0.3, radii[i]);
  const circle = (i) => {
    const { x, y } = pts[i];
    const r = radius(i);
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, Math.PI * 2, true);
  };
  ctx.beginPath();
  circle(0);
  let start = 0;
  for (let i = 1; i < pts.length; i++) {
    const isEnd = i === pts.length - 1;
    if (isEnd || turnAt(pts, i) > SPLIT_TURN) {
      traceRibbon(ctx, pts, radius, start, i);
      circle(i);
      start = i;
    }
  }
}

function renderBrushStroke(ctx, stroke, pts, raw, live) {
  const radii = brushRadii(raw, pts, stroke.lineWidth, live);
  ctx.save();
  ctx.fillStyle = stroke.color;
  traceBrush(ctx, pts, radii);
  if (stroke.neon) {
    // 1) 바깥 빛 번짐
    ctx.shadowColor = glowColor(stroke.color);
    for (const blur of NEON.glowBlurRatios) {
      ctx.shadowBlur = stroke.lineWidth * blur;
      ctx.fill();
    }
    // 2) 가운데 밝은 심지
    ctx.shadowBlur = 0;
    ctx.globalAlpha = NEON.coreAlpha;
    ctx.fillStyle = coreColor(stroke.color);
    traceBrush(ctx, pts, radii.map((r) => Math.max(0.5, r * NEON.coreWidthRatio)));
  }
  ctx.fill();
  ctx.restore();
}

export function renderStroke(ctx, stroke, extra = null, live = false) {
  const pts = displayPoints(stroke, extra);
  if (stroke.brush) {
    const raw = extra?.length ? [...stroke.points, ...extra] : stroke.points;
    renderBrushStroke(ctx, stroke, pts, raw, live);
    return;
  }
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (stroke.neon) {
    // 1) 바깥 빛 번짐
    ctx.strokeStyle = stroke.color;
    ctx.shadowColor = glowColor(stroke.color);
    ctx.lineWidth = stroke.lineWidth;
    tracePath(ctx, pts);
    for (const blur of NEON.glowBlurRatios) {
      ctx.shadowBlur = stroke.lineWidth * blur;
      ctx.stroke();
    }
    // 2) 가운데 밝은 심지
    ctx.shadowBlur = 0;
    ctx.globalAlpha = NEON.coreAlpha;
    ctx.strokeStyle = coreColor(stroke.color);
    ctx.lineWidth = Math.max(1, stroke.lineWidth * NEON.coreWidthRatio);
    ctx.stroke();
  } else {
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.lineWidth;
    tracePath(ctx, pts);
    ctx.stroke();
  }
  ctx.restore();
}

export function createStrokeLayer(canvas) {
  const ctx = canvas.getContext('2d');
  const strokes = [];
  let current = null;
  // 그리는 중 잠깐 다른 자세로 인식된 동안의 점. 다시 그리기 자세가 되면 획에 넣고, 획이 끝나면 버린다
  let pending = [];

  return {
    get strokes() {
      return strokes;
    },
    get isDrawing() {
      return current !== null;
    },
    get lastPoint() {
      return current ? current.points[current.points.length - 1] : null;
    },

    begin(point, style) {
      pending = [];
      current = {
        color: style.color,
        lineWidth: style.lineWidth,
        neon: style.neon,
        smooth: style.smooth,
        brush: style.brush,
        points: [point],
      };
      strokes.push(current);
    },

    add(point) {
      if (!current) return;
      current.points.push(...pending, point);
      pending = [];
    },

    /** 확실하지 않은 점: 보류해 두었다가 다음 add() 때 함께 넣는다 */
    addPending(point) {
      if (current) pending.push(point);
    },

    get lastPendingPoint() {
      return pending.length ? pending[pending.length - 1] : this.lastPoint;
    },

    /** 시각 t(초) 이후에 들어간 점을 지운다 (펜을 들 때 생긴 꼬리 제거). 첫 점은 남긴다 */
    trimAfter(t) {
      if (!current) return;
      const pts = current.points;
      while (pts.length > 1 && pts[pts.length - 1].t > t) pts.pop();
    },

    end() {
      if (current) renderStroke(ctx, current);
      current = null;
      pending = [];
    },

    /**
     * 그리는 중인 획을 targetCtx에 그린다. tip을 주면 선을 손끝까지 잇는다.
     * 보류 중인 점도 함께 그려서, 잠깐 애매한 자세로 인식될 때 선이 줄었다 늘었다(깜빡) 하지 않게 한다
     */
    renderLive(targetCtx, tip = null) {
      if (current) renderStroke(targetCtx, current, tip ? [...pending, tip] : pending, true);
    },

    /** 모든 획(그리는 중인 것 포함)을 targetCtx에 그린다. PNG 저장용 */
    renderAll(targetCtx) {
      for (const s of strokes) renderStroke(targetCtx, s);
    },

    // 마지막 획 취소 (그리는 중이면 그 획을 취소)
    undo() {
      current = null;
      strokes.pop();
      this.redraw();
    },

    clear() {
      current = null;
      strokes.length = 0;
      this.redraw();
    },

    // 끝난 획 전체 다시 그리기
    redraw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const s of strokes) if (s !== current) renderStroke(ctx, s);
    },
  };
}
