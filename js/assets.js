// GitHub CC0 精灵素材加载器 + 末日废土暗调色彩分级处理
window.ASH = window.ASH || {};

ASH.Assets = (function () {
  const rawImages = {};
  const gradedSets = {};
  const props = {};
  let loadedCount = 0;
  let totalCount = 0;
  let ready = false;

  const CHAR_FILES = {
    hero_m: {
      idle: 'assets/sprites/chars/hero_m_idle.png',
      walk: [
        'assets/sprites/chars/hero_m_walk0.png',
        'assets/sprites/chars/hero_m_walk1.png',
        'assets/sprites/chars/hero_m_walk2.png',
        'assets/sprites/chars/hero_m_walk3.png'
      ],
      run: [
        'assets/sprites/chars/hero_m_run0.png',
        'assets/sprites/chars/hero_m_run1.png',
        'assets/sprites/chars/hero_m_run2.png'
      ],
      dash: 'assets/sprites/chars/hero_m_dash.png',
      atk: 'assets/sprites/chars/hero_m_atk.png',
      hurt: 'assets/sprites/chars/hero_m_hurt.png'
    },
    hero_f: {
      idle: 'assets/sprites/chars/hero_f_idle.png',
      walk: [
        'assets/sprites/chars/hero_f_walk0.png',
        'assets/sprites/chars/hero_f_walk1.png',
        'assets/sprites/chars/hero_f_walk2.png',
        'assets/sprites/chars/hero_f_walk3.png'
      ],
      run: [
        'assets/sprites/chars/hero_f_run0.png',
        'assets/sprites/chars/hero_f_run1.png',
        'assets/sprites/chars/hero_f_run2.png'
      ],
      dash: 'assets/sprites/chars/hero_f_dash.png',
      atk: 'assets/sprites/chars/hero_f_atk.png',
      hurt: 'assets/sprites/chars/hero_f_hurt.png'
    },
    zombie: {
      idle: 'assets/sprites/chars/zombie_idle.png',
      walk: [
        'assets/sprites/chars/zombie_walk0.png',
        'assets/sprites/chars/zombie_walk1.png',
        'assets/sprites/chars/zombie_walk2.png',
        'assets/sprites/chars/zombie_walk3.png'
      ],
      run: [
        'assets/sprites/chars/zombie_run0.png',
        'assets/sprites/chars/zombie_run1.png',
        'assets/sprites/chars/zombie_run2.png'
      ],
      atk: 'assets/sprites/chars/zombie_atk0.png',
      atk2: 'assets/sprites/chars/zombie_atk1.png',
      hurt: 'assets/sprites/chars/zombie_hurt.png'
    },
    robot: {
      idle: 'assets/sprites/chars/robot_idle.png',
      walk: [
        'assets/sprites/chars/robot_walk0.png',
        'assets/sprites/chars/robot_walk1.png',
        'assets/sprites/chars/robot_walk2.png',
        'assets/sprites/chars/robot_walk3.png'
      ],
      run: [
        'assets/sprites/chars/robot_run0.png',
        'assets/sprites/chars/robot_run1.png'
      ],
      atk: 'assets/sprites/chars/robot_atk.png',
      hurt: 'assets/sprites/chars/robot_hurt.png'
    },
    soldier: {
      idle: 'assets/sprites/chars/soldier_idle.png',
      walk: [
        'assets/sprites/chars/soldier_walk0.png',
        'assets/sprites/chars/soldier_walk1.png'
      ],
      run: [
        'assets/sprites/chars/soldier_walk0.png',
        'assets/sprites/chars/soldier_walk1.png'
      ],
      dash: 'assets/sprites/chars/soldier_dash.png',
      atk: 'assets/sprites/chars/soldier_atk0.png',
      atk2: 'assets/sprites/chars/soldier_atk1.png',
      hurt: 'assets/sprites/chars/soldier_hurt.png'
    }
  };

  const PROP_FILES = {
    barrel_rust: 'assets/sprites/props/barrel_rust.png',
    barrel_red: 'assets/sprites/props/barrel_red.png',
    barricade_metal: 'assets/sprites/props/barricade_metal.png',
    barricade_wood: 'assets/sprites/props/barricade_wood.png',
    crate_metal: 'assets/sprites/props/crate_metal.png',
    crate_wood: 'assets/sprites/props/crate_wood.png',
    sandbag: 'assets/sprites/props/sandbag.png',
    oil_spill: 'assets/sprites/props/oil_spill.png',
    wire: 'assets/sprites/props/wire.png',
    fence_hazard: 'assets/sprites/props/fence_hazard.png',
    dead_tree: 'assets/sprites/props/dead_tree.png',
    weapon_pistol: 'assets/sprites/props/weapon_pistol.png',
    weapon_rifle: 'assets/sprites/props/weapon_rifle.png',
    weapon_smg: 'assets/sprites/props/weapon_smg.png'
  };

  // 将原本偏明亮的 CC0 精灵做离屏末日暗调/锈蚀/辐射着色分级
  function gradeCanvas(img, opts) {
    if (!img || !img.width) return null;
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);

    try {
      const idata = ctx.getImageData(0, 0, c.width, c.height);
      const d = idata.data;
      const sat = opts.sat ?? 0.55;
      const bright = opts.bright ?? 0.88;
      const tr = opts.r ?? 0;
      const tg = opts.g ?? 0;
      const tb = opts.b ?? 0;
      const mix = opts.mix ?? 0.16;

      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 8) continue;
        let r = d[i];
        let g = d[i + 1];
        let b = d[i + 2];
        const lum = r * 0.299 + g * 0.587 + b * 0.114;
        r = (lum + (r - lum) * sat) * bright;
        g = (lum + (g - lum) * sat) * bright;
        b = (lum + (b - lum) * sat) * bright;
        r = r * (1 - mix) + tr * mix;
        g = g * (1 - mix) + tg * mix;
        b = b * (1 - mix) + tb * mix;
        d[i] = Math.max(0, Math.min(255, r));
        d[i + 1] = Math.max(0, Math.min(255, g));
        d[i + 2] = Math.max(0, Math.min(255, b));
      }
      ctx.putImageData(idata, 0, 0);
    } catch (e) {
      // file:// 下若受 CORS 限制，优雅退回 source-atop 轻度叠色
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = opts.fallbackOverlay || 'rgba(35, 32, 26, 0.28)';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.globalCompositeOperation = 'source-over';
    }
    return c;
  }

  function buildGradedSet(baseKey, opts) {
    const src = CHAR_FILES[baseKey];
    const out = {};
    for (const [k, v] of Object.entries(src)) {
      if (Array.isArray(v)) {
        out[k] = v.map(path => gradeCanvas(rawImages[path], opts)).filter(Boolean);
      } else {
        out[k] = gradeCanvas(rawImages[v], opts);
      }
    }
    return out;
  }

  function loadImage(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        rawImages[src] = img;
        loadedCount++;
        resolve(img);
      };
      img.onerror = () => {
        loadedCount++;
        resolve(null);
      };
      img.src = src;
    });
  }

  async function loadAll(onProgress) {
    const paths = new Set();
    Object.values(CHAR_FILES).forEach(set => {
      Object.values(set).forEach(v => {
        if (Array.isArray(v)) v.forEach(p => paths.add(p));
        else paths.add(v);
      });
    });
    Object.values(PROP_FILES).forEach(p => paths.add(p));

    totalCount = paths.size;
    loadedCount = 0;

    const list = Array.from(paths);
    await Promise.all(list.map(async (p) => {
      await loadImage(p);
      if (onProgress) onProgress(loadedCount, totalCount);
    }));

    // 为每个阵营/兵种生成末日暗调分级版本
    gradedSets.hero_m = buildGradedSet('hero_m', {
      sat: 0.56, bright: 0.88, r: 145, g: 130, b: 96, mix: 0.2,
      fallbackOverlay: 'rgba(65, 58, 42, 0.25)'
    });
    gradedSets.hero_f = buildGradedSet('hero_f', {
      sat: 0.58, bright: 0.89, r: 132, g: 120, b: 100, mix: 0.18,
      fallbackOverlay: 'rgba(60, 52, 42, 0.25)'
    });
    gradedSets.soldier_hero = buildGradedSet('soldier', {
      sat: 0.55, bright: 0.9, r: 120, g: 130, b: 98, mix: 0.2,
      fallbackOverlay: 'rgba(50, 58, 42, 0.24)'
    });

    // 敌人暗调分级：明显区分类型，同时融入灰烬废土色调
    gradedSets.zombie_walker = buildGradedSet('zombie', {
      sat: 0.42, bright: 0.78, r: 96, g: 108, b: 84, mix: 0.28,
      fallbackOverlay: 'rgba(42, 48, 36, 0.34)'
    });
    gradedSets.zombie_runner = buildGradedSet('zombie', {
      sat: 0.52, bright: 0.78, r: 155, g: 64, b: 50, mix: 0.38,
      fallbackOverlay: 'rgba(110, 38, 28, 0.38)'
    });
    gradedSets.zombie_bloater = buildGradedSet('zombie', {
      sat: 0.58, bright: 0.82, r: 138, g: 156, b: 64, mix: 0.38,
      fallbackOverlay: 'rgba(92, 108, 36, 0.36)'
    });
    gradedSets.zombie_boss = buildGradedSet('zombie', {
      sat: 0.62, bright: 0.74, r: 126, g: 150, b: 74, mix: 0.42,
      fallbackOverlay: 'rgba(72, 96, 36, 0.42)'
    });

    gradedSets.robot_scout = buildGradedSet('robot', {
      sat: 0.48, bright: 0.8, r: 156, g: 98, b: 62, mix: 0.32,
      fallbackOverlay: 'rgba(96, 56, 34, 0.34)'
    });
    gradedSets.robot_boss = buildGradedSet('robot', {
      sat: 0.54, bright: 0.72, r: 174, g: 76, b: 48, mix: 0.4,
      fallbackOverlay: 'rgba(116, 44, 24, 0.4)'
    });

    gradedSets.soldier_elite = buildGradedSet('soldier', {
      sat: 0.32, bright: 0.72, r: 138, g: 72, b: 54, mix: 0.34,
      fallbackOverlay: 'rgba(92, 42, 30, 0.38)'
    });
    gradedSets.soldier_boss = buildGradedSet('soldier', {
      sat: 0.42, bright: 0.72, r: 180, g: 72, b: 46, mix: 0.44,
      fallbackOverlay: 'rgba(128, 38, 22, 0.42)'
    });

    // 道具暗调分级
    for (const [k, p] of Object.entries(PROP_FILES)) {
      const raw = rawImages[p];
      if (!raw) continue;
      if (k === 'barrel_red') {
        props[k] = gradeCanvas(raw, { sat: 0.78, bright: 0.86, r: 160, g: 52, b: 42, mix: 0.14 });
      } else if (k.startsWith('weapon_')) {
        props[k] = gradeCanvas(raw, { sat: 0.35, bright: 0.85, r: 100, g: 98, b: 92, mix: 0.16 });
      } else {
        props[k] = gradeCanvas(raw, { sat: 0.45, bright: 0.78, r: 94, g: 86, b: 74, mix: 0.26 });
      }
    }

    ready = true;
  }

  return {
    loadAll,
    isReady() { return ready; },
    getSet(name) { return gradedSets[name] || null; },
    getProp(name) { return props[name] || null; },
    getPreviewFrame(setName) {
      const s = gradedSets[setName];
      return s ? (s.idle || (s.walk && s.walk[0])) : null;
    }
  };
})();
