import { WELL_D, WELL_H, WELL_W } from '../core/config';

// 게임 좌표계(core/grid)와 Three.js 월드 좌표계(Y-up)를 잇는 유일한 변환 지점.
// 다른 render 코드는 이 함수만 사용하고 직접 좌표를 계산하지 않는다 (claude.md 부록 "축 혼동" 경고 대응).
//
// 게임 좌표: x=가로(0~WELL_W-1), y=세로(0~WELL_D-1), z=깊이/낙하축(0=바닥, WELL_H-1=입구)
// Three.js 좌표: game.z(낙하축) -> three.y(위), game.x -> three.x, game.y -> three.z
// 우물 중심이 three.js의 (x=0, z=0)에 오도록 정렬한다.

export const CELL_SIZE = 1;

export function gridToWorld(x: number, y: number, z: number): [number, number, number] {
  const worldX = (x - (WELL_W - 1) / 2) * CELL_SIZE;
  const worldY = z * CELL_SIZE;
  const worldZ = (y - (WELL_D - 1) / 2) * CELL_SIZE;
  return [worldX, worldY, worldZ];
}

export const WELL_WORLD_WIDTH = WELL_W * CELL_SIZE;
export const WELL_WORLD_DEPTH = WELL_D * CELL_SIZE;
export const WELL_WORLD_HEIGHT = WELL_H * CELL_SIZE;
export const WELL_FLOOR_Y = -CELL_SIZE / 2;
