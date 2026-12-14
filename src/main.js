import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import {
  WASM_URL,
  MODEL_URL,
  CAMERA,
  HAND,
  DEBUG_DRAW,
  DRAW,
  SMOOTHING,
  SMOOTH_LEVELS,
  STROKE,
  GESTURE,
  LAZY_PEN,
  UI,
} from './config.js';
import { classifyPose } from './gesture.js';
import { createStrokeLayer, renderStroke } from './strokes.js';
import { PointFilter, LazyPen } from './smoothing.js';

const INDEX_TIP = 8;

const POSE_LABEL = {
  draw: '✏️ 쓰는 중',
  aim:
    GESTURE.penMode === 'point'
      ? '✌️ 펜 듦 (중지를 접으면 써져요)'
      : '☝️ 펜 듦 (엄지를 중지에 붙이면 써져요)',
  open: '✋ 손바닥 (멈춤)',
  fist: '✊ 주먹 (멈춤)',
  other: '멈춤',
};

const video = document.getElementById('video');
// 화면에 보이는 카메라 영상. 인식에 쓴 바로 그 프레임을 여기에 그려서
// 손 위치와 선·점 위치가 어긋나 보이지 않게 한다 (video 요소는 숨겨 둠)
const cameraCanvas = document.getElementById('camera');
const cameraCtx = cameraCanvas.getContext('2d');
const drawingCanvas = document.getElementById('drawing');
const canvas = document.getElementById('overlay');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const strokes = createStrokeLayer(drawingCanvas);

// 현재 선택된 그리기 스타일 (툴바에서 변경)
const style = {
  color: DRAW.color,
  lineWidth: DRAW.lineWidth,
  neon: true, // 네온은 항상 켬
  smooth: null, // 다 그린 선 다듬기 강도 (applySmoothLevel에서 정함)
  brush: DRAW.brush,
};
let tipFilter;
const lazyPen = new LazyPen(0);

// 글씨 보정 강도를 바꾼다: 손끝 떨림 거르기, 줄 달린 펜 길이, 선 다듬기 강도를 한꺼번에
function applySmoothLevel(i) {
  const level = SMOOTH_LEVELS[i];
  tipFilter = new PointFilter({ ...SMOOTHING, minCutoff: level.minCutoff });
  lazyPen.radius = level.lazyRadius;
  style.smooth = level.beautify;
}
applySmoothLevel(DRAW.smoothLevel);

// 그리기 자세가 연속으로 몇 프레임 유지됐는지 (획 시작 안정화)
let drawStreak = 0;
// 마지막으로 그리기 자세가 나온 시각(초) (획 종료 안정화)
let lastDrawTime = -Infinity;
// 엄지를 뗀(펜 듦) 자세가 연속으로 몇 프레임인지
let liftStreak = 0;
// 펜 듦 자세가 처음 나온 시각(초)
let liftStartTime = 0;
// 엄지~중지 거리 (상태 표시줄에 보여줘서 config의 thumbPressMax 맞추기 쉽게)
let lastThumbGap = null;
// 검지 끝/중지 끝 거리 비율 (config의 indexTipRatio 맞추기용)
let lastTipRatio = null;
// 획을 바로 끝내는 분명한 신호: 엄지 뗌, 손바닥, 주먹
const LIFT_POSES = new Set(['aim', 'open', 'fist']);

function setStatus(text) {
  statusEl.textContent = text;
}

async function startCamera() {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: {
      width: { ideal: CAMERA.width },
      height: { ideal: CAMERA.height },
      aspectRatio: { ideal: CAMERA.width / CAMERA.height },
      frameRate: { ideal: CAMERA.frameRate },
      facingMode: 'user',
    },
    audio: false,
  });
  video.srcObject = stream;
  await new Promise((resolve) => (video.onloadedmetadata = resolve));
  await video.play();
  // 캔버스 내부 해상도를 영상 해상도에 맞춘다
  for (const c of [cameraCanvas, canvas, drawingCanvas]) {
    c.width = video.videoWidth;
    c.height = video.videoHeight;
  }
}

