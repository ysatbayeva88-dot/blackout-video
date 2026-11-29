/* ============================================================
 *  audio.js — ЗВУКИ
 *  Все звуки синтезируются через Web Audio API (шум + тоны),
 *  поэтому аудиофайлы не нужны.
 *  Браузер разрешает звук только после клика — поэтому init()
 *  вызывается при нажатии на стартовый экран.
 * ============================================================ */

TS.Audio = (function () {
  let ctx = null;          // AudioContext
  let master = null;       // общий регулятор громкости
  let noiseBuffer = null;  // заранее сгенерированный белый шум

  function init() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.45; // ОБЩАЯ ГРОМКОСТЬ
    master.connect(ctx.destination);

    // 1 секунда белого шума — основа для выстрелов, шагов, щелчков
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  // Короткий отфильтрованный шум с затуханием
  function noise(duration, filterType, freq, q, volume, delay = 0) {
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(filter).connect(gain).connect(master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + duration + 0.02);
  }

  // Тон с изменением частоты (например, «бум» или «пиу»)
  function tone(type, freqStart, freqEnd, duration, volume, delay = 0) {
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(freqEnd, 1), t + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  return {
    init,
    // выстрел автомата: хлопок + низкий «удар»
    shot() {
      noise(0.16, 'lowpass', 2600, 0.7, 0.9);
      noise(0.04, 'highpass', 3500, 0.5, 0.35);
      tone('sine', 160, 45, 0.14, 0.7);
    },
    empty() { noise(0.03, 'highpass', 4000, 1, 0.35); },
    // перезарядка: магазин вынут → вставлен → затвор
    reload() {
      noise(0.05, 'bandpass', 1800, 3, 0.5, 0.25);
      noise(0.06, 'bandpass', 1200, 3, 0.6, 1.15);
      noise(0.05, 'bandpass', 2400, 4, 0.6, 1.6);
      noise(0.05, 'bandpass', 2000, 4, 0.5, 1.72);
    },
    hit() { tone('square', 1500, 1300, 0.05, 0.12); },
    enemyDeath() { tone('sawtooth', 380, 70, 0.4, 0.22); },
    enemyAttack() { noise(0.12, 'bandpass', 700, 2, 0.5); },
    hurt() {
      tone('sine', 130, 55, 0.25, 0.6);
      noise(0.12, 'lowpass', 600, 1, 0.4);
    },
    step() { noise(0.07, 'lowpass', 380 + Math.random() * 120, 1, 0.18); },
    jump() { noise(0.08, 'lowpass', 500, 1, 0.15); },
    waveStart() {
      tone('triangle', 440, 440, 0.15, 0.3);
      tone('triangle', 660, 660, 0.3, 0.3, 0.15);
    },
    waveClear() {
      tone('triangle', 520, 520, 0.12, 0.25);
      tone('triangle', 780, 780, 0.12, 0.25, 0.12);
      tone('triangle', 1040, 1040, 0.3, 0.25, 0.24);
    },
    gameOver() { tone('sawtooth', 300, 50, 1.2, 0.3); },
  };
})();
