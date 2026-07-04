import * as THREE from 'three';
import { WELL_WORLD_DEPTH, WELL_WORLD_HEIGHT } from './coords';

export function createScene(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0f14);
  return scene;
}

/**
 * 우물 위 고정 시점 + 약한 원근 (PRD 3장 깊이 인식 요구사항의 카메라 조건).
 * 근거 없는 초기 제안값이며 튜닝 대상 — 너무 가파르면(거의 수직) 입구 근처 조각이 비스듬하고
 * 과하게 커 보여 오히려 깊이 판단이 어려워지므로, 완만한 부감 각도를 기본값으로 삼는다.
 */
export function createCamera(aspect: number): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(50, aspect, 0.1, 100);
  camera.position.set(0, WELL_WORLD_HEIGHT * 0.95, WELL_WORLD_DEPTH * 1.7);
  camera.lookAt(0, WELL_WORLD_HEIGHT * 0.3, 0);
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
