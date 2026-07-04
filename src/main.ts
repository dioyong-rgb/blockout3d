// 1단계는 core 로직만 존재한다. 렌더링은 2단계에서 구현한다.
const app = document.querySelector<HTMLDivElement>('#app');
if (app) {
  app.textContent = 'Blockout3D — 1단계(코어 로직) 완료, 렌더링은 2단계에서 구현 예정';
}
