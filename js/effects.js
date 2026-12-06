// 战术克制低特效系统（清晰、低噪、无刺眼泛光）
window.ASH = window.ASH || {};

ASH.Effects = (function () {
  let lowVfx = true; // 默认开启低特效（清晰优先）
  let showDmgNumbers = true;

  const particles = [];
  const decals = [];
  const tracers = [];
  const rings = [];
  const texts = [];
  const ashMotes = [];

  function initAsh(viewW, viewH) {
    ashMotes.length = 0;
    const count = lowVfx ? 14 : 26;
    for (let i = 0; i < count; i++) {
      ashMotes.push({
        x: Math.random() * viewW,
        y: Math.random() * viewH,
        vx: -10 - Math.random() * 14,
        vy: 8 + Math.random() * 12,
        r: 1 + Math.random() * 1.4,
        a: 0.14 + Math.random() * 0.18
      });
    }
  }

  function capParticles() {
    const maxP = lowVfx ? 75 : 145;
    if (particles.length > maxP) {
      particles.splice(0, particles.length - maxP);
    }
  }

  function addParticle(p) {
    particles.push(p);
    capParticles();
  }

  return {
    reset() {
      particles.length = 0;
      decals.length = 0;
      tracers.length = 0;
      rings.length = 0;
      texts.length = 0;
    },
    initAsh,
    isLowVfx() { return lowVfx; },
    setLowVfx(v) { lowVfx = !!v; },
    toggleLowVfx() { lowVfx = !lowVfx; return lowVfx; },
    isShowDmg() { return showDmgNumbers; },
    toggleDmg() { showDmgNumbers = !showDmgNumbers; return showDmgNumbers; },

    // 轻微弹道线（克制细线，不炫目）
    tracer(x1, y1, x2, y2, color = 'rgba(218, 184, 118, 0.55)', width = 1.6, life = 0.08) {
      if (tracers.length > (lowVfx ? 24 : 45)) tracers.shift();
      tracers.push({ x1, y1, x2, y2, color, width, life, maxLife: life });
    },

    // 克制枪口微闪 + 弹壳
    muzzle(x, y, angle) {
      addParticle({
        x: x + Math.cos(angle) * 6,
        y: y + Math.sin(angle) * 6,
        vx: Math.cos(angle) * 28,
        vy: Math.sin(angle) * 28,
        size: lowVfx ? 3.5 : 5,
        color: '#d9b574',
        life: 0.06,
        maxLife: 0.06,
        kind: 'spark'
      });
      // 微小黄铜弹壳
      if (!lowVfx || Math.random() < 0.55) {
        const side = angle + Math.PI * 0.55 + (Math.random() - 0.5) * 0.5;
        addParticle({
          x, y,
          vx: Math.cos(side) * (35 + Math.random() * 25),
          vy: Math.sin(side) * (35 + Math.random() * 25) - 18,
          size: 2.3,
          color: '#b59456',
          life: 0.35,
          maxLife: 0.35,
          kind: 'shell',
          drag: 0.9
        });
      }
    },

    // 受击点（暗红血点或铁锈火花）
    hit(x, y, isMetal = false) {
      const count = lowVfx ? 3 : 5;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 40 + Math.random() * 65;
        addParticle({
          x, y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: isMetal ? 2.2 : 2.8,
          color: isMetal ? '#c9985a' : '#8f3028',
          life: 0.18 + Math.random() * 0.12,
          maxLife: 0.3,
          kind: 'dot',
          drag: 0.88
        });
      }
    },

    // 克制尘土/死亡烟尘
    dust(x, y, count = 4, color = '#666258') {
      const n = lowVfx ? Math.max(2, Math.round(count * 0.6)) : count;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 16 + Math.random() * 34;
        addParticle({
          x: x + (Math.random() - 0.5) * 8,
          y: y + (Math.random() - 0.5) * 8,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 6,
          size: 4 + Math.random() * 4,
          color,
          life: 0.28 + Math.random() * 0.2,
          maxLife: 0.48,
          kind: 'dust',
          drag: 0.92
        });
      }
    },

    // 地面残留暗渍（死亡血迹/焦痕，上限控制避免杂乱）
    decal(x, y, radius, color = 'rgba(72, 26, 22, 0.36)') {
      if (decals.length > (lowVfx ? 42 : 75)) decals.shift();
      decals.push({ x, y, r: radius, color, life: 16, maxLife: 16 });
    },

    // 克制冲击圆环（手雷、油桶、EMP、升级波纹）
    ring(x, y, maxR, color = 'rgba(196, 134, 72, 0.55)', lineWidth = 2.2, life = 0.28) {
      if (rings.length > 22) rings.shift();
      rings.push({ x, y, r: maxR * 0.18, maxR, color, lineWidth, life, maxLife: life });
    },

    // 爆炸（低特效：清晰圆环 + 少量灰烟 + 地面焦痕，绝不糊屏）
    explosion(x, y, radius, tint = '#c47b45') {
      this.ring(x, y, radius, tint, 2.5, 0.26);
      this.dust(x, y, lowVfx ? 5 : 9, '#57524a');
      this.decal(x, y, radius * 0.48, 'rgba(20, 18, 16, 0.42)');
      const sparks = lowVfx ? 5 : 9;
      for (let i = 0; i < sparks; i++) {
        const a = (Math.PI * 2 * i) / sparks + Math.random() * 0.3;
        const spd = 70 + Math.random() * 85;
        addParticle({
          x, y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: 2.6,
          color: tint,
          life: 0.2 + Math.random() * 0.14,
          maxLife: 0.34,
          kind: 'spark',
          drag: 0.88
        });
      }
    },

    // 清晰浮动伤害/提示文字
    floatText(x, y, text, color = '#e4dfd2', crit = false) {
      if (!showDmgNumbers && typeof text === 'number') return;
      if (texts.length > (lowVfx ? 28 : 48)) texts.shift();
      texts.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y - 14,
        vy: crit ? -48 : -34,
        text: String(text),
        color,
        size: crit ? 15 : 12,
        life: crit ? 0.65 : 0.48,
        maxLife: crit ? 0.65 : 0.48
      });
    },

    update(dt, viewW, viewH) {
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= 0) { particles.splice(i, 1); continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.drag) {
          p.vx *= Math.pow(p.drag, dt * 60);
          p.vy *= Math.pow(p.drag, dt * 60);
        }
        if (p.kind === 'shell') p.vy += 90 * dt;
      }

      for (let i = tracers.length - 1; i >= 0; i--) {
        tracers[i].life -= dt;
        if (tracers[i].life <= 0) tracers.splice(i, 1);
      }

      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.life -= dt;
        if (r.life <= 0) { rings.splice(i, 1); continue; }
        const t = 1 - r.life / r.maxLife;
        r.r = r.maxR * (0.2 + 0.8 * (1 - (1 - t) * (1 - t)));
      }

      for (let i = decals.length - 1; i >= 0; i--) {
        decals[i].life -= dt;
        if (decals[i].life <= 0) decals.splice(i, 1);
      }

      for (let i = texts.length - 1; i >= 0; i--) {
        const tx = texts[i];
        tx.life -= dt;
        if (tx.life <= 0) { texts.splice(i, 1); continue; }
        tx.y += tx.vy * dt;
        tx.vy *= 0.94;
      }

      for (let i = 0; i < ashMotes.length; i++) {
        const m = ashMotes[i];
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.x < -10) m.x = viewW + 10;
        if (m.y > viewH + 10) { m.y = -10; m.x = Math.random() * viewW; }
      }
    },

    drawDecals(ctx, cam) {
      for (let i = 0; i < decals.length; i++) {
        const d = decals[i];
        if (d.x < cam.x - 60 || d.x > cam.x + cam.w + 60 || d.y < cam.y - 60 || d.y > cam.y + cam.h + 60) continue;
        ctx.save();
        ctx.globalAlpha = Math.min(1, d.life / 4);
        ctx.fillStyle = d.color;
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, d.r, d.r * 0.68, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    },

    drawWorldFx(ctx) {
      // 弹道线
      for (let i = 0; i < tracers.length; i++) {
        const tr = tracers[i];
        ctx.save();
        ctx.globalAlpha = tr.life / tr.maxLife;
        ctx.strokeStyle = tr.color;
        ctx.lineWidth = tr.width;
        ctx.beginPath();
        ctx.moveTo(tr.x1, tr.y1);
        ctx.lineTo(tr.x2, tr.y2);
        ctx.stroke();
        ctx.restore();
      }

      // 冲击环
      for (let i = 0; i < rings.length; i++) {
        const r = rings[i];
        ctx.save();
        ctx.globalAlpha = (r.life / r.maxLife) * 0.85;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = r.lineWidth;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 粒子
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const a = Math.max(0, p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = p.kind === 'dust' ? a * 0.45 : a * 0.9;
        ctx.fillStyle = p.color;
        if (p.kind === 'shell') {
          ctx.fillRect(p.x - 1.5, p.y - 1, 3, 2);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (p.kind === 'dust' ? 1.4 - a * 0.4 : 1), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 伤害数字
      ctx.save();
      ctx.textAlign = 'center';
      for (let i = 0; i < texts.length; i++) {
        const tx = texts[i];
        ctx.globalAlpha = Math.min(1, (tx.life / tx.maxLife) * 1.4);
        ctx.font = `700 ${tx.size}px Consolas, "Microsoft YaHei", sans-serif`;
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(12, 14, 13, 0.85)';
        ctx.strokeText(tx.text, tx.x, tx.y);
        ctx.fillStyle = tx.color;
        ctx.fillText(tx.text, tx.x, tx.y);
      }
      ctx.restore();
    },

    // 屏幕空间的极轻微灰烬漂浮 + 暗角，营造末日氛围而不遮挡视野
    drawAtmosphere(ctx, viewW, viewH) {
      ctx.save();
      ctx.fillStyle = '#c8c2b2';
      for (let i = 0; i < ashMotes.length; i++) {
        const m = ashMotes[i];
        ctx.globalAlpha = m.a;
        ctx.fillRect(m.x, m.y, m.r, m.r);
      }
      ctx.restore();

      // 边缘柔和末日暗角
      const grad = ctx.createRadialGradient(
        viewW * 0.5, viewH * 0.5, Math.min(viewW, viewH) * 0.36,
        viewW * 0.5, viewH * 0.5, Math.max(viewW, viewH) * 0.72
      );
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(10, 11, 10, 0.42)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, viewW, viewH);
    }
  };
})();
