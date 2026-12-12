// 인식 관련 수치는 모두 이 파일에 모은다.

export const MEDIAPIPE_VERSION = '1.4.0'; // package.json의 @mediapipe/tasks-vision 버전과 맞출 것
export const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
export const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

// 카메라
export const CAMERA = {
  width: 1280,
  height: 960,
};

// 손 인식
export const HAND = {
  numHands: 1,
  minHandDetectionConfidence: 0.5,
  minHandPresenceConfidence: 0.5,
  minTrackingConfidence: 0.5,
  delegate: 'GPU', // 'GPU' 실패 시 자동으로 'CPU'로 재시도
};

// 디버그 표시 (1단계)
export const DEBUG_DRAW = {
  pointRadius: 5,
  pointColor: '#00e5ff',
  indexTipColor: '#ff3d71', // 검지 끝(8번)
  indexTipRadius: 9,
};

// 자세 판별 (2단계)
// 손가락이 "펴졌다" = 손목→손끝 거리가 손목→두 번째 마디(PIP) 거리보다 이 배수 이상 멀 때.
// 값을 키우면 더 확실히 펴야 펴진 것으로 본다.
export const GESTURE = {
  extendRatio: 1.15,
  // 엄지는 가리키는 자세에서 애매하게 걸쳐 있는 경우가 많아 판별에서 제외
  ignoreThumb: true,
};

// 그리기 기본값과 UI 선택지
export const DRAW = {
  color: '#ff3d71',
  lineWidth: 8,
  palette: ['#ff3d71', '#ffb300', '#ffeb3b', '#00e676', '#00b0ff', '#7c4dff', '#ffffff', '#000000'],
  minLineWidth: 2,
  maxLineWidth: 30,
  neon: true, // 네온 효과 기본값 (툴바에서 켜고 끔)
  // PNG 저장 시 배경색 (null이면 투명 배경). 네온이 잘 보이도록 어두운 색
  saveBackground: '#0b0b14',
};

// 네온 효과 모양
export const NEON = {
  // 빛 번짐 크기(굵기의 배수). 여러 번 겹쳐 그려 진하게 한다
  glowBlurRatios: [3, 1.5],
  // 가운데 밝은 심지
  coreColor: '#ffffff',
  coreWidthRatio: 0.35,
  coreAlpha: 0.85,
};

// 떨림 보정 (3단계) - One Euro Filter
// minCutoff: 낮을수록 천천히 움직일 때 더 부드러움(대신 약간 늦게 따라옴)
// beta: 높을수록 빠르게 움직일 때 지연이 줄어듦
// dCutoff: 높을수록 움직이기 시작하는 순간을 빨리 알아채 지연이 줄어듦
export const SMOOTHING = {
  minCutoff: 1.0,
  beta: 0.05,
  dCutoff: 3.0,
};

// 획 안정화 (3단계)
export const STROKE = {
  // 그리기 자세가 이 프레임 수만큼 연속으로 나와야 획 시작 (오인식으로 점 찍히는 것 방지)
  startFrames: 2,
  // 그리기 아닌 자세(또는 손 놓침)가 이 프레임 수만큼 연속이어야 획 종료 (순간적인 끊김 방지)
  stopFrames: 4,
  // 한 프레임에 화면 대각선의 이 비율 이상 튀면 잘못된 인식으로 보고 획을 새로 시작
  maxJumpRatio: 0.25,
  // 직전 점과 이 픽셀보다 가까우면 점을 추가하지 않음
  minPointDistance: 2,
};
