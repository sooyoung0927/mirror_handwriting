// 획 저장과 그리기. 획 = { color, lineWidth, points: [{x, y}] } (캔버스 픽셀 좌표)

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

  function drawSegment(stroke, a, b) {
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

    begin(point, style) {
      current = { color: style.color, lineWidth: style.lineWidth, points: [point] };
      strokes.push(current);
      drawDot(current, point);
    },

    add(point) {
      if (!current) return;
      const prev = current.points[current.points.length - 1];
      current.points.push(point);
      drawSegment(current, prev, point);
    },

    end() {
      current = null;
    },

    // 전체 다시 그리기 (4단계 취소/지우기에서 사용)
    redraw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const s of strokes) {
        if (s.points.length === 1) drawDot(s, s.points[0]);
        for (let i = 1; i < s.points.length; i++) drawSegment(s, s.points[i - 1], s.points[i]);
      }
    },
  };
}
