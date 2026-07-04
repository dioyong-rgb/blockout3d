import * as THREE from 'three';
import type { Grid } from '../core/grid';
import type { ActivePiece } from '../core/piece';
import { getAbsoluteCells, hardDropDistance } from '../core/rules';
import { CELL_SIZE, gridToWorld } from './coords';

const CUBE_INSET = 0.05;
const CURRENT_PIECE_COLOR = 0xf5f5f5;
const GHOST_FILL_OPACITY = 0.35;
const GHOST_EDGE_COLOR = 0xffffff;

function clearGroup(group: THREE.Group): void {
  for (const child of [...group.children]) {
    group.remove(child);
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      const material = child.material;
      if (Array.isArray(material)) material.forEach((m) => m.dispose());
      else material.dispose();
    }
  }
}

function buildCubeGroup(
  cells: readonly (readonly [number, number, number])[],
  material: THREE.Material,
  edgeMaterial?: THREE.LineBasicMaterial,
): THREE.Group {
  const group = new THREE.Group();
  const geometry = new THREE.BoxGeometry(CELL_SIZE - CUBE_INSET, CELL_SIZE - CUBE_INSET, CELL_SIZE - CUBE_INSET);
  for (const [x, y, z] of cells) {
    const [wx, wy, wz] = gridToWorld(x, y, z);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(wx, wy, wz);
    group.add(mesh);

    // 고스트는 거리가 멀면 반투명 채우기만으로는 잘 안 보여, 밝은 모서리 선을 겹쳐 시인성을 확보한다.
    if (edgeMaterial) {
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), edgeMaterial);
      edges.position.set(wx, wy, wz);
      group.add(edges);
    }
  }
  return group;
}

/**
 * 현재 조각과 바닥 투영 고스트(PRD 3장 깊이 인식 필수 항목 ①)를 매번 새로 그린다.
 * 디버그 단계라 인스턴싱 없이 단순하게 구현 — 실제 게임 루프에서 성능 문제가 확인되면 그때 최적화한다.
 */
export function updatePieceMeshes(
  currentGroup: THREE.Group,
  ghostGroup: THREE.Group,
  grid: Grid,
  piece: ActivePiece | null,
): void {
  clearGroup(currentGroup);
  clearGroup(ghostGroup);
  if (!piece) return;

  const currentMaterial = new THREE.MeshStandardMaterial({
    color: CURRENT_PIECE_COLOR,
    emissive: 0x333333,
  });
  currentGroup.add(buildCubeGroup(getAbsoluteCells(piece), currentMaterial));

  const dropDistance = hardDropDistance(grid, piece);
  const ghostPiece: ActivePiece = {
    ...piece,
    origin: [piece.origin[0], piece.origin[1], piece.origin[2] - dropDistance],
  };
  const ghostMaterial = new THREE.MeshStandardMaterial({
    color: CURRENT_PIECE_COLOR,
    emissive: CURRENT_PIECE_COLOR,
    emissiveIntensity: 0.3,
    transparent: true,
    opacity: GHOST_FILL_OPACITY,
    depthWrite: false,
  });
  const ghostEdgeMaterial = new THREE.LineBasicMaterial({ color: GHOST_EDGE_COLOR });
  ghostGroup.add(buildCubeGroup(getAbsoluteCells(ghostPiece), ghostMaterial, ghostEdgeMaterial));
}
