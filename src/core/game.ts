import {
  DROP_INTERVAL_STEP_MS,
  HARD_DROP_SCORE_PER_CELL,
  INITIAL_DROP_INTERVAL_MS,
  LINES_PER_LEVEL,
  LOCK_DELAY_MS,
  MIN_DROP_INTERVAL_MS,
  PieceSet,
  SCORE_PER_LAYER_CLEAR,
} from './config';
import { Grid } from './grid';
import { ActivePiece, Axis, FLAT_PIECES, PieceKind, SOLID_PIECES, computeSpawnOrigin, createActivePiece } from './piece';
import { clearFullLayers, hardDrop, hardDropDistance, hasCollision, isGrounded, lockPiece, tryMove, tryRotate } from './rules';

export type GamePhase = 'READY' | 'PLAYING' | 'GAME_OVER';
// PAUSED는 입력 처리(3단계) 관심사이므로 core 상태 머신에 넣지 않는다 — main.ts가 별도 플래그로 처리.

export interface GameState {
  readonly phase: GamePhase;
  readonly grid: Grid;
  readonly current: ActivePiece | null;
  readonly next: PieceKind;
  readonly pieceSet: PieceSet;
  readonly score: number;
  readonly level: number;
  readonly linesCleared: number;
  readonly piecesPlaced: number;
  readonly dropAccumulatorMs: number;
  readonly lockDelayAccumulatorMs: number;
  readonly rngState: number;
}

export type PlayerCommand =
  | { type: 'MOVE'; dx: number; dy: number }
  | { type: 'ROTATE'; axis: Axis; direction?: 1 | -1 }
  | { type: 'HARD_DROP' };
// SOFT_DROP은 낙하 간격을 일시적으로 줄이는 입력 계층 개념이라 3단계(input)에서 처리한다.

// 결정론적 시드 PRNG (mulberry32 변형) — 클로저 대신 상태값을 그대로 주고받는 순수 함수 형태.
function nextRandom(state: number): { value: number; nextState: number } {
  const a = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextState: a };
}

function pickRandomKind(pieceSet: PieceSet, rngState: number): { kind: PieceKind; nextState: number } {
  const pieces = pieceSet === 'FLAT' ? FLAT_PIECES : SOLID_PIECES;
  const { value, nextState } = nextRandom(rngState);
  const index = Math.min(Math.floor(value * pieces.length), pieces.length - 1);
  const definition = pieces[index]!;
  return { kind: definition.kind, nextState };
}

// 레벨별 낙하 간격 — 근거 없는 초기 제안값, 튜닝 대상 (config.ts 상수 참조)
function getDropIntervalForLevel(level: number): number {
  return Math.max(MIN_DROP_INTERVAL_MS, INITIAL_DROP_INTERVAL_MS - (level - 1) * DROP_INTERVAL_STEP_MS);
}

export function createInitialState(pieceSet: PieceSet, seed: number): GameState {
  const { kind: next, nextState } = pickRandomKind(pieceSet, seed);
  return {
    phase: 'READY',
    grid: new Grid(),
    current: null,
    next,
    pieceSet,
    score: 0,
    level: 1,
    linesCleared: 0,
    piecesPlaced: 0,
    dropAccumulatorMs: 0,
    lockDelayAccumulatorMs: 0,
    rngState: nextState,
  };
}

/** next를 current로 스폰. 스폰 즉시 충돌하면 GAME_OVER로 전이한다 (PRD 2.6). */
export function spawnPiece(state: GameState): GameState {
  const candidate = createActivePiece(state.next, computeSpawnOrigin(state.next));

  if (hasCollision(state.grid, candidate)) {
    return { ...state, current: candidate, phase: 'GAME_OVER' };
  }

  const { kind: newNext, nextState } = pickRandomKind(state.pieceSet, state.rngState);
  return { ...state, current: candidate, next: newNext, rngState: nextState, phase: 'PLAYING' };
}

