import * as THREE from 'three';
import { Grid } from './core/grid';
import { ActivePiece, Axis, FLAT_PIECES, PieceKind, SOLID_PIECES, computeSpawnOrigin, createActivePiece } from './core/piece';
import { lockPiece, tryMove, tryRotate } from './core/rules';
import { createBlockLayers, updateBlockLayers } from './render/blocks';
import { updatePieceMeshes } from './render/piece';
import { addLights, createCamera, createDebugAxes, createScene } from './render/scene';
import { createWell } from './render/well';

// 2단계(렌더링): core 상태를 화면에 그리기만 한다. 낙하 타이머/키보드 입력/점수 UI는 3단계에서 구현한다.
// 아래 디버그 패널은 core 상태를 수동으로 바꿔가며 렌더링이 정확한지 검증하기 위한 개발용 도구다.

const canvasEl = document.querySelector<HTMLCanvasElement>('#render-canvas');
const panelEl = document.querySelector<HTMLDivElement>('#debug-panel');
if (!canvasEl || !panelEl) throw new Error('필수 DOM 요소를 찾을 수 없습니다.');
const canvas: HTMLCanvasElement = canvasEl;
const panel: HTMLDivElement = panelEl;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

const scene = createScene();
addLights(scene);
scene.add(createWell());
scene.add(createDebugAxes());

const blockLayers = createBlockLayers();
scene.add(blockLayers.group);

const currentPieceGroup = new THREE.Group();
const ghostGroup = new THREE.Group();
scene.add(currentPieceGroup);
scene.add(ghostGroup);

const camera = createCamera(window.innerWidth / window.innerHeight);

function resize(): void {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
}
window.addEventListener('resize', resize);
resize();

// --- 디버그 상태 (게임 루프가 아님 — 3단계에서 core/game.ts 상태 머신으로 대체됨) ---
let grid = new Grid();
let currentPiece: ActivePiece | null = null;

const stateReadout = document.createElement('pre');
stateReadout.id = 'debug-state';

function refreshVisuals(): void {
  updateBlockLayers(blockLayers, grid);
  updatePieceMeshes(currentPieceGroup, ghostGroup, grid, currentPiece);
  stateReadout.textContent = currentPiece
    ? `kind=${currentPiece.kind}\norigin=[${currentPiece.origin.join(', ')}]\ncells=${JSON.stringify(currentPiece.cells)}`
    : '(스폰된 조각 없음)';
}

function spawnPiece(kind: PieceKind): void {
  currentPiece = createActivePiece(kind, computeSpawnOrigin(kind));
  refreshVisuals();
}

function movePiece(dx: number, dy: number, dz: number): void {
  if (!currentPiece) return;
  const moved = tryMove(grid, currentPiece, dx, dy, dz);
  if (moved) currentPiece = moved;
  refreshVisuals();
}

function rotatePiece(axis: Axis, direction: 1 | -1): void {
  if (!currentPiece) return;
  const rotated = tryRotate(grid, currentPiece, axis, direction);
  if (rotated) currentPiece = rotated;
  refreshVisuals();
}

function lockCurrentPiece(): void {
  if (!currentPiece) return;
  lockPiece(grid, currentPiece);
  currentPiece = null;
  refreshVisuals();
}

function fillRandomTestBlocks(): void {
  grid = new Grid();
  for (let z = 0; z < grid.height; z++) {
    for (let y = 0; y < grid.depth; y++) {
      for (let x = 0; x < grid.width; x++) {
        if (Math.random() < 0.3) grid.set(x, y, z, 1 + Math.floor(Math.random() * 9));
      }
    }
  }
  refreshVisuals();
}

function clearGrid(): void {
  grid = new Grid();
  refreshVisuals();
}

// --- 디버그 패널 DOM 구성 ---
function addSection(title: string): HTMLDivElement {
  const heading = document.createElement('h2');
  heading.textContent = title;
  panel.appendChild(heading);
  const row = document.createElement('div');
  row.className = 'row';
  panel.appendChild(row);
  return row;
}

function addButton(row: HTMLDivElement, label: string, onClick: () => void): void {
  const button = document.createElement('button');
  button.textContent = label;
  button.addEventListener('click', onClick);
  row.appendChild(button);
}

const spawnRow = addSection('조각 스폰');
const kindSelect = document.createElement('select');
for (const def of [...FLAT_PIECES, ...SOLID_PIECES]) {
  const option = document.createElement('option');
  option.value = def.kind;
  option.textContent = def.kind;
  kindSelect.appendChild(option);
}
spawnRow.appendChild(kindSelect);
addButton(spawnRow, '스폰', () => spawnPiece(kindSelect.value as PieceKind));

const moveRow = addSection('이동');
addButton(moveRow, '-X', () => movePiece(-1, 0, 0));
addButton(moveRow, '+X', () => movePiece(1, 0, 0));
addButton(moveRow, '-Y', () => movePiece(0, -1, 0));
addButton(moveRow, '+Y', () => movePiece(0, 1, 0));
addButton(moveRow, '-Z(낙하)', () => movePiece(0, 0, -1));
addButton(moveRow, '+Z', () => movePiece(0, 0, 1));

const rotateRow = addSection('회전');
addButton(rotateRow, 'X', () => rotatePiece('X', 1));
addButton(rotateRow, 'Y', () => rotatePiece('Y', 1));
addButton(rotateRow, 'Z', () => rotatePiece('Z', 1));
addButton(rotateRow, "X'", () => rotatePiece('X', -1));
addButton(rotateRow, "Y'", () => rotatePiece('Y', -1));
addButton(rotateRow, "Z'", () => rotatePiece('Z', -1));

const gridRow = addSection('그리드 테스트');
addButton(gridRow, '현재 조각 고정', lockCurrentPiece);
addButton(gridRow, '랜덤 블록 채우기', fillRandomTestBlocks);
addButton(gridRow, '그리드 초기화', clearGrid);

const legendHeading = document.createElement('h2');
legendHeading.textContent = '축 범례';
panel.appendChild(legendHeading);
const legend = document.createElement('div');
legend.id = 'axis-legend';
legend.textContent =
  '빨강=X(가로) / 초록=Three.js Y = game z(낙하축, 위로 갈수록 +) / 파랑=Three.js Z = game y(세로)';
panel.appendChild(legend);

const stateHeading = document.createElement('h2');
stateHeading.textContent = '현재 조각 상태';
panel.appendChild(stateHeading);
panel.appendChild(stateReadout);

function animate(): void {
  requestAnimationFrame(animate);
  renderer.render(scene, camera);
}
animate();
refreshVisuals();
