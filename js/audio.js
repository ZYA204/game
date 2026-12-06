// 轻量 Web Audio 战术合成音效（干脆、克制、零外部依赖）
window.ASH = window.ASH || {};

ASH.Audio = (function () {
  let ctx = null;
  let enabled = true;
  let noiseBuf = null;
  let lastPlay = {};

  function ensure() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      const len = ctx.sampleRate * 0.5;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function throttle(key, minMs) {
    const now = performance.now();
    if (lastPlay[key] && now - lastPlay[key] < minMs) return true;
    lastPlay[key] = now;
    return false;
  }

  function playNoise(duration, filterFreq, q, gainVal, type = 'bandpass') {
    const c = ensure();
    if (!c || !noiseBuf) return;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const filt = c.createBiquadFilter();
    filt.type = type;
    filt.frequency.value = filterFreq;
    filt.Q.value = q;
    const g = c.createGain();
    const t = c.currentTime;
    g.gain.setValueAtTime(gainVal, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(filt).connect(g).connect(c.destination);
    src.start(t);
    src.stop(t + duration);
  }

  function playTone(freqStart, freqEnd, duration, type, gainVal) {
    const c = ensure();
    if (!c) return;
    const osc = c.createOscillator();
    const g = c.createGain();
    const t = c.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + duration);
    g.gain.setValueAtTime(gainVal, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(g).connect(c.destination);
    osc.start(t);
    osc.stop(t + duration);
  }

  return {
    unlock() { ensure(); },
    isEnabled() { return enabled; },
    setEnabled(val) { enabled = !!val; },
    toggle() { enabled = !enabled; return enabled; },

    rifle(overcharge) {
      if (throttle('rifle', 55)) return;
      playNoise(overcharge ? 0.11 : 0.06, overcharge ? 1200 : 1850, 1.4, overcharge ? 0.14 : 0.08);
      playTone(overcharge ? 260 : 190, 62, overcharge ? 0.11 : 0.055, 'triangle', overcharge ? 0.12 : 0.07);
    },
    shotgun() {
      if (throttle('shotgun', 110)) return;
      playNoise(0.14, 720, 0.8, 0.16, 'lowpass');
      playTone(135, 42, 0.13, 'sawtooth', 0.11);
    },
    turret() {
      if (throttle('turret', 70)) return;
      playNoise(0.04, 2400, 2.0, 0.05);
      playTone(320, 140, 0.035, 'square', 0.035);
    },
    arc() {
      if (throttle('arc', 90)) return;
      playTone(880, 320, 0.09, 'sawtooth', 0.055);
      playNoise(0.07, 3200, 2.5, 0.05);
    },
    boom() {
      if (throttle('boom', 120)) return;
      playNoise(0.28, 360, 0.7, 0.2, 'lowpass');
      playTone(110, 34, 0.25, 'sine', 0.18);
    },
    hit() {
      if (throttle('hit', 45)) return;
      playTone(150, 75, 0.04, 'triangle', 0.055);
    },
    playerHurt() {
      if (throttle('hurt', 160)) return;
      playTone(170, 58, 0.15, 'sawtooth', 0.14);
      playNoise(0.1, 600, 1.0, 0.1);
    },
    dash() {
      playNoise(0.12, 950, 0.9, 0.09);
    },
    xp() {
      if (throttle('xp', 55)) return;
      playTone(540 + Math.random() * 90, 780, 0.055, 'sine', 0.045);
    },
    levelUp() {
      playTone(440, 440, 0.11, 'triangle', 0.09);
      setTimeout(() => playTone(554, 554, 0.12, 'triangle', 0.09), 90);
      setTimeout(() => playTone(659, 659, 0.2, 'triangle', 0.1), 180);
    },
    emp() {
      playTone(420, 85, 0.32, 'sawtooth', 0.11);
      playNoise(0.22, 1600, 1.5, 0.08);
    },
    uiClick() {
      playTone(460, 320, 0.04, 'triangle', 0.06);
    },
    bossWarn() {
      playTone(140, 110, 0.35, 'sawtooth', 0.12);
      setTimeout(() => playTone(120, 85, 0.45, 'sawtooth', 0.13), 260);
    }
  };
})();
