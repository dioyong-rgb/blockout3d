import { Grid } from './grid';
import { ActivePiece, Axis, Vec3, pieceKindToId, rotatePiece } from './piece';

export function getAbsoluteCells(piece: ActivePiece): readonly Vec3[] {
  const [ox, oy, oz] = piece.origin;
  return piece.cells.map(([dx, dy, dz]) => [ox + dx, oy + dy, oz + dz] as Vec3);
}

export function hasCollision(grid: Grid, piece: ActivePiece): boolean {
  for (const [x, y, z] of getAbsoluteCells(piece)) {
    if (!grid.inBounds(x, y, z)) return true;
    if (!grid.isEmpty(x, y, z)) return true;
  }
  return false;
}

/** 충돌 시 null을 반환한다 (호출측이 원래 piece를 그대로 유지). */
export function tryMove(grid: Grid, piece: ActivePiece, dx: number, dy: number, dz: number): ActivePiece | null {
  const [ox, oy, oz] = piece.origin;
  const candidate: ActivePiece = { ...piece, origin: [ox + dx, oy + dy, oz + dz] };
  return hasCollision(grid, candidate) ? null : candidate;
}

/** 회전 결과가 충돌하면 회전을 취소한다 (킥 없음, PRD 2.3). */
export function tryRotate(grid: Grid, piece: ActivePiece, axis: Axis, direction: 1 | -1 = 1): ActivePiece | null {
  const candidate = rotatePiece(piece, axis, direction);
  return hasCollision(grid, candidate) ? null : candidate;
}

export function isGrounded(grid: Grid, piece: ActivePiece): boolean {
  return tryMove(grid, piece, 0, 0, -1) === null;
}

export function hardDropDistance(grid: Grid, piece: ActivePiece): number {
  let distance = 0;
  let current = piece;
  for (;;) {
    const next = tryMove(grid, current, 0, 0, -1);
    if (next === null) break;
    current = next;
    distance++;
  }
  return distance;
}

export function hardDrop(grid: Grid, piece: ActivePiece): ActivePiece {
  let current = piece;
  for (;;) {
    const next = tryMove(grid, current, 0, 0, -1);
    if (next === null) break;
    current = next;
  }
  return current;
}

/** grid를 직접 mutate하는 유일한 지점. */
export function lockPiece(grid: Grid, piece: ActivePiece): void {
  const cellValue = pieceKindToId(piece.kind);
  for (const [x, y, z] of getAbsoluteCells(piece)) {
    grid.set(x, y, z, cellValue);
  }
}

export function findFullLayers(grid: Grid): number[] {
  const fullZs: number[] = [];
  for (let z = 0; z < grid.height; z++) {
    if (grid.isLayerFull(z)) fullZs.push(z);
  }
  return fullZs;
}

/**
 * 꽉 찬 층을 모두 찾아 한 번에 제거한다. 하나씩 순차 제거하며 인덱스를 보정하는
 * 방식은 비인접 다층 클리어에서 순서 버그를 유발할 수 있어 grid.compactLayers의
 * 단일 패스 압축에 위임한다.
 */
export function clearFullLayers(grid: Grid): number[] {
  const fullZs = findFullLayers(grid);
  if (fullZs.length > 0) grid.compactLayers(fullZs);
  return fullZs;
}
