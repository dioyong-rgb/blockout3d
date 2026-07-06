import * as THREE from 'three';
import { WELL_FLOOR_Y, WELL_WORLD_DEPTH, WELL_WORLD_HEIGHT } from './coords';

export function createScene(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0f14);
  return scene;
}

/**
 * 우물 정중앙 바로 위에서 수직으로 내려다보는 탑뷰 (PRD 3장 깊이 인식 요구사항의 카메라 조건).
 * 사용자 요청으로 기존 "완만한 부감 각도"에서 순수 탑뷰로 변경 — 참고 레퍼런스 디자인 이미지와 일치시킨다.
 * 카메라가 진짜 수직으로 내려다보면 Three.js의 lookAt이 up 벡터를 기준으로 롤(roll)을
 * 정하지 못해 화면이 회전해버릴 수 있어, up을 명시적으로 지정한다.
 */
export function createCamera(aspect: number): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(50, aspect, 0.1, 100);
  camera.position.set(0, WELL_FLOOR_Y + WELL_WORLD_HEIGHT * 1.8, 0);
  camera.up.set(0, 0, -1);
  camera.lookAt(0, WELL_FLOOR_Y, 0);
  return camera;
}

export function addLights(scene: THREE.Scene): void {
  // 최신 Three.js는 물리 기반 조도 단위를 쓰므로, 예전 버전 기준값(0.x대)으로는 큐브 색이 거의 안 보인다.
  scene.add(new THREE.AmbientLight(0xffffff, 2.2));

  const directional = new THREE.DirectionalLight(0xffffff, 2.5);
  directional.position.set(WELL_WORLD_DEPTH, WELL_WORLD_HEIGHT * 2, WELL_WORLD_DEPTH);
  scene.add(directional);
}

/** 축 방향 디버그 표시 (부록 "축 혼동" 경고 대응) — 빨강=X, 초록=Y(Three)=z(game, 낙하축), 파랑=Z(Three)=y(game). */
export function createDebugAxes(): THREE.AxesHelper {
  return new THREE.AxesHelper(WELL_WORLD_HEIGHT * 0.6);
}
