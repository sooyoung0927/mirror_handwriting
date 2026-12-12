import { GESTURE } from './config.js';

// MediaPipe 손 랜드마크 번호
const WRIST = 0;
// [손끝, 두 번째 마디(PIP)]
const FINGERS = {
  thumb: [4, 2],
  index: [8, 6],
  middle: [12, 10],
  ring: [16, 14],
  pinky: [20, 18],
};

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function isExtended(landmarks, [tip, pip]) {
  const wrist = landmarks[WRIST];
  return dist(wrist, landmarks[tip]) > dist(wrist, landmarks[pip]) * GESTURE.extendRatio;
}

/**
 * 손 자세를 판별한다.
 * @returns {{ pose: 'draw' | 'open' | 'fist' | 'other', fingers: Record<string, boolean> }}
 */
export function classifyPose(landmarks) {
  const fingers = {};
  for (const [name, joints] of Object.entries(FINGERS)) {
    fingers[name] = isExtended(landmarks, joints);
  }

  const { index, middle, ring, pinky } = fingers;
  let pose = 'other';
  if (index && !middle && !ring && !pinky) pose = 'draw';
  else if (index && middle && ring && pinky) pose = 'open';
  else if (!index && !middle && !ring && !pinky) pose = 'fist';

  if (!GESTURE.ignoreThumb && pose === 'draw' && fingers.thumb) pose = 'other';

  return { pose, fingers };
}
