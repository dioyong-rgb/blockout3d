import { describe, expect, it } from 'vitest';
import { WELL_D, WELL_H, WELL_W } from './config';
import {
  Axis,
  FLAT_PIECES,
  SOLID_PIECES,
  Vec3,
  computeSpawnOrigin,
  createActivePiece,
  rotateCell,
  rotatePiece,
} from './piece';

const AXES: readonly Axis[] = ['X', 'Y', 'Z'];
const ALL_PIECES = [...FLAT_PIECES, ...SOLID_PIECES];

describe('rotateCell', () => {
  it('모든 조각 x 3축에서 90도 회전을 4회 적용하면 원래 좌표로 복귀한다', () => {
    for (const piece of ALL_PIECES) {
      for (const axis of AXES) {
        for (const cell of piece.cells) {
          const rotated = rotateCell(cell, axis, 4);
          expect(rotated).toEqual(cell);
        }
      }
    }
  });

  it('4회 반복 회전(1회씩)도 원래 좌표로 복귀한다', () => {
    const cell: Vec3 = [1, 2, 3];
    for (const axis of AXES) {
      let result = cell;
      for (let i = 0; i < 4; i++) {
        result = rotateCell(result, axis, 1);
      }
      expect(result).toEqual(cell);
    }
  });

  it('역방향(-1) 회전은 정방향 회전의 역연산이다', () => {
    const cell: Vec3 = [1, 2, 3];
    for (const axis of AXES) {
      const forward = rotateCell(cell, axis, 1);
      const back = rotateCell(forward, axis, -1);
      expect(back).toEqual(cell);
    }
  });
});

describe('computeSpawnOrigin', () => {
  it('모든 조각(Flat+Solid)이 스폰 시 우물 범위 안에 완전히 들어온다', () => {
    // I 조각(x로 4칸)처럼 큰 조각을 고정 중앙 좌표로 스폰하면 벽 밖으로 나가는 버그가 있었다 —
    // 이를 회귀 방지하기 위해 전 조각에 대해 절대좌표가 항상 우물 범위 안에 있는지 검증한다.
    for (const piece of ALL_PIECES) {
      const origin = computeSpawnOrigin(piece.kind);
      const activePiece = createActivePiece(piece.kind, origin);
      for (const [dx, dy, dz] of activePiece.cells) {
        const x = origin[0] + dx;
        const y = origin[1] + dy;
        const z = origin[2] + dz;
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThan(WELL_W);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThan(WELL_D);
        expect(z).toBeGreaterThanOrEqual(0);
        expect(z).toBeLessThan(WELL_H);
      }
    }
  });
});

describe('rotatePiece', () => {
  it('origin은 회전으로 변하지 않는다', () => {
    const piece = createActivePiece('T', [2, 2, 5]);
    const rotated = rotatePiece(piece, 'X', 1);
    expect(rotated.origin).toEqual(piece.origin);
  });

  it('4회 연속 회전 후 조각의 cells가 원래대로 복귀한다', () => {
    const piece = createActivePiece('L', [0, 0, 0]);
    let rotated = piece;
    for (let i = 0; i < 4; i++) {
      rotated = rotatePiece(rotated, 'Z', 1);
    }
    expect(rotated.cells).toEqual(piece.cells);
  });
});
