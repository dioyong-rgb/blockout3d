import * as THREE from 'three';
import { WELL_D, WELL_H, WELL_W } from '../core/config';
import { CELL_SIZE, WELL_FLOOR_Y } from './coords';

const FLOOR_COLOR = 0x1c2128;
const GRID_LINE_COLOR = 0x55617a;
const EDGE_LINE_COLOR = 0x6b7a99;

/**
 * 우물: 바닥 + 벽 4면(모서리 와이어프레임) + 벽 내측 층 눈금선 (PRD 3장 깊이 인식 필수 항목 ③).
 * 벽을 불투명/반투명 판으로 그리면 카메라가 벽 바깥에서 안쪽을 내려다볼 때 그 벽이 시야를 가리고
 * 색을 어둡게 덮어써 버린다 — 그래서 벽은 모서리 선(와이어프레임)으로만 표현해 내부가 항상 보이게 한다.
 */
export function createWell(): THREE.Group {
  const group = new THREE.Group();
  const halfW = (WELL_W * CELL_SIZE) / 2;
  const halfD = (WELL_D * CELL_SIZE) / 2;
  const height = WELL_H * CELL_SIZE;

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(WELL_W * CELL_SIZE, WELL_D * CELL_SIZE),
    new THREE.MeshStandardMaterial({ color: FLOOR_COLOR, side: THREE.DoubleSide }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = WELL_FLOOR_Y;
  group.add(floor);

  group.add(createVerticalEdgeLines(halfW, halfD, height));
  group.add(createLayerGridLines(halfW, halfD));
  group.add(createColumnGridLines(halfW, halfD, height));

  return group;
}

function createVerticalEdgeLines(halfW: number, halfD: number, height: number): THREE.LineSegments {
  const topY = WELL_FLOOR_Y + height;
  const points: number[] = [];
  const corners: ReadonlyArray<readonly [number, number]> = [
    [-halfW, -halfD],
    [halfW, -halfD],
    [halfW, halfD],
    [-halfW, halfD],
  ];
  for (const [x, z] of corners) {
    points.push(x, WELL_FLOOR_Y, z, x, topY, z);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const material = new THREE.LineBasicMaterial({ color: EDGE_LINE_COLOR });
  return new THREE.LineSegments(geometry, material);
}

/**
 * 벽의 세로(칸 경계) 그리드선 — 기존 가로(층) 눈금선만으로는 참고 디자인처럼 빽빽한
 * 격자로 보이지 않아, 각 벽면을 칸 수만큼 세로로도 분할하는 선을 추가한다.
 */
function createColumnGridLines(halfW: number, halfD: number, height: number): THREE.LineSegments {
  const topY = WELL_FLOOR_Y + height;
  const points: number[] = [];

  // 앞/뒤 벽(z = ±halfD): x축 칸 경계마다 세로선
  for (let i = 0; i <= WELL_W; i++) {
    const x = -halfW + i * CELL_SIZE;
    points.push(x, WELL_FLOOR_Y, -halfD, x, topY, -halfD);
    points.push(x, WELL_FLOOR_Y, halfD, x, topY, halfD);
  }
  // 좌/우 벽(x = ±halfW): y축(game) 칸 경계마다 세로선
  for (let i = 0; i <= WELL_D; i++) {
    const z = -halfD + i * CELL_SIZE;
    points.push(-halfW, WELL_FLOOR_Y, z, -halfW, topY, z);
    points.push(halfW, WELL_FLOOR_Y, z, halfW, topY, z);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const material = new THREE.LineBasicMaterial({ color: GRID_LINE_COLOR, transparent: true, opacity: 0.6 });
  return new THREE.LineSegments(geometry, material);
}

function createLayerGridLines(halfW: number, halfD: number): THREE.LineSegments {
  const points: number[] = [];
  for (let z = 0; z <= WELL_H; z++) {
    const y = WELL_FLOOR_Y + z * CELL_SIZE;
    points.push(
      -halfW, y, -halfD, halfW, y, -halfD,
      halfW, y, -halfD, halfW, y, halfD,
      halfW, y, halfD, -halfW, y, halfD,
      -halfW, y, halfD, -halfW, y, -halfD,
    );
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const material = new THREE.LineBasicMaterial({ color: GRID_LINE_COLOR, transparent: true, opacity: 0.6 });
  return new THREE.LineSegments(geometry, material);
}
