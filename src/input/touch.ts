import { Axis } from '../core/piece';
import { FLICK_MIN_VELOCITY_PX_PER_MS, LONG_PRESS_MS, SWIPE_MIN_DISTANCE_PX } from './touchConfig';

export type SwipeAction = { type: 'MOVE'; dx: number; dy: number } | { type: 'HARD_DROP' };

/**
 * 스와이프 종료 시점의 이동량/경과 시간으로 동작을 분류한다 (PRD 4.2).
 * 우세 축(가로/세로)을 먼저 판별하고, 아래 방향이면서 충분히 빠르면 하드 드롭으로 승격한다.
 */
export function classifySwipe(dx: number, dy: number, durationMs: number): SwipeAction | null {
  if (Math.abs(dx) < SWIPE_MIN_DISTANCE_PX && Math.abs(dy) < SWIPE_MIN_DISTANCE_PX) return null;

  if (Math.abs(dx) >= Math.abs(dy)) {
    return { type: 'MOVE', dx: dx > 0 ? 1 : -1, dy: 0 };
  }

  if (dy > 0) {
    const velocity = Math.abs(dy) / Math.max(durationMs, 1);
    if (velocity >= FLICK_MIN_VELOCITY_PX_PER_MS) return { type: 'HARD_DROP' };
    return { type: 'MOVE', dx: 0, dy: 1 };
  }

  return { type: 'MOVE', dx: 0, dy: -1 };
}

export interface WellPointerHandlers {
  onMove: (dx: number, dy: number) => void;
  onHardDrop: () => void;
}

interface PointerStart {
  x: number;
  y: number;
  timeMs: number;
  pointerId: number;
}

/**
 * 우물(캔버스) 영역의 포인터 이벤트를 스와이프(이동/하드 드롭)로 해석한다.
 * touch와 합성 mouse/click 이벤트 중복 문제를 피하기 위해 Pointer Events로 통일한다
 * (claude.md 부록: "터치와 클릭 이벤트 중복 발생" 경고 대응).
 */
export function attachWellPointerControls(element: HTMLElement, handlers: WellPointerHandlers): () => void {
  let start: PointerStart | null = null;

  const onPointerDown = (event: PointerEvent): void => {
    element.setPointerCapture(event.pointerId);
    start = { x: event.clientX, y: event.clientY, timeMs: performance.now(), pointerId: event.pointerId };
  };

  const onPointerUp = (event: PointerEvent): void => {
    if (!start || start.pointerId !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const durationMs = performance.now() - start.timeMs;
    start = null;

    const action = classifySwipe(dx, dy, durationMs);
    if (action?.type === 'MOVE') handlers.onMove(action.dx, action.dy);
    else if (action?.type === 'HARD_DROP') handlers.onHardDrop();
  };

  const onPointerCancel = (): void => {
    start = null;
  };

  element.addEventListener('pointerdown', onPointerDown);
  element.addEventListener('pointerup', onPointerUp);
  element.addEventListener('pointercancel', onPointerCancel);

  return () => {
    element.removeEventListener('pointerdown', onPointerDown);
    element.removeEventListener('pointerup', onPointerUp);
    element.removeEventListener('pointercancel', onPointerCancel);
  };
}

/** 하단 회전 버튼 하나에 탭 = 정방향, 길게 누르기 = 역방향 회전을 연결한다. */
export function attachRotateButton(
  element: HTMLElement,
  axis: Axis,
  onRotate: (axis: Axis, direction: 1 | -1) => void,
): () => void {
  let longPressTimer: ReturnType<typeof setTimeout> | null = null;
  let longPressFired = false;

  const clearTimer = (): void => {
    if (longPressTimer !== null) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
  };

  const onPointerDown = (event: PointerEvent): void => {
    event.preventDefault();
    element.setPointerCapture(event.pointerId);
    longPressFired = false;
    longPressTimer = setTimeout(() => {
      longPressFired = true;
      onRotate(axis, -1);
    }, LONG_PRESS_MS);
  };

  const onPointerUp = (): void => {
    clearTimer();
    if (!longPressFired) onRotate(axis, 1);
  };

  const onPointerCancel = (): void => {
    clearTimer();
  };

  // 길게 누르기 도중 모바일 브라우저의 컨텍스트 메뉴가 뜨면 pointerup이 씹혀 역방향 회전이 씹힐 수 있다.
  const onContextMenu = (event: Event): void => event.preventDefault();

  element.addEventListener('pointerdown', onPointerDown);
  element.addEventListener('pointerup', onPointerUp);
  element.addEventListener('pointercancel', onPointerCancel);
  element.addEventListener('contextmenu', onContextMenu);

  return () => {
    clearTimer();
    element.removeEventListener('pointerdown', onPointerDown);
    element.removeEventListener('pointerup', onPointerUp);
    element.removeEventListener('pointercancel', onPointerCancel);
    element.removeEventListener('contextmenu', onContextMenu);
  };
}
