// Keyboard, mouse and touch input. Exposes a simple move vector, an aim angle (set by Game),
// whether the attack button is held, and a press counter for the skill button.
// Controls: WASD/arrows move, mouse aim, hold click to attack (draw/fire/swing), Q or Space or right click for the skill.

export const TOUCH_MODE_KEY = "arrow-arena-touch";

export interface CircleButton {
  x: number;
  y: number;
  r: number;
}

/** Where the touch skill button sits (CSS pixels from the top-left). Shared with the renderer. */
export function skillButtonPos(vw: number, vh: number): CircleButton {
  return { x: vw - 84, y: vh - 200, r: 40 };
}

export class Input {
  moveX = 0;
  moveY = 0;
  /** True while the mouse button or the aim drag is held. */
  attack = false;
  /** Last pointer position in CSS pixels (desktop). */
  mouseX = 0;
  mouseY = 0;
  mouseSeen = false;
  /** Whether the player is using touch controls. */
  touchMode = false;
  /** Incremented on every skill press. Game sends it to the server. */
  skillSeq = 0;
  /** True on the frame a skill was pressed (for local UI feedback). */
  skillPulse = false;

  // Virtual joystick (left half of the screen)
  joyId: number | null = null;
  joyOX = 0;
  joyOY = 0;
  joyX = 0;
  joyY = 0;

  // Aim drag (right half of the screen)
  aimId: number | null = null;
  aimOX = 0;
  aimOY = 0;
  aimCX = 0;
  aimCY = 0;
  /** Angle produced by the aim drag (radians), null when not aiming. */
  aimTouchAngle: number | null = null;

  private skillId: number | null = null;
  private keys = new Set<string>();
  private el: HTMLElement;
  private enabled = false;
  /** Set by the Game when a new touch-drag attack must be sent right away. */
  onRelease: (() => void) | null = null;

