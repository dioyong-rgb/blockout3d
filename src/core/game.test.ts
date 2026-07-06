import { describe, expect, it } from 'vitest';
import { HARD_DROP_SCORE_PER_CELL, INITIAL_DROP_INTERVAL_MS, LOCK_DELAY_MS, WELL_H } from './config';
import { applyCommand, createInitialState, spawnPiece, tick } from './game';
import { computeSpawnOrigin } from './piece';

describe('spawnPiece', () => {
  it('스폰 위치가 이미 막혀있으면 즉시 GAME_OVER로 전이한다', () => {
    const state = createInitialState('FLAT', 1);
    // 최상단 두 개 층 전체를 채워, 어떤 조각/좌표로 스폰되더라도 반드시 충돌하게 만든다.
    for (let x = 0; x < state.grid.width; x++) {
      for (let y = 0; y < state.grid.depth; y++) {
        state.grid.set(x, y, WELL_H - 1, 1);
        state.grid.set(x, y, WELL_H - 2, 1);
      }
    }

    const spawned = spawnPiece(state);
    expect(spawned.phase).toBe('GAME_OVER');
  });

  it('충돌이 없으면 PLAYING 상태로 전이하고 current가 계산된 스폰 위치에 놓인다', () => {
    const state = createInitialState('FLAT', 1);
    const spawned = spawnPiece(state);

    expect(spawned.phase).toBe('PLAYING');
    expect(spawned.current).not.toBeNull();
    expect(spawned.current?.origin).toEqual(computeSpawnOrigin(spawned.current!.kind));
  });

  it('x축으로 4칸을 차지하는 I 조각도 우물 안에 정확히 스폰된다 (bounding box 기반 계산 검증)', () => {
    // 고정 중앙 좌표(width/2)를 그대로 썼다면 I 조각은 스폰 즉시 벽 밖으로 나가 항상 GAME_OVER가 된다.
    let state = createInitialState('FLAT', 1);
    state = { ...state, next: 'I' };
    const spawned = spawnPiece(state);
    expect(spawned.phase).toBe('PLAYING');
  });
});

describe('tick', () => {
  it('낙하 간격만큼 시간이 지나면 조각이 한 칸 내려가고 누적값이 소진된다', () => {
    const spawned = spawnPiece(createInitialState('FLAT', 1));
    const originZ = spawned.current!.origin[2];
    const afterTick = tick(spawned, INITIAL_DROP_INTERVAL_MS);

    expect(afterTick.current?.origin[2]).toBe(originZ - 1);
    expect(afterTick.dropAccumulatorMs).toBe(0);
  });

  it('간격 미만의 시간은 누적만 되고 조각은 내려가지 않는다', () => {
    const spawned = spawnPiece(createInitialState('FLAT', 1));
    const originZ = spawned.current!.origin[2];
    const afterTick = tick(spawned, INITIAL_DROP_INTERVAL_MS - 1);

    expect(afterTick.current?.origin[2]).toBe(originZ);
    expect(afterTick.dropAccumulatorMs).toBe(INITIAL_DROP_INTERVAL_MS - 1);
  });

  it('바닥에 닿아도 즉시 고정하지 않고 LOCK_DELAY_MS 동안 유예한다', () => {
    const spawned = spawnPiece(createInitialState('FLAT', 1));
    const startZ = spawned.current!.origin[2];

    // 빈 우물이므로 startZ번 낙하하면 정확히 바닥(z=0)에 닿아 접지 상태가 된다.
    const grounded = tick(spawned, startZ * INITIAL_DROP_INTERVAL_MS);
    expect(grounded.current?.origin[2]).toBe(0);
    expect(grounded.phase).toBe('PLAYING'); // 아직 고정되지 않음

    const stillWaiting = tick(grounded, LOCK_DELAY_MS - 1);
    expect(stillWaiting.current?.origin[2]).toBe(0);
    expect(stillWaiting.phase).toBe('PLAYING');

    const locked = tick(stillWaiting, 1);
    // 락 딜레이가 소진되면 고정되고 다음 조각이 스폰되어 origin이 다시 스폰 위치로 돌아간다.
    expect(locked.current?.origin[2]).toBe(startZ);
  });
});

describe('applyCommand', () => {
  it('경계를 벗어나는 MOVE는 무시되고 상태가 유지된다', () => {
    const spawned = spawnPiece(createInitialState('FLAT', 1));
    const moved = applyCommand(spawned, { type: 'MOVE', dx: -100, dy: 0 });
    expect(moved.current?.origin).toEqual(spawned.current?.origin);
    expect(moved.phase).toBe('PLAYING');
  });

  it('HARD_DROP은 바닥까지 떨어뜨려 고정하고 점수를 반영한 뒤 다음 조각을 스폰한다', () => {
    const spawned = spawnPiece(createInitialState('FLAT', 1));
    const originZ = spawned.current!.origin[2];
    const dropped = applyCommand(spawned, { type: 'HARD_DROP' });

    // Flat 조각은 z 상대좌표가 항상 0이므로, 빈 우물에서 하드 드롭 거리는 origin z와 같다.
    expect(dropped.score).toBe(originZ * HARD_DROP_SCORE_PER_CELL);
    expect(dropped.phase).toBe('PLAYING');
    expect(dropped.current).not.toBeNull();
  });

  it('조각이 고정될 때마다 piecesPlaced가 1씩 증가한다', () => {
    const spawned = spawnPiece(createInitialState('FLAT', 1));
    expect(spawned.piecesPlaced).toBe(0);

    const dropped = applyCommand(spawned, { type: 'HARD_DROP' });
    expect(dropped.piecesPlaced).toBe(1);
  });
});
