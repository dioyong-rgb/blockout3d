import { describe, expect, it } from 'vitest';
import { Grid } from './grid';

describe('Grid', () => {
  it('범위 안의 셀은 get/set이 정상 동작한다', () => {
    const grid = new Grid(2, 2, 3);
    grid.set(1, 1, 2, 5);
    expect(grid.get(1, 1, 2)).toBe(5);
    expect(grid.isEmpty(0, 0, 0)).toBe(true);
  });

  it('범위 밖 접근 시 RangeError를 던진다', () => {
    const grid = new Grid(2, 2, 3);
    expect(() => grid.get(-1, 0, 0)).toThrow(RangeError);
    expect(() => grid.get(2, 0, 0)).toThrow(RangeError);
    expect(() => grid.set(0, 0, 3, 1)).toThrow(RangeError);
  });

  it('isLayerFull은 층이 모두 채워졌을 때만 true를 반환한다', () => {
    const grid = new Grid(2, 2, 2);
    expect(grid.isLayerFull(0)).toBe(false);
    grid.set(0, 0, 0, 1);
    grid.set(1, 0, 0, 1);
    grid.set(0, 1, 0, 1);
    expect(grid.isLayerFull(0)).toBe(false);
    grid.set(1, 1, 0, 1);
    expect(grid.isLayerFull(0)).toBe(true);
    expect(grid.isLayerFull(1)).toBe(false);
  });

  it('compactLayers는 인접한 단일 층을 제거하고 상위 층을 내린다', () => {
    const grid = new Grid(1, 1, 3);
    grid.set(0, 0, 0, 1);
    grid.set(0, 0, 1, 2);
    grid.set(0, 0, 2, 3);
    grid.compactLayers([0]);
    expect(grid.get(0, 0, 0)).toBe(2);
    expect(grid.get(0, 0, 1)).toBe(3);
    expect(grid.get(0, 0, 2)).toBe(0);
  });

  it('compactLayers는 비인접 다층 동시 클리어에서도 정확하다 (순서 버그 회피 검증)', () => {
    const grid = new Grid(1, 1, 4);
    grid.set(0, 0, 0, 1);
    grid.set(0, 0, 1, 2); // z=1은 클리어 대상 (사라짐)
    grid.set(0, 0, 2, 3);
    grid.set(0, 0, 3, 4); // z=3은 클리어 대상 (사라짐)

    // z=1과 z=3만 클리어된다고 가정 (z=0, z=2는 유지되어야 함)
    grid.compactLayers([1, 3]);

    expect(grid.get(0, 0, 0)).toBe(1);
    expect(grid.get(0, 0, 1)).toBe(3);
    expect(grid.get(0, 0, 2)).toBe(0);
    expect(grid.get(0, 0, 3)).toBe(0);
  });
});
