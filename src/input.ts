// Keyboard, mouse and touch input. Exposes a simple move vector, an aim angle (set by Game)
// and whether the bow is being drawn.

export const TOUCH_MODE_KEY = "arrow-arena-touch";

export class Input {
  moveX = 0;
  moveY = 0;
  /** True while the mouse button or the aim drag is held. */
  drawing = false;
  /** Last pointer position in CSS pixels (desktop). */
  mouseX = 0;
  mouseY = 0;
  mouseSeen = false;
  /** Whether the player is using touch controls. */
  touchMode = false;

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

  private keys = new Set<string>();
  private el: HTMLElement;
  private enabled = false;
  /** Set by the Game when a new touch-drag shot must be sent right away. */
  onRelease: (() => void) | null = null;

  constructor(el: HTMLElement) {
    this.el = el;
    this.touchMode = this.detectTouchDefault();

    window.addEventListener("keydown", (e) => {
      if (!this.enabled) return;
      const k = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " ", "w", "a", "s", "d"].includes(k)) e.preventDefault();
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

  releaseAll(): void {
    const wasDrawing = this.drawing;
    this.drawing = false;
    this.joyId = null;
    this.aimId = null;
    this.aimTouchAngle = null;
    this.moveX = 0;
    this.moveY = 0;
    if (wasDrawing) this.onRelease?.();
  }

  private onDown(e: PointerEvent): void {
    if (!this.enabled) return;
    if (e.pointerType === "mouse") {
      this.touchMode = false;
      this.mouseSeen = true;
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      if (e.button === 0) this.drawing = true;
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
      this.drawing = false;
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
        this.drawing = true;
      }
    }
  }

  private onUp(e: PointerEvent): void {
    if (e.pointerType === "mouse") {
      if (e.button === 0 && this.drawing) {
        this.drawing = false;
        this.onRelease?.();
      }
      return;
    }
    if (e.pointerId === this.joyId) {
      this.joyId = null;
      this.joyX = 0;
      this.joyY = 0;
    } else if (e.pointerId === this.aimId) {
      const wasDrawing = this.drawing;
      this.aimId = null;
      this.drawing = false;
      this.aimTouchAngle = null;
      if (wasDrawing) this.onRelease?.();
    }
  }

  /** Refresh the movement vector from the keys or the joystick. Call once per frame. */
  update(): void {
    if (!this.enabled) {
      this.moveX = 0;
      this.moveY = 0;
      this.drawing = false;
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
