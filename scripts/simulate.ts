// 랜덤 입력으로 1게임을 완주시켜 core 게임 파이프라인 전체(스폰→이동/회전→낙하→고정→
// 클리어→재스폰→게임오버)가 예외 없이 끝까지 도는지 확인하는 스모크 테스트 스크립트.
// 실행: npm run sim [seed]
import { PieceSet } from '../src/core/config';
import { applyCommand, createInitialState, spawnPiece, tick } from '../src/core/game';
import { Axis } from '../src/core/piece';

// 이 스크립트 전용 결정론적 PRNG — core의 내부 RNG와는 별개로, 커맨드 선택만 재현 가능하게 만든다.
function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const AXES: readonly Axis[] = ['X', 'Y', 'Z'];
const MAX_TICKS = 100_000;
const TICK_MS = 16; // 60fps 가정

function main(): void {
  const seedArg = process.argv[2];
  const seed = seedArg !== undefined ? Number(seedArg) : Date.now();
  const pieceSet: PieceSet = 'FLAT';
  const rng = makeRng(seed);

  console.log(`시뮬레이션 시작 (seed=${seed}, pieceSet=${pieceSet})`);

  let state = spawnPiece(createInitialState(pieceSet, seed));
  let iterations = 0;

  while (state.phase === 'PLAYING' && iterations < MAX_TICKS) {
    iterations++;
    const choice = rng();

    if (choice < 0.5) {
      const dx = Math.floor(rng() * 3) - 1;
      const dy = Math.floor(rng() * 3) - 1;
      state = applyCommand(state, { type: 'MOVE', dx, dy });
    } else if (choice < 0.8) {
      const axis = AXES[Math.floor(rng() * AXES.length)]!;
      state = applyCommand(state, { type: 'ROTATE', axis });
    } else if (choice < 0.95) {
      state = applyCommand(state, { type: 'HARD_DROP' });
    }

    state = tick(state, TICK_MS);
  }

  if (state.phase === 'GAME_OVER') {
    console.log(`시뮬레이션 완료: ${iterations}회 반복 후 GAME_OVER`);
    console.log(`점수=${state.score}, 레벨=${state.level}, 클리어 라인=${state.linesCleared}`);
    return;
  }

  console.warn(`경고: ${MAX_TICKS}회 반복 상한에 도달했지만 GAME_OVER에 이르지 못했습니다 (버그 가능성).`);
  process.exitCode = 1;
}

main();
