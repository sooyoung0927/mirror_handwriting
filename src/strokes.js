// 획 저장과 그리기. 획 = { color, lineWidth, points: [{x, y}] } (캔버스 픽셀 좌표)
// 점과 점 사이를 중점 기준 2차 곡선으로 이어 부드럽게 그린다.

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export function createStrokeLayer(canvas) {
  const ctx = canvas.getContext('2d');
  const strokes = [];
  let current = null;

  function setStyle(stroke) {
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;
    ctx.lineWidth = stroke.lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }

  function drawDot(stroke, p) {
    setStyle(stroke);
    ctx.beginPath();
    ctx.arc(p.x, p.y, stroke.lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // i번째 점이 추가됐을 때 새로 그릴 조각 (i >= 1)
  function drawPiece(stroke, i) {
    const pts = stroke.points;
    setStyle(stroke);
    ctx.beginPath();
    if (i === 1) {
      ctx.moveTo(pts[0].x, pts[0].y);
      const m = mid(pts[0], pts[1]);
      ctx.lineTo(m.x, m.y);
    } else {
      const from = mid(pts[i - 2], pts[i - 1]);
      const to = mid(pts[i - 1], pts[i]);
      ctx.moveTo(from.x, from.y);
      ctx.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y, to.x, to.y);
    }
    ctx.stroke();
  }

  // 획 끝: 마지막 중점에서 마지막 점까지
  function drawTail(stroke) {
    const pts = stroke.points;
    if (pts.length < 2) return;
    const a = mid(pts[pts.length - 2], pts[pts.length - 1]);
    const b = pts[pts.length - 1];
    setStyle(stroke);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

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
      current = { color: style.color, lineWidth: style.lineWidth, points: [point] };
      strokes.push(current);
      drawDot(current, point);
    },

    add(point) {
      if (!current) return;
      current.points.push(point);
      drawPiece(current, current.points.length - 1);
    },

    end() {
      if (current) drawTail(current);
      current = null;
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

    // 전체 다시 그리기
    redraw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const s of strokes) {
        drawDot(s, s.points[0]);
        for (let i = 1; i < s.points.length; i++) drawPiece(s, i);
        if (s !== current) drawTail(s);
      }
    },
  };
}
