import { WELL_D, WELL_H, WELL_W } from './config';

/**
 * 3D 격자 상태. 셀 값: 0=빈칸, 1~9=조각 종류 id.
 * width/depth/height를 생성자 파라미터로 받아 테스트에서 작은 격자를 쓸 수 있게 한다.
 */
export class Grid {
  readonly width: number;
  readonly depth: number;
  readonly height: number;
  private cells: Uint8Array;

  constructor(width = WELL_W, depth = WELL_D, height = WELL_H) {
    this.width = width;
    this.depth = depth;
    this.height = height;
    this.cells = new Uint8Array(width * depth * height);
  }

  private index(x: number, y: number, z: number): number {
    return x + y * this.width + z * this.width * this.depth;
  }

  inBounds(x: number, y: number, z: number): boolean {
    return x >= 0 && x < this.width && y >= 0 && y < this.depth && z >= 0 && z < this.height;
  }

  private assertInBounds(x: number, y: number, z: number): void {
    if (!this.inBounds(x, y, z)) {
      throw new RangeError(`grid 범위 밖 접근: (${x},${y},${z})`);
    }
  }

  get(x: number, y: number, z: number): number {
    this.assertInBounds(x, y, z);
    // noUncheckedIndexedAccess로 인해 undefined 가능성이 드러나지만, assertInBounds가 이미
    // 유효 범위를 보장하므로 non-null 단언이 안전하다.
    return this.cells[this.index(x, y, z)]!;
  }

  set(x: number, y: number, z: number, value: number): void {
    this.assertInBounds(x, y, z);
    this.cells[this.index(x, y, z)] = value;
  }

  isEmpty(x: number, y: number, z: number): boolean {
    return this.get(x, y, z) === 0;
  }

  isLayerFull(z: number): boolean {
    const layerSize = this.width * this.depth;
    const start = z * layerSize;
    for (let i = start; i < start + layerSize; i++) {
      if (this.cells[i] === 0) return false;
    }
    return true;
  }

  /**
   * clearedZs에 해당하는 층들을 한 번의 패스로 걸러내고 압축한다.
   * 하나씩 제거하며 인덱스를 보정하는 방식은 비인접 다층 클리어에서 순서 버그를
   * 유발할 수 있어 채택하지 않는다 — 대신 유지할 층만 아래에서부터 새로 채운다.
   */
  compactLayers(clearedZs: readonly number[]): void {
    const clearedSet = new Set(clearedZs);
    const layerSize = this.width * this.depth;
    const newCells = new Uint8Array(this.cells.length);
    let writeZ = 0;
    for (let z = 0; z < this.height; z++) {
      if (clearedSet.has(z)) continue;
      const srcStart = z * layerSize;
      newCells.set(this.cells.subarray(srcStart, srcStart + layerSize), writeZ * layerSize);
      writeZ++;
    }
    this.cells = newCells;
  }
}
