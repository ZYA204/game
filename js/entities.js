// 幸存者实体、5 类废土感染体/机甲/精英、3 位轮换首领、掉落物
window.ASH = window.ASH || {};

ASH.Entities = (function () {
  let nextEnemyId = 1;
  // 独立离屏受击高亮缓冲，保证 source-atop 仅作用于角色剪影而不产生矩形块
  const flashCanvas = document.createElement('canvas');
  const flashCtx = flashCanvas.getContext('2d');

  // 绘制 GitHub CC0 分级角色动作帧（自动左右镜像 + 接地影 + 精准剪影受击微闪）
  function drawCharacterSprite(ctx, setName, state, animTime, x, y, facing, scale, hitFlash, fallbackColor) {
    // 接地阴影
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.beginPath();
    ctx.ellipse(x, y + 6, 17 * (scale / 0.35), 7 * (scale / 0.35), 0, 0, Math.PI * 2);
    ctx.fill();

    const set = ASH.Assets.getSet(setName);
    let img = null;
    if (set) {
      if (state === 'dash' && set.dash) img = set.dash;
      else if (state === 'hurt' && set.hurt) img = set.hurt;
      else if (state === 'atk' && set.atk) img = set.atk;
      else if (state === 'run' && set.run && set.run.length) {
        img = set.run[Math.floor(animTime * 9) % set.run.length];
      } else if (state === 'walk' && set.walk && set.walk.length) {
        img = set.walk[Math.floor(animTime * 8) % set.walk.length];
      } else {
        img = set.idle || (set.walk && set.walk[0]);
      }
    }

    if (img) {
      const dw = img.width * scale;
      const dh = img.height * scale;
      let drawSource = img;
      if (hitFlash > 0) {
        if (flashCanvas.width !== img.width || flashCanvas.height !== img.height) {
          flashCanvas.width = img.width;
          flashCanvas.height = img.height;
        }
        flashCtx.clearRect(0, 0, img.width, img.height);
        flashCtx.globalCompositeOperation = 'source-over';
        flashCtx.drawImage(img, 0, 0);
        flashCtx.globalCompositeOperation = 'source-atop';
        flashCtx.fillStyle = 'rgba(235, 215, 190, 0.48)';
        flashCtx.fillRect(0, 0, img.width, img.height);
        flashCtx.globalCompositeOperation = 'source-over';
        drawSource = flashCanvas;
      }

      ctx.save();
      ctx.translate(x, y + 8);
      if (facing < 0) ctx.scale(-1, 1);
      // 轻微脚步律动
      const bob = (state === 'walk' || state === 'run') ? Math.abs(Math.sin(animTime * 10)) * 2.5 : 0;
      ctx.drawImage(drawSource, -dw * 0.5, -dh + bob, dw, dh);
      ctx.restore();
    } else {
      // 兜底图形
      ctx.fillStyle = hitFlash > 0 ? '#d8cfc0' : fallbackColor;
      ctx.beginPath();
      ctx.arc(x, y - 10, 16, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function createPlayer(survivorId, armory, modeCfg) {
    const cfg = modeCfg || ASH.MODES.endless;
    const surv = ASH.SURVIVORS.find(s => s.id === survivorId) || ASH.SURVIVORS[0];
    const maxHp = surv.hp + (armory.hp || 0) * 15;
    const isSoldierSprite = surv.spriteSet === 'soldier_hero';

    const player = {
      survivor: surv,
      modeId: cfg.id,
      allowRegen: cfg.allowRegen,
      x: ASH.World.W * 0.5,
      y: ASH.World.H * 0.5,
      vx: 0,
      vy: 0,
      radius: 18,
      facing: 1,
      aimAngle: 0,
      scale: isSoldierSprite ? 0.72 : 0.35,
      animTime: 0,
      hp: maxHp,
      maxHp,
      level: 1,
      xp: 0,
      xpNext: ASH.CONFIG.xpForLevel(1, cfg.id),
      revives: cfg.revives,
      maxRevives: cfg.revives,
      scrapEarned: 0,
      rerolls: 1 + (armory.reroll || 0),
      kills: 0,

      // 状态计时
      invulnTimer: 0,
      hitFlash: 0,
      noHitTimer: 0,
      dashTimer: 0,
      dashCd: 0,
      dashDirX: 1,
      dashDirY: 0,
      skillCd: 0,
      adrenalineTimer: 0,
      fortifyTimer: 0,
      relayBuffTimer: 0,

      // 穿甲过载计数
      overchargeCount: 0,
      overchargeNeed: surv.overchargeHits,

      // 装备与被动
      weapons: [{ id: surv.startWeapon, lv: 1, cd: 0.25, evolved: false }],
      passives: {},
      armory,

      // 辅助副手手枪（老兵开局带哨塔，补一发基础自卫步枪防止哨塔空白期）
      initExtra() {
        if (surv.startWeapon === 'turret') {
          this.weapons.push({ id: 'rifle', lv: 1, cd: 0.4, evolved: false });
        }
      },

      getPassiveLv(id) { return this.passives[id] || 0; },

      getDamageMult() {
        return 1 + this.getPassiveLv('incendiary') * 0.12 + (this.armory.dmg || 0) * 0.07;
      },
      getCooldownMult() {
        let m = Math.pow(0.91, this.getPassiveLv('quick_mag'));
        if (this.adrenalineTimer > 0) m *= 0.68;
        if (this.relayBuffTimer > 0) m *= 0.82;
        return Math.max(0.38, m);
      },
      getMoveSpeed() {
        let s = this.survivor.speed * (1 + this.getPassiveLv('servo') * 0.08 + (this.armory.spd || 0) * 0.05);
        if (this.adrenalineTimer > 0) s *= 1.32;
        if (ASH.World.isInOil(this.x, this.y)) s *= 0.84;
        return s;
      },
      getProjSpeedMult() {
        return 1 + this.getPassiveLv('servo') * 0.1;
      },
      getAreaMult() {
        return 1 + this.getPassiveLv('battery') * 0.12;
      },
      getPickupRadius() {
        return 76 * (1 + this.getPassiveLv('battery') * 0.18 + (this.armory.pickup || 0) * 0.2);
      },
      getCritChance() {
        return Math.min(0.65, this.survivor.crit + this.getPassiveLv('powder') * 0.07);
      },
      getCritMult() {
        return 1.6 + this.getPassiveLv('powder') * 0.18;
      },
      getDamageReduction() {
        let dr = this.survivor.armor + this.getPassiveLv('kevlar') * 0.05;
        if (this.fortifyTimer > 0) dr += 0.35;
        if (this.relayBuffTimer > 0) dr += 0.35;
        return Math.min(0.72, dr);
      },
      getXpMult() {
        return 1 + (this.armory.xp || 0) * 0.08;
      }
    };
    player.initExtra();
    return player;
  }

  function updatePlayer(player, dt, moveVec) {
    player.animTime += dt;
    if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
    if (player.hitFlash > 0) player.hitFlash = Math.max(0, player.hitFlash - dt);
    if (player.dashCd > 0) player.dashCd = Math.max(0, player.dashCd - dt);
    if (player.skillCd > 0) player.skillCd = Math.max(0, player.skillCd - dt);
    if (player.adrenalineTimer > 0) player.adrenalineTimer = Math.max(0, player.adrenalineTimer - dt);
    if (player.fortifyTimer > 0) player.fortifyTimer = Math.max(0, player.fortifyTimer - dt);
    if (player.relayBuffTimer > 0) player.relayBuffTimer = Math.max(0, player.relayBuffTimer - dt);

    // 6.5 秒未受击且血量低于 50% 时缓慢战地包扎（极限模式禁用）
    player.noHitTimer += dt;
    if (player.allowRegen && player.noHitTimer >= ASH.CONFIG.OUT_OF_COMBAT_REGEN_DELAY) {
      const cap = player.maxHp * ASH.CONFIG.OUT_OF_COMBAT_REGEN_CAP;
      if (player.hp < cap) {
        player.hp = Math.min(cap, player.hp + ASH.CONFIG.OUT_OF_COMBAT_REGEN_RATE * dt);
      }
    }

    if (player.dashTimer > 0) {
      player.dashTimer -= dt;
      const dashSpd = player.getMoveSpeed() * 2.55;
      player.x += player.dashDirX * dashSpd * dt;
      player.y += player.dashDirY * dashSpd * dt;
    } else {
      const spd = player.getMoveSpeed();
      player.vx = moveVec.x * spd;
      player.vy = moveVec.y * spd;
      player.x += player.vx * dt;
      player.y += player.vy * dt;
      if (Math.abs(moveVec.x) > 0.1) player.facing = moveVec.x > 0 ? 1 : -1;
    }

    ASH.World.resolveObstacles(player);
  }

  function drawPlayer(ctx, player) {
    const moving = Math.hypot(player.vx, player.vy) > 12;
    let state = 'idle';
    if (player.dashTimer > 0) state = 'dash';
    else if (player.hitFlash > 0.06) state = 'hurt';
    else if (moving) state = player.adrenalineTimer > 0 ? 'run' : 'walk';

    // 护盾/防爆力场微弱轮廓
    if (player.fortifyTimer > 0 || player.relayBuffTimer > 0 || player.invulnTimer > 0.4) {
      ctx.save();
      ctx.strokeStyle = player.invulnTimer > 0.4 ? 'rgba(235, 225, 195, 0.55)' : 'rgba(200, 155, 75, 0.48)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(player.x, player.y - 12, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawCharacterSprite(
      ctx, player.survivor.spriteSet, state, player.animTime,
      player.x, player.y, player.facing, player.scale, player.hitFlash, '#8d9c76'
    );

    // 随瞄准旋转的手持武器精灵
    const wImg = ASH.Assets.getProp(player.survivor.weaponSprite);
    if (wImg && player.dashTimer <= 0) {
      ctx.save();
      ctx.translate(player.x, player.y - 14);
      ctx.rotate(player.aimAngle);
      if (Math.cos(player.aimAngle) < 0) ctx.scale(1, -1);
      ctx.drawImage(wImg, 4, -wImg.height * 0.42, wImg.width * 0.92, wImg.height * 0.92);
      ctx.restore();
    }

    // 脚下小型生命条（便携直觉）
    if (player.hp < player.maxHp) {
      const bw = 36;
      ctx.fillStyle = 'rgba(12, 14, 12, 0.78)';
      ctx.fillRect(player.x - bw * 0.5, player.y + 12, bw, 4);
      ctx.fillStyle = '#c85242';
      ctx.fillRect(player.x - bw * 0.5, player.y + 12, bw * Math.max(0, player.hp / player.maxHp), 4);
    }
  }

  function createEnemy(typeKey, x, y, wave, isBoss = false, bossDef = null, mods = null) {
    const m = mods || {};
    const eHpMult = m.enemyHpMult || 1;
    const eDmgMult = m.enemyDmgMult || 1;
    const bHpMult = m.bossHpMult || 1;
    const bDmgMult = m.bossDmgMult || 1;
    const bCdMult = m.bossCdMult || 1;
    const bVulnDur = m.bossVulnDur || 2.8;
    const scaleMult = (1 + (wave - 1) * 0.16) * eHpMult;
    const dmgMult = (1 + (wave - 1) * 0.08) * eDmgMult;

    if (isBoss && bossDef) {
      const hp = Math.round(bossDef.hp * (1 + Math.max(0, wave - 3) * 0.14) * eHpMult * bHpMult);
      return {
        id: nextEnemyId++,
        type: bossDef.id,
        name: bossDef.name,
        spriteSet: bossDef.spriteSet,
        isBoss: true,
        isFinalStageBoss: !!m.isFinalStageBoss,
        isElite: false,
        pattern: bossDef.pattern,
        x, y,
        vx: 0, vy: 0,
        radius: bossDef.radius,
        scale: bossDef.scale,
        hp, maxHp: hp,
        shield: 0, maxShield: 0,
        speed: bossDef.speed * (bCdMult < 1 ? 1.12 : 1),
        dmg: Math.round(bossDef.dmg * dmgMult * bDmgMult),
        xp: bossDef.xp,
        scrap: bossDef.scrap,
        facing: 1,
        animTime: Math.random() * 5,
        alive: true,
        hitFlash: 0,
        slowTimer: 0,
        stunTimer: 0,
        burnTimer: 0,
        sawImmunity: 0,
        cdMult: bCdMult,
        vulnDur: bVulnDur,
        atkCd: 2.0 * bCdMult,
        telegraphTimer: 0,
        telegraphType: null,
        telegraphData: null,
        chargeTimer: 0,
        chargeVx: 0,
        chargeVy: 0,
        vulnerableTimer: 0 // 过热破防窗口
      };
    }

    const def = ASH.ENEMY_TYPES[typeKey] || ASH.ENEMY_TYPES.walker;
    const hp = Math.round(def.hp * scaleMult);
    const shield = def.hasShield ? Math.round(hp * 0.4) : 0;
    return {
      id: nextEnemyId++,
      type: typeKey,
      name: def.name,
      spriteSet: def.spriteSet,
      isBoss: false,
      isElite: !!def.isElite,
      ranged: !!def.ranged,
      rangeDist: def.rangeDist || 0,
      explodesOnDeath: !!def.explodesOnDeath,
      x, y,
      vx: 0, vy: 0,
      radius: def.radius,
      scale: def.scale,
      hp, maxHp: hp,
      shield, maxShield: shield,
      speed: def.speed * (1 + Math.min(0.35, (wave - 1) * 0.025)),
      dmg: Math.round(def.dmg * dmgMult),
      xp: def.xp,
      scrap: def.scrap,
      facing: 1,
      animTime: Math.random() * 5,
      alive: true,
      hitFlash: 0,
      slowTimer: 0,
      stunTimer: 0,
      burnTimer: 0,
      sawImmunity: 0,
      shootCd: 1.6 + Math.random() * 1.4,
      aimTimer: 0,
      aimAngle: 0
    };
  }

  function updateEnemies(enemies, enemyProjectiles, player, dt, onPlayerHit, onSpawnMinion) {
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (!e.alive) { enemies.splice(i, 1); continue; }

      e.animTime += dt;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);
      if (e.stunTimer > 0) e.stunTimer = Math.max(0, e.stunTimer - dt);
      if (e.sawImmunity > 0) e.sawImmunity = Math.max(0, e.sawImmunity - dt);
      if (e.vulnerableTimer > 0) e.vulnerableTimer = Math.max(0, e.vulnerableTimer - dt);

      // 灼烧持续伤害
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        e.hp -= (8 + player.level * 1.6) * dt;
        if (e.hp <= 0) {
          e.alive = false;
          continue;
        }
      }

      if (e.stunTimer > 0) continue;

      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      e.facing = dx >= 0 ? 1 : -1;

      let spdMult = e.slowTimer > 0 ? 0.45 : 1;
      if (ASH.World.isInOil(e.x, e.y)) spdMult *= 0.62;

      if (e.isBoss) {
        updateBossBehavior(e, dt, dx, dy, dist, spdMult, player, enemyProjectiles, onPlayerHit, onSpawnMinion);
      } else if (e.ranged) {
        // 失控哨兵机：保持中距 + 清晰红色虚线瞄准预警后点射
        if (e.aimTimer > 0) {
          e.aimTimer -= dt;
          if (e.aimTimer <= 0) {
            for (let k = -1; k <= 1; k++) {
              const ang = e.aimAngle + k * 0.14;
              enemyProjectiles.push({
                x: e.x, y: e.y - 10,
                vx: Math.cos(ang) * 265,
                vy: Math.sin(ang) * 265,
                r: 5, dmg: e.dmg, life: 2.2, color: '#cf5d42'
              });
            }
            e.shootCd = 2.6 + Math.random() * 0.9;
          }
        } else {
          if (dist > e.rangeDist) {
            e.x += (dx / dist) * e.speed * spdMult * dt;
            e.y += (dy / dist) * e.speed * spdMult * dt;
          } else if (dist < e.rangeDist * 0.55) {
            e.x -= (dx / dist) * e.speed * 0.65 * spdMult * dt;
            e.y -= (dy / dist) * e.speed * 0.65 * spdMult * dt;
          }
          e.shootCd -= dt;
          if (e.shootCd <= 0 && dist < 410) {
            e.aimTimer = 0.72; // 0.72 秒清晰弹道预警，便于走位躲避
            e.aimAngle = Math.atan2(dy, dx);
          }
        }
      } else {
        e.x += (dx / dist) * e.speed * spdMult * dt;
        e.y += (dy / dist) * e.speed * spdMult * dt;
      }

      // 敌群轻微防重叠分离
      for (let j = i - 1; j >= Math.max(0, i - 12); j--) {
        const o = enemies[j];
        if (!o || !o.alive) continue;
        const sdx = e.x - o.x;
        const sdy = e.y - o.y;
        const sd = Math.hypot(sdx, sdy) || 0.01;
        const minD = (e.radius + o.radius) * 0.85;
        if (sd < minD) {
          const push = (minD - sd) * 0.45;
          e.x += (sdx / sd) * push;
          e.y += (sdy / sd) * push;
        }
      }

      ASH.World.resolveObstacles(e);

      // 与玩家近身碰撞伤害
      const pDist = Math.hypot(player.x - e.x, player.y - e.y);
      if (pDist < player.radius + e.radius - 3) {
        onPlayerHit(e.dmg, e.x, e.y);
      }
    }

    // 敌方弹丸更新
    for (let i = enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = enemyProjectiles[i];
      ep.x += ep.vx * dt;
      ep.y += ep.vy * dt;
      ep.life -= dt;
      if (ep.life <= 0 || ASH.World.pointHitsObstacle(ep.x, ep.y, ep.r)) {
        enemyProjectiles.splice(i, 1);
        continue;
      }
      if (Math.hypot(ep.x - player.x, ep.y - (player.y - 6)) < player.radius + ep.r) {
        onPlayerHit(ep.dmg, ep.x, ep.y);
        enemyProjectiles.splice(i, 1);
      }
    }
  }

  function updateBossBehavior(b, dt, dx, dy, dist, spdMult, player, enemyProjectiles, onPlayerHit, onSpawnMinion) {
    if (b.chargeTimer > 0) {
      b.chargeTimer -= dt;
      b.x += b.chargeVx * dt;
      b.y += b.chargeVy * dt;
      if (b.chargeTimer <= 0) {
        // 冲锋结束震地 + 进入 2.8 秒过热破防窗口！
        ASH.Effects.explosion(b.x, b.y, 118, '#c8603c');
        ASH.Audio.boom();
        if (Math.hypot(player.x - b.x, player.y - b.y) < 118 + player.radius) {
          onPlayerHit(b.dmg * 1.25, b.x, b.y);
        }
        b.vulnerableTimer = b.vulnDur || 2.8;
        b.atkCd = 3.2 * (b.cdMult || 1);
      }
      return;
    }

    if (b.telegraphTimer > 0) {
      b.telegraphTimer -= dt;
      if (b.telegraphTimer <= 0) {
        if (b.telegraphType === 'charge') {
          const ang = b.telegraphData.angle;
          b.chargeVx = Math.cos(ang) * 390;
          b.chargeVy = Math.sin(ang) * 390;
          b.chargeTimer = 0.65;
        } else if (b.telegraphType === 'spore') {
          const base = b.telegraphData.angle;
          for (let k = -3; k <= 3; k++) {
            const ang = base + k * 0.22;
            enemyProjectiles.push({
              x: b.x, y: b.y - 12,
              vx: Math.cos(ang) * 235,
              vy: Math.sin(ang) * 235,
              r: 6.5, dmg: b.dmg, life: 2.6, color: '#9ab852'
            });
          }
          ASH.World.addAcidPool(b.x, b.y, 70, 6.0);
          onSpawnMinion('runner', b.x + 48, b.y);
          onSpawnMinion('runner', b.x - 48, b.y);
          b.vulnerableTimer = b.vulnDur || 2.5;
          b.atkCd = 3.6 * (b.cdMult || 1);
        } else if (b.telegraphType === 'barrage') {
          const targets = b.telegraphData.circles;
          targets.forEach(c => {
            ASH.Effects.explosion(c.x, c.y, c.r, '#d15a3b');
            if (Math.hypot(player.x - c.x, player.y - c.y) < c.r + player.radius) {
              onPlayerHit(b.dmg * 1.2, c.x, c.y);
            }
          });
          ASH.Audio.boom();
          b.vulnerableTimer = b.vulnDur || 2.8;
          b.atkCd = 3.4 * (b.cdMult || 1);
        }
        b.telegraphType = null;
        b.telegraphData = null;
      }
      return;
    }

    // 常规追击
    const moveFactor = b.vulnerableTimer > 0 ? 0.45 : 1;
    b.x += (dx / dist) * b.speed * spdMult * moveFactor * dt;
    b.y += (dy / dist) * b.speed * spdMult * moveFactor * dt;

    b.atkCd -= dt;
    if (b.atkCd <= 0 && dist < 440) {
      if (b.pattern === 'charge_slam') {
        b.telegraphType = 'charge';
        b.telegraphTimer = 0.95;
        b.telegraphData = { angle: Math.atan2(dy, dx), len: 255 };
      } else if (b.pattern === 'spore_fan') {
        b.telegraphType = 'spore';
        b.telegraphTimer = 0.95;
        b.telegraphData = { angle: Math.atan2(dy, dx) };
      } else {
        const circles = [];
        for (let k = 0; k < 4; k++) {
          circles.push({
            x: player.x + (k === 0 ? 0 : (Math.random() - 0.5) * 210),
            y: player.y + (k === 0 ? 0 : (Math.random() - 0.5) * 210),
            r: 68
          });
        }
        b.telegraphType = 'barrage';
        b.telegraphTimer = 1.15;
        b.telegraphData = { circles };
      }
    }
  }

  function drawEnemyTelegraphs(ctx, enemies) {
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive) continue;

      // 失控哨兵机 3 线虚线瞄准预警
      if (e.ranged && e.aimTimer > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(212, 82, 62, 0.58)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([6, 6]);
        for (let k = -1; k <= 1; k++) {
          const ang = e.aimAngle + k * 0.14;
          ctx.beginPath();
          ctx.moveTo(e.x, e.y - 10);
          ctx.lineTo(e.x + Math.cos(ang) * 280, e.y - 10 + Math.sin(ang) * 280);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Boss 地面预警（简洁克制红线/红圈）
      if (e.isBoss && e.telegraphTimer > 0 && e.telegraphData) {
        ctx.save();
        if (e.telegraphType === 'charge') {
          const ang = e.telegraphData.angle;
          ctx.translate(e.x, e.y);
          ctx.rotate(ang);
          ctx.fillStyle = 'rgba(196, 68, 48, 0.18)';
          ctx.strokeStyle = 'rgba(220, 88, 62, 0.72)';
          ctx.lineWidth = 2;
          ctx.fillRect(0, -28, e.telegraphData.len, 56);
          ctx.strokeRect(0, -28, e.telegraphData.len, 56);
        } else if (e.telegraphType === 'spore') {
          ctx.strokeStyle = 'rgba(154, 184, 82, 0.65)';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([6, 5]);
          for (let k = -3; k <= 3; k++) {
            const ang = e.telegraphData.angle + k * 0.22;
            ctx.beginPath();
            ctx.moveTo(e.x, e.y - 10);
            ctx.lineTo(e.x + Math.cos(ang) * 260, e.y - 10 + Math.sin(ang) * 260);
            ctx.stroke();
          }
        } else if (e.telegraphType === 'barrage') {
          e.telegraphData.circles.forEach(c => {
            ctx.fillStyle = 'rgba(196, 68, 48, 0.16)';
            ctx.strokeStyle = 'rgba(224, 92, 66, 0.75)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          });
        }
        ctx.restore();
      }
    }
  }

  function drawEnemies(ctx, enemies, enemyProjectiles, cam) {
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive) continue;
      if (e.x < cam.x - 100 || e.x > cam.x + cam.w + 100 || e.y < cam.y - 100 || e.y > cam.y + cam.h + 100) continue;

      let state = e.type === 'runner' ? 'run' : 'walk';
      if (e.hitFlash > 0.05) state = 'hurt';
      else if (e.aimTimer > 0 || e.telegraphTimer > 0) state = 'atk';

      // Boss 破防光圈提示
      if (e.isBoss && e.vulnerableTimer > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(224, 178, 84, 0.75)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius + 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 精英/首领脚下暗红圈
      if (e.isElite || e.isBoss) {
        ctx.save();
        ctx.strokeStyle = e.isBoss ? 'rgba(208, 72, 52, 0.65)' : 'rgba(204, 134, 62, 0.6)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(e.x, e.y + 6, e.radius * 0.9, e.radius * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      drawCharacterSprite(
        ctx, e.spriteSet, state, e.animTime,
        e.x, e.y, e.facing, e.scale, e.hitFlash, '#7a4b40'
      );

      // 血条（仅受伤后或精英/首领显示，画面干净）
      if (e.hp < e.maxHp || e.isElite) {
        const bw = e.isBoss ? 68 : (e.isElite ? 44 : 28);
        const by = e.y - (e.isBoss ? 78 : (e.isElite ? 58 : 42));
        ctx.fillStyle = 'rgba(14, 16, 14, 0.82)';
        ctx.fillRect(e.x - bw * 0.5, by, bw, 4);
        ctx.fillStyle = e.isElite ? '#d48c42' : '#b8483a';
        ctx.fillRect(e.x - bw * 0.5, by, bw * Math.max(0, e.hp / e.maxHp), 4);
        if (e.shield > 0) {
          ctx.fillStyle = '#6da4c4';
          ctx.fillRect(e.x - bw * 0.5, by - 3, bw * Math.max(0, e.shield / e.maxShield), 2.5);
        }
      }
    }

    // 敌方弹丸
    for (let i = 0; i < enemyProjectiles.length; i++) {
      const ep = enemyProjectiles[i];
      ctx.save();
      ctx.fillStyle = ep.color;
      ctx.strokeStyle = '#1b1d1b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(ep.x, ep.y, ep.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  return {
    createPlayer,
    updatePlayer,
    drawPlayer,
    createEnemy,
    updateEnemies,
    drawEnemyTelegraphs,
    drawEnemies
  };
})();
