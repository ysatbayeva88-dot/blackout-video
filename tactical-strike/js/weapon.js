/* ============================================================
 *  weapon.js — АВТОМАТ
 *  Модель оружия (из простых фигур), стрельба лучом (raycast),
 *  разброс, отдача, перезарядка и анимации.
 *
 *  Оружие рисуется в ОТДЕЛЬНОЙ сцене со своей камерой —
 *  поэтому оно никогда не «проваливается» в стены.
 * ============================================================ */

TS.Weapon = {
  mag: 30,
  reserve: 90,
  reloading: false,
  reloadTimer: 0,
  cooldown: 0,
  emptyClicked: false,
  spread: 0,          // текущий разброс (для прицела)
  burst: 0,           // добавка разброса от очереди
  kick: 0,            // анимация отдачи (0..1)
  flashTimer: 0,
  sway: { x: 0, y: 0 },

  group: null,        // вся модель
  magMesh: null,      // магазин (анимируется при перезарядке)
  magBase: null,
  flash: null,        // спрайт вспышки
  flashLight: null,
  raycaster: new THREE.Raycaster(),
  basePos: new THREE.Vector3(0.17, -0.19, -0.5),

  init(weaponScene) {
    // Свет для сцены оружия
    weaponScene.add(new THREE.HemisphereLight(0xdde8ff, 0x3a3428, 0.9));
    const dir = new THREE.DirectionalLight(0xfff2dd, 1.0);
    dir.position.set(-1, 2, 1);
    weaponScene.add(dir);
    this.flashLight = new THREE.PointLight(0xffa040, 0, 2, 2);
    weaponScene.add(this.flashLight);

    this.group = this.buildModel();
    weaponScene.add(this.group);
  },

  // ---------- Модель автомата (ствол смотрит в -Z) ----------
  buildModel() {
    const g = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.5, metalness: 0.3 });
    const black = new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.45, metalness: 0.4 });
    const polymer = new THREE.MeshStandardMaterial({ color: 0x363b2c, roughness: 0.8 });
    const glove = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.9 });
    const sleeve = new THREE.MeshStandardMaterial({ color: 0x3c4434, roughness: 0.95 });

    // вспомогательная функция: коробка с позицией и поворотом
    const box = (w, h, d, mat, x, y, z, rx = 0, ry = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, 0);
      g.add(m);
      return m;
    };
    const cyl = (r, len, mat, x, y, z, seg = 12) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat);
      m.rotation.x = Math.PI / 2;
      m.position.set(x, y, z);
      g.add(m);
      return m;
    };

    box(0.07, 0.09, 0.42, metal, 0, 0, 0);               // ствольная коробка
    box(0.036, 0.022, 0.38, black, 0, 0.056, -0.02);     // планка сверху
    box(0.08, 0.08, 0.26, polymer, 0, -0.004, -0.33);    // цевьё
    cyl(0.013, 0.3, black, 0, 0.006, -0.58);             // ствол
    cyl(0.022, 0.07, black, 0, 0.006, -0.74, 8);         // дульный тормоз
    box(0.012, 0.05, 0.015, black, 0, 0.05, -0.45);      // мушка
    box(0.045, 0.035, 0.035, black, 0, 0.08, 0.12);      // целик
    box(0.012, 0.012, 0.07, black, 0, -0.06, 0.05);      // спусковая скоба
    box(0.045, 0.12, 0.055, polymer, 0, -0.095, 0.12, -0.35); // рукоять
    box(0.055, 0.08, 0.22, polymer, 0, -0.02, 0.32);     // приклад
    box(0.062, 0.13, 0.03, black, 0, -0.035, 0.435);     // затыльник

    // магазин — сохраняем ссылку для анимации перезарядки
    this.magMesh = box(0.045, 0.18, 0.08, polymer, 0, -0.125, -0.08, 0.25);
    this.magBase = this.magMesh.position.clone();

    // руки
    box(0.085, 0.07, 0.12, glove, -0.005, -0.06, -0.32);          // левая кисть на цевье
    box(0.095, 0.095, 0.42, sleeve, -0.08, -0.13, -0.12, 0.35, 0.5); // левое предплечье
    box(0.075, 0.085, 0.09, glove, 0.012, -0.1, 0.13);            // правая кисть на рукояти
    box(0.1, 0.1, 0.38, sleeve, 0.06, -0.19, 0.33, 0.55, -0.1);   // правое предплечье

    // вспышка выстрела
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({
      map: TS.Textures.get('muzzleFlash'),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }));
    this.flash.position.set(0, 0.006, -0.82);
    this.flash.visible = false;
    g.add(this.flash);

    g.scale.setScalar(0.8); // общий размер модели в кадре
    g.position.copy(this.basePos);
    return g;
  },

  reset() {
    const c = TS.CONFIG.weapon;
    this.mag = c.magSize;
    this.reserve = c.reserveStart;
    this.reloading = false;
    this.reloadTimer = 0;
    this.cooldown = 0;
    this.burst = 0;
    this.kick = 0;
    TS.HUD.setAmmo(this.mag, this.reserve, c.magSize);
    TS.HUD.setReload(-1);
  },

  addReserve(n) {
    const c = TS.CONFIG.weapon;
    this.reserve = Math.min(c.reserveMax, this.reserve + n);
    TS.HUD.setAmmo(this.mag, this.reserve, c.magSize);
  },

  startReload() {
    const c = TS.CONFIG.weapon;
    if (this.reloading || this.mag >= c.magSize || this.reserve <= 0) return;
    this.reloading = true;
    this.reloadTimer = 0;
    TS.Audio.reload();
  },

  update(dt) {
    const c = TS.CONFIG.weapon;
    const input = TS.Input;
    const player = TS.Player;

    // ---------- Перезарядка ----------
    if (input.consumeReload()) this.startReload();
    if (this.reloading) {
      this.reloadTimer += dt;
      TS.HUD.setReload(this.reloadTimer / c.reloadTime);
      if (this.reloadTimer >= c.reloadTime) {
        const take = Math.min(c.magSize - this.mag, this.reserve);
        this.mag += take;
        this.reserve -= take;
        this.reloading = false;
        TS.HUD.setReload(-1);
        TS.HUD.setAmmo(this.mag, this.reserve, c.magSize);
      }
    }

    // ---------- Стрельба (зажатая ЛКМ = очередь) ----------
    this.cooldown = Math.max(-1, this.cooldown - dt);
    if (input.mouseDown && !this.reloading && this.cooldown <= 0) {
      if (this.mag > 0) {
        this.fire();
        this.cooldown = Math.max(0, this.cooldown) + 1 / c.fireRate;
      } else {
        if (!this.emptyClicked) { TS.Audio.empty(); this.emptyClicked = true; }
        this.startReload(); // пустой магазин — перезаряжаем сами
      }
    }
    if (!input.mouseDown) this.emptyClicked = false;

    // ---------- Разброс ----------
    const hs = player.horizontalSpeed();
    let target = c.spreadStand;
    if (!player.onGround) target = c.spreadAir;
    else if (hs > TS.CONFIG.player.walkSpeed + 0.5) target = c.spreadRun;
    else if (hs > 0.5) target = c.spreadWalk;
    this.burst = Math.max(0, this.burst - dt * 0.08);
    target += this.burst;
    this.spread += (target - this.spread) * Math.min(1, dt * 12);
    TS.HUD.setCrosshairSpread(this.spread);

    this.animate(dt, hs);
  },

  fire() {
    const c = TS.CONFIG.weapon;
    const camera = TS.Player.camera;
    this.mag--;
    TS.Game.shots++;
    TS.HUD.setAmmo(this.mag, this.reserve, c.magSize);
    TS.Audio.shot();

    // направление пули: центр экрана + случайный разброс
    const s = this.spread;
    const dir = new THREE.Vector3((Math.random() - 0.5) * 2 * s, (Math.random() - 0.5) * 2 * s, -1)
      .normalize()
      .applyQuaternion(camera.quaternion);
    const origin = camera.position.clone();

    // проверяем попадание сразу по карте и по врагам — берём ближайшее
    this.raycaster.set(origin, dir);
    this.raycaster.far = c.range;
    const targets = TS.Map.meshes.concat(TS.Enemies.hitMeshes);
    const hits = this.raycaster.intersectObjects(targets, false);
    const hit = hits[0];

    let endPoint;
    if (hit) {
      endPoint = hit.point;
      const enemy = hit.object.userData.enemy;
      if (enemy) {
        // попали во врага!
        TS.Enemies.kill(enemy, dir, hit.point);
        TS.Game.hits++;
      } else {
        // попали в стену/пол/ящик
        const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
        TS.Effects.bulletHole(hit.point, normal);
        TS.Effects.burst(hit.point, normal, 0xd8c8a8, 5, 3, 0.35);
        TS.Effects.burst(hit.point, normal, 0xffd070, 2, 5, 0.15);
      }
    } else {
      endPoint = origin.clone().addScaledVector(dir, c.range);
    }

    // трассер от ствола (точку ствола берём примерно, в мире)
    const muzzle = camera.localToWorld(new THREE.Vector3(0.16, -0.14, -0.9));
    TS.Effects.tracer(muzzle, endPoint);
    TS.Effects.muzzleLight(muzzle);

    // отдача и разброс очереди
    this.burst = Math.min(c.spreadMaxBurst, this.burst + c.spreadPerShot);
    TS.Player.addRecoil(c.recoilKick * (0.8 + Math.random() * 0.4), (Math.random() - 0.5) * c.recoilKick * 0.6);
    this.kick = 1;
    this.flashTimer = 0.04;
  },

  // ---------- Анимации модели ----------
  animate(dt, hs) {
    const player = TS.Player;
    const g = this.group;

    // покачивание от движения мыши (оружие чуть «запаздывает»)
    const m = player.lastMouse;
    this.sway.x += (-m.x * 0.0004 - this.sway.x) * Math.min(1, dt * 8);
    this.sway.y += (m.y * 0.0004 - this.sway.y) * Math.min(1, dt * 8);
    this.sway.x = Math.max(-0.04, Math.min(0.04, this.sway.x));
    this.sway.y = Math.max(-0.04, Math.min(0.04, this.sway.y));

    // покачивание при ходьбе
    const bobK = player.onGround ? Math.min(hs / TS.CONFIG.player.runSpeed, 1) : 0;
    const bobX = Math.cos(player.bobPhase) * 0.012 * bobK;
    const bobY = Math.abs(Math.sin(player.bobPhase)) * 0.012 * bobK;

    // отдача
    this.kick = Math.max(0, this.kick - dt * 14);

    // перезарядка: оружие опускается и наклоняется
    let dip = 0;
    if (this.reloading) {
      const p = this.reloadTimer / TS.CONFIG.weapon.reloadTime;
      dip = Math.sin(Math.min(1, p) * Math.PI);
      // магазин вынимается и вставляется обратно
      let magDrop = 0;
      if (p > 0.12 && p < 0.4) magDrop = (p - 0.12) / 0.28;
      else if (p >= 0.4 && p < 0.55) magDrop = 1;
      else if (p >= 0.55 && p < 0.8) magDrop = 1 - (p - 0.55) / 0.25;
      this.magMesh.position.set(this.magBase.x, this.magBase.y - magDrop * 0.35, this.magBase.z + magDrop * 0.05);
      this.magMesh.visible = magDrop < 0.95;
    } else {
      this.magMesh.position.copy(this.magBase);
      this.magMesh.visible = true;
    }

    // бег: оружие наклонено в сторону
    const runK = player.isRunning && player.onGround && hs > 6 ? 1 : 0;
    this.runBlend = (this.runBlend || 0) + (runK - (this.runBlend || 0)) * Math.min(1, dt * 8);

    g.position.set(
      this.basePos.x + this.sway.x + bobX - this.runBlend * 0.04,
      this.basePos.y + this.sway.y - bobY - dip * 0.12 - this.runBlend * 0.03,
      this.basePos.z + this.kick * 0.05
    );
    g.rotation.set(
      this.kick * 0.06 - dip * 0.45 - this.runBlend * 0.15,
      this.sway.x * 2 + this.runBlend * 0.5,
      dip * 0.35 + this.runBlend * 0.2
    );

    // вспышка
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      this.flash.visible = true;
      this.flash.material.rotation = Math.random() * Math.PI;
      const sc = 0.18 + Math.random() * 0.1;
      this.flash.scale.set(sc, sc, 1);
      this.flashLight.position.set(g.position.x, g.position.y, g.position.z - 0.7);
      this.flashLight.intensity = 3;
    } else {
      this.flash.visible = false;
      this.flashLight.intensity = 0;
    }
  },
};
