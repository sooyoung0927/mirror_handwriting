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
