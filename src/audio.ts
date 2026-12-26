// Synthesised sound effects (Web Audio). No audio files needed.
const STORAGE_KEY = "arrow-arena-muted";

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  muted = false;

  constructor() {
    try {
      this.muted = localStorage.getItem(STORAGE_KEY) === "1";
    } catch {
      this.muted = false;
    }
  }

  /** Call from a click or tap so the browser allows audio. */
  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem(STORAGE_KEY, this.muted ? "1" : "0");
    } catch {
      /* ignore */
    }
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.ctx.currentTime, 0.02);
    return this.muted;
  }

  private get ready(): boolean {
    return !!this.ctx && !!this.master && !this.muted;
  }

  private tone(
    freq: number,
    endFreq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    delay = 0,
  ): void {
    if (!this.ready || !this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  private noise(dur: number, vol: number, freq: number, q: number, delay = 0, type: BiquadFilterType = "bandpass"): void {
    if (!this.ready || !this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  /** Bow shot. Higher charge = brighter twang. */
  twang(charge: number, own: boolean): void {
    const v = own ? 0.5 : 0.26;
    const base = 150 + charge * 110;
    this.tone(base, base * 0.55, 0.16, "triangle", v);
    this.tone(base * 2.1, base * 1.2, 0.1, "sine", v * 0.4);
    this.noise(0.07, v * 0.5, 2400 + charge * 1600, 0.8);
  }

  /** Arrow hitting a wall. */
  thud(): void {
    this.noise(0.09, 0.3, 500, 1.2);
    this.tone(120, 70, 0.1, "sine", 0.35);
  }

  /** Arrow hitting an archer. */
  hit(ko: boolean): void {
    this.noise(0.08, 0.4, 900, 1);
    this.tone(260, 140, 0.1, "square", 0.2);
    if (ko) {
      this.tone(523, 523, 0.12, "triangle", 0.35, 0.02);
      this.tone(659, 659, 0.12, "triangle", 0.35, 0.1);
      this.tone(784, 784, 0.22, "triangle", 0.4, 0.18);
    }
  }

  /** Confirmation blip for your own hit marker. */
  hitmarker(): void {
    this.tone(980, 1320, 0.06, "square", 0.16);
  }

  /** You got hit. */
  hurt(): void {
    this.tone(240, 110, 0.18, "sawtooth", 0.3);
    this.noise(0.12, 0.3, 420, 1);
  }

  /** You got knocked out. */
  knockedOut(): void {
    this.tone(420, 180, 0.4, "triangle", 0.35);
    this.tone(300, 120, 0.5, "sine", 0.3, 0.1);
  }

  /** New round horn. */
  roundStart(): void {
    this.tone(392, 392, 0.16, "triangle", 0.32);
    this.tone(523, 523, 0.16, "triangle", 0.32, 0.14);
    this.tone(659, 659, 0.3, "triangle", 0.36, 0.28);
  }

  /** Round end fanfare. */
  roundEnd(): void {
    this.tone(659, 659, 0.14, "triangle", 0.32);
    this.tone(523, 523, 0.14, "triangle", 0.32, 0.13);
    this.tone(392, 392, 0.3, "triangle", 0.34, 0.26);
  }

  /** Respawn whoosh. */
  respawn(): void {
    this.tone(340, 760, 0.22, "sine", 0.28);
    this.tone(680, 1020, 0.18, "triangle", 0.16, 0.08);
  }

  /** UI tap. */
  click(): void {
    this.tone(620, 880, 0.07, "triangle", 0.25);
  }

  /** Countdown tick during the last seconds. */
  tick(): void {
    this.tone(880, 880, 0.05, "square", 0.12);
  }

  /** Shot sound for a weapon kind. Bows twang, guns pop, rockets whoosh. */
  shoot(kind: string, own: boolean): void {
    const v = own ? 0.42 : 0.2;
    switch (kind) {
      case "arrow":
      case "bolt":
        this.twang(0.8, own);
        return;
      case "rocket":
      case "grenade":
      case "spike":
        this.noise(0.22, v * 0.8, 700, 0.7, 0, "lowpass");
        this.tone(180, 70, 0.22, "sawtooth", v * 0.7);
        return;
      case "flame":
        this.noise(0.07, v * 0.35, 1400, 0.5);
        return;
      case "orb":
        this.tone(520, 300, 0.14, "sine", v * 0.7);
        this.tone(780, 420, 0.1, "triangle", v * 0.35, 0.02);
        return;
      case "boomerang":
      case "chakram":
        this.noise(0.16, v * 0.5, 1900, 2.2);
        this.tone(340, 470, 0.12, "triangle", v * 0.4);
        return;
      case "pellet":
        this.noise(0.14, v, 1100, 0.6, 0, "lowpass");
        this.tone(140, 60, 0.14, "square", v * 0.5);
        return;
      case "knife":
      case "axe":
        this.noise(0.07, v * 0.6, 2600, 1.4);
        this.tone(620, 380, 0.06, "triangle", v * 0.4);
        return;
      default:
        // Bullets
        this.noise(0.06, v * 0.8, 1600, 0.8);
        this.tone(300, 120, 0.07, "square", v * 0.5);
    }
  }

  /** Melee swing whoosh. */
  swing(own: boolean): void {
    this.noise(0.12, own ? 0.3 : 0.14, 900, 1.6);
    this.tone(own ? 300 : 220, 160, 0.1, "sine", own ? 0.22 : 0.1);
  }

  /** Explosion boom. */
  boom(): void {
    this.noise(0.34, 0.5, 260, 0.6, 0, "lowpass");
    this.tone(130, 42, 0.34, "sawtooth", 0.36);
    this.tone(70, 36, 0.4, "sine", 0.34, 0.03);
  }

  /** Reflect ping. */
  reflect(): void {
    this.tone(880, 1320, 0.12, "triangle", 0.32);
    this.tone(1320, 1760, 0.1, "sine", 0.22, 0.06);
  }

  /** Skill activated. */
  skill(): void {
    this.tone(440, 880, 0.16, "triangle", 0.3);
    this.tone(660, 1100, 0.14, "sine", 0.2, 0.05);
  }

  /** Pickup collected: a bright rising chime. Health is a little softer than a power-up. */
  pickup(own: boolean, kind: string): void {
    const v = own ? 0.4 : 0.18;
    if (kind === "health") {
      this.tone(523, 784, 0.12, "sine", v);
      this.tone(659, 988, 0.14, "triangle", v * 0.8, 0.07);
      this.tone(784, 1175, 0.2, "sine", v * 0.7, 0.14);
    } else {
      this.tone(587, 880, 0.09, "triangle", v);
      this.tone(740, 1175, 0.09, "triangle", v, 0.06);
      this.tone(880, 1568, 0.2, "sine", v * 0.85, 0.12);
    }
  }

  /** Pickup dropped on the map: a soft sparkle so players look around. */
  spawnDing(): void {
    this.tone(1175, 1568, 0.1, "sine", 0.14);
    this.tone(1568, 1760, 0.12, "sine", 0.1, 0.07);
  }
}
