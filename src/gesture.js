import { GESTURE } from './config.js';

// MediaPipe 손 랜드마크 번호: [MCP(첫 마디), PIP(둘째 마디), DIP(셋째 마디), 손끝]
const FINGERS = {
  index: [5, 6, 7, 8],
  middle: [9, 10, 11, 12],
  ring: [13, 14, 15, 16],
  pinky: [17, 18, 19, 20],
};

const WRIST = 0;
const THUMB_TIP = 4;
const MIDDLE_MCP = 9;
// 엄지를 붙이는 곳: 접힌 중지의 마디들
const MIDDLE_JOINTS = [9, 10, 11, 12];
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

// 엄지 끝이 접힌 중지에 붙어 있는지. 손 크기(손목→중지 뿌리)에 대한 비율로 재서 손이 멀든 가깝든 같은 기준
function thumbGap(lm) {
  const palm = dist3(lm[WRIST], lm[MIDDLE_MCP]) || 1e-6;
  return Math.min(...MIDDLE_JOINTS.map((i) => dist3(lm[THUMB_TIP], lm[i]))) / palm;
}

/**
 * 손 자세를 판별한다.
 * GESTURE.penMode에 따라
 * - 'point': draw = 검지만 폄 / aim = 검지+중지를 폄(V자, 펜 듦)
 * - 'thumb': draw = 검지만 펴고 엄지를 중지에 붙임 / aim = 엄지를 뗌
 * aim은 펜을 든 상태라 위치만 보여주고 그리지 않는다.
 * @param lm 3D 랜드마크(worldLandmarks 권장)
 * @param wasDrawing 직전에 그리는 중이었는지. 그렇다면 기준을 느슨하게 해 쉽게 끊기지 않게 한다
 * @returns {{ pose: 'draw' | 'aim' | 'open' | 'fist' | 'other', bends: Record<string, number>, thumbGap: number }}
 */
export function classifyPose(lm, wasDrawing = false) {
  const bends = {};
  for (const [name, joints] of Object.entries(FINGERS)) bends[name] = fingerBend(lm, joints);

  const { straightMax, foldedMin, keepDrawing, indexReachRatio, thumbPressMax } = GESTURE;
  const indexMax = wasDrawing ? keepDrawing.straightMax : straightMax;
  const otherMin = wasDrawing ? keepDrawing.foldedMin : foldedMin;

  const isStraight = (n) => bends[n] < straightMax;
  const others = ['middle', 'ring', 'pinky'];

  // 각도만으로는 첫 마디째 말려 들어간 검지를 못 거르므로, 손끝이 손목에서 충분히 먼지도 본다
  const indexReaches = dist3(lm[WRIST], lm[8]) > dist3(lm[WRIST], lm[6]) * indexReachRatio;
  // 검지 끝이 (접힌) 중지 끝보다 손목에서 몇 배 먼지. 검지가 카메라를 향해 짧아 보여도 비교적 안정적
  const tipRatio = dist3(lm[WRIST], lm[8]) / (dist3(lm[WRIST], lm[12]) || 1e-6);
  // 검지가 크게 굽었으면 주먹을 쥐는 중: 다른 기준이 '폄'이라 해도 쓰지 않는다
  const indexBentHard = bends.index > (wasDrawing ? keepDrawing.indexMaxBend : GESTURE.indexMaxBend);
  // 카메라를 정면으로 가리키면 화면에서 검지가 짧게 보여서 각도·길이 기준이 '접힘'으로 틀리게 나온다.
  // 그래서 깊이를 따로 본다: 검지 끝이 검지 뿌리보다 카메라 쪽으로 손 크기의 몇 배만큼 튀어나왔는지
  // (z는 작을수록 카메라에 가까움. 주먹은 손끝이 말려 들어가 뿌리와 비슷하거나 더 뒤에 있다)
  const palm = dist3(lm[WRIST], lm[MIDDLE_MCP]) || 1e-6;
  const toward = ((lm[5].z ?? 0) - (lm[8].z ?? 0)) / palm;
  const indexToward = toward > (wasDrawing ? keepDrawing.indexTowardMin : GESTURE.indexTowardMin);
  const indexOut =
    indexToward ||
    (!indexBentHard &&
      ((bends.index < indexMax && indexReaches) ||
        tipRatio > (wasDrawing ? keepDrawing.indexTipRatio : GESTURE.indexTipRatio)));
  // 주먹: 검지가 크게 굽었거나, 꽤 굽었고 손끝도 중지 끝과 비슷한 거리 (단, 카메라 쪽으로 가리키는 중이면 아님)
  const indexFolded =
    !indexToward && (indexBentHard || (bends.index > foldedMin && tipRatio < GESTURE.fistTipRatio));

  const gap = thumbGap(lm);
  const thumbPressed = gap < (wasDrawing ? keepDrawing.thumbPressMax : thumbPressMax);
  const othersFolded = others.every((n) => bends[n] > otherMin);

  let pose = 'other';
  if (GESTURE.penMode === 'point') {
    // 중지도 펴졌는지 (V자 = 펜 듦)
    const middleUp =
      bends.middle < straightMax &&
      dist3(lm[WRIST], lm[12]) > dist3(lm[WRIST], lm[10]) * indexReachRatio;
    const ringPinkyFolded = bends.ring > otherMin && bends.pinky > otherMin;
    if (ringPinkyFolded && indexOut && middleUp) pose = 'aim';
    else if (othersFolded && indexOut) pose = 'draw';
    // 그리는 중에는 중지를 펴지 않는 한 검지 모양이 애매해도 계속 쓴다 (획이 끈적하게 이어지도록)
    else if (wasDrawing && ringPinkyFolded && !middleUp && !indexFolded) pose = 'draw';
  } else if (othersFolded && indexOut) {
    pose = thumbPressed ? 'draw' : 'aim';
  } else if (wasDrawing && othersFolded && thumbPressed && !indexFolded) {
    // 그리는 중에는 엄지만 붙어 있으면 검지 모양이 애매해도 계속 그린다 (획이 끈적하게 이어지도록)
    pose = 'draw';
  }
  if (pose === 'other' && isStraight('index') && others.every(isStraight)) pose = 'open';
  else if (pose === 'other' && indexFolded && others.every((n) => bends[n] > foldedMin)) pose = 'fist';

  return { pose, bends, thumbGap: gap, tipRatio, toward };
}