  constructor(el: HTMLElement) {
    this.el = el;
    this.touchMode = this.detectTouchDefault();

    window.addEventListener("keydown", (e) => {
      if (!this.enabled) return;
      const k = e.key.toLowerCase();
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " ", "w", "a", "s", "d"].includes(k)) e.preventDefault();
      if (!e.repeat && (k === "q" || k === " " || k === "e")) this.pressSkill();
      this.keys.add(k);
    });
    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.key.toLowerCase());
    });
    window.addEventListener("blur", () => {
      this.keys.clear();
      this.releaseAll();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.releaseAll();
    });

    // Pointer events cover mouse, pen and touch.
    el.addEventListener("pointerdown", (e) => this.onDown(e));
    window.addEventListener("pointermove", (e) => this.onMove(e));
    window.addEventListener("pointerup", (e) => this.onUp(e));
    window.addEventListener("pointercancel", (e) => this.onUp(e));
    el.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  private detectTouchDefault(): boolean {
    try {
      const saved = localStorage.getItem(TOUCH_MODE_KEY);
      if (saved === "1") return true;
      if (saved === "0") return false;
    } catch {
      /* ignore */
    }
    return window.matchMedia("(pointer: coarse)").matches;
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) this.releaseAll();
  }

  setTouchMode(on: boolean): void {
    this.touchMode = on;
    try {
      localStorage.setItem(TOUCH_MODE_KEY, on ? "1" : "0");
    } catch {
      /* ignore */
    }
  }

  pressSkill(): void {
    this.skillSeq += 1;
    this.skillPulse = true;
  }

  releaseAll(): void {
    const wasAttacking = this.attack;
    this.attack = false;
    this.joyId = null;
    this.aimId = null;
    this.skillId = null;
    this.aimTouchAngle = null;
    this.moveX = 0;
    this.moveY = 0;
    if (wasAttacking) this.onRelease?.();
  }

  private onDown(e: PointerEvent): void {
    if (!this.enabled) return;
    if (e.pointerType === "mouse") {
      this.touchMode = false;
      this.mouseSeen = true;
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      if (e.button === 0) this.attack = true;
      else if (e.button === 2) this.pressSkill();
      return;
    }
    // Touch or pen
    if (!this.touchMode) {
      this.touchMode = true;
      try {
        localStorage.setItem(TOUCH_MODE_KEY, "1");
      } catch {
        /* ignore */
      }
    }
    // Skill button first: it sits above the aim pad on the right.
    if (this.touchMode) {
      const btn = skillButtonPos(window.innerWidth, window.innerHeight);
      if (Math.hypot(e.clientX - btn.x, e.clientY - btn.y) <= btn.r + 8 && this.skillId === null) {
        this.skillId = e.pointerId;
        this.pressSkill();
        e.preventDefault();
        return;
      }
    }
    const w = window.innerWidth;
    if (e.clientX < w * 0.46 && this.joyId === null) {
      this.joyId = e.pointerId;
      this.joyOX = e.clientX;
      this.joyOY = e.clientY;
      this.joyX = 0;
      this.joyY = 0;
    } else if (this.aimId === null) {
      this.aimId = e.pointerId;
      this.aimOX = e.clientX;
      this.aimOY = e.clientY;
      this.aimCX = e.clientX;
      this.aimCY = e.clientY;
      this.aimTouchAngle = null;
      this.attack = false;
    }
    e.preventDefault();
  }

  private onMove(e: PointerEvent): void {
    if (e.pointerType === "mouse") {
      this.mouseSeen = true;
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      return;
    }
    if (e.pointerId === this.joyId) {
      const dx = e.clientX - this.joyOX;
      const dy = e.clientY - this.joyOY;
      const max = 56;
      const d = Math.hypot(dx, dy);
      const k = d > max ? max / d : 1;
      this.joyX = dx * k;
      this.joyY = dy * k;
    } else if (e.pointerId === this.aimId) {
      this.aimCX = e.clientX;
      this.aimCY = e.clientY;
      const dx = e.clientX - this.aimOX;
      const dy = e.clientY - this.aimOY;
      const d = Math.hypot(dx, dy);
      if (d > 10) {
        this.aimTouchAngle = Math.atan2(dy, dx);
        this.attack = true;
      }
    }
  }

  private onUp(e: PointerEvent): void {
    if (e.pointerType === "mouse") {
      if (e.button === 0 && this.attack) {
        this.attack = false;
        this.onRelease?.();
      }
      return;
    }
    if (e.pointerId === this.skillId) {
      this.skillId = null;
      return;
    }
    if (e.pointerId === this.joyId) {
      this.joyId = null;
      this.joyX = 0;
      this.joyY = 0;
    } else if (e.pointerId === this.aimId) {
      const wasAttacking = this.attack;
      this.aimId = null;
      this.attack = false;
      this.aimTouchAngle = null;
      if (wasAttacking) this.onRelease?.();
    }
  }

  /** Refresh the movement vector from the keys or the joystick. Call once per frame. */
  update(): void {
    if (!this.enabled) {
      this.moveX = 0;
      this.moveY = 0;
      this.attack = false;
      return;
    }
    if (this.touchMode) {
      const k = 56;
      this.moveX = Math.abs(this.joyX) > 6 ? Math.max(-1, Math.min(1, this.joyX / k)) : 0;
      this.moveY = Math.abs(this.joyY) > 6 ? Math.max(-1, Math.min(1, this.joyY / k)) : 0;
      return;
    }
    let x = 0;
    let y = 0;
    if (this.keys.has("a") || this.keys.has("arrowleft")) x -= 1;
    if (this.keys.has("d") || this.keys.has("arrowright")) x += 1;
    if (this.keys.has("w") || this.keys.has("arrowup")) y -= 1;
    if (this.keys.has("s") || this.keys.has("arrowdown")) y += 1;
    this.moveX = x;
    this.moveY = y;
  }
}
