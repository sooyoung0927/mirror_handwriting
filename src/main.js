import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { WASM_URL, MODEL_URL, CAMERA, HAND, DEBUG_DRAW } from './config.js';

const INDEX_TIP = 8;

const video = document.getElementById('video');
const canvas = document.getElementById('overlay');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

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
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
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

function drawHands(result) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (const landmarks of result.landmarks) {
    landmarks.forEach((lm, i) => {
      const p = toCanvas(lm);
      if (i === INDEX_TIP) {
        drawPoint(p, DEBUG_DRAW.indexTipRadius, DEBUG_DRAW.indexTipColor);
      } else {
        drawPoint(p, DEBUG_DRAW.pointRadius, DEBUG_DRAW.pointColor);
      }
    });
  }
}

function loop(landmarker) {
  let lastVideoTime = -1;
  let frames = 0;
  let fpsStart = performance.now();

  function tick() {
    if (video.currentTime !== lastVideoTime) {
      lastVideoTime = video.currentTime;
      const result = landmarker.detectForVideo(video, performance.now());
      drawHands(result);

      frames++;
      const now = performance.now();
      if (now - fpsStart >= 1000) {
        const hands = result.landmarks.length;
        setStatus(`인식 중 · ${frames} fps · 손 ${hands}개`);
        frames = 0;
        fpsStart = now;
      }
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
