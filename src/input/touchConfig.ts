// 터치 제스처 튜닝 상수 — 근거 없는 초기 제안값이며 4단계 실기기 테스트로 조정 대상.
// core/config.ts와 분리한 이유: 이 값들은 게임 규칙이 아니라 입력 계층(DOM/터치)의 감도 설정이다.

// 스와이프로 인정하기 위한 최소 이동 거리(px). 이보다 짧으면 탭으로 간주한다.
export const SWIPE_MIN_DISTANCE_PX = 24;

// 아래로 향한 스와이프를 하드 드롭으로 승격시키는 최소 속도(px/ms).
export const FLICK_MIN_VELOCITY_PX_PER_MS = 0.8;

// 회전 버튼 길게 누르기 → 역방향 회전으로 인식하는 시간(ms).
export const LONG_PRESS_MS = 450;
