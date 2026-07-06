import * as THREE from 'three';
import { PieceSet, SOFT_DROP_MULTIPLIER, WELL_H } from './core/config';
import { GameState, PlayerCommand, applyCommand, createInitialState, spawnPiece, tick } from './core/game';
import { Axis, PieceKind } from './core/piece';
import { attachRotateButton, attachWellPointerControls } from './input/touch';
import { colorForDepth, createBlockLayers, updateBlockLayers } from './render/blocks';
import { createNextPreview, renderNextPreview, resizeNextPreview, updateNextPreview } from './render/nextPreview';
import { updatePieceMeshes } from './render/piece';
import { addLights, createCamera, createScene } from './render/scene';
import { createWell } from './render/well';
import { SoundEngine } from './ui/sound';

// 3단계(게임 루프): 키보드로 데스크톱에서 1게임을 완주할 수 있게 한다 (PRD 4.1).
// 4단계(터치 입력): 스와이프 이동/하드 드롭 + 회전 버튼 (PRD 4.2, 사용자가 A/B안 비교 후 버튼 방식 선택).
// 5단계(UI): 사이드바 HUD, 다음 조각 3D 미리보기, 경과 시간/최고 점수(localStorage),
//            타이틀 화면, 레이어 클리어 플래시, 합성음, 게임오버 요약 — 전부 ui 레이어.
// 6단계(PWA/배포): 서비스 워커 등록 — 개발 서버(HMR)와 충돌하지 않도록 프로덕션 빌드에서만 등록한다.

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // 등록 실패는 치명적이지 않다 — 오프라인 캐시만 동작하지 않을 뿐 게임 자체는 정상 동작한다.
    });
  });
}

const HIGH_SCORE_STORAGE_KEY = 'blockout3d:highScore';

const canvasEl = document.querySelector<HTMLCanvasElement>('#render-canvas');
const wellPanelEl = document.querySelector<HTMLDivElement>('#well-panel');
const overlayEl = document.querySelector<HTMLDivElement>('#overlay');
const clearFlashEl = document.querySelector<HTMLDivElement>('#clear-flash');
const nextCanvasEl = document.querySelector<HTMLCanvasElement>('#next-canvas');
const colorLegendEl = document.querySelector<HTMLDivElement>('#color-legend');
const statLevelEl = document.querySelector<HTMLDivElement>('#stat-level');
const statBlocksEl = document.querySelector<HTMLDivElement>('#stat-blocks');
const statLinesEl = document.querySelector<HTMLDivElement>('#stat-lines');
const statTimeEl = document.querySelector<HTMLDivElement>('#stat-time');
const statScoreEl = document.querySelector<HTMLDivElement>('#stat-score');
const statHighScoreEl = document.querySelector<HTMLDivElement>('#stat-high-score');
const titleScreenEl = document.querySelector<HTMLDivElement>('#title-screen');
const startButtonEl = document.querySelector<HTMLButtonElement>('#start-button');
const modeSelectEl = document.querySelector<HTMLDivElement>('#mode-select');
const titleHighScoreValueEl = document.querySelector<HTMLSpanElement>('#title-high-score-value');
if (
  !canvasEl || !wellPanelEl || !overlayEl || !clearFlashEl || !nextCanvasEl || !colorLegendEl ||
  !statLevelEl || !statBlocksEl || !statLinesEl || !statTimeEl || !statScoreEl || !statHighScoreEl ||
  !titleScreenEl || !startButtonEl || !modeSelectEl || !titleHighScoreValueEl
) {
  throw new Error('필수 DOM 요소를 찾을 수 없습니다.');
}
const canvas: HTMLCanvasElement = canvasEl;
const wellPanel: HTMLDivElement = wellPanelEl;
const overlay: HTMLDivElement = overlayEl;
const clearFlash: HTMLDivElement = clearFlashEl;
const nextCanvas: HTMLCanvasElement = nextCanvasEl;
const colorLegend: HTMLDivElement = colorLegendEl;
const statLevel: HTMLDivElement = statLevelEl;
const statBlocks: HTMLDivElement = statBlocksEl;
const statLines: HTMLDivElement = statLinesEl;
const statTime: HTMLDivElement = statTimeEl;
const statScore: HTMLDivElement = statScoreEl;
const statHighScore: HTMLDivElement = statHighScoreEl;
const titleScreen: HTMLDivElement = titleScreenEl;
const startButton: HTMLButtonElement = startButtonEl;
const modeSelect: HTMLDivElement = modeSelectEl;
const titleHighScoreValue: HTMLSpanElement = titleHighScoreValueEl;

