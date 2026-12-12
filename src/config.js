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

// 그리기 기본값 (4단계에서 UI로 조절 예정)
export const DRAW = {
  color: '#ff3d71',
  lineWidth: 8,
};
