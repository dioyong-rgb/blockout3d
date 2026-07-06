import { describe, expect, it } from 'vitest';
import { Grid } from './grid';
import { createActivePiece } from './piece';
import {
  clearFullLayers,
  findFullLayers,
  getAbsoluteCells,
  hardDrop,
  hardDropDistance,
  hasCollision,
  lockPiece,
  tryMove,
  tryRotate,
} from './rules';

describe('hasCollision / tryMove', () => {
  it('우물 경계를 벗어나는 수평 이동은 거부된다', () => {
    const grid = new Grid(2, 2, 3);
    const piece = createActivePiece('O', [0, 0, 0]); // (0,0)-(1,1) 정확히 채움
    expect(tryMove(grid, piece, -1, 0, 0)).toBeNull();
    expect(tryMove(grid, piece, 1, 0, 0)).toBeNull();
    expect(tryMove(grid, piece, 0, 0, 0)).not.toBeNull();
  });

  it('기존 블록과 겹치는 이동은 거부된다', () => {
    const grid = new Grid(2, 2, 3);
    lockPiece(grid, createActivePiece('O', [0, 0, 0]));
    const falling = createActivePiece('O', [0, 0, 1]);
    expect(tryMove(grid, falling, 0, 0, -1)).toBeNull();
  });
});

describe('tryRotate', () => {
  it('벽에 인접한 상태에서 회전이 경계를 벗어나면 안쪽으로 보정되어 성공한다 (미니 킥, 사용자 요청으로 v1 "킥 없음" 규칙에서 벽 보정만 예외 허용)', () => {
    const grid = new Grid(2, 2, 3);
    // CORNER3: (0,0,0),(1,0,0),(0,1,0) — origin (0,0,0)에서 Z축 회전 시
    // (0,1,0) -> (-1,0,0)이 되어 x<0으로 우물 밖을 벗어나므로 x+1 보정이 필요하다.
    const piece = createActivePiece('CORNER3', [0, 0, 0]);
    const rotated = tryRotate(grid, piece, 'Z', 1);
    expect(rotated).not.toBeNull();
    expect(rotated?.origin).toEqual([1, 0, 0]);
    for (const [x, y, z] of getAbsoluteCells(rotated!)) {
      expect(grid.inBounds(x, y, z)).toBe(true);
    }
  });

  it('충돌이 없으면 회전이 적용된다', () => {
    const grid = new Grid(5, 5, 3);
    const piece = createActivePiece('CORNER3', [2, 2, 0]);
    const rotated = tryRotate(grid, piece, 'Z', 1);
    expect(rotated).not.toBeNull();
  });

  it('벽 보정 후에도 기존에 쌓인 블록과 겹치면 회전은 여전히 취소된다 (블록에 대한 킥은 없음)', () => {
    const grid = new Grid(2, 2, 3);
    // 보정으로 이동할 자리(1,0,0)를 미리 막아 둔다.
    grid.set(1, 0, 0, 1);
    const piece = createActivePiece('CORNER3', [0, 0, 0]);
    const rotated = tryRotate(grid, piece, 'Z', 1);
    expect(rotated).toBeNull();
  });
});

describe('hardDropDistance / hardDrop', () => {
  it('빈 우물에서는 바닥까지 떨어진다', () => {
    const grid = new Grid(2, 2, 5);
    const piece = createActivePiece('O', [0, 0, 4]);
    expect(hardDropDistance(grid, piece)).toBe(4);
    expect(hardDrop(grid, piece).origin).toEqual([0, 0, 0]);
  });

  it('이미 쌓인 스택 바로 위에 정확히 안착한다', () => {
    const grid = new Grid(2, 2, 5);
    lockPiece(grid, createActivePiece('O', [0, 0, 0])); // z=0 채움
    const falling = createActivePiece('O', [0, 0, 4]);
    expect(hardDropDistance(grid, falling)).toBe(3);
    expect(hardDrop(grid, falling).origin).toEqual([0, 0, 1]);
  });
});

describe('레이어 클리어', () => {
  it('꽉 찬 층을 찾아 압축하고 상위 층을 내린다', () => {
    const grid = new Grid(2, 2, 3);
    lockPiece(grid, createActivePiece('O', [0, 0, 0])); // z=0 완전히 채움
    grid.set(0, 0, 1, 3); // z=1은 일부만 채움 (클리어 대상 아님)

    expect(findFullLayers(grid)).toEqual([0]);
    const cleared = clearFullLayers(grid);
    expect(cleared).toEqual([0]);
    expect(grid.get(0, 0, 0)).toBe(3); // 이전 z=1 내용이 z=0으로 내려옴
    expect(grid.get(1, 0, 0)).toBe(0);
  });
});

describe('lockPiece', () => {
  it('조각의 절대 좌표에 조각 종류 id를 기록한다', () => {
    const grid = new Grid(2, 2, 3);
    const piece = createActivePiece('O', [0, 0, 0]);
    lockPiece(grid, piece);
    expect(grid.get(0, 0, 0)).toBeGreaterThan(0);
    expect(grid.get(1, 1, 0)).toBe(grid.get(0, 0, 0));
    expect(hasCollision(grid, createActivePiece('O', [0, 0, 0]))).toBe(true);
  });
});
