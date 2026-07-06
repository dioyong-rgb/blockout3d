import * as THREE from 'three';
import type { Grid } from '../core/grid';
import type { ActivePiece } from '../core/piece';
import { getAbsoluteCells, hardDropDistance } from '../core/rules';
import { colorForDepth } from './blocks';
import { CELL_SIZE, gridToWorld } from './coords';

const CUBE_INSET = 0.05;
const GHOST_COLOR = 0xf5f5f5;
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
  materialForCell: (z: number) => THREE.Material,
  edgeMaterial?: THREE.LineBasicMaterial,
): THREE.Group {
  const group = new THREE.Group();
  const geometry = new THREE.BoxGeometry(CELL_SIZE - CUBE_INSET, CELL_SIZE - CUBE_INSET, CELL_SIZE - CUBE_INSET);
  for (const [x, y, z] of cells) {
    const [wx, wy, wz] = gridToWorld(x, y, z);
    const mesh = new THREE.Mesh(geometry, materialForCell(z));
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

  // 떨어지는 조각도 착지 후 블록/좌측 색상 범례와 같은 배색(colorForDepth)을 쓰도록 맞춘다.
  // 조각 하나가 여러 z를 걸칠 수 있어(Solid 세트) z별로 재질을 캐시해 셀마다 올바른 색을 적용한다.
  const currentMaterialCache = new Map<number, THREE.MeshStandardMaterial>();
  const materialForCurrentZ = (z: number): THREE.MeshStandardMaterial => {
    let material = currentMaterialCache.get(z);
    if (!material) {
      material = new THREE.MeshStandardMaterial({ color: colorForDepth(z), emissive: 0x333333 });
      currentMaterialCache.set(z, material);
    }
    return material;
  };
  currentGroup.add(buildCubeGroup(getAbsoluteCells(piece), materialForCurrentZ));

  const dropDistance = hardDropDistance(grid, piece);
  const ghostPiece: ActivePiece = {
    ...piece,
    origin: [piece.origin[0], piece.origin[1], piece.origin[2] - dropDistance],
  };
  const ghostMaterial = new THREE.MeshStandardMaterial({
    color: GHOST_COLOR,
    emissive: GHOST_COLOR,
    emissiveIntensity: 0.3,
    transparent: true,
    opacity: GHOST_FILL_OPACITY,
    depthWrite: false,
  });
  const ghostEdgeMaterial = new THREE.LineBasicMaterial({ color: GHOST_EDGE_COLOR });
  ghostGroup.add(buildCubeGroup(getAbsoluteCells(ghostPiece), () => ghostMaterial, ghostEdgeMaterial));
}
