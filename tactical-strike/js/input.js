/* ============================================================
 *  input.js — КЛАВИАТУРА И МЫШЬ
 *  Клавиши хранятся по e.code (KeyW, KeyR, ...) — это физические
 *  клавиши, поэтому управление работает и на русской раскладке.
 * ============================================================ */

TS.Input = {
  keys: {},          // какие клавиши сейчас зажаты
  mouseDX: 0,        // накопленное движение мыши за кадр
  mouseDY: 0,
  mouseDown: false,  // зажата ли ЛКМ
  jumpQueued: false, // пробел был нажат (обрабатывается один раз)
  reloadQueued: false,
  locked: false,     // включён ли захват мыши (pointer lock)
  element: null,
  onLockChange: null, // колбэк, который назначает main.js

  init(element) {
    this.element = element;

    document.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.code === 'Space') { this.jumpQueued = true; e.preventDefault(); }
      if (e.code === 'KeyR') this.reloadQueued = true;
    });
    document.addEventListener('keyup', (e) => { this.keys[e.code] = false; });

    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      // ограничиваем «скачки», которые иногда бывают в браузере при захвате
      this.mouseDX += Math.max(-300, Math.min(300, e.movementX || 0));
      this.mouseDY += Math.max(-300, Math.min(300, e.movementY || 0));
    });
    document.addEventListener('mousedown', (e) => {
      if (e.button === 0 && this.locked) this.mouseDown = true;
    });
    document.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDown = false;
    });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.element;
      if (!this.locked) this.clear();
      if (this.onLockChange) this.onLockChange(this.locked);
    });

    // если окно потеряло фокус — «отпускаем» все клавиши
    window.addEventListener('blur', () => this.clear());
  },

  // Запросить захват мыши (только после клика пользователя)
  requestLock() {
    try {
      const p = this.element.requestPointerLock();
      if (p && p.catch) p.catch(() => { /* браузер отказал — пользователь кликнет ещё раз */ });
    } catch (err) { /* старые браузеры */ }
  },

  exitLock() {
    if (document.pointerLockElement) document.exitPointerLock();
  },

  clear() {
    this.keys = {};
    this.mouseDown = false;
    this.mouseDX = this.mouseDY = 0;
    this.jumpQueued = this.reloadQueued = false;
  },

  isDown(code) { return !!this.keys[code]; },

  // Забрать движение мыши за кадр (и обнулить)
  consumeMouse() {
    const m = { x: this.mouseDX, y: this.mouseDY };
    this.mouseDX = this.mouseDY = 0;
    return m;
  },
  consumeJump() { const j = this.jumpQueued; this.jumpQueued = false; return j; },
  consumeReload() { const r = this.reloadQueued; this.reloadQueued = false; return r; },
};
