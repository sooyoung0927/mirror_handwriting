import { NEON } from './config.js';
import { beautify } from './beautify.js';

// 획 저장과 그리기. 획 = { color, lineWidth, neon, smooth, points: [{x, y}] } (캔버스 픽셀 좌표)
// - points는 원본 그대로 저장하고, smooth가 켜져 있으면 그릴 때만 다듬은 모양을 쓴다.
// - 끝난 획은 그림 캔버스에 한 번만 그려 둔다.
// - 그리는 중인 획은 매 프레임 위쪽 캔버스에 통째로 다시 그린다.
//   (네온 빛 번짐을 조각조각 그리면 이음새마다 얼룩이 생기기 때문)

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

/** 획 하나를 그린다. extraPoint가 있으면 끝에 이어 붙여 그린다(손끝까지 선을 잇기 위해). */
function displayPoints(stroke, extraPoint) {
  if (extraPoint) {
    const raw = [...stroke.points, extraPoint];
    return stroke.smooth ? beautify(raw) : raw;
  }
  if (!stroke.smooth) return stroke.points;
  // 점 개수가 바뀌지 않았으면 지난번 계산 결과를 재사용
  if (stroke._cacheLen !== stroke.points.length) {
    stroke._cache = beautify(stroke.points);
    stroke._cacheLen = stroke.points.length;
  }
  return stroke._cache;
}

export function renderStroke(ctx, stroke, extraPoint = null) {
  const pts = displayPoints(stroke, extraPoint);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (stroke.neon) {
    // 1) 바깥 빛 번짐
    ctx.strokeStyle = stroke.color;
    ctx.shadowColor = stroke.color;
    ctx.lineWidth = stroke.lineWidth;
    tracePath(ctx, pts);
    for (const blur of NEON.glowBlurRatios) {
      ctx.shadowBlur = stroke.lineWidth * blur;
      ctx.stroke();
    }
    // 2) 가운데 밝은 심지
    ctx.shadowBlur = 0;
    ctx.globalAlpha = NEON.coreAlpha;
    ctx.strokeStyle = NEON.coreColor;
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

    /** 그리는 중인 획을 targetCtx에 그린다. tip을 주면 선을 손끝까지 잇는다. */
    renderLive(targetCtx, tip = null) {
      if (current) renderStroke(targetCtx, current, tip);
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
