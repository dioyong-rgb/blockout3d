// 게임 상수 — 매직 넘버 금지 원칙에 따라 모든 core 모듈은 이 파일의 값만 참조한다.

// 우물(Well) 크기. PRD 2.1 — "5x5x12는 자체 제안값이며 플레이테스트 후 조정 대상"
export const WELL_W = 5;
export const WELL_D = 5;
export const WELL_H = 12;

// 스폰 위치(PRD 2.2 "우물 상단 중앙")는 조각마다 크기가 달라 고정 좌표로 둘 수 없다
// (예: I 조각은 x축으로 4칸을 차지해 고정 중앙 좌표를 쓰면 항상 벽 밖으로 나간다).
// 실제 계산은 piece.ts의 computeSpawnOrigin이 조각의 bounding box를 기준으로 수행한다.

export type PieceSet = 'FLAT' | 'SOLID';
export const DEFAULT_PIECE_SET: PieceSet = 'FLAT';

// 자동 낙하 간격/레벨 — 근거 없는 초기 제안값이며 3단계 플레이테스트로 튜닝 대상.
export const INITIAL_DROP_INTERVAL_MS = 1000;
export const DROP_INTERVAL_STEP_MS = 50;
export const MIN_DROP_INTERVAL_MS = 100;
export const LINES_PER_LEVEL = 10;

// 점수 테이블 — Blockout 원작 근거 없는 자체 설계, 튜닝 대상.
// index = 동시에 클리어된 층 수 (0층 클리어는 0점)
export const SCORE_PER_LAYER_CLEAR = [0, 100, 300, 500, 800] as const;
export const HARD_DROP_SCORE_PER_CELL = 2;

// 락 딜레이 — 근거 없는 초기 제안값, 튜닝 대상 (3단계에서 실제 사용).
export const LOCK_DELAY_MS = 500;

// 소프트 드롭 가속 배율 — 근거 없는 초기 제안값, 튜닝 대상.
// 입력 계층(main.ts)에서 tick()에 전달할 경과 시간에 곱해 낙하를 가속하는 데 쓰인다.
export const SOFT_DROP_MULTIPLIER = 8;
