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

/**
 * 회전 후 조각이 벽 밖으로 넘어갔을 때, 그만큼만 안쪽으로 밀어 넣는 최소 보정량을 계산한다.
 * 기존에 쌓인 블록과의 충돌은 이 보정 대상이 아니다 — 벽/바닥/천장 범위 초과만 다룬다.
 */
function computeBoundsCorrection(grid: Grid, piece: ActivePiece): Vec3 {
  const cells = getAbsoluteCells(piece);
  const xs = cells.map(([x]) => x);
  const ys = cells.map(([, y]) => y);
  const zs = cells.map(([, , z]) => z);

  function correctionFor(min: number, max: number, size: number): number {
    if (min < 0) return -min;
    if (max > size - 1) return size - 1 - max;
    return 0;
  }

  return [
    correctionFor(Math.min(...xs), Math.max(...xs), grid.width),
    correctionFor(Math.min(...ys), Math.max(...ys), grid.depth),
    correctionFor(Math.min(...zs), Math.max(...zs), grid.height),
  ];
}

/**
 * 회전 결과가 벽/바닥/천장 범위를 벗어나기만 했다면 그만큼만 안쪽으로 밀어 넣어 회전을 성공시킨다
 * (사용자 요청에 의한 v1 규칙 변경 — PRD 2.3의 원래 "킥 없음" 방침에서 벽 보정만 예외로 허용).
 * 보정 후에도 기존에 쌓인 블록과 충돌하면 그대로 취소한다 — 블록에 대한 킥은 여전히 없다.
 */
export function tryRotate(grid: Grid, piece: ActivePiece, axis: Axis, direction: 1 | -1 = 1): ActivePiece | null {
  const rotated = rotatePiece(piece, axis, direction);
  const [dx, dy, dz] = computeBoundsCorrection(grid, rotated);
  const candidate: ActivePiece =
    dx === 0 && dy === 0 && dz === 0
      ? rotated
      : { ...rotated, origin: [rotated.origin[0] + dx, rotated.origin[1] + dy, rotated.origin[2] + dz] };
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
