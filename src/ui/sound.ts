// Web Audio로 합성한 효과음 — 별도 에셋 파일 없이 오실레이터로 짧은 비프음을 만든다.
// 주파수/길이/파형은 근거 없는 임의 선택이며 튜닝 대상이다.
// ui 레이어 전용 모듈: core는 이 파일을 알지 못한다 (core는 브라우저 API에 의존하지 않음).

const MASTER_GAIN = 0.15;

export class SoundEngine {
  private readonly context: AudioContext;

  constructor() {
    this.context = new AudioContext();
  }

  /** AudioContext는 사용자 제스처(예: 시작 버튼 클릭) 이후에만 재생 가능하므로 그 시점에 호출한다. */
  resume(): void {
    if (this.context.state === 'suspended') void this.context.resume();
  }

  private beep(freq: number, durationMs: number, type: OscillatorType, gain: number): void {
    const now = this.context.currentTime;
    const durationSec = durationMs / 1000;

    const oscillator = this.context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(freq, now);

    const gainNode = this.context.createGain();
    gainNode.gain.setValueAtTime(gain, now);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    oscillator.connect(gainNode);
    gainNode.connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + durationSec);
  }

  playMove(): void {
    this.beep(220, 40, 'square', MASTER_GAIN * 0.5);
  }

  playRotate(): void {
    this.beep(440, 60, 'triangle', MASTER_GAIN * 0.7);
  }

  playHardDrop(): void {
    this.beep(120, 120, 'sawtooth', MASTER_GAIN);
  }

  /** 동시 클리어 층 수만큼 짧은 상승 아르페지오를 울린다. */
  playClear(layerCount: number): void {
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    const count = Math.min(layerCount, notes.length);
    for (let i = 0; i < count; i++) {
      const note = notes[i]!;
      setTimeout(() => this.beep(note, 120, 'sine', MASTER_GAIN * 0.8), i * 70);
    }
  }

  playGameOver(): void {
    this.beep(300, 200, 'sawtooth', MASTER_GAIN);
    setTimeout(() => this.beep(180, 300, 'sawtooth', MASTER_GAIN), 180);
  }
}
