import { WELL_D, WELL_H, WELL_W } from './config';

export type Vec3 = readonly [number, number, number];
export type Axis = 'X' | 'Y' | 'Z';

export type PieceKind =
  | 'I'
  | 'O'
  | 'T'
  | 'L'
  | 'S'
  | 'CORNER3'
  | 'TRIPOD'
  | 'TWIST'
  | 'CUBE2';

export interface PieceDefinition {
  readonly kind: PieceKind;
  readonly cells: readonly Vec3[]; // 기준점(로컬 원점) 상대 좌표 — PRD 2.2 표 그대로
}

// Flat 세트 (기본 모드) — 두께 1의 평면 조각
export const FLAT_PIECES: readonly PieceDefinition[] = [
  { kind: 'I', cells: [[0, 0, 0], [1, 0, 0], [2, 0, 0], [3, 0, 0]] },
  { kind: 'O', cells: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]] },
  { kind: 'T', cells: [[0, 0, 0], [1, 0, 0], [2, 0, 0], [1, 1, 0]] },
  { kind: 'L', cells: [[0, 0, 0], [0, 1, 0], [0, 2, 0], [1, 0, 0]] },
  { kind: 'S', cells: [[1, 0, 0], [2, 0, 0], [0, 1, 0], [1, 1, 0]] },
];

// Solid 세트 (확장 모드) — 진짜 3D 폴리큐브
export const SOLID_PIECES: readonly PieceDefinition[] = [
  { kind: 'CORNER3', cells: [[0, 0, 0], [1, 0, 0], [0, 1, 0]] },
  { kind: 'TRIPOD', cells: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]] },
  { kind: 'TWIST', cells: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  {
    kind: 'CUBE2',
    cells: [
      [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
      [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
    ],
  },
];

export function getPieceDefinition(kind: PieceKind): PieceDefinition {
  const found = [...FLAT_PIECES, ...SOLID_PIECES].find((p) => p.kind === kind);
  if (!found) throw new Error(`알 수 없는 조각 종류: ${kind}`);
  return found;
}

// grid 셀에 저장할 조각 종류 id (0=빈칸이므로 1부터 시작)
const PIECE_KIND_ORDER: readonly PieceKind[] = [
  'I', 'O', 'T', 'L', 'S', 'CORNER3', 'TRIPOD', 'TWIST', 'CUBE2',
];

export function pieceKindToId(kind: PieceKind): number {
  const id = PIECE_KIND_ORDER.indexOf(kind);
  if (id === -1) throw new Error(`알 수 없는 조각 종류: ${kind}`);
  return id + 1;
}

export interface ActivePiece {
  readonly kind: PieceKind;
  readonly cells: readonly Vec3[]; // 현재 회전이 누적 적용된 상대 좌표
  readonly origin: Vec3; // 절대 좌표계에서 기준점 위치 (회전으로 변하지 않음)
}

export function createActivePiece(kind: PieceKind, origin: Vec3): ActivePiece {
  return { kind, cells: getPieceDefinition(kind).cells, origin };
}

/**
 * 조각의 bounding box를 기준으로 우물 상단 중앙 스폰 위치를 계산한다 (PRD 2.2).
 * 조각마다 x/y/z 차지 범위가 다르므로(예: I는 x로 4칸, TRIPOD는 z로 2칸) 고정 좌표를
 * 쓰지 않고 매번 계산한다 — 그렇지 않으면 큰 조각이 스폰 즉시 벽 밖으로 나가 버린다.
 */
export function computeSpawnOrigin(kind: PieceKind): Vec3 {
  const cells = getPieceDefinition(kind).cells;
  const xs = cells.map((c) => c[0]);
  const ys = cells.map((c) => c[1]);
  const zs = cells.map((c) => c[2]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const maxZ = Math.max(...zs);

  const originX = Math.floor((WELL_W - (maxX - minX + 1)) / 2) - minX;
  const originY = Math.floor((WELL_D - (maxY - minY + 1)) / 2) - minY;
  const originZ = WELL_H - 1 - maxZ;

  return [originX, originY, originZ];
}

// 3x3 정수 회전 행렬 (X/Y/Z축 90도, 행렬식 +1 — 4회 적용 시 항등행렬로 복귀).
// 부동소수점 각도 누적을 피하기 위해 정수 행렬만 사용한다.
type Mat3 = readonly [
  readonly [number, number, number],
  readonly [number, number, number],
  readonly [number, number, number],
];

const ROTATE_X_90: Mat3 = [
  [1, 0, 0],
  [0, 0, -1],
  [0, 1, 0],
];
const ROTATE_Y_90: Mat3 = [
  [0, 0, 1],
  [0, 1, 0],
  [-1, 0, 0],
];
const ROTATE_Z_90: Mat3 = [
  [0, -1, 0],
  [1, 0, 0],
  [0, 0, 1],
];

function matrixForAxis(axis: Axis): Mat3 {
  switch (axis) {
    case 'X':
      return ROTATE_X_90;
    case 'Y':
      return ROTATE_Y_90;
    case 'Z':
      return ROTATE_Z_90;
  }
}

function applyMat3(m: Mat3, v: Vec3): Vec3 {
  const [x, y, z] = v;
  return [
    m[0][0] * x + m[0][1] * y + m[0][2] * z,
    m[1][0] * x + m[1][1] * y + m[1][2] * z,
    m[2][0] * x + m[2][1] * y + m[2][2] * z,
  ];
}

/**
 * 셀 하나에 axis축 90도 회전을 times회(음수=역방향) 적용한다.
 * 재정규화(bounding box shift) 없이 순수 회전만 수행 — 회전 기준점은 원점(로컬 (0,0,0))이다.
 */
export function rotateCell(v: Vec3, axis: Axis, times = 1): Vec3 {
  const m = matrixForAxis(axis);
  const n = ((times % 4) + 4) % 4;
  let result = v;
  for (let i = 0; i < n; i++) {
    result = applyMat3(m, result);
  }
  return result;
}

/**
 * 조각 전체를 axis축으로 회전한다. origin(절대 기준점 위치)은 변하지 않고,
 * 각 셀의 로컬 상대좌표에만 회전을 적용하는 "제자리 회전" 방식이다.
 */
export function rotatePiece(piece: ActivePiece, axis: Axis, direction: 1 | -1 = 1): ActivePiece {
  return {
    ...piece,
    cells: piece.cells.map((cell) => rotateCell(cell, axis, direction)),
  };
}
