/* ============================================================
 *  player.js — ИГРОК
 *  Движение (WASD, бег, прыжок, гравитация), обзор мышью,
 *  столкновения со стенами/ящиками, здоровье.
 *
 *  Игрок для физики — это вертикальный «брусок» (AABB):
 *  ширина 2*radius, высота height. position — точка у ног.
 * ============================================================ */

TS.Player = {
  position: new THREE.Vector3(),
  velocity: new THREE.Vector3(),
  yaw: 0,             // поворот влево/вправо
  pitch: 0,           // наклон вверх/вниз
  recoilPitch: 0,     // временный подброс от отдачи
  recoilYaw: 0,
  hp: 100,
  alive: true,
  onGround: true,
  isRunning: false,
  bobPhase: 0,        // фаза покачивания камеры при ходьбе
  lastStepPhase: 0,
  lastMouse: { x: 0, y: 0 }, // для покачивания оружия
  camera: null,

  init(camera) {
    this.camera = camera;
    camera.rotation.order = 'YXZ'; // сначала поворот по Y (yaw), потом по X (pitch)
  },

  reset() {
    const c = TS.CONFIG.player;
    this.position.set(c.startPosition.x, 0, c.startPosition.z);
    this.velocity.set(0, 0, 0);
    this.yaw = c.startYaw;
    this.pitch = 0;
    this.recoilPitch = this.recoilYaw = 0;
    this.hp = c.maxHP;
    this.alive = true;
    this.onGround = true;
    this.bobPhase = 0;
    this.updateCamera(0);
  },

  horizontalSpeed() { return Math.hypot(this.velocity.x, this.velocity.z); },

  update(dt) {
    const c = TS.CONFIG.player;
    const input = TS.Input;

    // ---------- Обзор мышью ----------
    const m = input.consumeMouse();
    this.lastMouse = m;
    this.yaw -= m.x * c.mouseSensitivity;
    this.pitch -= m.y * c.mouseSensitivity;
    this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch));

    // ---------- Направление движения ----------
    const forward = (input.isDown('KeyW') ? 1 : 0) - (input.isDown('KeyS') ? 1 : 0);
    const strafe = (input.isDown('KeyD') ? 1 : 0) - (input.isDown('KeyA') ? 1 : 0);
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    // «вперёд» камеры = (-sin, -cos), «вправо» = (cos, -sin)
    let wx = -sin * forward + cos * strafe;
    let wz = -cos * forward - sin * strafe;
    const len = Math.hypot(wx, wz);
    if (len > 0) { wx /= len; wz /= len; }

    this.isRunning = len > 0 && (input.isDown('ShiftLeft') || input.isDown('ShiftRight'));
    const speed = this.isRunning ? c.runSpeed : c.walkSpeed;

    // плавный разгон/торможение; в воздухе управление слабее
    const accel = this.onGround ? 12 : 2.5;
    const k = Math.min(1, accel * dt);
    this.velocity.x += (wx * speed - this.velocity.x) * k;
    this.velocity.z += (wz * speed - this.velocity.z) * k;

    // ---------- Прыжок и гравитация ----------
    if (input.consumeJump() && this.onGround) {
      this.velocity.y = c.jumpSpeed;
      this.onGround = false;
      TS.Audio.jump();
    }
    this.velocity.y -= c.gravity * dt;

    this.moveAndCollide(dt);

    // ---------- Покачивание камеры и шаги ----------
    const hs = this.horizontalSpeed();
    if (this.onGround && hs > 0.5) {
      this.bobPhase += dt * hs * 1.7;
      // звук шага каждые пол-периода покачивания
      const step = Math.floor(this.bobPhase / Math.PI);
      if (step !== this.lastStepPhase) { this.lastStepPhase = step; TS.Audio.step(); }
    }

    // ---------- Отдача постепенно «возвращается» ----------
    const rk = Math.min(1, 5 * dt);
    this.recoilPitch -= this.recoilPitch * rk;
    this.recoilYaw -= this.recoilYaw * rk;

    this.updateCamera(hs);
  },

  // Движение по осям по очереди: так игрок «скользит» вдоль стен
  moveAndCollide(dt) {
    const p = this.position, v = this.velocity;
    const half = TS.CONFIG.map.size / 2;

    p.x += v.x * dt; this.resolve('x');
    p.z += v.z * dt; this.resolve('z');

    p.y += v.y * dt;
    this.onGround = false;
    this.resolve('y');
    if (p.y <= 0) { p.y = 0; v.y = 0; this.onGround = true; }

    // страховка: не выйти за пределы арены
    const r = TS.CONFIG.player.radius;
    p.x = Math.max(-half + r, Math.min(half - r, p.x));
    p.z = Math.max(-half + r, Math.min(half - r, p.z));
  },

  // Выталкивание из препятствий по одной оси
  resolve(axis) {
    const c = TS.CONFIG.player;
    const p = this.position, v = this.velocity, r = c.radius, h = c.height;
    const eps = 0.001;
    for (const b of TS.Map.colliders) {
      // пересекается ли «брусок» игрока с коробкой?
      if (p.x + r <= b.min.x || p.x - r >= b.max.x) continue;
      if (p.z + r <= b.min.z || p.z - r >= b.max.z) continue;
      if (p.y + h <= b.min.y + eps || p.y >= b.max.y - eps) continue;

      if (axis === 'x') {
        p.x = (p.x < (b.min.x + b.max.x) / 2) ? b.min.x - r - eps : b.max.x + r + eps;
        v.x = 0;
      } else if (axis === 'z') {
        p.z = (p.z < (b.min.z + b.max.z) / 2) ? b.min.z - r - eps : b.max.z + r + eps;
        v.z = 0;
      } else {
        if (v.y <= 0) { p.y = b.max.y; this.onGround = true; } // встали на ящик
        else { p.y = b.min.y - h - eps; }                      // ударились головой
        v.y = 0;
      }
    }
  },

  updateCamera(hs) {
    const c = TS.CONFIG.player;
    // покачивание при ходьбе (сильнее при беге)
    const bobAmount = this.onGround ? Math.min(hs / c.runSpeed, 1) * 0.06 : 0;
    const bobY = Math.abs(Math.sin(this.bobPhase)) * bobAmount;
    this.camera.position.set(this.position.x, this.position.y + c.eyeHeight + bobY, this.position.z);
    this.camera.rotation.set(this.pitch + this.recoilPitch, this.yaw + this.recoilYaw, 0);
  },

  addRecoil(pitch, yaw) {
    this.recoilPitch += pitch;
    this.recoilYaw += yaw;
    // часть отдачи остаётся навсегда (как в CS — прицел уходит вверх)
    this.pitch = Math.min(1.5, this.pitch + pitch * 0.25);
  },

  takeDamage(amount) {
    if (!this.alive) return;
    this.hp -= amount;
    TS.HUD.damageFlash(amount);
    TS.HUD.setHP(this.hp, TS.CONFIG.player.maxHP);
    TS.Audio.hurt();
    // лёгкий «толчок» камеры
    this.recoilPitch += (Math.random() - 0.3) * 0.04;
    this.recoilYaw += (Math.random() - 0.5) * 0.05;
    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
      TS.Game.gameOver();
    }
  },

  heal(amount) {
    this.hp = Math.min(TS.CONFIG.player.maxHP, this.hp + amount);
    TS.HUD.setHP(this.hp, TS.CONFIG.player.maxHP);
  },
};
