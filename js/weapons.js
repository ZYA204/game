// 6 种自动攻击武器、进化形态、哨塔、迫击雷、回旋锯片与主动战术技
window.ASH = window.ASH || {};

ASH.Weapons = (function () {
  let projectiles = [];
  let turrets = [];
  let mortars = [];
  let arcLinks = [];
  let sawAngle = 0;

  function reset() {
    projectiles = [];
    turrets = [];
    mortars = [];
    arcLinks = [];
    sawAngle = 0;
  }

  function findNearestTarget(x, y, maxRange, enemies, barrels) {
    let best = null;
    let bestD = maxRange;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    // 若无敌人更近，且油桶附近有敌人，优先打红油桶触发连环爆破！
    if (barrels) {
      for (let i = 0; i < barrels.length; i++) {
        const b = barrels[i];
        if (!b.alive) continue;
        const db = Math.hypot(b.x - x, b.y - y);
        if (db < Math.min(bestD, 340)) {
          // 确认油桶周边 110px 内有敌人
          let nearFoe = false;
          for (let j = 0; j < enemies.length; j++) {
            const e = enemies[j];
            if (e.alive && Math.hypot(e.x - b.x, e.y - b.y) < 115) {
              nearFoe = true;
              break;
            }
          }
          if (nearFoe) {
            bestD = db;
            best = b;
          }
        }
      }
    }
    return best;
  }

  function fireRifle(player, wState, enemies, barrels) {
    const target = findNearestTarget(player.x, player.y, 460, enemies, barrels);
    if (!target) return false;
    const baseAng = Math.atan2(target.y - player.y, target.x - player.x);
    player.aimAngle = baseAng;
    player.facing = Math.cos(baseAng) >= 0 ? 1 : -1;

    const lv = wState.lv;
    const evo = wState.evolved;
    const count = evo ? 2 : (lv >= 3 ? 2 : 1);
    const baseDmg = (24 + lv * 7) * (evo ? 1.45 : 1) * player.getDamageMult();
    const speed = (620 + (evo ? 180 : 0)) * player.getProjSpeedMult();
    const pierce = evo ? 3 : (lv >= 4 ? 1 : 0);

    // 穿甲过载充能判定（类似参考游戏的 16 斩破潮，改为 12~14 发过载穿甲弹）
    player.overchargeCount++;
    let isOvercharge = false;
    if (player.overchargeCount >= player.overchargeNeed) {
      player.overchargeCount = 0;
      isOvercharge = true;
    }

    for (let i = 0; i < count; i++) {
      const spread = count === 1 ? 0 : (i === 0 ? -0.05 : 0.05);
      const ang = baseAng + spread + (Math.random() - 0.5) * 0.03;
      const sx = player.x + Math.cos(ang) * 20;
      const sy = player.y - 6 + Math.sin(ang) * 14;
      projectiles.push({
        x: sx, y: sy,
        vx: Math.cos(ang) * (isOvercharge ? speed * 1.2 : speed),
        vy: Math.sin(ang) * (isOvercharge ? speed * 1.2 : speed),
        r: isOvercharge ? 6 : 4,
        dmg: isOvercharge ? baseDmg * 1.85 : baseDmg,
        pierce: isOvercharge ? pierce + 2 : pierce,
        knock: isOvercharge ? 150 : 52,
        life: 0.95,
        color: isOvercharge ? '#e5b864' : (evo ? '#9cc6b2' : '#d6b678'),
        isOvercharge,
        hitIds: new Set()
      });
      ASH.Effects.muzzle(sx, sy, ang);
    }
    ASH.Audio.rifle(isOvercharge);
    return true;
  }

  function fireShotgun(player, wState, enemies, barrels) {
    const target = findNearestTarget(player.x, player.y, 300, enemies, barrels);
    if (!target) return false;
    const baseAng = Math.atan2(target.y - player.y, target.x - player.x);
    player.aimAngle = baseAng;
    player.facing = Math.cos(baseAng) >= 0 ? 1 : -1;

    const lv = wState.lv;
    const evo = wState.evolved;
    const pellets = evo ? 8 : (4 + (lv >= 2 ? 1 : 0) + (lv >= 4 ? 2 : 0));
    const dmg = (15 + lv * 4) * (evo ? 1.32 : 1) * player.getDamageMult();
    const spreadTotal = evo ? 0.58 : (0.42 + lv * 0.03);
    const speed = 510 * player.getProjSpeedMult();

    for (let i = 0; i < pellets; i++) {
      const t = pellets === 1 ? 0 : (i / (pellets - 1)) - 0.5;
      const ang = baseAng + t * spreadTotal + (Math.random() - 0.5) * 0.05;
      projectiles.push({
        x: player.x + Math.cos(ang) * 18,
        y: player.y - 4 + Math.sin(ang) * 12,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        r: 3.5,
        dmg,
        pierce: evo ? 1 : 0,
        knock: 92 + lv * 10,
        burn: evo ? 3.0 : 0,
        life: 0.42 + lv * 0.03,
        color: evo ? '#d47944' : '#c9a66b',
        hitIds: new Set()
      });
    }
    ASH.Effects.muzzle(player.x + Math.cos(baseAng) * 18, player.y - 4 + Math.sin(baseAng) * 12, baseAng);
    ASH.Audio.shotgun();
    return true;
  }

  function deployTurret(player, wState) {
    const lv = wState.lv;
    const evo = wState.evolved;
    const maxCount = evo ? 3 : (lv >= 3 ? 2 : 1);
    while (turrets.length >= maxCount) turrets.shift();

    turrets.push({
      x: player.x + (Math.random() - 0.5) * 28,
      y: player.y + 10 + (Math.random() - 0.5) * 20,
      life: (11 + lv * 1.6) * player.getAreaMult(),
      maxLife: (11 + lv * 1.6) * player.getAreaMult(),
      fireCd: 0.25,
      fireInterval: (evo ? 0.22 : Math.max(0.28, 0.55 - lv * 0.055)) * player.getCooldownMult(),
      dmg: (16 + lv * 5) * (evo ? 1.25 : 1) * player.getDamageMult(),
      range: (310 + lv * 22) * Math.min(1.3, player.getAreaMult()),
      evo,
      aim: 0
    });
    ASH.Effects.dust(player.x, player.y + 12, 4, '#7d7a70');
    ASH.Audio.uiClick();
    return true;
  }

  function fireMortar(player, wState, enemies) {
    const inRange = enemies.filter(e => e.alive && Math.hypot(e.x - player.x, e.y - player.y) < 460);
    if (inRange.length === 0) return false;

    const lv = wState.lv;
    const evo = wState.evolved;
    const count = lv >= 4 ? 2 : 1;

    for (let c = 0; c < count; c++) {
      const target = inRange[Math.floor(Math.random() * inRange.length)];
      mortars.push({
        sx: player.x,
        sy: player.y - 12,
        tx: target.x + (Math.random() - 0.5) * 32,
        ty: target.y + (Math.random() - 0.5) * 32,
        t: 0,
        dur: 0.72,
        radius: (68 + lv * 9) * player.getAreaMult(),
        dmg: (46 + lv * 14) * (evo ? 1.35 : 1) * player.getDamageMult(),
        evo,
        isSub: false
      });
    }
    return true;
  }

  function fireArc(player, wState, enemies, onHitEnemy) {
    const lv = wState.lv;
    const evo = wState.evolved;
    const maxJumps = evo ? 6 : (2 + (lv >= 2 ? 1 : 0) + (lv >= 4 ? 1 : 0));
    const range = (240 + lv * 24) * player.getAreaMult();
    const dmg = (26 + lv * 8) * (evo ? 1.35 : 1) * player.getDamageMult();

    let currX = player.x;
    let currY = player.y - 10;
    const visited = new Set();
    let hitAny = false;

    for (let step = 0; step < maxJumps; step++) {
      let best = null;
      let bestD = step === 0 ? range : 175 + lv * 16;
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (!e.alive || visited.has(e.id)) continue;
        const d = Math.hypot(e.x - currX, e.y - currY);
        if (d < bestD) {
          bestD = d;
          best = e;
        }
      }
      if (!best) break;
      visited.add(best.id);
      hitAny = true;

      arcLinks.push({
        x1: currX, y1: currY, x2: best.x, y2: best.y - 10,
        life: 0.16, maxLife: 0.16, evo
      });
      best.slowTimer = Math.max(best.slowTimer, evo ? 1.8 : 0.9 + lv * 0.15);
      if (evo) best.stunTimer = Math.max(best.stunTimer, 0.45);
      onHitEnemy(best, dmg, 25, false);

      currX = best.x;
      currY = best.y - 10;
    }

    if (hitAny) ASH.Audio.arc();
    return hitAny;
  }

  // 主动战术技能（Q 或手机右下角按钮）
  function triggerActiveSkill(player, enemies, onHitEnemy) {
    const surv = player.survivor;
    if (surv.skillId === 'shock_grenade') {
      // 向最近敌群投掷震荡雷（立刻在 160px 内震退+减速+伤害）
      let tx = player.x + Math.cos(player.aimAngle) * 110;
      let ty = player.y + Math.sin(player.aimAngle) * 110;
      const near = findNearestTarget(player.x, player.y, 320, enemies, null);
      if (near) { tx = near.x; ty = near.y; }
      const rad = 148 * player.getAreaMult();
      const dmg = (68 + player.level * 12) * player.getDamageMult();
      ASH.Effects.explosion(tx, ty, rad, '#c89b4b');
      ASH.Audio.boom();
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (!e.alive) continue;
        const d = Math.hypot(e.x - tx, e.y - ty);
        if (d <= rad + e.radius) {
          e.slowTimer = Math.max(e.slowTimer, 4.2);
          onHitEnemy(e, dmg, 180, false, tx, ty);
        }
      }
      ASH.Effects.floatText(tx, ty - 14, '震荡压制', '#e8c77a', true);
    } else if (surv.skillId === 'adrenaline') {
      player.adrenalineTimer = 4.8;
      ASH.Effects.ring(player.x, player.y, 76, '#7cb89a', 2.2, 0.28);
      ASH.Effects.floatText(player.x, player.y - 26, '肾上腺素激活', '#8ecba9', true);
      ASH.Audio.emp();
    } else if (surv.skillId === 'fortify') {
      player.fortifyTimer = 5.2;
      const rad = 145;
      ASH.Effects.ring(player.x, player.y, rad, '#c89b4b', 2.6, 0.3);
      ASH.Audio.emp();
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (!e.alive) continue;
        const d = Math.hypot(e.x - player.x, e.y - player.y);
        if (d <= rad + e.radius) {
          e.slowTimer = Math.max(e.slowTimer, 2.5);
          onHitEnemy(e, (42 + player.level * 8) * player.getDamageMult(), 220, false, player.x, player.y);
        }
      }
      ASH.Effects.floatText(player.x, player.y - 26, '防爆力场展开', '#e5c175', true);
    }
  }

  function update(dt, player, enemies, enemyProjectiles, barrels, onHitEnemy, onHitBarrel) {
    // 1. 武器自动冷却触发
    for (let i = 0; i < player.weapons.length; i++) {
      const w = player.weapons[i];
      if (w.id === 'sawblade') continue; // 锯片持续环绕
      w.cd -= dt;
      if (w.cd <= 0) {
        let fired = false;
        if (w.id === 'rifle') fired = fireRifle(player, w, enemies, barrels);
        else if (w.id === 'shotgun') fired = fireShotgun(player, w, enemies, barrels);
        else if (w.id === 'turret') fired = deployTurret(player, w);
        else if (w.id === 'mortar') fired = fireMortar(player, w, enemies);
        else if (w.id === 'arc') fired = fireArc(player, w, enemies, onHitEnemy);

        if (fired) {
          let baseCd = 0.62;
          if (w.id === 'rifle') baseCd = Math.max(0.28, 0.62 - w.lv * 0.055) * (w.evolved ? 0.78 : 1);
          else if (w.id === 'shotgun') baseCd = Math.max(0.68, 1.28 - w.lv * 0.1) * (w.evolved ? 0.85 : 1);
          else if (w.id === 'turret') baseCd = Math.max(5.5, 9.2 - w.lv * 0.65);
          else if (w.id === 'mortar') baseCd = Math.max(1.8, 3.2 - w.lv * 0.24);
          else if (w.id === 'arc') baseCd = Math.max(1.05, 2.15 - w.lv * 0.18) * (w.evolved ? 0.85 : 1);
          w.cd = baseCd * player.getCooldownMult();
        } else {
          w.cd = 0.15;
        }
      }
    }

    // 2. 回旋锯片持续环绕检测
    const sawW = player.weapons.find(w => w.id === 'sawblade');
    if (sawW) {
      const lv = sawW.lv;
      const evo = sawW.evolved;
      const count = evo ? 5 : (2 + (lv >= 2 ? 1 : 0) + (lv >= 4 ? 1 : 0));
      const rotSpeed = evo ? 4.6 : (2.7 + lv * 0.28);
      const orbitR = (68 + lv * 6) * Math.min(1.35, player.getAreaMult());
      const dmg = (18 + lv * 6) * (evo ? 1.35 : 1) * player.getDamageMult();
      sawAngle += rotSpeed * dt;

      for (let s = 0; s < count; s++) {
        const ang = sawAngle + (Math.PI * 2 * s) / count;
        const sx = player.x + Math.cos(ang) * orbitR;
        const sy = player.y - 6 + Math.sin(ang) * orbitR;

        // 切敌人
        for (let j = 0; j < enemies.length; j++) {
          const e = enemies[j];
          if (!e.alive || e.sawImmunity > 0) continue;
          if (Math.hypot(e.x - sx, e.y - sy) < e.radius + 16) {
            e.sawImmunity = evo ? 0.24 : 0.34;
            if (evo) e.burnTimer = Math.max(e.burnTimer, 2.4);
            onHitEnemy(e, dmg, 72, false, player.x, player.y);
          }
        }
        // Lv.4+ 拦截敌方小型投射物
        if (lv >= 4 || evo) {
          for (let j = enemyProjectiles.length - 1; j >= 0; j--) {
            const ep = enemyProjectiles[j];
            if (Math.hypot(ep.x - sx, ep.y - sy) < 20) {
              ASH.Effects.hit(ep.x, ep.y, true);
              enemyProjectiles.splice(j, 1);
            }
          }
        }
      }
    }

    // 3. 自动哨塔更新
    for (let i = turrets.length - 1; i >= 0; i--) {
      const tu = turrets[i];
      tu.life -= dt;
      if (tu.life <= 0) {
        ASH.Effects.dust(tu.x, tu.y, 4, '#6b685f');
        turrets.splice(i, 1);
        continue;
      }
      tu.fireCd -= dt;
      if (tu.fireCd <= 0) {
        const target = findNearestTarget(tu.x, tu.y, tu.range, enemies, barrels);
        if (target) {
          tu.aim = Math.atan2(target.y - tu.y, target.x - tu.x);
          const shots = tu.evo ? 2 : 1;
          for (let s = 0; s < shots; s++) {
            const off = shots === 2 ? (s === 0 ? -0.06 : 0.06) : 0;
            const ang = tu.aim + off;
            projectiles.push({
              x: tu.x + Math.cos(ang) * 14,
              y: tu.y - 4 + Math.sin(ang) * 10,
              vx: Math.cos(ang) * 580,
              vy: Math.sin(ang) * 580,
              r: 3.5,
              dmg: tu.dmg,
              pierce: 0,
              knock: 32,
              slow: tu.evo ? 0.6 : 0,
              life: 0.7,
              color: '#c9a66b',
              hitIds: new Set()
            });
          }
          ASH.Effects.muzzle(tu.x + Math.cos(tu.aim) * 14, tu.y - 4 + Math.sin(tu.aim) * 10, tu.aim);
          ASH.Audio.turret();
          tu.fireCd = tu.fireInterval;
        } else {
          tu.fireCd = 0.2;
        }
      }
    }

    // 4. 破片迫击雷更新
    for (let i = mortars.length - 1; i >= 0; i--) {
      const m = mortars[i];
      m.t += dt;
      if (m.t >= m.dur) {
        ASH.Effects.explosion(m.tx, m.ty, m.radius, m.isSub ? '#b57b42' : '#c97b42');
        ASH.Audio.boom();
        for (let j = 0; j < enemies.length; j++) {
          const e = enemies[j];
          if (!e.alive) continue;
          if (Math.hypot(e.x - m.tx, e.y - m.ty) <= m.radius + e.radius) {
            onHitEnemy(e, m.dmg, 110, false, m.tx, m.ty);
          }
        }
        // 引爆附近红油桶
        for (let j = 0; j < barrels.length; j++) {
          const b = barrels[j];
          if (b.alive && Math.hypot(b.x - m.tx, b.y - m.ty) <= m.radius + b.r) {
            onHitBarrel(b, m.dmg);
          }
        }
        // 进化子母雷分裂
        if (m.evo && !m.isSub) {
          for (let k = 0; k < 3; k++) {
            const ang = (Math.PI * 2 * k) / 3 + Math.random() * 0.6;
            mortars.push({
              sx: m.tx, sy: m.ty,
              tx: m.tx + Math.cos(ang) * 68,
              ty: m.ty + Math.sin(ang) * 68,
              t: 0, dur: 0.42,
              radius: m.radius * 0.62,
              dmg: m.dmg * 0.55,
              evo: false, isSub: true
            });
          }
        }
        mortars.splice(i, 1);
      }
    }

    // 5. 玩家弹丸更新与命中
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      const ox = p.x;
      const oy = p.y;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0 || ASH.World.pointHitsObstacle(p.x, p.y, p.r)) {
        if (p.life > 0) ASH.Effects.hit(p.x, p.y, true);
        projectiles.splice(i, 1);
        continue;
      }

      // 细微克制弹道线
      if (p.isOvercharge) {
        ASH.Effects.tracer(ox, oy, p.x, p.y, 'rgba(232, 190, 108, 0.7)', 2.4, 0.08);
      } else if (Math.random() < 0.4) {
        ASH.Effects.tracer(ox, oy, p.x, p.y, 'rgba(210, 180, 120, 0.35)', 1.3, 0.05);
      }

      // 命中油桶
      let consumed = false;
      for (let j = 0; j < barrels.length; j++) {
        const b = barrels[j];
        if (!b.alive) continue;
        if (Math.hypot(p.x - b.x, p.y - b.y) < b.r + p.r) {
          onHitBarrel(b, p.dmg);
          if (p.pierce <= 0) { consumed = true; break; }
          p.pierce--;
        }
      }
      if (consumed) { projectiles.splice(i, 1); continue; }

      // 命中敌人
      for (let j = 0; j < enemies.length; j++) {
        const e = enemies[j];
        if (!e.alive || p.hitIds.has(e.id)) continue;
        if (Math.hypot(p.x - e.x, p.y - (e.y - 6)) < e.radius + p.r) {
          p.hitIds.add(e.id);
          if (p.burn) e.burnTimer = Math.max(e.burnTimer, p.burn);
          if (p.slow) e.slowTimer = Math.max(e.slowTimer, p.slow);
          onHitEnemy(e, p.dmg, p.knock, p.isOvercharge, ox, oy);
          if (p.pierce <= 0) {
            consumed = true;
            break;
          }
          p.pierce--;
        }
      }
      if (consumed) projectiles.splice(i, 1);
    }

    // 6. 电弧残影倒计时
    for (let i = arcLinks.length - 1; i >= 0; i--) {
      arcLinks[i].life -= dt;
      if (arcLinks[i].life <= 0) arcLinks.splice(i, 1);
    }
  }

  function draw(ctx, player) {
    // 1. 便携机枪哨塔
    for (let i = 0; i < turrets.length; i++) {
      const tu = turrets[i];
      ctx.save();
      ctx.translate(tu.x, tu.y);
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(0, 8, 16, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      // 三脚底座
      ctx.fillStyle = tu.evo ? '#5e6b58' : '#4a4e47';
      ctx.strokeStyle = '#1f221f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 旋转枪管
      ctx.rotate(tu.aim);
      ctx.fillStyle = tu.evo ? '#c89b4b' : '#8a8e84';
      if (tu.evo) {
        ctx.fillRect(2, -5, 16, 3.5);
        ctx.fillRect(2, 1.5, 16, 3.5);
      } else {
        ctx.fillRect(2, -2.5, 16, 5);
      }
      ctx.restore();

      // 剩余时长条
      ctx.fillStyle = 'rgba(15,17,15,0.75)';
      ctx.fillRect(tu.x - 14, tu.y - 20, 28, 3);
      ctx.fillStyle = '#c89b4b';
      ctx.fillRect(tu.x - 14, tu.y - 20, 28 * Math.max(0, tu.life / tu.maxLife), 3);
    }

    // 2. 回旋锯片
    const sawW = player.weapons.find(w => w.id === 'sawblade');
    if (sawW) {
      const lv = sawW.lv;
      const evo = sawW.evolved;
      const count = evo ? 5 : (2 + (lv >= 2 ? 1 : 0) + (lv >= 4 ? 1 : 0));
      const orbitR = (68 + lv * 6) * Math.min(1.35, player.getAreaMult());
      for (let s = 0; s < count; s++) {
        const ang = sawAngle + (Math.PI * 2 * s) / count;
        const sx = player.x + Math.cos(ang) * orbitR;
        const sy = player.y - 6 + Math.sin(ang) * orbitR;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(sawAngle * 5);
        ctx.fillStyle = evo ? '#c88948' : '#9c9e96';
        ctx.strokeStyle = '#242624';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        const teeth = 8;
        for (let k = 0; k < teeth * 2; k++) {
          const r = k % 2 === 0 ? 13 : 8.5;
          const a = (Math.PI * k) / teeth;
          if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#242624';
        ctx.beginPath();
        ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 3. 破片迫击雷地面落点预警圈 & 飞行弹体
    for (let i = 0; i < mortars.length; i++) {
      const m = mortars[i];
      const p = m.t / m.dur;
      ctx.save();
      ctx.strokeStyle = 'rgba(204, 134, 68, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(m.tx, m.ty, m.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 抛物线弹丸
      const cx = m.sx + (m.tx - m.sx) * p;
      const cy = m.sy + (m.ty - m.sy) * p - Math.sin(p * Math.PI) * 78;
      ctx.fillStyle = '#484d44';
      ctx.strokeStyle = '#c89b4b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, m.isSub ? 4.5 : 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 4. 玩家弹丸
    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];
      ctx.save();
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 5. 克制电弧折线（细线条、低饱和，不刺眼）
    for (let i = 0; i < arcLinks.length; i++) {
      const a = arcLinks[i];
      ctx.save();
      ctx.globalAlpha = a.life / a.maxLife;
      ctx.strokeStyle = a.evo ? '#9cd1c8' : '#b7c9c0';
      ctx.lineWidth = a.evo ? 2.4 : 1.7;
      ctx.beginPath();
      ctx.moveTo(a.x1, a.y1);
      const mx = (a.x1 + a.x2) * 0.5 + (Math.random() - 0.5) * 14;
      const my = (a.y1 + a.y2) * 0.5 + (Math.random() - 0.5) * 14;
      ctx.lineTo(mx, my);
      ctx.lineTo(a.x2, a.y2);
      ctx.stroke();
      ctx.restore();
    }
  }

  return {
    reset,
    update,
    draw,
    triggerActiveSkill
  };
})();
