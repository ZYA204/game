// 灰烬防线 · ASHFALL 主循环、波次导演、碰撞与双端适配引擎
window.ASH = window.ASH || {};

ASH.Game = (function () {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const miniCanvas = document.getElementById('minimapCanvas');
  const miniCtx = miniCanvas ? miniCanvas.getContext('2d') : null;

  let viewW = window.innerWidth;
  let viewH = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  let mode = 'title'; // title | playing | paused | levelup | revive | gameover
  let autoSkill = false;
  let player = null;
  let enemies = [];
  let enemyProjectiles = [];
  let pickups = []; // { x, y, kind: 'xp'|'med'|'crate', val, magnet }
  let activeBoss = null;

  let state = {
    modeId: 'stage',
    modeCfg: ASH.MODES.stage,
    stageDef: ASH.STAGES[0],
    elapsed: 0,
    wave: 1,
    spawnTimer: 0,
    eliteTimer: 65,
    airdropTimer: 65,
    bossSpawnedWaves: new Set(),
    bossRotation: 0,
    pendingLevelUps: 0,
    acidTickTimer: 0,
    victory: false
  };

  let cam = { x: 0, y: 0, w: viewW, h: viewH, shake: 0 };
  let lastTs = 0;

  function resize() {
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    cam.w = viewW;
    cam.h = viewH;
    ASH.Effects.initAsh(viewW, viewH);
  }

  function getDifficultyMods(isFinalStageBoss = false) {
    const mc = state.modeCfg;
    const sd = state.stageDef;
    return {
      enemyHpMult: sd ? sd.enemyHpMult : (mc.id === 'extreme' ? 1.15 : 1.0),
      enemyDmgMult: sd ? sd.enemyDmgMult : (mc.id === 'extreme' ? 1.15 : 1.0),
      bossHpMult: mc.bossHpMult,
      bossDmgMult: mc.bossDmgMult,
      bossCdMult: mc.bossCdMult,
      bossVulnDur: mc.bossVulnDur,
      isFinalStageBoss
    };
  }

  function startRun(overrideStageId) {
    ASH.Audio.unlock();
    const save = ASH.UI.getSave();
    const modeId = save.selectedMode || 'stage';
    const modeCfg = ASH.MODES[modeId] || ASH.MODES.stage;
    let stageDef = null;
    if (modeId === 'stage') {
      const sid = overrideStageId || save.selectedStage || 1;
      stageDef = ASH.STAGES.find(s => s.id === sid) || ASH.STAGES[0];
      save.selectedStage = stageDef.id;
    }

    ASH.World.init({ allowMedBeacons: modeCfg.allowMedBeacons, stageId: stageDef ? stageDef.id : 0 });
    ASH.Weapons.reset();
    ASH.Effects.reset();

    player = ASH.Entities.createPlayer(save.selectedSurvivor, save.armory, modeCfg);
    enemies = [];
    enemyProjectiles = [];
    pickups = [];
    activeBoss = null;

    state = {
      modeId,
      modeCfg,
      stageDef,
      elapsed: 0,
      wave: 1,
      spawnTimer: 0.4,
      eliteTimer: modeId === 'extreme' ? 58 : 70,
      airdropTimer: modeCfg.allowAirdrops ? 65 : 999999,
      bossSpawnedWaves: new Set(),
      bossRotation: 0,
      pendingLevelUps: 0,
      acidTickTimer: 0,
      victory: false
    };

    cam.x = player.x - viewW * 0.5;
    cam.y = player.y - viewH * 0.5;
    cam.shake = 0;

    ASH.UI.hidePause();
    ASH.UI.hideLevelUp();
    ASH.UI.hideRevive();
    ASH.UI.hideGameOver();
    ASH.UI.setScreen('game');
    mode = 'playing';

    // 开局刷出第一小群废土行尸
    for (let i = 0; i < 6; i++) {
      spawnEnemyRing('walker');
    }
    if (modeId === 'stage' && stageDef) {
      ASH.UI.showToast(`${stageDef.name} · 共 ${stageDef.totalWaves} 波，击溃首领即可通关`, 3.6);
    } else if (modeId === 'extreme') {
      ASH.UI.showToast('极限模式 · 无医疗包 · 无空投 · 慢速升级 · 强化首领', 4.0);
    } else {
      ASH.UI.showToast('无尽模式 · 第 1 波尸潮逼近', 3.0);
    }
  }

  function spawnEnemyRing(typeKey, isBoss = false, bossDef = null, isFinalStageBoss = false) {
    if (!isBoss && enemies.length >= ASH.CONFIG.MAX_ENEMIES) return;
    const margin = Math.max(viewW, viewH) * 0.52 + 80;
    const ang = Math.random() * Math.PI * 2;
    const dist = Math.min(620, Math.max(360, margin));
    const sx = Math.max(80, Math.min(ASH.World.W - 80, player.x + Math.cos(ang) * dist));
    const sy = Math.max(80, Math.min(ASH.World.H - 80, player.y + Math.sin(ang) * dist));
    const e = ASH.Entities.createEnemy(typeKey, sx, sy, state.wave, isBoss, bossDef, getDifficultyMods(isFinalStageBoss));
    enemies.push(e);
    if (isBoss) activeBoss = e;
    return e;
  }

  function spawnMinionAt(typeKey, x, y) {
    if (enemies.length >= ASH.CONFIG.MAX_ENEMIES) return;
    const sx = Math.max(80, Math.min(ASH.World.W - 80, x));
    const sy = Math.max(80, Math.min(ASH.World.H - 80, y));
    enemies.push(ASH.Entities.createEnemy(typeKey, sx, sy, state.wave, false, null, getDifficultyMods(false)));
  }

  function pickEnemyTypeForWave(wave) {
    const r = Math.random();
    // 关卡模式第 2 关偏重奔尸与毒囊畸变体
    if (state.modeId === 'stage' && state.stageDef && state.stageDef.id === 2) {
      if (wave === 1) return r < 0.55 ? 'walker' : 'runner';
      if (r < 0.28) return 'walker';
      if (r < 0.6) return 'runner';
      if (r < 0.78) return 'bot';
      return 'bloater';
    }
    if (wave === 1) return r < 0.8 ? 'walker' : 'runner';
    if (wave === 2) {
      if (r < 0.52) return 'walker';
      if (r < 0.82) return 'runner';
      return 'bot';
    }
    if (wave === 3) {
      if (r < 0.4) return 'walker';
      if (r < 0.68) return 'runner';
      if (r < 0.86) return 'bot';
      return 'bloater';
    }
    if (r < 0.32) return 'walker';
    if (r < 0.58) return 'runner';
    if (r < 0.8) return 'bot';
    return 'bloater';
  }

  function updateDirector(dt) {
    state.elapsed += dt;
    const waveDur = (state.modeId === 'stage' && state.stageDef) ? state.stageDef.waveDuration : ASH.CONFIG.WAVE_DURATION;
    let newWave = Math.floor(state.elapsed / waveDur) + 1;
    if (state.modeId === 'stage' && state.stageDef) {
      newWave = Math.min(state.stageDef.totalWaves, newWave);
    }

    if (newWave > state.wave) {
      state.wave = newWave;
      if (state.modeId === 'stage' && state.stageDef) {
        const bossIdx = state.stageDef.bossSchedule[state.wave];
        if (bossIdx !== undefined && !state.bossSpawnedWaves.has(state.wave)) {
          state.bossSpawnedWaves.add(state.wave);
          const bDef = ASH.BOSSES[bossIdx % ASH.BOSSES.length];
          const isFinal = state.wave === state.stageDef.totalWaves;
          spawnEnemyRing(bDef.id, true, bDef, isFinal);
          ASH.Audio.bossWarn();
          ASH.UI.showToast(`⚠ ${isFinal ? '关卡最终首领' : '中段首领'}「${bDef.name}」登场！`, 4.2);
        } else {
          ASH.UI.showToast(`第 ${state.wave}/${state.stageDef.totalWaves} 波尸潮来袭`, 2.8);
        }
      } else {
        ASH.UI.showToast(`第 ${state.wave} 波尸潮来袭`, 2.8);
        const bossEvery = state.modeId === 'extreme' ? 3 : ASH.CONFIG.BOSS_WAVE_INTERVAL;
        if (state.wave % bossEvery === 0 && !state.bossSpawnedWaves.has(state.wave)) {
          state.bossSpawnedWaves.add(state.wave);
          const bDef = ASH.BOSSES[state.bossRotation % ASH.BOSSES.length];
          state.bossRotation++;
          spawnEnemyRing(bDef.id, true, bDef, false);
          ASH.Audio.bossWarn();
          const label = state.modeId === 'extreme' ? '极限强化首领' : '废土首领';
          ASH.UI.showToast(`⚠ ${label}「${bDef.name}」已进入战区！`, 4.2);
        }
      }
    }

    // 稳健刷怪间隔
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      const targetPop = Math.min(ASH.CONFIG.MAX_ENEMIES, 12 + state.wave * 6);
      if (enemies.length < targetPop) {
        const batch = state.wave <= 2 ? 2 : (state.wave <= 5 ? 3 : 4);
        for (let i = 0; i < batch; i++) {
          spawnEnemyRing(pickEnemyTypeForWave(state.wave));
        }
      }
      state.spawnTimer = Math.max(0.75, 2.05 - state.wave * 0.14);
    }

    // 定时铁标掠夺者精英
    state.eliteTimer -= dt;
    if (state.eliteTimer <= 0) {
      spawnEnemyRing('elite');
      ASH.UI.showToast(
        state.modeId === 'extreme'
          ? '发现「铁标掠夺者」精英 · 高额经验与废料'
          : '发现「铁标掠夺者」精英 · 击杀掉落补给箱',
        3.2
      );
      state.eliteTimer = Math.max(46, 72 - state.wave * 3);
    }

    // 定时空投补给箱（极限模式完全关闭）
    if (state.modeCfg.allowAirdrops) {
      state.airdropTimer -= dt;
      if (state.airdropTimer <= 0) {
        ASH.World.spawnAirdrop(player);
        ASH.UI.showToast('空投补给箱正在降落 · 循黄色箭标前往拾取', 3.8);
        state.airdropTimer = ASH.CONFIG.AIRDROP_INTERVAL;
      }
    }
  }

  function onHitBarrel(barrel, dmg) {
    if (!barrel.alive) return;
    barrel.hp -= dmg;
    ASH.Effects.hit(barrel.x, barrel.y, true);
    if (barrel.hp <= 0) {
      barrel.alive = false;
      barrel.respawnTimer = 55;
      const rad = 142;
      const boomDmg = (135 + state.wave * 24) * player.getDamageMult();
      ASH.Effects.explosion(barrel.x, barrel.y, rad, '#d96b3d');
      ASH.Audio.boom();
      cam.shake = Math.max(cam.shake, 5);

      // 爆破周边敌人
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (!e.alive) continue;
        if (Math.hypot(e.x - barrel.x, e.y - barrel.y) <= rad + e.radius) {
          onHitEnemy(e, boomDmg, 200, true, barrel.x, barrel.y);
        }
      }
      // 连锁引爆邻近红油桶
      const allBarrels = ASH.World.getBarrels();
      for (let i = 0; i < allBarrels.length; i++) {
        const ob = allBarrels[i];
        if (ob !== barrel && ob.alive && Math.hypot(ob.x - barrel.x, ob.y - barrel.y) < rad) {
          ob.hp = 1;
          onHitBarrel(ob, 10);
        }
      }
    }
  }

  function onHitEnemy(enemy, rawDmg, knockback, forceCrit, fromX, fromY) {
    if (!enemy.alive) return;
    const isCrit = forceCrit || Math.random() < player.getCritChance();
    let dmg = rawDmg * (isCrit ? player.getCritMult() : 1);
    if (enemy.isBoss && enemy.vulnerableTimer > 0) {
      dmg *= state.modeCfg.bossVulnBonus || 1.5; // Boss 过热破防窗口加成
    }
    dmg = Math.max(1, Math.round(dmg));

    if (enemy.shield > 0) {
      const absorb = Math.min(enemy.shield, dmg);
      enemy.shield -= absorb;
      dmg -= absorb;
      ASH.Effects.hit(enemy.x, enemy.y - 8, true);
      if (enemy.shield <= 0) {
        ASH.Effects.ring(enemy.x, enemy.y, 44, '#6da4c4', 2, 0.22);
        ASH.Effects.floatText(enemy.x, enemy.y - 24, '破盾', '#8bc4e4', true);
      }
    }

    if (dmg > 0) {
      enemy.hp -= dmg;
      enemy.hitFlash = 0.11;
      ASH.Effects.hit(enemy.x, enemy.y - 8, enemy.type === 'bot' || enemy.type === 'juggernaut');
      ASH.Effects.floatText(
        enemy.x, enemy.y - 16, dmg,
        isCrit ? '#e8c468' : '#e0dbd0', isCrit
      );
      ASH.Audio.hit();
    }

    // 击退（首领免疫大部分击退）
    if (knockback > 0) {
      const fx = fromX !== undefined ? fromX : player.x;
      const fy = fromY !== undefined ? fromY : player.y;
      const dx = enemy.x - fx;
      const dy = enemy.y - fy;
      const d = Math.hypot(dx, dy) || 1;
      const kScale = enemy.isBoss ? 0.08 : (enemy.isElite ? 0.35 : 1);
      enemy.x += (dx / d) * knockback * 0.09 * kScale;
      enemy.y += (dy / d) * knockback * 0.09 * kScale;
    }

    if (enemy.hp <= 0) {
      killEnemy(enemy);
    }
  }

  function killEnemy(e) {
    e.alive = false;
    player.kills++;
    player.scrapEarned += e.scrap || 1;

    ASH.Effects.dust(e.x, e.y, e.isBoss ? 10 : 4, '#5a564e');
    ASH.Effects.decal(e.x, e.y + 4, e.isBoss ? 26 : 12);

    // 毒囊畸变体死亡爆裂酸液池
    if (e.explodesOnDeath) {
      ASH.Effects.ring(e.x, e.y, 68, '#8fae4b', 2.2, 0.25);
      ASH.World.addAcidPool(e.x, e.y, 58, 5.5);
    }

    // 掉落经验芯片
    pickups.push({
      x: e.x + (Math.random() - 0.5) * 14,
      y: e.y + (Math.random() - 0.5) * 14,
      kind: 'xp',
      val: e.xp,
      big: e.isElite || e.isBoss,
      magnet: false
    });

    // 精英与首领掉落战利品；极限模式禁用一切医疗包掉落与精英免费补给箱
    if (e.isBoss) {
      activeBoss = null;
      cam.shake = 6;
      if (e.isFinalStageBoss) {
        // 关卡最终首领击溃：通关胜利！
        state.victory = true;
        ASH.Audio.levelUp();
        endRun(true);
        return;
      }
      if (state.modeCfg.allowAirdrops) {
        pickups.push({ x: e.x + 14, y: e.y, kind: 'crate', val: 1, magnet: false });
        ASH.UI.showToast(`首领「${e.name}」已被击溃！拾取战利品补给箱`, 4.0);
      } else {
        player.scrapEarned += 20;
        ASH.UI.showToast(`极限首领「${e.name}」已被击溃！获得高额经验与废料`, 4.0);
      }
    } else if (e.isElite) {
      if (state.modeCfg.allowAirdrops) {
        pickups.push({ x: e.x + 14, y: e.y, kind: 'crate', val: 1, magnet: false });
      } else {
        player.scrapEarned += 8;
      }
    } else if (state.modeCfg.allowMedDrops && Math.random() < 0.025) {
      pickups.push({ x: e.x - 10, y: e.y + 6, kind: 'med', val: 24, magnet: false });
    }
  }

  function onPlayerHit(rawDmg, fromX, fromY) {
    if (player.invulnTimer > 0 || player.dashTimer > 0) return;
    const dmg = Math.max(2, Math.round(rawDmg * (1 - player.getDamageReduction())));
    player.hp -= dmg;
    player.invulnTimer = 0.55;
    player.hitFlash = 0.2;
    player.noHitTimer = 0;
    cam.shake = Math.max(cam.shake, 3.8);

    ASH.Effects.floatText(player.x, player.y - 24, `-${dmg}`, '#e06658', true);
    ASH.Audio.playerHurt();

    // 轻微受击弹开
    if (fromX !== undefined) {
      const dx = player.x - fromX;
      const dy = player.y - fromY;
      const d = Math.hypot(dx, dy) || 1;
      player.x += (dx / d) * 10;
      player.y += (dy / d) * 10;
    }

    if (player.hp <= 0) {
      player.hp = 0;
      if (player.revives > 0) {
        mode = 'revive';
        ASH.Input.resetJoystick();
        ASH.UI.showRevive(player);
      } else {
        endRun();
      }
    }
  }

  function doRevive() {
    player.revives--;
    player.hp = Math.round(player.maxHp * 0.65);
    player.invulnTimer = 2.6;
    player.noHitTimer = 0;
    ASH.Effects.ring(player.x, player.y, 175, '#d8a64e', 2.6, 0.35);
    ASH.Audio.emp();

    // 温柔推开周围尸潮并清除近身弹幕
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive) continue;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 200) {
        const push = (210 - d);
        e.x += (dx / d) * push;
        e.y += (dy / d) * push;
        e.slowTimer = Math.max(e.slowTimer, 2.5);
      }
    }
    enemyProjectiles = [];
    ASH.UI.hideRevive();
    mode = 'playing';
  }

  function endRun(isVictory = false) {
    mode = 'gameover';
    state.victory = !!isVictory;
    ASH.Input.resetJoystick();
    ASH.UI.hideRevive();
    ASH.UI.showGameOver(player, state);
  }

  function grantXp(amount) {
    player.xp += amount * player.getXpMult();
    while (player.xp >= player.xpNext) {
      player.xp -= player.xpNext;
      player.level++;
      player.xpNext = ASH.CONFIG.xpForLevel(player.level, state.modeId);
      state.pendingLevelUps++;
    }
    if (state.pendingLevelUps > 0 && mode === 'playing') {
      openNextLevelUp();
    }
  }

  function openNextLevelUp(customTitle) {
    mode = 'levelup';
    ASH.Input.resetJoystick();
    ASH.Audio.levelUp();
    ASH.Effects.ring(player.x, player.y, 110, '#c89b4b', 2.2, 0.3);
    ASH.UI.showLevelUp(player, customTitle, applyUpgradeChoice, state.modeCfg);
  }

  function applyUpgradeChoice(choice) {
    if (choice.kind === 'evolve') {
      const w = player.weapons.find(it => it.id === choice.weaponId);
      if (w) {
        w.evolved = true;
        ASH.UI.showToast(`武器进化：${ASH.WEAPONS[w.id].evoName}！`, 3.4);
      }
    } else if (choice.kind === 'weapon_up') {
      const w = player.weapons.find(it => it.id === choice.weaponId);
      if (w) w.lv++;
    } else if (choice.kind === 'weapon_new') {
      player.weapons.push({ id: choice.weaponId, lv: 1, cd: 0.25, evolved: false });
    } else if (choice.kind === 'passive') {
      player.passives[choice.passiveId] = (player.passives[choice.passiveId] || 0) + 1;
      if (choice.passiveId === 'kevlar') {
        player.maxHp += 22;
        if (state.modeCfg.allowHealCards) {
          player.hp = Math.min(player.maxHp, player.hp + 18);
        }
      }
    } else if (choice.kind === 'heal') {
      player.maxHp += 12;
      if (state.modeCfg.allowHealCards) {
        player.hp = Math.min(player.maxHp, player.hp + player.maxHp * 0.42);
      }
    } else if (choice.kind === 'supply_bonus') {
      if (state.modeCfg.allowHealCards) {
        player.hp = Math.min(player.maxHp, player.hp + player.maxHp * 0.25);
      }
      player.scrapEarned += 18;
    }

    ASH.UI.hideLevelUp();
    if (state.pendingLevelUps > 0) state.pendingLevelUps--;
    if (state.pendingLevelUps > 0) {
      openNextLevelUp();
    } else {
      mode = 'playing';
    }
  }

  function updatePickupsAndAirdrops(dt) {
    const magnetR = player.getPickupRadius();

    for (let i = pickups.length - 1; i >= 0; i--) {
      const pk = pickups[i];
      const dx = player.x - pk.x;
      const dy = player.y - pk.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < magnetR || pk.magnet) {
        pk.magnet = true;
        const spd = pk.kind === 'crate' ? 280 : 420;
        pk.x += (dx / d) * spd * dt;
        pk.y += (dy / d) * spd * dt;
      }
      if (d < player.radius + 14) {
        if (pk.kind === 'xp') {
          ASH.Audio.xp();
          grantXp(pk.val);
        } else if (pk.kind === 'med') {
          const heal = Math.round(pk.val);
          player.hp = Math.min(player.maxHp, player.hp + heal);
          ASH.Effects.floatText(player.x, player.y - 20, `+${heal} HP`, '#78ba96', true);
          ASH.Audio.xp();
        } else if (pk.kind === 'crate') {
          player.scrapEarned += 10;
          state.pendingLevelUps++;
          openNextLevelUp('开启战利品补给箱 · 免费选择一项改装');
        }
        pickups.splice(i, 1);
      }
    }

    // 空投补给箱拾取
    const airdrops = ASH.World.getAirdrops();
    for (let i = 0; i < airdrops.length; i++) {
      const ad = airdrops[i];
      if (ad.dropTimer > 0 || ad.opened) continue;
      if (Math.hypot(player.x - ad.x, player.y - ad.y) < player.radius + ad.r + 12) {
        ad.opened = true;
        // 磁力回收全场所有地面经验芯片 + 回复 25% 血量 + 额外升级一次
        pickups.forEach(pk => { if (pk.kind === 'xp') pk.magnet = true; });
        player.hp = Math.min(player.maxHp, player.hp + player.maxHp * 0.25);
        player.scrapEarned += 15;
        ASH.Effects.ring(ad.x, ad.y, 120, '#d8a64e', 2.4, 0.3);
        state.pendingLevelUps++;
        openNextLevelUp('开启空投补给 · 全图磁力回收并获得改装');
        break;
      }
    }

    // 酸液池周期性伤害
    state.acidTickTimer -= dt;
    if (state.acidTickTimer <= 0) {
      const pools = ASH.World.getAcidPools();
      for (let i = 0; i < pools.length; i++) {
        const ap = pools[i];
        if (Math.hypot(player.x - ap.x, player.y - ap.y) < ap.r) {
          onPlayerHit(7);
          state.acidTickTimer = 0.7;
          break;
        }
      }
    }
  }

  function triggerDash() {
    if (mode !== 'playing' || !player) return;
    if (player.dashCd > 0 || player.dashTimer > 0) return;
    const mv = ASH.Input.getMoveVector();
    let dx = mv.x;
    let dy = mv.y;
    if (Math.hypot(dx, dy) < 0.1) {
      dx = Math.cos(player.aimAngle);
      dy = Math.sin(player.aimAngle);
    }
    const len = Math.hypot(dx, dy) || 1;
    player.dashDirX = dx / len;
    player.dashDirY = dy / len;
    player.dashTimer = 0.22;
    player.dashCd = player.survivor.dashCd;
    player.invulnTimer = Math.max(player.invulnTimer, 0.28);
    ASH.Effects.dust(player.x, player.y + 4, 5, '#7c786e');
    ASH.Audio.dash();
  }

  function triggerSkill() {
    if (mode !== 'playing' || !player) return;
    if (player.skillCd > 0) return;
    player.skillCd = player.survivor.skillCd;
    ASH.Weapons.triggerActiveSkill(player, enemies, onHitEnemy);
  }

  function triggerInteract() {
    if (mode !== 'playing' || !player) return;
    const lm = ASH.World.getNearestInteractable(player);
    if (!lm) return;

    if (lm.type === 'emp') {
      lm.cd = lm.maxCd;
      const rad = 300;
      ASH.Effects.ring(lm.x, lm.y, rad, '#73a8cc', 2.6, 0.35);
      ASH.Audio.emp();
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (!e.alive) continue;
        if (Math.hypot(e.x - lm.x, e.y - lm.y) <= rad) {
          e.slowTimer = Math.max(e.slowTimer, 6.0);
          if (e.shield > 0) e.shield = 0;
          onHitEnemy(e, 35 * player.getDamageMult(), 40, false, lm.x, lm.y);
        }
      }
      ASH.UI.showToast('EMP 干扰塔已启动 · 范围内敌人大幅减速破盾', 3.0);
    } else if (lm.type === 'relay') {
      lm.cd = lm.maxCd;
      player.relayBuffTimer = 7.2;
      ASH.Effects.ring(lm.x, lm.y, 120, '#d8a64e', 2.4, 0.3);
      ASH.Audio.emp();
      ASH.UI.showToast('防御中继站激活 · 7 秒减伤 35% + 射速提升', 3.0);
    } else if (lm.type === 'med') {
      lm.used = true;
      const heal = Math.round(player.maxHp * 0.35);
      player.hp = Math.min(player.maxHp, player.hp + heal);
      ASH.Effects.ring(lm.x, lm.y, 90, '#6db391', 2.2, 0.3);
      ASH.Effects.floatText(player.x, player.y - 24, `+${heal} HP`, '#78c49e', true);
      for (let k = 0; k < 4; k++) {
        pickups.push({
          x: lm.x + (Math.random() - 0.5) * 44,
          y: lm.y + (Math.random() - 0.5) * 44,
          kind: 'xp', val: 12, big: true, magnet: true
        });
      }
      ASH.Audio.levelUp();
      ASH.UI.showToast('战地医疗站已使用 · 回复生命并获得经验芯片', 3.0);
    }
  }

  function drawPickups(ctx) {
    for (let i = 0; i < pickups.length; i++) {
      const pk = pickups[i];
      if (pk.x < cam.x - 40 || pk.x > cam.x + cam.w + 40 || pk.y < cam.y - 40 || pk.y > cam.y + cam.h + 40) continue;
      ctx.save();
      if (pk.kind === 'xp') {
        const s = pk.big ? 6 : 4;
        ctx.fillStyle = pk.big ? '#d8a64e' : '#65a687';
        ctx.strokeStyle = '#141715';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(pk.x, pk.y - s);
        ctx.lineTo(pk.x + s * 0.85, pk.y);
        ctx.lineTo(pk.x, pk.y + s);
        ctx.lineTo(pk.x - s * 0.85, pk.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (pk.kind === 'med') {
        ctx.fillStyle = '#e5e0d4';
        ctx.strokeStyle = '#242925';
        ctx.lineWidth = 1.5;
        ctx.fillRect(pk.x - 8, pk.y - 6, 16, 12);
        ctx.strokeRect(pk.x - 8, pk.y - 6, 16, 12);
        ctx.fillStyle = '#b84238';
        ctx.fillRect(pk.x - 1.5, pk.y - 4, 3, 8);
        ctx.fillRect(pk.x - 4, pk.y - 1.5, 8, 3);
      } else if (pk.kind === 'crate') {
        const img = ASH.Assets.getProp('crate_metal');
        ctx.strokeStyle = '#d8a64e';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(pk.x, pk.y, 18, 0, Math.PI * 2);
        ctx.stroke();
        if (img) ctx.drawImage(img, pk.x - 14, pk.y - 14, 28, 28);
        else {
          ctx.fillStyle = '#a87d3d';
          ctx.fillRect(pk.x - 11, pk.y - 11, 22, 22);
        }
      }
      ctx.restore();
    }
  }

  // 屏幕边缘方向箭标（指向场外空投箱与首领）
  function drawOffscreenIndicators(ctx) {
    const targets = [];
    ASH.World.getAirdrops().forEach(ad => {
      if (!ad.opened) targets.push({ x: ad.x, y: ad.y, color: '#e0b356', label: '空投' });
    });
    if (activeBoss && activeBoss.alive) {
      targets.push({ x: activeBoss.x, y: activeBoss.y, color: '#d45242', label: '首领' });
    }

    const pad = 42;
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      const sx = t.x - cam.x;
      const sy = t.y - cam.y;
      if (sx > 24 && sx < viewW - 24 && sy > 24 && sy < viewH - 24) continue;

      const cx = viewW * 0.5;
      const cy = viewH * 0.5;
      const ang = Math.atan2(sy - cy, sx - cx);
      const ix = Math.max(pad, Math.min(viewW - pad, cx + Math.cos(ang) * (viewW * 0.44)));
      const iy = Math.max(pad + 36, Math.min(viewH - pad - 30, cy + Math.sin(ang) * (viewH * 0.42)));

      ctx.save();
      ctx.translate(ix, iy);
      ctx.rotate(ang);
      ctx.fillStyle = t.color;
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-7, -7);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-7, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.fillStyle = t.color;
      ctx.font = '700 10px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(t.label, ix, iy + 18);
      ctx.restore();
    }
  }

  function render() {
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#181a18';
    ctx.fillRect(0, 0, viewW, viewH);

    if (player) {
      const sx = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake * 2 : 0;
      const sy = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake * 2 : 0;

      ctx.save();
      ctx.translate(-Math.round(cam.x + sx), -Math.round(cam.y + sy));

      ASH.World.drawGround(ctx, cam);
      ASH.Effects.drawDecals(ctx, cam);
      ASH.Entities.drawEnemyTelegraphs(ctx, enemies);
      ASH.World.drawPropsAndLandmarks(ctx, cam, state.elapsed);
      drawPickups(ctx);
      ASH.Entities.drawEnemies(ctx, enemies, enemyProjectiles, cam);
      ASH.Entities.drawPlayer(ctx, player);
      ASH.Weapons.draw(ctx, player);
      ASH.Effects.drawWorldFx(ctx);

      ctx.restore();

      ASH.Effects.drawAtmosphere(ctx, viewW, viewH);
      drawOffscreenIndicators(ctx);

      if (miniCtx && mode === 'playing') {
        ASH.World.drawMinimap(miniCtx, miniCanvas.width, miniCanvas.height, player, enemies);
      }
    }
    ctx.restore();
  }

  function step(ts) {
    requestAnimationFrame(step);
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    if (mode === 'playing' && player) {
      const mv = ASH.Input.getMoveVector();
      ASH.Entities.updatePlayer(player, dt, mv);
      ASH.World.update(dt);
      updateDirector(dt);

      // 可选：自动释放战术技能（当周围有敌人且冷却完成时）
      if (autoSkill && player.skillCd <= 0 && enemies.length > 0) {
        const hasClose = enemies.some(e => e.alive && Math.hypot(e.x - player.x, e.y - player.y) < 260);
        if (hasClose) triggerSkill();
      }

      ASH.Weapons.update(
        dt, player, enemies, enemyProjectiles,
        ASH.World.getBarrels(), onHitEnemy, onHitBarrel
      );
      ASH.Entities.updateEnemies(
        enemies, enemyProjectiles, player, dt, onPlayerHit, spawnMinionAt
      );
      updatePickupsAndAirdrops(dt);
      ASH.Effects.update(dt, viewW, viewH);
      ASH.UI.tickToast(dt);

      // 摄像机平滑跟随
      const targetCamX = Math.max(0, Math.min(ASH.World.W - viewW, player.x - viewW * 0.5));
      const targetCamY = Math.max(0, Math.min(ASH.World.H - viewH, player.y - viewH * 0.5));
      cam.x += (targetCamX - cam.x) * Math.min(1, dt * 8);
      cam.y += (targetCamY - cam.y) * Math.min(1, dt * 8);
      if (cam.shake > 0) cam.shake = Math.max(0, cam.shake - dt * 18);

      const nearLm = ASH.World.getNearestInteractable(player);
      ASH.UI.updateHUD(player, state, activeBoss, nearLm);
    }

    render();
  }

  function togglePause() {
    if (mode === 'playing') {
      mode = 'paused';
      ASH.Input.resetJoystick();
      ASH.UI.syncSettingsUI(autoSkill);
      ASH.UI.showPause(player, state);
    } else if (mode === 'paused') {
      mode = 'playing';
      ASH.UI.hidePause();
    }
  }

  function bindUIEvents() {
    const on = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', fn);
    };

    on('btnStartGame', () => { ASH.Audio.uiClick(); startRun(); });
    on('btnOpenArmory', () => {
      ASH.Audio.unlock(); ASH.Audio.uiClick();
      ASH.UI.renderArmory();
      document.getElementById('armoryModal').classList.remove('hidden');
    });
    on('btnCloseArmory', () => {
      ASH.Audio.uiClick();
      document.getElementById('armoryModal').classList.add('hidden');
    });
    on('btnResetArmory', () => { ASH.Audio.uiClick(); ASH.UI.resetArmory(); });

    on('btnOpenManual', () => {
      ASH.Audio.unlock(); ASH.Audio.uiClick();
      document.getElementById('manualModal').classList.remove('hidden');
    });
    on('btnCloseManual', () => {
      ASH.Audio.uiClick();
      document.getElementById('manualModal').classList.add('hidden');
    });

    const toggleSoundFn = () => {
      ASH.Audio.toggle();
      ASH.UI.syncSettingsUI(autoSkill);
    };
    on('btnTitleSound', toggleSoundFn);
    on('btnHudSound', toggleSoundFn);
    on('btnToggleSound', toggleSoundFn);

    on('btnHudPause', () => { ASH.Audio.uiClick(); togglePause(); });
    on('btnResume', () => { ASH.Audio.uiClick(); togglePause(); });
    on('btnRestart', () => { ASH.Audio.uiClick(); startRun(); });
    on('btnQuitTitle', () => {
      ASH.Audio.uiClick();
      ASH.UI.hidePause();
      mode = 'title';
      ASH.UI.setScreen('title');
      ASH.UI.updateTitleMeta();
    });

    on('btnToggleAutoSkill', () => {
      autoSkill = !autoSkill;
      ASH.Audio.uiClick();
      ASH.UI.syncSettingsUI(autoSkill);
    });
    on('btnToggleVfx', () => {
      ASH.Effects.toggleLowVfx();
      ASH.Effects.initAsh(viewW, viewH);
      ASH.Audio.uiClick();
      ASH.UI.syncSettingsUI(autoSkill);
    });
    on('btnToggleDmgNum', () => {
      ASH.Effects.toggleDmg();
      ASH.Audio.uiClick();
      ASH.UI.syncSettingsUI(autoSkill);
    });
    on('btnToggleFullscreen', () => {
      ASH.Audio.uiClick();
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {});
      } else {
        document.exitFullscreen && document.exitFullscreen().catch(() => {});
      }
    });

    on('btnReroll', () => {
      if (mode !== 'levelup' || !player || player.rerolls <= 0) return;
      player.rerolls--;
      ASH.Audio.uiClick();
      ASH.UI.showLevelUp(player, `等级提升至 LV.${player.level} · 已刷新选项`, applyUpgradeChoice, state.modeCfg);
    });

    on('btnConfirmRevive', () => { ASH.Audio.uiClick(); doRevive(); });
    on('btnDeclineRevive', () => { ASH.Audio.uiClick(); endRun(false); });
    on('btnNextStage', () => {
      ASH.Audio.uiClick();
      if (state.stageDef && state.stageDef.id < ASH.STAGES.length) {
        startRun(state.stageDef.id + 1);
      }
    });
    on('btnPlayAgain', () => { ASH.Audio.uiClick(); startRun(); });
    on('btnBackCamp', () => {
      ASH.Audio.uiClick();
      ASH.UI.hideGameOver();
      mode = 'title';
      ASH.UI.setScreen('title');
      ASH.UI.updateTitleMeta();
      ASH.UI.renderArmory();
      document.getElementById('armoryModal').classList.remove('hidden');
    });
  }

  async function boot() {
    ASH.UI.loadSave();
    resize();
    window.addEventListener('resize', resize);
    bindUIEvents();
    ASH.UI.syncSettingsUI(autoSkill);
    ASH.UI.updateTitleMeta('正在加载 GitHub 开源精灵...');

    ASH.Input.init(canvas, {
      isPlaying: () => mode === 'playing',
      onPause: () => { if (mode === 'playing' || mode === 'paused') togglePause(); },
      onDash: triggerDash,
      onSkill: triggerSkill,
      onInteract: triggerInteract,
      onPickCard: (idx) => {
        if (mode === 'levelup') ASH.UI.pickChoiceByIndex(idx, applyUpgradeChoice);
      },
      onReroll: () => {
        if (mode === 'levelup' && player && player.rerolls > 0) {
          player.rerolls--;
          ASH.UI.showLevelUp(player, `等级提升至 LV.${player.level} · 已刷新选项`, applyUpgradeChoice, state.modeCfg);
        }
      }
    });

    await ASH.Assets.loadAll((done, total) => {
      ASH.UI.updateTitleMeta(`素材就绪 ${done}/${total}`);
    });

    ASH.UI.updateTitleMeta('GitHub CC0 角色与废土素材就绪');
    ASH.UI.renderSurvivorCards();
    requestAnimationFrame(step);
  }

  boot();
})();
