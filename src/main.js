import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { WASM_URL, MODEL_URL, CAMERA, HAND, DEBUG_DRAW, DRAW } from './config.js';
import { classifyPose } from './gesture.js';
import { createStrokeLayer } from './strokes.js';

const INDEX_TIP = 8;

const POSE_LABEL = {
  draw: '✏️ 그리는 중',
  open: '✋ 손바닥 (멈춤)',
  fist: '✊ 주먹 (멈춤)',
  other: '멈춤',
};

const video = document.getElementById('video');
const drawingCanvas = document.getElementById('drawing');
const canvas = document.getElementById('overlay');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const strokes = createStrokeLayer(drawingCanvas);

function setStatus(text) {
  statusEl.textContent = text;
}

async function startCamera() {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: CAMERA.width }, height: { ideal: CAMERA.height }, facingMode: 'user' },
    audio: false,
  });
  video.srcObject = stream;
  await new Promise((resolve) => (video.onloadedmetadata = resolve));
  await video.play();
  // 캔버스 내부 해상도를 영상 해상도에 맞춘다
  for (const c of [canvas, drawingCanvas]) {
    c.width = video.videoWidth;
    c.height = video.videoHeight;
  }
  // 화면 비율을 실제 영상 비율에 맞춰 점 위치가 어긋나지 않게 한다
  document.getElementById('stage').style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`;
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

function drawOverlay(landmarks, pose) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!landmarks) return;
  landmarks.forEach((lm, i) => {
    if (i !== INDEX_TIP) drawPoint(toCanvas(lm), DEBUG_DRAW.pointRadius, DEBUG_DRAW.pointColor);
  });
  // 검지 끝 커서: 그리는 중이면 채운 원, 아니면 테두리만
  const tip = toCanvas(landmarks[INDEX_TIP]);
  ctx.beginPath();
  ctx.arc(tip.x, tip.y, DEBUG_DRAW.indexTipRadius, 0, Math.PI * 2);
  if (pose === 'draw') {
    ctx.fillStyle = DRAW.color;
    ctx.fill();
  } else {
    ctx.strokeStyle = DEBUG_DRAW.indexTipColor;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}

// 한 프레임의 인식 결과로 획을 시작/이어가기/끝내기
function handleFrame(result) {
  const landmarks = result.landmarks[0];
  if (!landmarks) {
    strokes.end(); // 손이 사라지면 획 종료
    drawOverlay(null);
    return null;
  }

  const { pose } = classifyPose(landmarks);
  const tip = toCanvas(landmarks[INDEX_TIP]);

  if (pose === 'draw') {
    if (strokes.isDrawing) strokes.add(tip);
    else strokes.begin(tip, DRAW);
  } else {
    strokes.end();
  }

  drawOverlay(landmarks, pose);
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
      const result = landmarker.detectForVideo(video, performance.now());
      const pose = handleFrame(result);

      frames++;
      const now = performance.now();
      if (now - fpsStart >= 1000) {
        fps = frames;
        frames = 0;
        fpsStart = now;
      }
      const poseText = pose ? POSE_LABEL[pose] : '손 없음';
      setStatus(`${poseText} · ${fps} fps · 획 ${strokes.strokes.length}개`);
    }
    requestAnimationFrame(tick);
  }
  tick();
}

async function main() {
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