function lockAndAdvance(state: GameState, piece: ActivePiece, dropDistance: number): GameState {
  lockPiece(state.grid, piece);
  const clearedZs = clearFullLayers(state.grid);
  const layerScoreIndex = Math.min(clearedZs.length, SCORE_PER_LAYER_CLEAR.length - 1);
  const layerScore = SCORE_PER_LAYER_CLEAR[layerScoreIndex] ?? 0;
  const dropScore = dropDistance * HARD_DROP_SCORE_PER_CELL;
  const linesCleared = state.linesCleared + clearedZs.length;
  const level = 1 + Math.floor(linesCleared / LINES_PER_LEVEL);

  return spawnPiece({
    ...state,
    current: null,
    score: state.score + layerScore + dropScore,
    linesCleared,
    level,
    piecesPlaced: state.piecesPlaced + 1,
    dropAccumulatorMs: 0,
    lockDelayAccumulatorMs: 0,
  });
}

export function applyCommand(state: GameState, command: PlayerCommand): GameState {
  if (state.phase !== 'PLAYING' || !state.current) return state;

  switch (command.type) {
    case 'MOVE': {
      const moved = tryMove(state.grid, state.current, command.dx, command.dy, 0);
      // 이동에 성공하면 락 딜레이를 리셋해 마지막 순간의 미세 조정을 허용한다 (PRD 2.4).
      return moved ? { ...state, current: moved, lockDelayAccumulatorMs: 0 } : state;
    }
    case 'ROTATE': {
      const rotated = tryRotate(state.grid, state.current, command.axis, command.direction ?? 1);
      return rotated ? { ...state, current: rotated, lockDelayAccumulatorMs: 0 } : state;
    }
    case 'HARD_DROP': {
      const distance = hardDropDistance(state.grid, state.current);
      const dropped = hardDrop(state.grid, state.current);
      return lockAndAdvance(state, dropped, distance);
    }
  }
}

/**
 * 누적 타이머 기반 자동 낙하 + 락 딜레이. elapsedMs만큼 시간이 흘렀을 때의 다음 상태를 계산한다.
 * 접지 상태(더 이상 못 내려감)가 되면 즉시 고정하지 않고 LOCK_DELAY_MS만큼 유예를 준다 (PRD 2.4).
 */
export function tick(state: GameState, elapsedMs: number): GameState {
  if (state.phase !== 'PLAYING' || !state.current) return state;

  let working = state;
  let remainingMs = elapsedMs;

  while (working.phase === 'PLAYING' && working.current) {
    if (isGrounded(working.grid, working.current)) {
      const lockDelayAccumulatorMs = working.lockDelayAccumulatorMs + remainingMs;
      if (lockDelayAccumulatorMs < LOCK_DELAY_MS) {
        return { ...working, lockDelayAccumulatorMs, dropAccumulatorMs: 0 };
      }
      // 유예 시간을 소진한 시점 이후 남는 시간은 다음 tick 호출로 넘기지 않고 버린다 (단순화, 튜닝 대상).
      working = lockAndAdvance(working, working.current, 0);
      remainingMs = 0;
      continue;
    }

    const interval = getDropIntervalForLevel(working.level);
    const dropAccumulatorMs = working.dropAccumulatorMs + remainingMs;
    if (dropAccumulatorMs < interval) {
      return { ...working, dropAccumulatorMs, lockDelayAccumulatorMs: 0 };
    }

    remainingMs = dropAccumulatorMs - interval;
    const moved = tryMove(working.grid, working.current, 0, 0, -1);
    if (!moved) {
      // isGrounded가 false였으므로 도달하지 않아야 하지만 방어적으로 종료.
      return { ...working, dropAccumulatorMs: 0, lockDelayAccumulatorMs: 0 };
    }
    working = { ...working, current: moved, dropAccumulatorMs: 0 };
  }

  return working;
}
