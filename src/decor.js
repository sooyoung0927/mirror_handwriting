import { DECOR } from './config.js';

// 크리스마스 꾸미기: 카메라 필터, 눈 내리기, 꼬마전구, 양옆 트리.
// 화면 꾸밈만 하고 손 인식·그림·PNG 저장에는 영향을 주지 않는다.

// ---- 눈 내리기 ----

class Snowfall {
  constructor(canvas, count) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.count = count;
    this.flakes = null;
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = this.canvas.clientWidth;
    this.h = this.canvas.clientHeight;
    this.canvas.width = Math.max(1, Math.round(this.w * dpr));
    this.canvas.height = Math.max(1, Math.round(this.h * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!this.flakes) this.flakes = Array.from({ length: this.count }, () => this.spawn(true));
  }

  spawn(anywhere) {
    const { minSize, maxSize } = DECOR.snow;
    return {
      x: Math.random() * this.w,
      y: anywhere ? Math.random() * this.h : -5,
      r: minSize + Math.random() * (maxSize - minSize),
      phase: Math.random() * Math.PI * 2,
      alpha: 0.4 + Math.random() * 0.5,
    };
  }

  step(dt, t) {
    const { ctx } = this;
    const { maxSize, speed } = DECOR.snow;
    ctx.clearRect(0, 0, this.w, this.h);
    ctx.fillStyle = '#fff';
    for (const f of this.flakes) {
      // 큰 눈송이(가까운 것)일수록 빨리 떨어지고, 좌우로 살랑살랑
      f.y += speed * (0.4 + f.r / maxSize) * dt;
      f.x += Math.sin(t * 0.8 + f.phase) * 14 * dt;
      if (f.y > this.h + 5) Object.assign(f, this.spawn(false));
      if (f.x < -5) f.x += this.w + 10;
      if (f.x > this.w + 5) f.x -= this.w + 10;
      ctx.globalAlpha = f.alpha;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

// ---- 카메라 화면 위 꼬마전구 ----

function buildLights(el) {
  const { bulbColors, bulbCount, bulbDroops } = DECOR;
  const H = 40; // 전구 줄 영역 높이(px)
  // 전선이 늘어진 모양: 0~1 구간을 bulbDroops번 아래로 처지게
  const wireY = (u) => 4 + 16 * Math.sin(Math.PI * ((u * bulbDroops) % 1));

  const pts = Array.from({ length: 201 }, (_, i) => `${(i / 2).toFixed(1)},${wireY(i / 200).toFixed(2)}`);
  el.innerHTML = `<svg viewBox="0 0 100 ${H}" preserveAspectRatio="none" class="wire">
    <polyline points="${pts.join(' ')}" fill="none" stroke="#1e3b22" stroke-width="2"
      vector-effect="non-scaling-stroke" /></svg>`;

  for (let i = 0; i < bulbCount; i++) {
    const u = (i + 0.5) / bulbCount;
    const bulb = document.createElement('span');
    bulb.className = 'bulb';
    bulb.style.left = `${u * 100}%`;
    bulb.style.top = `${wireY(u)}px`;
    bulb.style.setProperty('--c', bulbColors[i % bulbColors.length]);
    bulb.style.animationDelay = `${(-Math.random() * 2).toFixed(2)}s`;
    el.appendChild(bulb);
  }
}

// ---- 양옆 트리 ----

function starPoints(cx, cy, outer, inner) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? inner : outer;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}

function treeSvg() {
  const { bulbColors } = DECOR;
  const balls = [
    [40, 64], [60, 72], [52, 44], [30, 108], [68, 102], [48, 118],
    [20, 160], [42, 148], [74, 152], [58, 166], [86, 166], [12, 172],
  ];
  const ballSvg = balls
    .map(
      ([x, y], i) =>
        `<circle class="ball" cx="${x}" cy="${y}" r="4.2" style="--c:${bulbColors[i % bulbColors.length]};animation-delay:${(-i * 0.37).toFixed(2)}s" />`,
    )
    .join('');
  return `<svg viewBox="0 0 100 230" class="tree">
    <polygon fill="#2e7d32" points="50,92 0,178 100,178" />
    <polygon fill="#388e3c" points="50,52 6,128 94,128" />
    <polygon fill="#43a047" points="50,22 14,82 86,82" />
    <path d="M24 70 Q50 84 76 66 M16 116 Q50 134 86 112 M8 164 Q50 184 94 158"
      stroke="#ffe082" fill="none" stroke-width="1.6" stroke-dasharray="1 3" stroke-linecap="round" />
    <rect x="43" y="178" width="14" height="16" fill="#6d4c41" />
    ${ballSvg}
    <polygon class="star" points="${starPoints(50, 18, 11, 4.5)}" />
    <g class="gift">
      <rect x="2" y="196" width="32" height="30" rx="2" fill="#c62828" />
      <rect x="15" y="196" width="6" height="30" fill="#ffd54f" />
      <rect x="2" y="207" width="32" height="6" fill="#ffd54f" />
    </g>
    <g class="gift">
      <rect x="64" y="202" width="34" height="24" rx="2" fill="#1565c0" />
      <rect x="78" y="202" width="6" height="24" fill="#fff" />
      <rect x="64" y="211" width="34" height="5" fill="#fff" />
    </g>
  </svg>`;
}

// 위에 매달린 장식볼
function ornamentsSvg() {
  const { bulbColors } = DECOR;
  const items = [
    [20, 40],
    [50, 80],
    [80, 55],
  ];
  const g = items
    .map(
      ([x, len], i) => `<g class="swing" style="transform-origin:${x}px 0px;animation-delay:${(-i * 0.8).toFixed(1)}s">
        <line x1="${x}" y1="0" x2="${x}" y2="${len}" stroke="#ddd" stroke-width="0.8" />
        <rect x="${x - 3}" y="${len - 2}" width="6" height="4" fill="#bdbdbd" />
        <circle cx="${x}" cy="${len + 9}" r="10" fill="${bulbColors[(i * 2) % bulbColors.length]}" />
        <circle cx="${x - 3.5}" cy="${len + 5.5}" r="2.6" fill="#fff" opacity="0.6" />
      </g>`,
    )
    .join('');
  return `<svg viewBox="0 0 100 110" class="ornaments">${g}</svg>`;
}

// ---- 툴바 (카메라 필터, 눈) ----

export function setupDecor() {
  const camera = document.getElementById('camera');
  const filter = document.getElementById('cameraFilter');
  DECOR.cameraFilters.forEach((f, i) => filter.add(new Option(f.label, i)));
  const applyFilter = () => (camera.style.filter = DECOR.cameraFilters[Number(filter.value)].css);
  filter.value = 0;
  applyFilter();
  filter.addEventListener('change', applyFilter);

  buildLights(document.getElementById('lights'));
  for (const side of document.querySelectorAll('.deco')) side.innerHTML = ornamentsSvg() + treeSvg();

  const stageSnowCanvas = document.getElementById('snow');
  const stageSnow = new Snowfall(stageSnowCanvas, DECOR.snow.stage);
  const pageSnow = new Snowfall(document.getElementById('bgSnow'), DECOR.snow.page);
  const snowToggle = document.getElementById('snowToggle');
  snowToggle.checked = DECOR.snowOnStage;
  const applySnow = () => (stageSnowCanvas.style.display = snowToggle.checked ? '' : 'none');
  applySnow();
  snowToggle.addEventListener('change', applySnow);

  // 크기가 바뀌면 눈 캔버스 해상도도 맞춘다 (카메라가 켜지며 화면 비율이 바뀔 때 포함)
  new ResizeObserver(() => stageSnow.resize()).observe(stageSnowCanvas);
  window.addEventListener('resize', () => pageSnow.resize());

  let last = performance.now();
  function tick(now) {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    const t = now / 1000;
    pageSnow.step(dt, t);
    if (snowToggle.checked) stageSnow.step(dt, t);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
