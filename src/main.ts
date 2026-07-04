import * as THREE from 'three';
import { SOFT_DROP_MULTIPLIER } from './core/config';
import { GameState, applyCommand, createInitialState, spawnPiece, tick } from './core/game';
import { Axis } from './core/piece';
import { createBlockLayers, updateBlockLayers } from './render/blocks';
import { updatePieceMeshes } from './render/piece';
import { addLights, createCamera, createScene } from './render/scene';
import { createWell } from './render/well';

// 3단계(게임 루프): 키보드로 데스크톱에서 1게임을 완주할 수 있게 한다 (PRD 4.1).

const canvasEl = document.querySelector<HTMLCanvasElement>('#render-canvas');
const hudEl = document.querySelector<HTMLDivElement>('#hud');
const overlayEl = document.querySelector<HTMLDivElement>('#overlay');
if (!canvasEl || !hudEl || !overlayEl) throw new Error('필수 DOM 요소를 찾을 수 없습니다.');
const canvas: HTMLCanvasElement = canvasEl;
const hud: HTMLDivElement = hudEl;
const overlay: HTMLDivElement = overlayEl;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

const scene = createScene();
addLights(scene);
scene.add(createWell());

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

// --- 게임 상태 ---
function newGame(): GameState {
  return spawnPiece(createInitialState('FLAT', Date.now()));
}

let state: GameState = newGame();
let paused = false;
let softDropHeld = false;

function refreshVisuals(): void {
  updateBlockLayers(blockLayers, state.grid);
  updatePieceMeshes(currentPieceGroup, ghostGroup, state.grid, state.current);

  hud.textContent = `점수: ${state.score}\n레벨: ${state.level}\n라인: ${state.linesCleared}\n다음: ${state.next}`;

  if (state.phase === 'GAME_OVER') {
    overlay.innerHTML = `게임 오버<div class="sub">점수: ${state.score} — Enter로 재시작</div>`;
    overlay.classList.add('visible');
  } else if (paused) {
    overlay.innerHTML = `일시정지<div class="sub">P를 눌러 계속</div>`;
    overlay.classList.add('visible');
  } else {
    overlay.classList.remove('visible');
  }
}

// --- 키보드 입력 (PRD 4.1) ---
const ROTATE_KEYS: Record<string, { axis: Axis; direction: 1 | -1 }> = {
  q: { axis: 'X', direction: 1 },
  a: { axis: 'X', direction: -1 },
  w: { axis: 'Y', direction: 1 },
  s: { axis: 'Y', direction: -1 },
  e: { axis: 'Z', direction: 1 },
  d: { axis: 'Z', direction: -1 },
};

const GAME_KEYS = new Set([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  ' ', 'Shift', 'p', 'P', 'Enter',
  'q', 'w', 'e', 'a', 's', 'd', 'Q', 'W', 'E', 'A', 'S', 'D',
]);

window.addEventListener('keydown', (event) => {
  if (GAME_KEYS.has(event.key)) event.preventDefault();

  if (state.phase === 'GAME_OVER') {
    if (event.key === 'Enter') {
      state = newGame();
      paused = false;
      refreshVisuals();
    }
    return;
  }

  if (event.key === 'p' || event.key === 'P') {
    paused = !paused;
    refreshVisuals();
    return;
  }

  if (paused) return;

  switch (event.key) {
    case 'ArrowLeft':
      state = applyCommand(state, { type: 'MOVE', dx: -1, dy: 0 });
      break;
    case 'ArrowRight':
      state = applyCommand(state, { type: 'MOVE', dx: 1, dy: 0 });
      break;
    case 'ArrowUp':
      state = applyCommand(state, { type: 'MOVE', dx: 0, dy: -1 });
      break;
    case 'ArrowDown':
      state = applyCommand(state, { type: 'MOVE', dx: 0, dy: 1 });
      break;
    case ' ':
      state = applyCommand(state, { type: 'HARD_DROP' });
      break;
    case 'Shift':
      softDropHeld = true;
      break;
    default: {
      const rotation = ROTATE_KEYS[event.key.toLowerCase()];
      if (rotation) state = applyCommand(state, { type: 'ROTATE', axis: rotation.axis, direction: rotation.direction });
    }
  }
  refreshVisuals();
});

window.addEventListener('keyup', (event) => {
  if (event.key === 'Shift') softDropHeld = false;
});

// --- 게임 루프 ---
let lastTimeMs = performance.now();

function animate(nowMs: number): void {
  requestAnimationFrame(animate);
  const elapsedMs = nowMs - lastTimeMs;
  lastTimeMs = nowMs;

  if (!paused && state.phase === 'PLAYING') {
    const effectiveElapsedMs = softDropHeld ? elapsedMs * SOFT_DROP_MULTIPLIER : elapsedMs;
    state = tick(state, effectiveElapsedMs);
    refreshVisuals();
  }

  renderer.render(scene, camera);
}
requestAnimationFrame(animate);
refreshVisuals();
