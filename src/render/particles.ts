// Tiny particle system for hit sparks, dust, knockout puffs and respawn sparkles.
export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  drag: number;
  grow: number;
  ring: boolean;
  outline: boolean;
}

export class Particles {
  list: Particle[] = [];

  private add(p: Partial<Particle> & { x: number; y: number; color: string }): void {
    this.list.push({
      vx: 0,
      vy: 0,
      life: 0.4,
      max: 0.4,
      size: 4,
      drag: 3,
      grow: 0,
      ring: false,
      outline: true,
      ...p,
    });
  }

  /** Ring + sparks when an arrow hits someone. */
  hitSpark(x: number, y: number, color: string, big: boolean): void {
    this.add({ x, y, color: "#FFFFFF", size: 10, grow: 170, life: 0.26, max: 0.26, ring: true, outline: false });
    if (big) this.add({ x, y, color, size: 16, grow: 260, life: 0.36, max: 0.36, ring: true, outline: false });
    const n = big ? 12 : 7;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 90 + Math.random() * 190;
      this.add({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        color: i % 2 === 0 ? "#FFE066" : color,
        size: 3.5 + Math.random() * 3.5,
        life: 0.3 + Math.random() * 0.25,
        max: 0.55,
        drag: 5,
      });
    }
  }

  /** Small dust puffs at the feet while running. */
  dust(x: number, y: number): void {
    this.add({
      x: x + (Math.random() - 0.5) * 10,
      y: y + (Math.random() - 0.5) * 4,
      vx: (Math.random() - 0.5) * 24,
      vy: -8 - Math.random() * 14,
      color: "rgba(255,248,225,0.85)",
      size: 4 + Math.random() * 3,
      grow: 26,
      life: 0.32,
      max: 0.32,
      drag: 2,
      outline: false,
    });
  }

  /** Big soft puff when someone is knocked out. */
  poof(x: number, y: number, color: string): void {
    this.add({ x, y: y - 36, color: "#FFFFFF", size: 12, grow: 190, life: 0.32, max: 0.32, ring: true, outline: false });
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 120;
      this.add({
        x: x + Math.cos(a) * 12,
        y: y - 30 + Math.sin(a) * 12,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        color: i % 3 === 0 ? color : "rgba(255,255,255,0.95)",
        size: 7 + Math.random() * 7,
        grow: 32,
        life: 0.45 + Math.random() * 0.3,
        max: 0.75,
        drag: 3,
        outline: i % 3 === 0,
      });
    }
  }

  /** Golden sparkle ring when an archer respawns. */
  sparkle(x: number, y: number): void {
    this.add({ x, y: y - 30, color: "#FFE066", size: 16, grow: 220, life: 0.45, max: 0.45, ring: true, outline: false });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const sp = 70 + Math.random() * 60;
      this.add({
        x,
        y: y - 20,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 70,
        color: i % 2 === 0 ? "#FFE066" : "#FFFFFF",
        size: 3.2 + Math.random() * 2.6,
        life: 0.55 + Math.random() * 0.25,
        max: 0.8,
        drag: 3.2,
      });
    }
  }

  /** Little white puff when an arrow thunks into a wall. */
  thud(x: number, y: number): void {
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * Math.PI * 2;
      this.add({
        x,
        y,
        vx: Math.cos(a) * 50,
        vy: Math.sin(a) * 50,
        color: "rgba(255,250,232,0.9)",
        size: 3 + Math.random() * 2,
        grow: 14,
        life: 0.22,
        max: 0.22,
        drag: 5,
        outline: false,
      });
    }
  }

  update(dt: number): void {
    for (const p of this.list) {
      p.life -= dt;
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vy *= damp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.grow) p.size += p.grow * dt;
    }
    if (this.list.length) this.list = this.list.filter((p) => p.life > 0);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const p of this.list) {
      const k = Math.max(0, p.life / p.max);
      ctx.globalAlpha = Math.min(1, k * 1.4);
      if (p.ring) {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 5 * k + 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1, p.size), 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, p.size * (0.5 + 0.5 * k)), 0, Math.PI * 2);
        ctx.fill();
        if (p.outline) {
          ctx.strokeStyle = "rgba(24,56,79,0.65)";
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  clear(): void {
    this.list.length = 0;
  }
}
