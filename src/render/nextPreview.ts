import * as THREE from 'three';
import { PieceKind, computeSpawnOrigin, getPieceDefinition } from '../core/piece';
import { colorForDepth } from './blocks';

const EDGE_COLOR = 0xe5e9f0;
const CUBE_SIZE = 0.85;

export interface NextPreview {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly group: THREE.Group;
}

/**
 * NEXT 패널 전용 미니 씬. 우물 렌더링과 완전히 분리된 카메라/렌더러를 쓴다
 * (다음 조각은 우물 좌표계와 무관하게 그 자체로만 회전 없이 정적 표시하면 되므로).
 */
export function createNextPreview(canvas: HTMLCanvasElement): NextPreview {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  // MeshStandardMaterial 채우기가 보이려면 조명이 필요하다 (엣지 와이어프레임만 있을 땐 불필요했음).
  scene.add(new THREE.AmbientLight(0xffffff, 2.2));
  const directional = new THREE.DirectionalLight(0xffffff, 2.0);
  directional.position.set(3, 4, 3);
  scene.add(directional);

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 20);
  camera.position.set(2.6, 2.2, 3.2);
  camera.lookAt(0, 0, 0);

  const group = new THREE.Group();
  scene.add(group);

  return { renderer, scene, camera, group };
}

function clearGroup(group: THREE.Group): void {
  for (const child of [...group.children]) {
    group.remove(child);
    if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
      child.geometry.dispose();
      const material = child.material;
      if (Array.isArray(material)) material.forEach((m) => m.dispose());
      else material.dispose();
    }
  }
}

/**
 * 다음 조각을 회전 없는 스폰 형태 그대로 그린다. 우물에서 실제로 떨어질 때와 같은
 * colorForDepth 배색을 스폰 위치(computeSpawnOrigin) 기준 절대 z로 계산해 채워,
 * 우물 안의 현재 조각과 NEXT 미리보기가 같은 블록으로 보이게 한다.
 */
export function updateNextPreview(preview: NextPreview, kind: PieceKind): void {
  clearGroup(preview.group);

  const cells = getPieceDefinition(kind).cells;
  const spawnOriginZ = computeSpawnOrigin(kind)[2];

  const xs = cells.map((c) => c[0]);
  const ys = cells.map((c) => c[1]);
  const zs = cells.map((c) => c[2]);
  const centerX = (Math.min(...xs) + Math.max(...xs)) / 2;
  const centerY = (Math.min(...ys) + Math.max(...ys)) / 2;
  const centerZ = (Math.min(...zs) + Math.max(...zs)) / 2;

  const boxGeometry = new THREE.BoxGeometry(CUBE_SIZE, CUBE_SIZE, CUBE_SIZE);
  const edgesGeometry = new THREE.EdgesGeometry(boxGeometry);
  const edgeMaterial = new THREE.LineBasicMaterial({ color: EDGE_COLOR });
  const fillMaterialCache = new Map<number, THREE.MeshStandardMaterial>();

  for (const [x, y, z] of cells) {
    const absoluteZ = spawnOriginZ + z;
    let fillMaterial = fillMaterialCache.get(absoluteZ);
    if (!fillMaterial) {
      fillMaterial = new THREE.MeshStandardMaterial({ color: colorForDepth(absoluteZ), emissive: 0x222222 });
      fillMaterialCache.set(absoluteZ, fillMaterial);
    }

    // coords.ts의 game(x,y,z) -> three(x, z, y) 변환 규칙을 그대로 따른다 (축 혼동 방지).
    const position = new THREE.Vector3(x - centerX, z - centerZ, y - centerY);

    const mesh = new THREE.Mesh(boxGeometry, fillMaterial);
    mesh.position.copy(position);
    preview.group.add(mesh);

    const edges = new THREE.LineSegments(edgesGeometry, edgeMaterial);
    edges.position.copy(position);
    preview.group.add(edges);
  }
}

export function renderNextPreview(preview: NextPreview): void {
  preview.renderer.render(preview.scene, preview.camera);
}

export function resizeNextPreview(preview: NextPreview, widthPx: number, heightPx: number): void {
  preview.camera.aspect = widthPx / heightPx;
  preview.camera.updateProjectionMatrix();
  preview.renderer.setSize(widthPx, heightPx);
}
