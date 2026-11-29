/* ============================================================
 *  main.js — ЗАПУСК ИГРЫ И ГЛАВНЫЙ ЦИКЛ
 *  Создаёт рендерер, сцену, свет и небо, связывает все модули
 *  и управляет состояниями игры:
 *    'menu'     — стартовый экран
 *    'playing'  — идёт игра
 *    'paused'   — пауза (Esc / потеря захвата мыши)
 *    'gameover' — игрок погиб
 * ============================================================ */

(function () {
  const cfg = TS.CONFIG;

  // Объект игры: счёт, статистика и переходы между состояниями
  const Game = TS.Game = {
    state: 'menu',
    score: 0,
    shots: 0,
    hits: 0,
    best: 0,

    addScore(n) {
      this.score += n;
      TS.HUD.setScore(this.score);
    },

    newGame() {
      this.score = this.shots = this.hits = 0;
      TS.Player.reset();
      TS.Weapon.reset();
      TS.Enemies.reset();
      TS.Effects.reset();
      TS.HUD.reset();
      TS.HUD.setScore(0);
      TS.HUD.setWave(1);
      TS.HUD.setHP(TS.Player.hp, cfg.player.maxHP);
    },

    setState(s) {
      this.state = s;
      document.body.className = 'state-' + s;
      ui.start.classList.toggle('hidden', s !== 'menu');
      ui.pause.classList.toggle('hidden', s !== 'paused');
      ui.gameover.classList.toggle('hidden', s !== 'gameover');
    },

    gameOver() {
      if (this.state === 'gameover') return;
      TS.Audio.gameOver();
      const isRecord = this.score > this.best;
      if (isRecord) {
        this.best = this.score;
        try { localStorage.setItem('tacticalStrikeBest', String(this.best)); } catch (e) { /* без сохранения */ }
      }
      document.getElementById('go-score').textContent = this.score;
      document.getElementById('go-wave').textContent = Math.max(1, TS.Enemies.wave);
      document.getElementById('go-kills').textContent = TS.Enemies.kills;
      document.getElementById('go-accuracy').textContent =
        (this.shots ? Math.round((this.hits / this.shots) * 100) : 0) + '%';
      document.getElementById('go-record').classList.toggle('hidden', !isRecord || this.score === 0);
      document.getElementById('best-score').textContent = this.best;
      this.setState('gameover');
      TS.Input.exitLock();
    },
  };

  let renderer, scene, camera, weaponScene, weaponCamera, clock;
  let navTimer = 0;
  const ui = {};

  // ---------- Сцена, свет, небо ----------
  function createWorld() {
    scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xbfd3e6, 45, 140);

    // Небо: большая сфера с градиентом (рисуется изнутри)
    const skyGeo = new THREE.SphereGeometry(200, 24, 12);
    const top = new THREE.Color(0x4f86c6), bottom = new THREE.Color(0xd8e6f2);
    const colors = [];
    const pos = skyGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const t = Math.max(0, Math.min(1, pos.getY(i) / 200 + 0.1));
      const c = bottom.clone().lerp(top, Math.pow(t, 0.6));
      colors.push(c.r, c.g, c.b);
    }
    skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    scene.add(new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })));

    // Свет: мягкий «небесный» + солнце с тенями
    scene.add(new THREE.HemisphereLight(0xdfeaff, 0x5a5040, 0.75));
    const sun = new THREE.DirectionalLight(0xfff1d6, 1.1);
    sun.position.set(25, 40, 15);
    if (cfg.graphics.shadows) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(cfg.graphics.shadowMapSize, cfg.graphics.shadowMapSize);
      const s = sun.shadow.camera;
      s.left = -38; s.right = 38; s.top = 38; s.bottom = -38; s.near = 1; s.far = 120;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.02;
    }
    scene.add(sun);

    // Основная камера (глаза игрока)
    camera = new THREE.PerspectiveCamera(cfg.graphics.fov, innerWidth / innerHeight, 0.05, 400);
    scene.add(camera);

    // Отдельная сцена и камера для модели оружия
    weaponScene = new THREE.Scene();
    weaponCamera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.01, 5);
  }

  function createRenderer() {
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, cfg.graphics.maxPixelRatio));
    renderer.setSize(innerWidth, innerHeight);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.shadowMap.enabled = cfg.graphics.shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.autoClear = false; // очищаем вручную: сначала мир, потом оружие поверх
    document.getElementById('game-container').appendChild(renderer.domElement);
  }

  function onResize() {
    camera.aspect = weaponCamera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    weaponCamera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  }

  // ---------- Экраны и захват мыши ----------
  function setupUI() {
    ui.start = document.getElementById('start-screen');
    ui.pause = document.getElementById('pause-screen');
    ui.gameover = document.getElementById('gameover-screen');

    try { Game.best = parseInt(localStorage.getItem('tacticalStrikeBest'), 10) || 0; } catch (e) { Game.best = 0; }
    document.getElementById('best-score').textContent = Game.best;

    // Клик по стартовому экрану / паузе → включаем захват мыши
    const lock = () => { TS.Audio.init(); TS.Input.requestLock(); };
    ui.start.addEventListener('click', lock);
    ui.pause.addEventListener('click', lock);
    renderer.domElement.addEventListener('click', () => { if (Game.state === 'playing' && !TS.Input.locked) lock(); });

    // Рестарт после Game Over
    document.getElementById('restart-button').addEventListener('click', (e) => {
      e.stopPropagation();
      Game.setState('menu'); // если браузер не даст захват сразу — останется стартовый экран
      lock();
    });

    // Реакция на включение/выключение захвата мыши
    TS.Input.onLockChange = (locked) => {
      if (locked) {
        if (Game.state === 'menu') Game.newGame();
        if (Game.state === 'menu' || Game.state === 'paused') Game.setState('playing');
      } else if (Game.state === 'playing') {
        Game.setState('paused');
      }
    };
  }

  // ---------- Главный цикл ----------
  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05); // не больше 50 мс, чтобы не «телепортироваться» при лагах

    if (Game.state === 'playing') {
      TS.Player.update(dt);

      // поле потока для врагов пересчитываем 4 раза в секунду
      navTimer -= dt;
      if (navTimer <= 0) {
        TS.Nav.update(TS.Player.position.x, TS.Player.position.z);
        navTimer = 0.25;
      }

      TS.Weapon.update(dt);
      TS.Enemies.update(dt);
      TS.Effects.update(dt);
    } else if (Game.state === 'menu') {
      // на стартовом экране камера медленно осматривает арену
      TS.Player.yaw += dt * 0.12;
      TS.Player.updateCamera(0);
    }
    TS.HUD.update(dt);

    renderer.clear();
    renderer.render(scene, camera);
    if (Game.state !== 'menu') {
      renderer.clearDepth();
      renderer.render(weaponScene, weaponCamera);
    }
  }

  // ---------- Старт ----------
  function init() {
    // Правильная работа с цветами: hex-цвета материалов считаются sRGB
    // (без этого цвета выглядят «выбеленными»)
    if (THREE.ColorManagement) THREE.ColorManagement.legacyMode = false;

    createWorld();
    createRenderer();

    TS.Map.build(scene);
    TS.Nav.build(TS.Map.colliders);
    TS.Effects.init(scene);
    TS.HUD.init();
    TS.Player.init(camera);
    TS.Weapon.init(weaponScene);
    TS.Enemies.init(scene);
    TS.Input.init(renderer.domElement);

    setupUI();
    Game.setState('menu');
    Game.newGame();

    window.addEventListener('resize', onResize);
    clock = new THREE.Clock();
    animate();
  }

  init();
})();
