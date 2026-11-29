/* ============================================================
 *  enemies.js — ВРАГИ И ВОЛНЫ
 *  Каждый враг — красная фигура из коробок (туловище, голова,
 *  руки, ноги). Он идёт к игроку: напрямую, если путь свободен,
 *  иначе по полю потока из nav.js. Вблизи — бьёт.
 *  Здесь же логика волн: с каждой волной врагов больше и они быстрее.
 * ============================================================ */

TS.Enemies = {
  scene: null,
  list: [],          // все враги (живые и падающие)
  hitMeshes: [],     // меши живых врагов — по ним проверяются попадания
  wave: 0,
  toSpawn: 0,        // сколько ещё нужно выпустить в этой волне
  spawnTimer: 0,
  state: 'break',    // 'active' — идёт волна, 'break' — пауза между волнами
  breakTimer: 0,
  kills: 0,
  geo: {}, mat: {},
  tmp: new THREE.Vector3(),

  init(scene) {
    this.scene = scene;
    // Общие геометрии и материалы (одни на всех врагов — экономит память)
    this.geo = {
      torso: new THREE.BoxGeometry(0.62, 0.75, 0.36),
      head: new THREE.BoxGeometry(0.36, 0.36, 0.36),
      visor: new THREE.BoxGeometry(0.3, 0.09, 0.05),
      arm: new THREE.BoxGeometry(0.18, 0.7, 0.2),
      leg: new THREE.BoxGeometry(0.23, 0.82, 0.26),
      belt: new THREE.BoxGeometry(0.64, 0.1, 0.38),
    };
    this.mat = {
      body: new THREE.MeshStandardMaterial({ color: 0xa8161c, roughness: 0.6 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x4e0d10, roughness: 0.7 }),
      head: new THREE.MeshStandardMaterial({ color: 0xbf2226, roughness: 0.55 }),
      visor: new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff7a00, emissiveIntensity: 1.2 }),
      belt: new THREE.MeshStandardMaterial({ color: 0x2a1a1a, roughness: 0.8 }),
    };
  },

  reset() {
    this.list.forEach((e) => this.scene.remove(e.group));
    this.list = [];
    this.hitMeshes = [];
    this.wave = 0;
    this.toSpawn = 0;
    this.kills = 0;
    this.state = 'break';
    this.breakTimer = 1.5; // первая волна стартует через 1.5 с
  },

  aliveCount() { return this.list.reduce((n, e) => n + (e.dead ? 0 : 1), 0); },

  // ---------- Создание одного врага ----------
  createEnemy(x, z) {
    const cfg = TS.CONFIG.enemy;
    const group = new THREE.Group();
    group.rotation.order = 'YXZ'; // Y — куда смотрит, X — падение при смерти
    group.position.set(x, 0, z);

    const enemy = {
      group, dead: false, deathTimer: 0,
      vel: new THREE.Vector3(), dir: new THREE.Vector3(),
      speed: Math.min(cfg.maxSpeed, cfg.baseSpeed + cfg.speedPerWave * (this.wave - 1)) * (0.85 + Math.random() * 0.3),
      attackTimer: 0.5, attackAnim: 0,
      losTimer: 0, hasLOS: false,
      walkPhase: Math.random() * 6, spawnAnim: 0,
      meshes: [], parts: {},
    };

    const add = (geo, mat, x, y, z, parent = group) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.userData.enemy = enemy; // по этой ссылке оружие понимает, что попало во врага
      parent.add(m);
      enemy.meshes.push(m);
      return m;
    };

    // туловище, пояс, голова с «визором» (модель смотрит в +Z)
    add(this.geo.torso, this.mat.body, 0, 1.2, 0);
    add(this.geo.belt, this.mat.belt, 0, 0.84, 0);
    add(this.geo.head, this.mat.head, 0, 1.78, 0);
    add(this.geo.visor, this.mat.visor, 0, 1.8, 0.18);

    // конечности висят на «шарнирах» (пустых группах), чтобы вращаться от плеча/бедра
    const joint = (x, y) => { const j = new THREE.Group(); j.position.set(x, y, 0); group.add(j); return j; };
    enemy.parts.legL = joint(-0.16, 0.82);
    enemy.parts.legR = joint(0.16, 0.82);
    enemy.parts.armL = joint(-0.42, 1.52);
    enemy.parts.armR = joint(0.42, 1.52);
    add(this.geo.leg, this.mat.dark, 0, -0.41, 0, enemy.parts.legL);
    add(this.geo.leg, this.mat.dark, 0, -0.41, 0, enemy.parts.legR);
    add(this.geo.arm, this.mat.body, 0, -0.33, 0, enemy.parts.armL);
    add(this.geo.arm, this.mat.body, 0, -0.33, 0, enemy.parts.armR);

    group.scale.set(1, 0.01, 1); // «вырастает» из пола при появлении
    this.scene.add(group);
    this.list.push(enemy);
    this.hitMeshes.push(...enemy.meshes);
    return enemy;
  },

  // Выбрать точку появления подальше от игрока
  spawnOne() {
    const cfg = TS.CONFIG.enemy;
    const p = TS.Player.position;
    const far = TS.Map.spawnPoints.filter(([x, z]) => Math.hypot(x - p.x, z - p.z) > cfg.minSpawnDistance);
    const pool = far.length ? far : TS.Map.spawnPoints;
    for (let tries = 0; tries < 10; tries++) {
      const [sx, sz] = pool[(Math.random() * pool.length) | 0];
      const x = sx + (Math.random() - 0.5) * 3, z = sz + (Math.random() - 0.5) * 3;
      if (!TS.Nav.isBlockedAt(x, z)) { this.createEnemy(x, z); return true; }
    }
    return false;
  },

  // ---------- Волны ----------
  startNextWave() {
    const w = TS.CONFIG.waves;
    this.wave++;
    this.toSpawn = w.firstWaveCount + w.extraPerWave * (this.wave - 1);
    this.spawnTimer = 0;
    this.state = 'active';
    TS.HUD.setWave(this.wave);
    TS.HUD.showBanner('ВОЛНА ' + this.wave, 'Врагов: ' + this.toSpawn, 2.5);
    TS.Audio.waveStart();
    if (this.wave > 1) {
      TS.Player.heal(w.healOnWave);
      const need = TS.CONFIG.weapon.reserveOnWave - TS.Weapon.reserve;
      if (need > 0) TS.Weapon.addReserve(need);
    }
  },

  updateWaves(dt) {
    const cfg = TS.CONFIG.enemy;
    if (this.state === 'break') {
      this.breakTimer -= dt;
      if (this.breakTimer <= 0) this.startNextWave();
      return;
    }
    // выпускаем врагов по одному с интервалом
    this.spawnTimer -= dt;
    if (this.toSpawn > 0 && this.spawnTimer <= 0 && this.aliveCount() < cfg.maxAlive) {
      if (this.spawnOne()) this.toSpawn--;
      this.spawnTimer = cfg.spawnInterval;
    }
    // все убиты — пауза и следующая волна
    if (this.toSpawn === 0 && this.aliveCount() === 0) {
      this.state = 'break';
      this.breakTimer = TS.CONFIG.waves.breakTime;
      TS.HUD.showBanner('ВОЛНА ПРОЙДЕНА', 'Следующая через ' + TS.CONFIG.waves.breakTime + ' с', 2.5);
      TS.Audio.waveClear();
    }
  },

  // ---------- Смерть врага ----------
  kill(enemy, hitDir, hitPoint) {
    if (enemy.dead) return;
    enemy.dead = true;
    enemy.deathTimer = 0;
    this.kills++;
    // убираем меши из списка попаданий
    this.hitMeshes = this.hitMeshes.filter((m) => m.userData.enemy !== enemy);
    // поворачиваемся «спиной» к выстрелу, чтобы упасть назад
    enemy.group.rotation.y = Math.atan2(-hitDir.x, -hitDir.z);
    TS.Effects.burst(hitPoint, hitDir.clone().negate(), 0xb01010, 14, 4, 0.6);
    TS.Audio.hit();
    TS.Audio.enemyDeath();
    TS.HUD.hitMarker(true);
    const pts = TS.CONFIG.enemy.scorePerKill;
    TS.Game.addScore(pts);
    TS.HUD.popup('+' + pts);
    TS.Weapon.addReserve(TS.CONFIG.weapon.reserveOnKill);
  },

  // ---------- Обновление всех врагов ----------
  update(dt) {
    this.updateWaves(dt);
    const cfg = TS.CONFIG.enemy;
    const player = TS.Player;
    const pp = player.position;

    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      const g = e.group;

      // --- падение и исчезновение мёртвых ---
      if (e.dead) {
        e.deathTimer += dt;
        g.rotation.x = -Math.min(1, e.deathTimer * 3) * Math.PI / 2;
        if (e.deathTimer > 1.5) g.position.y = -(e.deathTimer - 1.5) * 0.6;
        if (e.deathTimer > 2.5) { this.scene.remove(g); this.list.splice(i, 1); }
        continue;
      }

      // --- появление ---
      if (e.spawnAnim < 1) {
        e.spawnAnim = Math.min(1, e.spawnAnim + dt * 2);
        g.scale.y = Math.max(0.01, e.spawnAnim);
        continue;
      }

      const pos = g.position;
      const dx = pp.x - pos.x, dz = pp.z - pos.z;
      const dist = Math.hypot(dx, dz);

      // --- выбор направления ---
      e.losTimer -= dt;
      if (e.losTimer <= 0) {
        e.hasLOS = TS.Nav.lineClear(pos.x, pos.z, pp.x, pp.z);
        e.losTimer = 0.2 + Math.random() * 0.1;
      }
      if (e.hasLOS || !TS.Nav.flowDirection(pos.x, pos.z, e.dir)) {
        e.dir.set(dx, 0, dz).normalize(); // идём прямо на игрока
      }

      // вплотную к игроку — останавливаемся и бьём
      const closeEnough = dist < cfg.attackRange * 0.8;
      const targetSpeed = closeEnough ? 0 : e.speed;
      const k = Math.min(1, dt * 8);
      e.vel.x += (e.dir.x * targetSpeed - e.vel.x) * k;
      e.vel.z += (e.dir.z * targetSpeed - e.vel.z) * k;

      // --- расталкиваемся друг с другом, чтобы не слипаться ---
      for (const o of this.list) {
        if (o === e || o.dead) continue;
        const ox = pos.x - o.group.position.x, oz = pos.z - o.group.position.z;
        const d2 = ox * ox + oz * oz;
        const minD = cfg.radius * 2;
        if (d2 < minD * minD && d2 > 1e-6) {
          const d = Math.sqrt(d2), push = (minD - d) * 0.5;
          pos.x += (ox / d) * push; pos.z += (oz / d) * push;
        }
      }

      pos.x += e.vel.x * dt;
      pos.z += e.vel.z * dt;
      this.collide(pos, cfg.radius);

      // --- поворот к игроку (плавно) ---
      const targetYaw = Math.atan2(dx, dz);
      let diff = targetYaw - g.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      g.rotation.y += diff * Math.min(1, dt * 10);

      // --- анимация ходьбы ---
      const sp = Math.hypot(e.vel.x, e.vel.z);
      e.walkPhase += dt * sp * 3.2;
      const swing = Math.sin(e.walkPhase) * Math.min(1, sp / 2) * 0.7;
      e.parts.legL.rotation.x = swing;
      e.parts.legR.rotation.x = -swing;

      // --- атака ---
      e.attackTimer -= dt;
      const verticalOk = Math.abs(pp.y - pos.y) < 1.5;
      if (dist < cfg.attackRange && verticalOk && e.attackTimer <= 0 && player.alive) {
        e.attackTimer = cfg.attackCooldown;
        e.attackAnim = 1;
        TS.Audio.enemyAttack();
        player.takeDamage(cfg.attackDamage);
      }
      e.attackAnim = Math.max(0, e.attackAnim - dt * 4);
      // руки: при ходьбе машут, при атаке — резкий выпад вперёд
      const reach = dist < cfg.attackRange * 1.6 ? -1.2 : 0;
      const punch = -Math.sin(e.attackAnim * Math.PI) * 0.6;
      e.parts.armL.rotation.x = -swing * 0.6 + reach + punch;
      e.parts.armR.rotation.x = swing * 0.6 + reach + punch;
    }

    TS.HUD.setEnemies(this.aliveCount() + this.toSpawn);
  },

  // Столкновение круга (враг) с коробками (стены, ящики)
  collide(pos, r) {
    for (const b of TS.Map.colliders) {
      const cx = Math.max(b.min.x, Math.min(pos.x, b.max.x));
      const cz = Math.max(b.min.z, Math.min(pos.z, b.max.z));
      const dx = pos.x - cx, dz = pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        pos.x += (dx / d) * (r - d);
        pos.z += (dz / d) * (r - d);
      } else {
        // центр внутри коробки — выталкиваем по кратчайшей оси
        const left = pos.x - b.min.x, right = b.max.x - pos.x;
        const back = pos.z - b.min.z, front = b.max.z - pos.z;
        const m = Math.min(left, right, back, front);
        if (m === left) pos.x = b.min.x - r; else if (m === right) pos.x = b.max.x + r;
        else if (m === back) pos.z = b.min.z - r; else pos.z = b.max.z + r;
      }
    }
  },
};
