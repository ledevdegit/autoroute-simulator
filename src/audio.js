export class AudioSystem {
  constructor() {
    this.context = null;
    this.master = null;
    this.engine = null;
    this.engineGain = null;
    this.windGain = null;
    this.tireGain = null;
    this.siren = null;
    this.sirenGain = null;
    this.noiseBuffer = null;
    this.muted = false;
  }

  async init() {
    if (this.context) {
      await this.context.resume();
      return;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    this.context = new AudioContext();
    this.master = this.context.createGain();
    this.master.gain.value = 0.42;
    this.master.connect(this.context.destination);
    this.noiseBuffer = this.createNoiseBuffer();

    const engineFilter = this.context.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    this.engineGain = this.context.createGain();
    this.engineGain.gain.value = 0;
    this.engine = this.context.createOscillator();
    this.engine.type = 'sawtooth';
    this.engine.frequency.value = 55;
    this.engine.connect(engineFilter);
    engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engine.start();

    const wind = this.context.createBufferSource();
    wind.buffer = this.noiseBuffer;
    wind.loop = true;
    const windFilter = this.context.createBiquadFilter();
    windFilter.type = 'highpass';
    windFilter.frequency.value = 500;
    this.windGain = this.context.createGain();
    this.windGain.gain.value = 0;
    wind.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    wind.start();

    const tires = this.context.createBufferSource();
    tires.buffer = this.noiseBuffer;
    tires.loop = true;
    const tireFilter = this.context.createBiquadFilter();
    tireFilter.type = 'bandpass';
    tireFilter.frequency.value = 1100;
    this.tireGain = this.context.createGain();
    this.tireGain.gain.value = 0;
    tires.connect(tireFilter);
    tireFilter.connect(this.tireGain);
    this.tireGain.connect(this.master);
    tires.start();

    this.siren = this.context.createOscillator();
    this.siren.type = 'triangle';
    this.siren.frequency.value = 720;
    this.sirenGain = this.context.createGain();
    this.sirenGain.gain.value = 0;
    this.siren.connect(this.sirenGain);
    this.sirenGain.connect(this.master);
    this.siren.start();
  }

  createNoiseBuffer() {
    const length = this.context.sampleRate * 2;
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let index = 0; index < length; index += 1) {
      const white = Math.random() * 2 - 1;
      last = last * 0.82 + white * 0.18;
      data[index] = last;
    }
    return buffer;
  }

  update({ speed = 0, rpm = 800, throttle = 0, emergency = null, raining = false }) {
    if (!this.context || !this.engine) return;
    const now = this.context.currentTime;
    const velocity = Math.min(speed / 33, 1.4);
    this.engine.frequency.setTargetAtTime(48 + rpm * 0.055 + throttle * 22, now, 0.06);
    this.engineGain.gain.setTargetAtTime(0.055 + throttle * 0.075 + velocity * 0.025, now, 0.08);
    this.windGain.gain.setTargetAtTime(velocity * velocity * 0.12 + (raining ? 0.035 : 0), now, 0.15);
    this.tireGain.gain.setTargetAtTime(velocity * 0.035 + (speed > 0.5 ? 0.008 : 0), now, 0.1);
    if (emergency && emergency.distance < 150) {
      const proximity = Math.max(0, 1 - emergency.distance / 150);
      const type = emergency.emergency.type;
      const base = type === 'pompiers' ? 540 : type === 'samu' ? 820 : 690;
      this.siren.frequency.setTargetAtTime(base + Math.sin(now * (type === 'pompiers' ? 5 : 7)) * 170, now, 0.04);
      this.sirenGain.gain.setTargetAtTime(proximity * 0.12, now, 0.08);
    } else this.sirenGain.gain.setTargetAtTime(0, now, 0.12);
  }

  horn() {
    if (!this.context) return;
    const now = this.context.currentTime;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    gain.connect(this.master);
    [350, 440].forEach((frequency) => {
      const oscillator = this.context.createOscillator();
      oscillator.type = 'square';
      oscillator.frequency.value = frequency;
      oscillator.connect(gain);
      oscillator.start(now);
      oscillator.stop(now + 0.56);
    });
  }

  collision(intensity = 1) {
    if (!this.context || !this.noiseBuffer) return;
    const now = this.context.currentTime;
    const source = this.context.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 280;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(Math.min(0.35, 0.12 * intensity), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(now);
    source.stop(now + 0.36);
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.context) this.master.gain.setTargetAtTime(muted ? 0 : 0.42, this.context.currentTime, 0.05);
  }
}
