/* ============================================================
 *  effects.js — ВИЗУАЛЬНЫЕ ЭФФЕКТЫ
 *  Следы от пуль, искры/брызги, трассеры и вспышка света
 *  от выстрела. Все объекты создаются заранее («пул») и
 *  переиспользуются — это быстрее, чем создавать новые.
 * ============================================================ */

TS.Effects = {
  scene: null,
  decals: [], decalIndex: 0,
  particles: [], particleIndex: 0,
  tracers: [], tracerIndex: 0,
  flashLight: null, flashTimer: 0,

  init(scene) {
    this.scene = scene;

    // --- Следы от пуль ---
    const decalGeo = new THREE.PlaneGeometry(0.13, 0.13);
    const decalMat = new THREE.MeshBasicMaterial({
      map: TS.Textures.get('bulletHole'),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    });
    for (let i = 0; i < 80; i++) {
      const m = new THREE.Mesh(decalGeo, decalMat);
      m.visible = false;
      scene.add(m);
      this.decals.push(m);
    }

    // --- Частицы (искры, пыль, брызги) ---
    const pGeo = new THREE.BoxGeometry(0.05, 0.05, 0.05);
    for (let i = 0; i < 220; i++) {
      const m = new THREE.Mesh(pGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
      m.visible = false;
      m.userData = { vel: new THREE.Vector3(), life: 0, maxLife: 1 };
      scene.add(m);
      this.particles.push(m);
    }

    // --- Трассеры (линия полёта пули) ---
    for (let i = 0; i < 12; i++) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3));
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({
        color: 0xffe6a0, transparent: true, opacity: 0, depthWrite: false,
      }));
      line.frustumCulled = false;
      line.userData.life = 0;
      scene.add(line);
      this.tracers.push(line);
    }

    // --- Свет от вспышки выстрела (освещает стены рядом) ---
    this.flashLight = new THREE.PointLight(0xffb050, 0, 10, 2);
    scene.add(this.flashLight);
  },

  reset() {
    this.decals.forEach((d) => (d.visible = false));
    this.particles.forEach((p) => (p.visible = false));
    this.tracers.forEach((t) => { t.material.opacity = 0; t.userData.life = 0; });
    this.flashLight.intensity = 0;
  },

  // След от пули на поверхности
  bulletHole(point, normal) {
    const m = this.decals[this.decalIndex];
    this.decalIndex = (this.decalIndex + 1) % this.decals.length;
    m.position.copy(point).addScaledVector(normal, 0.01);
    m.lookAt(point.x + normal.x, point.y + normal.y, point.z + normal.z);
    m.rotateZ(Math.random() * Math.PI * 2);
    const s = 0.8 + Math.random() * 0.5;
    m.scale.set(s, s, 1);
    m.visible = true;
  },

  // Разлёт частиц из точки
  burst(point, normal, color, count, speed, life = 0.5) {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleIndex];
      this.particleIndex = (this.particleIndex + 1) % this.particles.length;
      p.material.color.setHex(color);
      p.position.copy(point);
      const v = p.userData.vel;
      v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(1.2);
      v.add(normal).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      p.userData.life = p.userData.maxLife = life * (0.6 + Math.random() * 0.6);
      p.scale.setScalar(0.6 + Math.random() * 0.8);
      p.visible = true;
    }
  },

  // Трассер от ствола до точки попадания
  tracer(from, to) {
    const t = this.tracers[this.tracerIndex];
    this.tracerIndex = (this.tracerIndex + 1) % this.tracers.length;
    const pos = t.geometry.attributes.position;
    pos.setXYZ(0, from.x, from.y, from.z);
    pos.setXYZ(1, to.x, to.y, to.z);
    pos.needsUpdate = true;
    t.userData.life = 0.06;
    t.material.opacity = 0.75;
  },

  muzzleLight(position) {
    this.flashLight.position.copy(position);
    this.flashLight.intensity = 2.5;
    this.flashTimer = 0.05;
  },

  update(dt) {
    // частицы: летят, падают, уменьшаются
    for (const p of this.particles) {
      if (!p.visible) continue;
      const u = p.userData;
      u.life -= dt;
      if (u.life <= 0) { p.visible = false; continue; }
      u.vel.y -= 9.8 * dt;
      p.position.addScaledVector(u.vel, dt);
      if (p.position.y < 0.02) { p.position.y = 0.02; u.vel.multiplyScalar(0.4); u.vel.y = Math.abs(u.vel.y); }
      p.scale.setScalar(Math.max(0.05, u.life / u.maxLife));
    }
    // трассеры гаснут
    for (const t of this.tracers) {
      if (t.userData.life <= 0) continue;
      t.userData.life -= dt;
      t.material.opacity = Math.max(0, t.userData.life / 0.06) * 0.75;
    }
    // вспышка света гаснет
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) this.flashLight.intensity = 0;
    }
  },
};
