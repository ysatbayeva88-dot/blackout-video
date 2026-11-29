/* ============================================================
 *  nav.js — ПОИСК ПУТИ ДЛЯ ВРАГОВ
 *  Арена делится на сетку клеток 1×1 м. Клетки, занятые стенами
 *  и ящиками, помечаются как непроходимые.
 *  Несколько раз в секунду от клетки игрока запускается обход в
 *  ширину (BFS): каждая клетка получает «расстояние до игрока».
 *  Враг просто идёт в соседнюю клетку с меньшим расстоянием —
 *  так он обходит препятствия (это называется «поле потока»).
 * ============================================================ */

TS.Nav = {
  n: 0,          // клеток по одной стороне
  half: 0,
  cell: 1,
  blocked: null, // 1 = непроходимо
  dist: null,    // расстояние (в клетках) до игрока, -1 = недостижимо
  queue: null,

  build(colliders) {
    const cfg = TS.CONFIG;
    this.cell = cfg.map.navCell;
    this.n = Math.round(cfg.map.size / this.cell);
    this.half = cfg.map.size / 2;
    const n = this.n;
    this.blocked = new Uint8Array(n * n);
    this.dist = new Int32Array(n * n);
    this.queue = new Int32Array(n * n);

    // «Раздуваем» препятствия на радиус врага, чтобы он не цеплялся за углы
    const r = cfg.enemy.radius + 0.05;
    for (let iz = 0; iz < n; iz++) {
      for (let ix = 0; ix < n; ix++) {
        const x = -this.half + (ix + 0.5) * this.cell;
        const z = -this.half + (iz + 0.5) * this.cell;
        for (const b of colliders) {
          if (x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r) {
            this.blocked[iz * n + ix] = 1;
            break;
          }
        }
      }
    }
  },

  // Координаты мира → индекс клетки
  cellX(x) { return Math.min(this.n - 1, Math.max(0, Math.floor((x + this.half) / this.cell))); },
  cellZ(z) { return Math.min(this.n - 1, Math.max(0, Math.floor((z + this.half) / this.cell))); },

  isBlockedAt(x, z) {
    if (Math.abs(x) >= this.half || Math.abs(z) >= this.half) return true;
    return this.blocked[this.cellZ(z) * this.n + this.cellX(x)] === 1;
  },

  // Пересчитать расстояния от позиции игрока (BFS)
  update(px, pz) {
    const n = this.n, dist = this.dist, blocked = this.blocked, q = this.queue;
    dist.fill(-1);
    let head = 0, tail = 0;
    const cx = this.cellX(px), cz = this.cellZ(pz);

    if (!blocked[cz * n + cx]) {
      dist[cz * n + cx] = 0; q[tail++] = cz * n + cx;
    } else {
      // игрок стоит на ящике — стартуем со свободных клеток вокруг
      for (let dz = -2; dz <= 2; dz++) {
        for (let dx = -2; dx <= 2; dx++) {
          const x = cx + dx, z = cz + dz;
          if (x < 0 || z < 0 || x >= n || z >= n) continue;
          const i = z * n + x;
          if (!blocked[i] && dist[i] < 0) { dist[i] = 0; q[tail++] = i; }
        }
      }
    }

    while (head < tail) {
      const i = q[head++];
      const ix = i % n, iz = (i / n) | 0, d = dist[i] + 1;
      if (ix > 0 && !blocked[i - 1] && dist[i - 1] < 0) { dist[i - 1] = d; q[tail++] = i - 1; }
      if (ix < n - 1 && !blocked[i + 1] && dist[i + 1] < 0) { dist[i + 1] = d; q[tail++] = i + 1; }
      if (iz > 0 && !blocked[i - n] && dist[i - n] < 0) { dist[i - n] = d; q[tail++] = i - n; }
      if (iz < n - 1 && !blocked[i + n] && dist[i + n] < 0) { dist[i + n] = d; q[tail++] = i + n; }
    }
  },

  // Есть ли прямой проход от A до B (без препятствий)?
  lineClear(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    const step = 0.4;
    // последний метр не проверяем — там стоит сам игрок (может быть на ящике)
    for (let s = 0; s < len - 1.0; s += step) {
      const t = s / len;
      if (this.isBlockedAt(ax + dx * t, az + dz * t)) return false;
    }
    return true;
  },

  // Направление движения по полю потока. Записывает в out, возвращает false,
  // если идти «по сетке» не нужно (враг уже рядом с игроком).
  flowDirection(x, z, out) {
    const n = this.n, dist = this.dist, blocked = this.blocked;
    const ix = this.cellX(x), iz = this.cellZ(z);
    const i = iz * n + ix;
    let bestD = (!blocked[i] && dist[i] >= 0) ? dist[i] : Infinity;
    let best = -1;

    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dz === 0) continue;
        const nx = ix + dx, nz = iz + dz;
        if (nx < 0 || nz < 0 || nx >= n || nz >= n) continue;
        const j = nz * n + nx;
        if (blocked[j] || dist[j] < 0) continue;
        // по диагонали — только если не «срезаем» угол препятствия
        if (dx !== 0 && dz !== 0 && (blocked[iz * n + nx] || blocked[nz * n + ix])) continue;
        if (dist[j] < bestD) { bestD = dist[j]; best = j; }
      }
    }
    if (best < 0) return false;

    const tx = -this.half + ((best % n) + 0.5) * this.cell;
    const tz = -this.half + (((best / n) | 0) + 0.5) * this.cell;
    out.set(tx - x, 0, tz - z);
    if (out.lengthSq() < 1e-6) return false;
    out.normalize();
    return true;
  },
};