async function createLandmarker(delegate) {
  const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
  return HandLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: 'VIDEO',
    numHands: HAND.numHands,
    minHandDetectionConfidence: HAND.minHandDetectionConfidence,
    minHandPresenceConfidence: HAND.minHandPresenceConfidence,
    minTrackingConfidence: HAND.minTrackingConfidence,
  });
}

async function loadLandmarker() {
  try {
    return await createLandmarker(HAND.delegate);
  } catch (err) {
    console.warn('GPU 초기화 실패, CPU로 재시도:', err);
    return createLandmarker('CPU');
  }
}

// 정규화 좌표(0~1)를 캔버스 좌표로. 영상이 거울 반전되어 있으므로 x를 뒤집는다.
function toCanvas(p) {
  return { x: (1 - p.x) * canvas.width, y: p.y * canvas.height };
}

function drawPoint(p, radius, color) {
  ctx.beginPath();
  ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

// 위쪽 캔버스: 그리는 중인 획 + 손 랜드마크 + 커서 (매 프레임 새로 그림)
function drawOverlay(landmarks, tip, drawing, pen = null) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  // 그리는 중이면 선을 펜 위치까지 바로 이어서 지연이 덜 느껴지게 한다
  strokes.renderLive(ctx, pen);
  if (!landmarks) return;
  // 펜과 손끝을 잇는 줄
  if (pen) {
    ctx.beginPath();
    ctx.moveTo(pen.x, pen.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.strokeStyle = LAZY_PEN.ropeColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  landmarks.forEach((lm, i) => {
    if (i !== INDEX_TIP) drawPoint(toCanvas(lm), DEBUG_DRAW.pointRadius, DEBUG_DRAW.pointColor);
  });
  // 검지 끝 커서(보정된 위치): 획을 그리는 중이면 채운 원, 아니면 테두리만
  ctx.beginPath();
  ctx.arc(tip.x, tip.y, DEBUG_DRAW.indexTipRadius, 0, Math.PI * 2);
  if (drawing) {
    ctx.fillStyle = style.color;
    ctx.fill();
  } else {
    ctx.strokeStyle = DEBUG_DRAW.indexTipColor;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// 한 프레임의 인식 결과로 획을 시작/이어가기/끝내기
function handleFrame(result, timeSec) {
  const landmarks = result.landmarks[0];
  const stopped = () => timeSec - lastDrawTime >= STROKE.stopMs / 1000;

  if (!landmarks) {
    // 손을 놓친 프레임: 바로 끊지 않고 stopMs 동안 기다린다 (다시 잡히면 선이 이어짐)
    tipFilter.reset();
    drawStreak = 0;
    if (strokes.isDrawing && stopped()) strokes.end();
    drawOverlay(null, null, false);
    return null;
  }

  // 자세 판별은 3D 좌표(worldLandmarks)로 해서 손 각도에 덜 민감하게
  const world = result.worldLandmarks?.[0] ?? landmarks;
  const { pose, thumbGap, tipRatio } = classifyPose(world, strokes.isDrawing);
  lastThumbGap = thumbGap;
  lastTipRatio = tipRatio;
  // 점마다 시각을 남겨 두면 펜을 들 때 생긴 꼬리를 시간으로 잘라낼 수 있다
  const tip = tipFilter.filter(toCanvas(landmarks[INDEX_TIP]), timeSec);
  // 획에 들어가는 점은 줄 달린 펜 위치. 그리지 않을 땐 펜이 손끝에 붙어 있다가 획 시작 때부터 끌려온다
  // 점마다 시각을 남겨 두면 펜을 들 때 생긴 꼬리를 시간으로 잘라낼 수 있다
  const pen = { ...(strokes.isDrawing ? lazyPen.follow(tip) : lazyPen.set(tip)), t: timeSec };

  if (pose === 'draw') {
    drawStreak++;
    lastDrawTime = timeSec;
  } else {
    drawStreak = 0;
  }
  liftStreak = LIFT_POSES.has(pose) ? liftStreak + 1 : 0;
  if (liftStreak === 1) liftStartTime = timeSec;

  if (strokes.isDrawing) {
    // 엄지 뗌·손바닥·주먹은 '펜을 들겠다'는 분명한 신호라 기다리지 않고 바로 끝낸다
    // (기다리는 동안 다음 획 위치로 옮기는 경로가 이어 그려지지 않게)
    if (liftStreak >= STROKE.liftFrames) {
      // 자세가 바뀌는 동안 손끝이 움직여 생긴 꼬리를 잘라낸다
      strokes.trimAfter(liftStartTime - STROKE.liftTrimMs / 1000);
      strokes.end();
    } else if (stopped()) {
      strokes.end();
    } else {
      const d = dist(strokes.lastPendingPoint, pen);
      const maxJump = Math.hypot(canvas.width, canvas.height) * STROKE.maxJumpRatio;
      // 엄지 집게 방식에서 엄지가 벌어지기 시작함: 쓰는 중이라 기준이 느슨해서 아직 '쓰기'로 나오지만,
      // 펜을 들려는 중일 수 있다. 이때 손끝이 튀며 생기는 꼬리가 획에 들어가지 않게 점을 보류만 해 둔다
      // (엄지를 다시 붙이면 이어 붙고, 그대로 떼면 버려짐)
      const releasing = GESTURE.penMode === 'thumb' && thumbGap > GESTURE.thumbPressMax;
      if (LIFT_POSES.has(pose)) {
        // 펜 듦: 이동 경로는 보류하지도 않는다
      } else if (pose !== 'draw' || releasing) {
        // 잠깐 다른 자세로 인식됨: 점을 보류해 두고, 곧 다시 그리기 자세가 되면 이어 붙인다
        // (그대로 멈추면 버려지므로 손을 펴거나 쥘 때 꼬리가 남지 않는다)
        if (d <= maxJump && d >= STROKE.minPointDistance) strokes.addPending(pen);
      } else if (d > maxJump) {
        // 갑자기 튄 경우(잘못된 인식일 가능성): 획을 끝내고, 튄 자리에서 바로 그리지 않는다.
        // 그 자리에서 startFrames만큼 안정적으로 잡혀야 새 획이 시작된다
        strokes.end();
        drawStreak = 1;
        tipFilter.reset();
        lazyPen.set(tip);
      } else if (d >= STROKE.minPointDistance) {
        strokes.add(pen);
      }
    }
  } else if (drawStreak >= STROKE.startFrames) {
    strokes.begin(pen, style);
  }

  drawOverlay(landmarks, tip, strokes.isDrawing, strokes.isDrawing && pose === 'draw' ? pen : null);
  return pose;
}

function loop(landmarker) {
  let lastVideoTime = -1;
  let frames = 0;
  let fps = 0;
  let fpsStart = performance.now();

  function tick() {
    if (video.currentTime !== lastVideoTime) {
      lastVideoTime = video.currentTime;
      const now = performance.now();
      // 지금 프레임을 화면용 캔버스에 먼저 그리고, 그 캔버스로 인식한다 → 보이는 영상과 인식 결과가 같은 프레임
      cameraCtx.drawImage(video, 0, 0, cameraCanvas.width, cameraCanvas.height);
      const result = landmarker.detectForVideo(cameraCanvas, now);
      const pose = handleFrame(result, now / 1000);

      frames++;
      if (now - fpsStart >= 1000) {
        fps = frames;
        frames = 0;
        fpsStart = now;
      }
      const poseText = pose ? POSE_LABEL[pose] : '손 없음';
      const gapText = pose
        ? ` · 엄지 거리 ${lastThumbGap.toFixed(2)} · 검지 비율 ${lastTipRatio.toFixed(2)}`
        : '';
      setStatus(`${poseText} · ${fps} fps · 획 ${strokes.strokes.length}개${gapText}`);
    }
    requestAnimationFrame(tick);
  }
  tick();
}

// ---- 툴바 ----

// 손 인식 전에도 지금 고른 색/굵기/네온을 바로 볼 수 있는 미리보기
const preview = document.getElementById('brushPreview');
const previewCtx = preview.getContext('2d');
// 붓펜 굵기 변화가 보이도록 가운데로 갈수록 빠르게 움직인 것처럼 시각을 매긴다
let previewT = 0;
const PREVIEW_POINTS = Array.from({ length: 24 }, (_, i) => {
  previewT += 0.004 + 0.02 * Math.abs(i - 12) / 12;
  return { x: 24 + i * 5, y: 32 + Math.sin(i / 3.5) * 12, t: previewT };
});

function updatePreview() {
  previewCtx.clearRect(0, 0, preview.width, preview.height);
  renderStroke(previewCtx, { ...style, points: PREVIEW_POINTS });
}

// 툴바는 안 쓸 땐 숨긴다: 마우스를 움직이면 나타나고, 한동안 안 움직이면 사라짐 (툴바 위에 마우스가 있으면 유지)
function setupToolbarAutoHide() {
  const toolbar = document.getElementById('toolbar');
  let timer;
  const show = () => {
    toolbar.classList.remove('hidden');
    clearTimeout(timer);
    timer = setTimeout(hideIfIdle, UI.toolbarHideMs);
  };
  const hideIfIdle = () => {
    if (toolbar.matches(':hover')) show();
    else toolbar.classList.add('hidden');
  };
  for (const ev of ['mousemove', 'mousedown', 'touchstart', 'keydown']) window.addEventListener(ev, show);
  show();
}

function setupToolbar() {
  const palette = document.getElementById('palette');
  for (const color of DRAW.palette) {
    const btn = document.createElement('button');
    btn.className = 'swatch';
    btn.style.background = color;
    btn.title = color;
    btn.classList.toggle('selected', color === style.color);
    btn.addEventListener('click', () => {
      style.color = color;
      updatePreview();
      for (const b of palette.children) b.classList.toggle('selected', b === btn);
    });
    palette.appendChild(btn);
  }

  const width = document.getElementById('width');
  const widthValue = document.getElementById('widthValue');
  width.min = DRAW.minLineWidth;
  width.max = DRAW.maxLineWidth;
  width.value = style.lineWidth;
  widthValue.textContent = `${style.lineWidth}px`;
  width.addEventListener('input', () => {
    style.lineWidth = Number(width.value);
    updatePreview();
    widthValue.textContent = `${style.lineWidth}px`;
  });

  // 글씨 보정 강도: 다음 획부터 적용 (이미 그린 획은 그대로)
  const smooth = document.getElementById('smooth');
  SMOOTH_LEVELS.forEach((level, i) => smooth.add(new Option(level.label, i)));
  smooth.value = DRAW.smoothLevel;
  smooth.addEventListener('change', () => {
    applySmoothLevel(Number(smooth.value));
    updatePreview();
  });
  // 붓펜: 다음 획부터 적용
  const brush = document.getElementById('brush');
  brush.checked = style.brush;
  brush.addEventListener('change', () => {
    style.brush = brush.checked;
    updatePreview();
  });
  updatePreview();

  setupToolbarAutoHide();

  document.getElementById('undo').addEventListener('click', () => strokes.undo());
  document.getElementById('clear').addEventListener('click', () => strokes.clear());
  document.getElementById('save').addEventListener('click', savePng);

  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      strokes.undo();
    }
  });
}

// 그림 레이어만 PNG로 저장 (카메라 영상은 포함하지 않음)
function savePng() {
  const out = document.createElement('canvas');
  out.width = drawingCanvas.width;
  out.height = drawingCanvas.height;
  const octx = out.getContext('2d');
  if (DRAW.saveBackground) {
    octx.fillStyle = DRAW.saveBackground;
    octx.fillRect(0, 0, out.width, out.height);
  }
  strokes.renderAll(octx); // 그리는 중인 획까지 포함

  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
  const a = document.createElement('a');
  a.download = `air-writing-${stamp}.png`;
  a.href = out.toDataURL('image/png');
  a.click();
}

async function main() {
  setupToolbar();
  try {
    setStatus('카메라 권한을 요청하는 중…');
    await startCamera();
    setStatus('손 인식 모델을 불러오는 중…');
    const landmarker = await loadLandmarker();
    setStatus('인식 중');
    loop(landmarker);
  } catch (err) {
    console.error(err);
    setStatus(`오류: ${err.message} (카메라 권한과 HTTPS/localhost 여부를 확인하세요)`);
  }
}

main();