function formatNumber(value: number): string {
  return value.toLocaleString('ko-KR');
}

function formatTime(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

// 좌측 색상 범례 — 실제 블록 깊이별 색상(render/blocks.ts의 colorForDepth)을 그대로 재사용해,
// 장식용 임의 색상이 아니라 "이 색 = 이 깊이"를 뜻하는 범례가 되게 한다. 깊이는 변하지 않으므로 정적으로 한 번만 그린다.
for (let z = WELL_H - 1; z >= 0; z--) {
  const bar = document.createElement('div');
  bar.className = 'color-bar';
  bar.style.background = `#${colorForDepth(z).getHexString()}`;
  colorLegend.appendChild(bar);
}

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

const camera = createCamera(1);
const nextPreview = createNextPreview(nextCanvas);

function resize(): void {
  const width = wellPanel.clientWidth;
  const height = wellPanel.clientHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);

  const nextSize = nextCanvas.clientWidth;
  if (nextSize > 0) resizeNextPreview(nextPreview, nextSize, nextSize);
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', resize);
resize();

// --- 게임 상태 ---
// 타이틀 화면은 별도 플래그 없이 core의 'READY' phase를 그대로 활용한다 — beginGame()으로
// spawnPiece를 호출하기 전까지는 phase가 READY라 tick()/runCommand()가 자연스럽게 아무 것도 하지 않는다.
let state: GameState = createInitialState('FLAT', Date.now());
let currentPieceSet: PieceSet = 'FLAT';
let paused = false;
let softDropHeld = false;
let elapsedPlayMs = 0;
let highScore = Number(localStorage.getItem(HIGH_SCORE_STORAGE_KEY) ?? 0);
let lastPreviewedNext: PieceKind | null = null;
let lastLinesClearedSeen = 0;
let gameOverSoundPlayed = false;

const sound = new SoundEngine();

titleHighScoreValue.textContent = formatNumber(highScore);

// 화면 회전 잠금 시도 — 설치된(standalone) PWA의 전체화면 컨텍스트가 아니면 대부분 거부되므로
// 실패해도 무시한다. 모든 환경에서 동작하는 대체 수단은 index.html의 #rotate-prompt CSS 안내다.
function tryLockPortrait(): void {
  const orientation = screen.orientation as ScreenOrientation & { lock?: (type: string) => Promise<void> };
  orientation.lock?.('portrait').catch(() => {
    // 지원하지 않거나 거부된 경우 조용히 무시 — #rotate-prompt가 대체 안내를 담당한다.
  });
}

function beginGame(): void {
  tryLockPortrait();
  state = spawnPiece(createInitialState(currentPieceSet, Date.now()));
  paused = false;
  elapsedPlayMs = 0;
  lastLinesClearedSeen = 0;
  gameOverSoundPlayed = false;
  titleScreen.classList.add('hidden');
  refreshVisuals();
}

function triggerClearFlash(): void {
  clearFlash.classList.remove('flash');
  void clearFlash.offsetWidth; // 리플로우를 강제해 같은 클래스를 다시 붙여도 애니메이션이 재시작되게 한다.
  clearFlash.classList.add('flash');
}

function refreshVisuals(): void {
  updateBlockLayers(blockLayers, state.grid);
  updatePieceMeshes(currentPieceGroup, ghostGroup, state.grid, state.current);

  if (state.linesCleared > lastLinesClearedSeen) {
    const justCleared = state.linesCleared - lastLinesClearedSeen;
    lastLinesClearedSeen = state.linesCleared;
    triggerClearFlash();
    sound.playClear(justCleared);
  }

  if (state.next !== lastPreviewedNext) {
    updateNextPreview(nextPreview, state.next);
    renderNextPreview(nextPreview);
    lastPreviewedNext = state.next;
  }

  if (state.score > highScore) {
    highScore = state.score;
    localStorage.setItem(HIGH_SCORE_STORAGE_KEY, String(highScore));
  }

  statLevel.textContent = formatNumber(state.level);
  statBlocks.textContent = formatNumber(state.piecesPlaced);
  statLines.textContent = formatNumber(state.linesCleared);
  statTime.textContent = formatTime(elapsedPlayMs);
  statScore.textContent = formatNumber(state.score);
  statHighScore.textContent = formatNumber(highScore);

  if (state.phase === 'GAME_OVER') {
    if (!gameOverSoundPlayed) {
      sound.playGameOver();
      gameOverSoundPlayed = true;
    }
    const isNewHighScore = state.score > 0 && state.score === highScore;
    overlay.innerHTML = `게임 오버${isNewHighScore ? ' — 신기록!' : ''}<div class="sub">점수: ${formatNumber(state.score)} · 최고 점수: ${formatNumber(highScore)}<br/>라인: ${formatNumber(state.linesCleared)} · 조각: ${formatNumber(state.piecesPlaced)} · 시간: ${formatTime(elapsedPlayMs)}<br/>Enter로 재시작</div>`;
    overlay.classList.add('visible');
  } else if (paused) {
    overlay.innerHTML = `일시정지<div class="sub">P를 눌러 계속</div>`;
    overlay.classList.add('visible');
  } else {
    overlay.classList.remove('visible');
  }
}

// --- 타이틀 화면 ---
for (const button of Array.from(modeSelect.querySelectorAll<HTMLButtonElement>('button[data-piece-set]'))) {
  button.addEventListener('click', () => {
    currentPieceSet = button.dataset.pieceSet as PieceSet;
    for (const other of Array.from(modeSelect.querySelectorAll<HTMLButtonElement>('button'))) {
      other.classList.toggle('selected', other === button);
    }
  });
}

startButton.addEventListener('click', () => {
  sound.resume();
  beginGame();
});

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

// 키보드/터치 공통 커맨드 실행 경로 — 일시정지/게임오버/타이틀 중에는 무시한다.
// applyCommand는 커맨드가 거부되면 원래 state 참조를 그대로 반환하므로, 참조 비교로 성공 여부를 판단해 사운드를 재생한다.
function runCommand(command: PlayerCommand): void {
  if (paused || state.phase !== 'PLAYING') return;
  const previous = state;
  state = applyCommand(state, command);
  if (state !== previous) {
    if (command.type === 'MOVE') sound.playMove();
    else if (command.type === 'ROTATE') sound.playRotate();
    else if (command.type === 'HARD_DROP') sound.playHardDrop();
  }
  refreshVisuals();
}

window.addEventListener('keydown', (event) => {
  if (GAME_KEYS.has(event.key)) event.preventDefault();

  if (state.phase === 'READY') {
    if (event.key === 'Enter') {
      sound.resume();
      beginGame();
    }
    return;
  }

  if (state.phase === 'GAME_OVER') {
    if (event.key === 'Enter') beginGame();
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
      runCommand({ type: 'MOVE', dx: -1, dy: 0 });
      break;
    case 'ArrowRight':
      runCommand({ type: 'MOVE', dx: 1, dy: 0 });
      break;
    case 'ArrowUp':
      runCommand({ type: 'MOVE', dx: 0, dy: -1 });
      break;
    case 'ArrowDown':
      runCommand({ type: 'MOVE', dx: 0, dy: 1 });
      break;
    case ' ':
      runCommand({ type: 'HARD_DROP' });
      break;
    case 'Shift':
      softDropHeld = true;
      break;
    default: {
      const rotation = ROTATE_KEYS[event.key.toLowerCase()];
      if (rotation) runCommand({ type: 'ROTATE', axis: rotation.axis, direction: rotation.direction });
    }
  }
});

window.addEventListener('keyup', (event) => {
  if (event.key === 'Shift') softDropHeld = false;
});

// --- 터치 입력 (모바일, PRD 4.2) ---
const rotateButtonsQuery = document.querySelector<HTMLDivElement>('#rotate-buttons');
if (!rotateButtonsQuery) throw new Error('필수 DOM 요소를 찾을 수 없습니다.');
const rotateButtonsEl: HTMLDivElement = rotateButtonsQuery;

attachWellPointerControls(canvas, {
  onMove: (dx, dy) => runCommand({ type: 'MOVE', dx, dy }),
  onHardDrop: () => runCommand({ type: 'HARD_DROP' }),
});

for (const button of Array.from(rotateButtonsEl.querySelectorAll<HTMLButtonElement>('button[data-axis]'))) {
  const axis = button.dataset.axis as Axis;
  attachRotateButton(button, axis, (rotAxis, direction) => runCommand({ type: 'ROTATE', axis: rotAxis, direction }));
}

// --- 게임 루프 ---
let lastTimeMs = performance.now();

function animate(nowMs: number): void {
  requestAnimationFrame(animate);
  const elapsedMs = nowMs - lastTimeMs;
  lastTimeMs = nowMs;

  if (!paused && state.phase === 'PLAYING') {
    elapsedPlayMs += elapsedMs;
    const effectiveElapsedMs = softDropHeld ? elapsedMs * SOFT_DROP_MULTIPLIER : elapsedMs;
    state = tick(state, effectiveElapsedMs);
    refreshVisuals();
  }

  renderer.render(scene, camera);
}
requestAnimationFrame(animate);
refreshVisuals();
