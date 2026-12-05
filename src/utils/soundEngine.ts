// 音声ファイル不要・Web Audio APIでガラス音・ビート音・シャッター音を生成し、動画録画ストリームにも直接焼き込むエンジン

class SoundEngine {
  private ctx: AudioContext | null = null;
  private recordDest: MediaStreamAudioDestinationNode | null = null;
  private speakerGain: GainNode | null = null;
  private recordGain: GainNode | null = null;

  public enabled = false;
  public isRecordingAudio = false;

  private ensureGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      this.ctx = new AudioCtx();
      this.speakerGain = this.ctx.createGain();
      this.speakerGain.connect(this.ctx.destination);

      if (this.ctx.createMediaStreamDestination) {
        this.recordDest = this.ctx.createMediaStreamDestination();
        this.recordGain = this.ctx.createGain();
        this.recordGain.connect(this.recordDest);
      }
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (this.speakerGain && this.ctx) {
      this.speakerGain.gain.setValueAtTime(this.enabled ? 1 : 0, this.ctx.currentTime);
    }
    if (this.recordGain && this.ctx) {
      this.recordGain.gain.setValueAtTime(this.isRecordingAudio ? 1 : 0, this.ctx.currentTime);
    }

    return this.ctx;
  }

  private connectOutput(node: AudioNode) {
    if (this.speakerGain) node.connect(this.speakerGain);
    if (this.recordGain) node.connect(this.recordGain);
  }

  // 動画録画用の音声トラックを取得（音ハメ焼き込み用）
  public startRecordingAudio(enableBeatMix: boolean): MediaStreamTrack | null {
    this.isRecordingAudio = enableBeatMix;
    const ctx = this.ensureGraph();
    if (!ctx || !this.recordDest || !enableBeatMix) return null;
    const tracks = this.recordDest.stream.getAudioTracks();
    return tracks.length > 0 ? tracks[0] : null;
  }

  public stopRecordingAudio() {
    this.isRecordingAudio = false;
    if (this.recordGain && this.ctx) {
      this.recordGain.gain.setValueAtTime(0, this.ctx.currentTime);
    }
  }

  public playBeep(freq = 980) {
    if (!this.enabled) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.35, now + 0.045);

    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(gain);
    if (this.speakerGain) gain.connect(this.speakerGain);

    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playGlassShake(strength = 1) {
    if (!this.enabled && !this.isRecordingAudio) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;

    const now = ctx.currentTime;
    const clampedStrength = Math.min(1.5, Math.max(0.4, strength));

    const duration = 0.55;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i++) {
      const env = Math.sin((i / bufferSize) * Math.PI);
      const sparkle = Math.random() > 0.72 ? Math.random() * 2 - 1 : Math.random() * 0.3 - 0.15;
      data[i] = sparkle * env;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(3400, now);
    bandpass.frequency.exponentialRampToValueAtTime(4800, now + duration);
    bandpass.Q.value = 2.8;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.16 * clampedStrength, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(bandpass);
    bandpass.connect(noiseGain);
    this.connectOutput(noiseGain);
    noise.start(now);

    [2640, 3960].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.04);

      g.gain.setValueAtTime(0.03 * clampedStrength, now + idx * 0.04);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 0.42 + idx * 0.05);

      osc.connect(g);
      this.connectOutput(g);
      osc.start(now + idx * 0.04);
      osc.stop(now + 0.48 + idx * 0.05);
    });
  }

  public playShutter() {
    if (!this.enabled && !this.isRecordingAudio) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;

    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.085);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.22));
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1850;
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    src.connect(filter);
    filter.connect(gain);
    this.connectOutput(gain);
    src.start(now);
  }

  // 高速切り替え時の「音ハメ（シャッター音＋重低音ビート＋ガラス共鳴）」
  public playBeatShutter(stepIndex: number) {
    if (!this.enabled && !this.isRecordingAudio) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;

    // 1. キレのあるメカニカルシャッター音
    this.playShutter();

    const now = ctx.currentTime;
    const isAccent = stepIndex % 4 === 0;

    // 2. 重低音キックビート（ドパガキ動画風の心地よいリズム感）
    const kickOsc = ctx.createOscillator();
    const kickGain = ctx.createGain();
    kickOsc.type = 'sine';
    kickOsc.frequency.setValueAtTime(isAccent ? 145 : 115, now);
    kickOsc.frequency.exponentialRampToValueAtTime(36, now + 0.11);

    kickGain.gain.setValueAtTime(isAccent ? 0.34 : 0.2, now);
    kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    kickOsc.connect(kickGain);
    this.connectOutput(kickGain);
    kickOsc.start(now);
    kickOsc.stop(now + 0.13);

    // 3. 4拍ごとのアクセントでガラスの「チリン」高音を鳴らす
    if (isAccent) {
      const bellOsc = ctx.createOscillator();
      const bellGain = ctx.createGain();
      bellOsc.type = 'sine';
      bellOsc.frequency.setValueAtTime(3120, now);
      bellGain.gain.setValueAtTime(0.045, now);
      bellGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.25);

      bellOsc.connect(bellGain);
      this.connectOutput(bellGain);
      bellOsc.start(now);
      bellOsc.stop(now + 0.26);
    }
  }
}

export const soundEngine = new SoundEngine();