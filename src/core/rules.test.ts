import { describe, expect, it } from 'vitest';
import { Grid } from './grid';
import { createActivePiece } from './piece';
import {
  clearFullLayers,
  findFullLayers,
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
  it('벽에 인접한 상태에서 회전이 경계를 벗어나면 취소된다', () => {
    const grid = new Grid(2, 2, 3);
    // CORNER3: (0,0,0),(1,0,0),(0,1,0) — origin (0,0,0)에서 Z축 회전 시
    // (0,1,0) -> (-1,0,0)이 되어 x<0으로 우물 밖을 벗어난다.
    const piece = createActivePiece('CORNER3', [0, 0, 0]);
    const rotated = tryRotate(grid, piece, 'Z', 1);
    expect(rotated).toBeNull();
  });

  it('충돌이 없으면 회전이 적용된다', () => {
    const grid = new Grid(5, 5, 3);
    const piece = createActivePiece('CORNER3', [2, 2, 0]);
    const rotated = tryRotate(grid, piece, 'Z', 1);
    expect(rotated).not.toBeNull();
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
