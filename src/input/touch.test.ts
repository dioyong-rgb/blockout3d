import { describe, expect, it } from 'vitest';
import { classifySwipe } from './touch';
import { FLICK_MIN_VELOCITY_PX_PER_MS, SWIPE_MIN_DISTANCE_PX } from './touchConfig';

describe('classifySwipe', () => {
  it('임계 거리 미만이면 아무 동작도 아니다', () => {
    expect(classifySwipe(2, 2, 100)).toBeNull();
  });

  it('가로 이동이 우세하면 수평 이동으로 분류한다 (오른쪽)', () => {
    expect(classifySwipe(SWIPE_MIN_DISTANCE_PX + 10, 3, 100)).toEqual({ type: 'MOVE', dx: 1, dy: 0 });
  });

  it('가로 이동이 우세하면 수평 이동으로 분류한다 (왼쪽)', () => {
    expect(classifySwipe(-(SWIPE_MIN_DISTANCE_PX + 10), -3, 100)).toEqual({ type: 'MOVE', dx: -1, dy: 0 });
  });

  it('위로 스와이프하면 dy=-1 이동으로 분류한다', () => {
    expect(classifySwipe(0, -(SWIPE_MIN_DISTANCE_PX + 10), 200)).toEqual({ type: 'MOVE', dx: 0, dy: -1 });
  });

  it('느린 아래 스와이프는 한 칸 이동으로 분류한다', () => {
    const distance = SWIPE_MIN_DISTANCE_PX + 10;
    const slowDurationMs = distance / (FLICK_MIN_VELOCITY_PX_PER_MS / 2);
    expect(classifySwipe(0, distance, slowDurationMs)).toEqual({ type: 'MOVE', dx: 0, dy: 1 });
  });

  it('빠른 아래 플릭은 하드 드롭으로 분류한다', () => {
    const distance = SWIPE_MIN_DISTANCE_PX + 10;
    const fastDurationMs = distance / (FLICK_MIN_VELOCITY_PX_PER_MS * 2);
    expect(classifySwipe(0, distance, fastDurationMs)).toEqual({ type: 'HARD_DROP' });
  });
});
