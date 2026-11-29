/* ============================================================
 *  textures.js — ПРОЦЕДУРНЫЕ ТЕКСТУРЫ
 *  Все текстуры рисуются кодом на <canvas>, поэтому не нужны
 *  файлы картинок. Чтобы поменять вид — правь функции draw*().
 * ============================================================ */

TS.Textures = (function () {
  const cache = {};

  // Создаёт квадратный canvas нужного размера
  function createCanvas(size) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    return { canvas, ctx: canvas.getContext('2d') };
  }

  // Добавляет «зерно» (шум) — текстура выглядит менее пластиковой
  function addNoise(ctx, size, strength) {
    const img = ctx.getImageData(0, 0, size, size);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * strength;
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
    ctx.putImageData(img, 0, 0);
  }

  // Случайное число в диапазоне
  const rand = (a, b) => a + Math.random() * (b - a);

  // ---------- Пол: бетонная плитка ----------
  function drawFloor() {
    const size = 512, tiles = 4, t = size / tiles;
    const { canvas, ctx } = createCanvas(size);
    for (let y = 0; y < tiles; y++) {
      for (let x = 0; x < tiles; x++) {
        const v = rand(96, 112) | 0;
        ctx.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
        ctx.fillRect(x * t, y * t, t, t);
        // лёгкие пятна на плитке
        for (let k = 0; k < 6; k++) {
          ctx.fillStyle = `rgba(40,38,34,${rand(0.03, 0.08)})`;
          ctx.beginPath();
          ctx.arc(x * t + rand(0, t), y * t + rand(0, t), rand(6, 26), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    // швы между плитками
    ctx.strokeStyle = 'rgba(35,33,30,0.9)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= tiles; i++) {
      ctx.beginPath(); ctx.moveTo(i * t, 0); ctx.lineTo(i * t, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * t); ctx.lineTo(size, i * t); ctx.stroke();
    }
    addNoise(ctx, size, 18);
    return canvas;
  }

  // ---------- Внешние стены: кирпич песочного цвета ----------
  function drawBrick() {
    const size = 512, bw = 64, bh = 32;
    const { canvas, ctx } = createCanvas(size);
    ctx.fillStyle = '#8c8170'; // раствор
    ctx.fillRect(0, 0, size, size);
    for (let row = 0; row < size / bh; row++) {
      const offset = (row % 2) * (bw / 2);
      for (let col = -1; col < size / bw + 1; col++) {
        const r = rand(176, 200) | 0, g = (r * 0.86) | 0, b = (r * 0.66) | 0;
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(col * bw + offset + 2, row * bh + 2, bw - 4, bh - 4);
      }
    }
    addNoise(ctx, size, 16);
    return canvas;
  }

  // ---------- Внутренние стены: бетонные панели ----------
  function drawConcrete() {
    const size = 512;
    const { canvas, ctx } = createCanvas(size);
    ctx.fillStyle = '#9c9b95';
    ctx.fillRect(0, 0, size, size);
    // разводы
    for (let k = 0; k < 40; k++) {
      ctx.fillStyle = `rgba(${Math.random() < 0.5 ? '60,60,55' : '200,200,195'},${rand(0.03, 0.07)})`;
      ctx.beginPath();
      ctx.arc(rand(0, size), rand(0, size), rand(20, 80), 0, Math.PI * 2);
      ctx.fill();
    }
    // стыки панелей
    ctx.strokeStyle = 'rgba(50,50,48,0.8)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, size - 4, size - 4);
    // технологические отверстия
    ctx.fillStyle = 'rgba(45,45,42,0.85)';
    [[64, 64], [448, 64], [64, 448], [448, 448]].forEach(([x, y]) => {
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
    });
    // жёлто-чёрная полоса снизу (нижняя часть текстуры = низ стены)
    const stripeH = 40;
    for (let x = -stripeH; x < size; x += 40) {
      ctx.fillStyle = '#d9a21b';
      ctx.beginPath();
      ctx.moveTo(x, size); ctx.lineTo(x + 20, size); ctx.lineTo(x + 20 + stripeH, size - stripeH); ctx.lineTo(x + stripeH, size - stripeH);
      ctx.fill();
    }
    addNoise(ctx, size, 14);
    return canvas;
  }

  // ---------- Деревянный ящик ----------
  function drawCrate() {
    const size = 256, frame = 22;
    const { canvas, ctx } = createCanvas(size);
    // доски
    const planks = 4, ph = size / planks;
    for (let i = 0; i < planks; i++) {
      const v = rand(150, 175) | 0;
      ctx.fillStyle = `rgb(${v},${(v * 0.68) | 0},${(v * 0.38) | 0})`;
      ctx.fillRect(0, i * ph, size, ph);
      // волокна древесины
      for (let k = 0; k < 14; k++) {
        ctx.strokeStyle = `rgba(80,45,15,${rand(0.15, 0.35)})`;
        ctx.lineWidth = rand(0.5, 1.5);
        const y = i * ph + rand(2, ph - 2);
        ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(size * 0.3, y + rand(-3, 3), size * 0.7, y + rand(-3, 3), size, y); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(50,28,10,0.8)';
      ctx.fillRect(0, i * ph, size, 2);
    }
    // рамка и диагональная распорка
    ctx.fillStyle = '#6e4620';
    ctx.fillRect(0, 0, size, frame); ctx.fillRect(0, size - frame, size, frame);
    ctx.fillRect(0, 0, frame, size); ctx.fillRect(size - frame, 0, frame, size);
    ctx.save();
    ctx.translate(size / 2, size / 2); ctx.rotate(Math.PI / 4);
    ctx.fillRect(-size * 0.7, -frame / 2, size * 1.4, frame);
    ctx.restore();
    ctx.strokeStyle = 'rgba(30,15,5,0.7)'; ctx.lineWidth = 2;
    ctx.strokeRect(frame, frame, size - frame * 2, size - frame * 2);
    ctx.strokeRect(1, 1, size - 2, size - 2);
    // гвозди
    ctx.fillStyle = '#2a2520';
    [[11, 11], [size - 11, 11], [11, size - 11], [size - 11, size - 11]].forEach(([x, y]) => {
      ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
    });
    addNoise(ctx, size, 16);
    return canvas;
  }

  // ---------- Металлический контейнер (гофра) ----------
  function drawMetal() {
    const size = 256;
    const { canvas, ctx } = createCanvas(size);
    ctx.fillStyle = '#4d5a47';
    ctx.fillRect(0, 0, size, size);
    for (let x = 0; x < size; x += 16) {
      const g = ctx.createLinearGradient(x, 0, x + 16, 0);
      g.addColorStop(0, 'rgba(0,0,0,0.25)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.12)');
      g.addColorStop(1, 'rgba(0,0,0,0.25)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 16, size);
    }
    // ржавчина
    for (let k = 0; k < 18; k++) {
      ctx.fillStyle = `rgba(120,60,25,${rand(0.08, 0.25)})`;
      ctx.beginPath(); ctx.arc(rand(0, size), rand(0, size), rand(2, 12), 0, Math.PI * 2); ctx.fill();
    }
    addNoise(ctx, size, 12);
    return canvas;
  }

  // ---------- След от пули ----------
  function drawBulletHole() {
    const size = 64;
    const { canvas, ctx } = createCanvas(size);
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(10,10,10,1)');
    g.addColorStop(0.25, 'rgba(20,18,15,0.95)');
    g.addColorStop(0.45, 'rgba(40,35,30,0.5)');
    g.addColorStop(1, 'rgba(40,35,30,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return canvas;
  }

  // ---------- Вспышка выстрела ----------
  function drawMuzzleFlash() {
    const size = 128;
    const { canvas, ctx } = createCanvas(size);
    ctx.translate(64, 64);
    // лучи-«звезда»
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      const g = ctx.createLinearGradient(0, 0, 60, 0);
      g.addColorStop(0, 'rgba(255,240,180,1)');
      g.addColorStop(1, 'rgba(255,140,30,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(62, 0); ctx.lineTo(0, 7); ctx.fill();
    }
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 40);
    g.addColorStop(0, 'rgba(255,255,230,1)');
    g.addColorStop(0.4, 'rgba(255,190,80,0.8)');
    g.addColorStop(1, 'rgba(255,120,20,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 40, 0, Math.PI * 2); ctx.fill();
    return canvas;
  }

  const drawers = {
    floor: drawFloor,
    brick: drawBrick,
    concrete: drawConcrete,
    crate: drawCrate,
    metal: drawMetal,
    bulletHole: drawBulletHole,
    muzzleFlash: drawMuzzleFlash,
  };

  // Возвращает THREE.Texture по имени (создаётся один раз и кешируется)
  function get(name) {
    if (cache[name]) return cache[name];
    const tex = new THREE.CanvasTexture(drawers[name]());
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 8;
    cache[name] = tex;
    return tex;
  }

  return { get };
})();
