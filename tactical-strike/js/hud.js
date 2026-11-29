/* ============================================================
 *  hud.js — ИНТЕРФЕЙС ПОВЕРХ ИГРЫ
 *  Обычные HTML-элементы (см. index.html и css/style.css).
 *  Здесь только функции, которые меняют их содержимое.
 * ============================================================ */

TS.HUD = {
  el: {},
  bannerTimer: 0,
  hitTimer: 0,
  damageAlpha: 0,

  init() {
    const $ = (id) => document.getElementById(id);
    this.el = {
      score: $('score-value'),
      wave: $('wave-value'),
      enemies: $('enemies-value'),
      hp: $('hp-value'),
      hpBar: $('hp-bar'),
      healthBox: $('health-box'),
      mag: $('ammo-mag'),
      reserve: $('ammo-reserve'),
      ammoBox: $('ammo-box'),
      reloadIndicator: $('reload-indicator'),
      reloadBar: $('reload-bar'),
      crosshair: $('crosshair'),
      hitmarker: $('hitmarker'),
      banner: $('banner'),
      bannerTitle: $('banner-title'),
      bannerSub: $('banner-sub'),
      popups: $('popups'),
      damage: $('damage-overlay'),
    };
  },

  setScore(v) { this.el.score.textContent = v; },
  setWave(v) { this.el.wave.textContent = v; },
  setEnemies(v) { this.el.enemies.textContent = v; },

  setHP(hp, max) {
    const v = Math.max(0, Math.ceil(hp));
    this.el.hp.textContent = v;
    const p = Math.max(0, hp / max);
    this.el.hpBar.style.width = (p * 100) + '%';
    this.el.healthBox.classList.toggle('low', p <= 0.3);
  },

  setAmmo(mag, reserve, magSize) {
    this.el.mag.textContent = mag;
    this.el.reserve.textContent = reserve;
    this.el.ammoBox.classList.toggle('low', mag <= magSize * 0.2);
  },

  // progress: 0..1 во время перезарядки, или -1 — скрыть
  setReload(progress) {
    const show = progress >= 0;
    this.el.reloadIndicator.style.display = show ? 'block' : 'none';
    if (show) this.el.reloadBar.style.width = (progress * 100) + '%';
  },

  // Разводим линии прицела в зависимости от разброса оружия
  setCrosshairSpread(spread) {
    const gap = 5 + spread * 450;
    this.el.crosshair.style.setProperty('--gap', gap.toFixed(1) + 'px');
  },

  hitMarker(kill) {
    this.el.hitmarker.classList.remove('show', 'kill');
    void this.el.hitmarker.offsetWidth; // перезапуск CSS-анимации
    this.el.hitmarker.classList.add('show');
    if (kill) this.el.hitmarker.classList.add('kill');
  },

  // Всплывающий текст «+100»
  popup(text) {
    const div = document.createElement('div');
    div.className = 'popup';
    div.textContent = text;
    this.el.popups.appendChild(div);
    setTimeout(() => div.remove(), 900);
  },

  damageFlash(amount) {
    this.damageAlpha = Math.min(0.85, this.damageAlpha + amount / 30);
  },

  showBanner(title, sub, duration = 2.5) {
    this.el.bannerTitle.textContent = title;
    this.el.bannerSub.textContent = sub || '';
    this.el.banner.classList.add('show');
    this.bannerTimer = duration;
  },

  update(dt) {
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.el.banner.classList.remove('show');
    }
    if (this.damageAlpha > 0) {
      this.damageAlpha = Math.max(0, this.damageAlpha - dt * 1.2);
      this.el.damage.style.opacity = this.damageAlpha;
    }
  },

  reset() {
    this.damageAlpha = 0;
    this.el.damage.style.opacity = 0;
    this.el.banner.classList.remove('show');
    this.el.popups.innerHTML = '';
    this.setReload(-1);
  },
};
