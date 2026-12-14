// 인식 관련 수치는 모두 이 파일에 모은다.

export const MEDIAPIPE_VERSION = '1.4.0'; // package.json의 @mediapipe/tasks-vision 버전과 맞출 것
export const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
export const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

// 카메라
export const CAMERA = {
  // 가로로 긴 16:9 화면 (카메라가 지원하지 않으면 가장 가까운 비율로 열림)
  width: 1280,
  height: 720,
  // 프레임이 많을수록 빠르게 움직일 때 영상이 덜 번져 손을 덜 놓친다 (카메라가 지원하는 만큼만 적용됨)
  frameRate: 60,
};

// 손 인식
export const HAND = {
  numHands: 1,
  // 낮을수록 흐릿한 손도 놓치지 않지만, 너무 낮추면 엉뚱한 곳을 손으로 착각해 그 자리에 그려짐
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

// 자세 판별
// 손가락마다 '굽은 각도'(둘째+셋째 마디 각도 합, 도)를 3D 좌표로 계산해서 판별한다.
// 쭉 편 손가락은 0~30° 정도, 주먹 쥔 손가락은 120° 이상.
export const GESTURE = {
  // 펜을 대고 드는 방식
  // 'point': 검지만 펴면 쓰기, 중지도 같이 펴면(V자) 펜 듦
  // 'thumb': 검지를 편 채 엄지를 중지에 붙이면 쓰기, 떼면 펜 듦
  penMode: 'point',
  straightMax: 50, // 이보다 덜 굽으면 '편 손가락'
  foldedMin: 60, // 이보다 더 굽으면 '접은 손가락'
  // 검지 끝이 손목에서 둘째 마디보다 이 배수 이상 멀어야 '편 검지' (말려 들어간 검지 걸러내기)
  indexReachRatio: 1.2,
  // 검지 끝~손목 거리가 중지 끝~손목 거리의 이 배수 이상이면 '편 검지'로 인정
  // (검지가 카메라를 향해 짧아 보일 때를 위한 기준. 가리켜도 안 잡히면 낮추고, 주먹인데 잡히면 올릴 것)
  indexTipRatio: 1.35,
  // 이 배수보다 작고 검지도 굽어 있으면 '주먹' (그리기 멈춤)
  fistTipRatio: 1.15,
  // 검지가 이 각도(도) 이상 굽으면 다른 기준과 상관없이 '주먹 쥐는 중'으로 보고 쓰지 않는다
  // 주먹을 쥐는데도 선이 따라 그려지면 낮추고, 쓰다가 자꾸 끊기면 올릴 것
  indexMaxBend: 80,
  // 엄지 끝~중지 거리가 손 크기(손목→중지 뿌리)의 이 비율보다 가까우면 '엄지 붙임'
  // 붙여도 그려지지 않으면 키우고, 안 붙였는데 그려지면 줄일 것
  thumbPressMax: 0.45,
  // 이미 그리는 중일 때는 기준을 느슨하게 해서 획이 쉽게 끊기지 않게 한다
  keepDrawing: {
    straightMax: 65, // 검지가 이만큼 굽기 전까지는 계속 그림 (크면 주먹 쥘 때 선이 따라 내려감)
    foldedMin: 35, // 나머지 손가락이 살짝만 접혀 있어도 계속 그림
    thumbPressMax: 0.7, // 엄지가 살짝 벌어져도 계속 그림
    indexTipRatio: 1.2,
  },
};

// 그리기 기본값과 UI 선택지
export const DRAW = {
  color: '#ff3d71',
  lineWidth: 6,
  palette: ['#ff3d71', '#ffb300', '#ffeb3b', '#00e676', '#00b0ff', '#7c4dff', '#ffffff', '#000000'],
  minLineWidth: 2,
  maxLineWidth: 30,
  neon: true, // 네온 효과 기본값 (툴바에서 켜고 끔)
  smoothLevel: 3, // 글씨 보정 강도 기본값 (SMOOTH_LEVELS의 번호, 툴바에서 변경)
  brush: true, // 붓펜 기본값 (툴바에서 켜고 끔)
  // PNG 저장 시 배경색 (null이면 투명 배경). 네온이 잘 보이도록 어두운 색
  saveBackground: '#0b0b14',
};

// 붓펜: 빠르게 그은 곳은 가늘게, 천천히 그은 곳은 굵게, 획 양 끝은 뾰족하게
export const BRUSH = {
  thinning: 0.6, // 빠를 때 얼마나 가늘어지는지 (0이면 굵기 일정)
  fastSpeed: 1400, // 이 속도(px/초) 이상이면 가장 가늘게
  minRatio: 0.35, // 가장 가늘 때 굵기 비율
  pressureSmoothing: 0.25, // 굵기 변화를 얼마나 빨리 따라갈지 (작을수록 굵기가 천천히 변함)
  taperStart: 14, // 획 시작에서 뾰족하게 빠지는 길이(px)
  taperEnd: 22, // 획 끝에서 뾰족하게 빠지는 길이(px)
  taperMin: 0.2, // 획 맨 끝 굵기 비율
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
// minCutoff(떨림 거르는 강도)는 아래 SMOOTH_LEVELS에서 단계마다 정한다
export const SMOOTHING = {
  beta: 0.05,
  dCutoff: 3.0,
};

// 줄 달린 펜(레이지 브러시): 펜이 손끝에 lazyRadius(px) 길이의 줄로 묶여 끌려온다.
// 클수록 선이 매끈하고 둥글지만 펜이 손끝보다 뒤처지고 작은 글씨의 디테일이 줄어듦
export const LAZY_PEN = {
  ropeColor: 'rgba(255,255,255,0.6)', // 펜과 손끝을 잇는 줄 표시 색
};

// 글씨 보정 강도 단계 (툴바의 '보정'에서 고름). 강할수록 매끈하지만 펜이 손끝보다 늦게 따라오고 작은 글씨가 뭉개짐
// - minCutoff: 손끝 떨림 거르기 (낮을수록 강함)
// - lazyRadius: 줄 달린 펜 줄 길이(px)
// - beautify: 다 그린 선 다듬기 (presmooth: 떨림 지우는 강도 px, tolerance: 단순화 허용 오차 px). null이면 안 다듬음
export const SMOOTH_LEVELS = [
  { label: '끔', minCutoff: 2.0, lazyRadius: 4, beautify: null },
  { label: '약', minCutoff: 2.0, lazyRadius: 6, beautify: { presmooth: 2, tolerance: 1 } },
  { label: '보통', minCutoff: 1.5, lazyRadius: 10, beautify: { presmooth: 3, tolerance: 1.5 } },
  { label: '강', minCutoff: 1.0, lazyRadius: 16, beautify: { presmooth: 5, tolerance: 2.5 } },
  { label: '아주 강', minCutoff: 0.7, lazyRadius: 24, beautify: { presmooth: 8, tolerance: 4 } },
];

// 획 안정화 (3단계)
export const STROKE = {
  // 그리기 자세가 이 프레임 수만큼 연속으로 나와야 획 시작 (오인식으로 점 찍히는 것 방지)
  startFrames: 3,
  // 그리기 아닌 자세(또는 손 놓침)가 이 시간(ms) 동안 이어져야 획 종료.
  // 빠르게 움직이다 잠깐 손을 놓쳐도 이 시간 안에 다시 잡으면 선이 이어진다
  // 길수록 획이 끈적하게 이어지고, 짧을수록 펜을 든 뒤 이동 경로가 덜 그려짐
  stopMs: 600,
  // 엄지 뗌·손바닥·주먹 자세가 이 프레임 수만큼 이어지면 바로 획 종료 (작을수록 빨리 끊기지만 순간 오인식에도 끊김)
  liftFrames: 2,
  // 펜을 들 때 자세가 바뀌는 동안 그려진 꼬리를 지우는 시간(ms). 획 끝이 잘리면 줄이고, 꼬리가 남으면 늘릴 것
  liftTrimMs: 180,
  // 한 프레임에 화면 대각선의 이 비율 이상 튀면 잘못된 인식으로 보고 획을 끝냄
  // (튄 자리에서 바로 새 획을 시작하지 않고, startFrames만큼 안정적으로 잡혀야 다시 시작)
  maxJumpRatio: 0.2,
  // 직전 점과 이 픽셀보다 가까우면 점을 추가하지 않음
  minPointDistance: 2,
};

// 자동 보정 - 손으로 그린 구불구불한 선을 자연스럽게 다듬기 (그릴 때만 적용, 원본 점은 보존)
// (떨림 지우는 강도와 단순화 허용 오차는 SMOOTH_LEVELS의 beautify에서 정함)
export const BEAUTIFY = {
  spacing: 3, // 선을 이 간격(px)으로 다시 찍어서 계산
  cornerAngle: 55, // 이보다 크게 꺾인 곳은 모서리로 보고 둥글게 만들지 않음 (ㄱ, ㄴ 등)
  // 꺾인 곳 양쪽 선이 둘 다 이 길이(px) 이상일 때만 모서리로 인정 (떨림으로 생긴 짧은 꺾임은 둥글게)
  cornerMinLength: 6,
};

// 크리스마스 꾸미기 (인식과는 무관, 화면 꾸밈만)
export const DECOR = {
  // 카메라 필터 (CSS filter). 화면에 보이는 영상에만 적용되고 손 인식에는 영향 없음. 첫 번째가 기본값
  cameraFilters: [
    { label: '❄ 겨울밤', css: 'sepia(0.35) hue-rotate(170deg) saturate(1.4) brightness(0.62) contrast(1.08)' },
    { label: '🕯 따뜻한 불빛', css: 'sepia(0.45) saturate(1.5) brightness(0.68) contrast(1.05)' },
    { label: '🎞 빈티지', css: 'sepia(0.7) contrast(0.9) brightness(0.66)' },
    { label: '🖤 흑백', css: 'grayscale(1) brightness(0.6) contrast(1.15)' },
    { label: '필터 없음', css: 'brightness(0.7)' },
  ],
  // 눈송이 개수 (stage: 카메라 화면 위, page: 배경)
  snow: { stage: 60, page: 110, minSize: 1, maxSize: 3.5, speed: 45 },
  snowOnStage: true, // 카메라 화면 위 눈 기본값 (툴바에서 켜고 끔)
  // 카메라 화면 위에 걸린 꼬마전구
  bulbColors: ['#ff3b3b', '#ffd54f', '#4cff7a', '#40c4ff', '#ff80ab'],
  bulbCount: 26,
  bulbDroops: 6, // 전선이 몇 번 늘어지는지
};
