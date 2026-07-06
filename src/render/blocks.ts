import * as THREE from 'three';
import { WELL_D, WELL_H, WELL_W } from '../core/config';
import type { Grid } from '../core/grid';
import { CELL_SIZE, gridToWorld } from './coords';

const LAYER_CAPACITY = WELL_W * WELL_D;
const CUBE_INSET = 0.05; // 셀 사이 경계가 시각적으로 구분되도록 약간 축소

export interface BlockLayers {
  readonly group: THREE.Group;
  readonly meshesByZ: readonly THREE.InstancedMesh[];
}

/**
 * z(깊이)에 따른 색상 그라데이션 — 깊이 인식 필수 항목 ② (PRD 3장). 근거 없는 자체 배색, 튜닝 대상.
 * ui 레이어(사이드바 색상 범례, 현재 조각, NEXT 미리보기)에서도 모두 이 함수 하나만 재사용해
 * "떨어지는 블록/범례/미리보기가 항상 같은 배색"을 보장한다 — 색을 바꿀 땐 이 함수만 고치면 된다.
 * 인접 층끼리 잘 구분되도록 색상환을 넓게(약 300도) 쓰고 채도를 높였다 (이전: 180도, 채도 0.55).
 * 위(입구, z 큰 쪽)는 난색 계열 -> 아래(바닥, z=0)는 한색 계열.
 */
export function colorForDepth(z: number): THREE.Color {
  const t = WELL_H <= 1 ? 0 : z / (WELL_H - 1);
  const hue = 0.86 - t * 0.83;
  return new THREE.Color().setHSL(hue, 0.75, 0.5);
}

/**
 * z층마다 별도의 InstancedMesh(고정 색상 재질)를 두는 방식.
 * 애초에 하나의 InstancedMesh에 setColorAt으로 인스턴스 컬러를 주는 방식을 시도했으나,
 * 빈 그리드 상태로 첫 렌더링이 일어나면 셰이더가 instanceColor 없이 컴파일되어 버려
 * 이후 색을 채워도 반영되지 않는 문제가 있었다. 층별로 재질 색을 고정해 이 문제를 피한다.
 */
export function createBlockLayers(): BlockLayers {
  const group = new THREE.Group();
  const geometry = new THREE.BoxGeometry(CELL_SIZE - CUBE_INSET, CELL_SIZE - CUBE_INSET, CELL_SIZE - CUBE_INSET);
  const meshesByZ: THREE.InstancedMesh[] = [];

  for (let z = 0; z < WELL_H; z++) {
    const material = new THREE.MeshStandardMaterial({ color: colorForDepth(z) });
    const mesh = new THREE.InstancedMesh(geometry, material, LAYER_CAPACITY);
    mesh.count = 0;
    group.add(mesh);
    meshesByZ.push(mesh);
  }

  return { group, meshesByZ };
}

const dummy = new THREE.Object3D();

export function updateBlockLayers(layers: BlockLayers, grid: Grid): void {
  for (let z = 0; z < grid.height; z++) {
    const mesh = layers.meshesByZ[z];
    if (!mesh) continue;

    let index = 0;
    for (let y = 0; y < grid.depth; y++) {
      for (let x = 0; x < grid.width; x++) {
        if (grid.isEmpty(x, y, z)) continue;
        const [wx, wy, wz] = gridToWorld(x, y, z);
        dummy.position.set(wx, wy, wz);
        dummy.updateMatrix();
        mesh.setMatrixAt(index, dummy.matrix);
        index++;
      }
    }
    mesh.count = index;
    mesh.instanceMatrix.needsUpdate = true;
  }
}
