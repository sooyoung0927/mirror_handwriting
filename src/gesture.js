import { GESTURE } from './config.js';

// MediaPipe 손 랜드마크 번호: [MCP(첫 마디), PIP(둘째 마디), DIP(셋째 마디), 손끝]
const FINGERS = {
  index: [5, 6, 7, 8],
  middle: [9, 10, 11, 12],
  ring: [13, 14, 15, 16],
  pinky: [17, 18, 19, 20],
};

const WRIST = 0;
const dist3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: (a.z ?? 0) - (b.z ?? 0) });

// 두 마디 벡터 사이 각도(도). 0이면 일직선, 클수록 많이 굽음
function bendAngle(a, b, c) {
  const u = sub(b, a);
  const v = sub(c, b);
  const dot = u.x * v.x + u.y * v.y + u.z * v.z;
  const len = Math.hypot(u.x, u.y, u.z) * Math.hypot(v.x, v.y, v.z);
  if (len === 0) return 0;
  return (Math.acos(Math.max(-1, Math.min(1, dot / len))) * 180) / Math.PI;
}

// 손가락이 굽은 정도 = 둘째 마디 + 셋째 마디 각도 합.
// 3D 좌표의 각도라서 손가락이 카메라를 향하거나 손이 기울어져도 값이 크게 변하지 않는다.
function fingerBend(lm, [mcp, pip, dip, tip]) {
  return bendAngle(lm[mcp], lm[pip], lm[dip]) + bendAngle(lm[pip], lm[dip], lm[tip]);
}

/**
 * 손 자세를 판별한다.
 * @param lm 3D 랜드마크(worldLandmarks 권장)
 * @param wasDrawing 직전에 그리는 중이었는지. 그렇다면 기준을 느슨하게 해 쉽게 끊기지 않게 한다
 * @returns {{ pose: 'draw' | 'open' | 'fist' | 'other', bends: Record<string, number> }}
 */
export function classifyPose(lm, wasDrawing = false) {
  const bends = {};
  for (const [name, joints] of Object.entries(FINGERS)) bends[name] = fingerBend(lm, joints);

  const { straightMax, foldedMin, keepDrawing, indexReachRatio } = GESTURE;
  const indexMax = wasDrawing ? keepDrawing.straightMax : straightMax;
  const otherMin = wasDrawing ? keepDrawing.foldedMin : foldedMin;

  const isStraight = (n) => bends[n] < straightMax;
  const others = ['middle', 'ring', 'pinky'];

  // 각도만으로는 첫 마디째 말려 들어간 검지를 못 거르므로, 손끝이 손목에서 충분히 먼지도 본다
  const indexReaches = dist3(lm[WRIST], lm[8]) > dist3(lm[WRIST], lm[6]) * indexReachRatio;

  let pose = 'other';
  if (bends.index < indexMax && indexReaches && others.every((n) => bends[n] > otherMin)) pose = 'draw';
  else if (isStraight('index') && others.every(isStraight)) pose = 'open';
  else if (bends.index > foldedMin && others.every((n) => bends[n] > foldedMin)) pose = 'fist';

  return { pose, bends };
}
