// Short sounds made from scratch, so there is nothing to download. Off until asked for.

export class Sound {
  on = false;

  toggle() {
    this.on = !this.on;
    if (this.on) {
      this.audio ??= new AudioContext();
      this.audio.resume();
      this.play('click');
    }
    return this.on;
  }

  play(name) {
    if (this.on) SOUNDS[name](this);
  }

  tone(from, to, seconds, volume, type = 'sine', delay = 0) {
    const { audio } = this;
    const at = audio.currentTime + delay;
    const wave = new OscillatorNode(audio, { type, frequency: from });
    const level = new GainNode(audio, { gain: 0 });
    wave.frequency.exponentialRampToValueAtTime(to, at + seconds);
    level.gain.setValueAtTime(volume, at);
    level.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    wave.connect(level).connect(audio.destination);
    wave.start(at);
    wave.stop(at + seconds);
  }

  noise(seconds, volume, pitch, delay = 0) {
    const { audio } = this;
    const at = audio.currentTime + delay;
    const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * seconds), audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 4;
    const source = new AudioBufferSourceNode(audio, { buffer });
    const filter = new BiquadFilterNode(audio, { type: 'bandpass', frequency: pitch, Q: 0.9 });
    source.connect(filter).connect(new GainNode(audio, { gain: volume })).connect(audio.destination);
    source.start(at);
  }
}

const SOUNDS = {
  click: (s) => { s.noise(0.03, 0.9, 2600); s.tone(190, 90, 0.05, 0.16); },
  join: (s) => { s.noise(0.025, 0.5, 4200); s.tone(520, 700, 0.07, 0.05); },
  loose: (s) => s.tone(420, 260, 0.08, 0.05),
  surge: (s) => { s.noise(0.32, 1.1, 900); s.tone(120, 118, 0.32, 0.2, 'sawtooth'); },
  snap: (s) => { s.noise(0.05, 2, 1500); s.tone(150, 45, 0.16, 0.5); },
  beep: (s) => s.tone(1900, 1890, 0.05, 0.05, 'square'),
  done: (s) => { s.tone(523, 523, 0.5, 0.08); s.tone(784, 784, 0.7, 0.07, 'sine', 0.1); },
};
