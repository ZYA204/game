// 末日四区废土战场、掩体、可引爆油桶、交互设施、空投箱与小地图
window.ASH = window.ASH || {};

ASH.World = (function () {
  const W = ASH.CONFIG.WORLD_W;
  const H = ASH.CONFIG.WORLD_H;

  let obstacles = [];
  let barrels = [];
  let oilZones = [];
  let landmarks = [];
  let airdrops = [];
  let decorProps = [];
  let acidPools = [];
  let patternCache = {};

  function randSeeded(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  // 为 4 个区域预生成轻量无缝平铺底纹（移动端低内存高帧率）
  function buildPatterns() {
    if (Object.keys(patternCache).length > 0) return;
    const specs = [
      { id: 'overpass', base: '#2a2c29', speck1: '#232522', speck2: '#353732', crack: 'rgba(14,15,14,0.45)' },
      { id: 'rustyard', base: '#2e2722', speck1: '#26201c', speck2: '#3d3128', crack: 'rgba(20,14,11,0.42)' },
      { id: 'mire',     base: '#232a24', speck1: '#1c221d', speck2: '#2f382f', crack: 'rgba(13,18,14,0.45)' },
      { id: 'outpost',  base: '#2d2b24', speck1: '#25231d', speck2: '#3a372c', crack: 'rgba(18,16,12,0.42)' }
    ];
    specs.forEach((sp, idx) => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const g = c.getContext('2d');
      const rng = randSeeded(101 + idx * 77);
      g.fillStyle = sp.base;
      g.fillRect(0, 0, 256, 256);

      // 细腻废土颗粒与碎石
      for (let i = 0; i < 220; i++) {
        g.fillStyle = i % 2 === 0 ? sp.speck1 : sp.speck2;
        const rx = rng() * 256;
        const ry = rng() * 256;
        const rw = 2 + rng() * 5;
        const rh = 2 + rng() * 4;
        g.fillRect(rx, ry, rw, rh);
      }

      // 细微地面裂纹（避开贴图边缘避免接缝）
      g.strokeStyle = sp.crack;
      g.lineWidth = 1.2;
      for (let k = 0; k < 5; k++) {
        let cx = 24 + rng() * 208;
        let cy = 24 + rng() * 208;
        g.beginPath();
        g.moveTo(cx, cy);
        for (let s = 0; s < 3; s++) {
          cx = Math.max(8, Math.min(248, cx + (rng() - 0.5) * 38));
          cy = Math.max(8, Math.min(248, cy + (rng() - 0.5) * 38));
          g.lineTo(cx, cy);
        }
        g.stroke();
      }

      // 柔和的废土焦斑与砾石色块（无硬边缘接缝）
      for (let m = 0; m < 6; m++) {
        g.fillStyle = 'rgba(0, 0, 0, 0.08)';
        g.beginPath();
        g.ellipse(30 + rng() * 196, 30 + rng() * 196, 14 + rng() * 18, 9 + rng() * 12, rng() * Math.PI, 0, Math.PI * 2);
        g.fill();
      }

      patternCache[sp.id] = c;
    });
  }

  function init(options = {}) {
    const allowMedBeacons = options.allowMedBeacons !== false;
    buildPatterns();
    obstacles = [];
    barrels = [];
    oilZones = [];
    landmarks = [];
    airdrops = [];
    decorProps = [];
    acidPools = [];

    const rng = randSeeded(20261206);

    // 关键障碍掩体（避开玩家出生中心 1400, 1120 周围 220px）
    const presetObs = [
      // 旧高架枢纽（西北）零星路障
      { x: 520, y: 420, w: 68, h: 48, prop: 'barricade_metal' },
      { x: 960, y: 380, w: 68, h: 48, prop: 'barricade_metal' },
      { x: 460, y: 780, w: 62, h: 48, prop: 'crate_metal' },
      { x: 980, y: 800, w: 66, h: 46, prop: 'sandbag' },

      // 锈铁集装箱区（东北）密集掩体群，可挡哨兵机子弹
      { x: 1760, y: 340, w: 74, h: 52, prop: 'crate_metal' },
      { x: 1840, y: 340, w: 74, h: 52, prop: 'crate_metal' },
      { x: 2220, y: 440, w: 74, h: 52, prop: 'crate_metal' },
      { x: 2220, y: 500, w: 74, h: 52, prop: 'crate_wood' },
      { x: 1860, y: 760, w: 72, h: 48, prop: 'barricade_metal' },
      { x: 2360, y: 780, w: 70, h: 50, prop: 'crate_metal' },
      { x: 2060, y: 610, w: 64, h: 48, prop: 'barricade_wood' },

      // 辐射泥沼浅滩（西南）少量腐木与箱体
      { x: 540, y: 1520, w: 64, h: 48, prop: 'barricade_wood' },
      { x: 980, y: 1620, w: 62, h: 48, prop: 'crate_wood' },
      { x: 640, y: 1880, w: 66, h: 48, prop: 'barricade_metal' },

      // 废弃检查站（东南）沙袋阵地
      { x: 1780, y: 1460, w: 72, h: 42, prop: 'sandbag' },
      { x: 1860, y: 1460, w: 72, h: 42, prop: 'sandbag' },
      { x: 2260, y: 1460, w: 72, h: 42, prop: 'sandbag' },
      { x: 2340, y: 1460, w: 72, h: 42, prop: 'sandbag' },
      { x: 1860, y: 1840, w: 72, h: 46, prop: 'barricade_metal' },
      { x: 2260, y: 1840, w: 72, h: 46, prop: 'barricade_metal' }
    ];
    obstacles = presetObs.map(o => ({ ...o, r: Math.max(o.w, o.h) * 0.44 }));

    // 辐射泥沼油污减速带（西南区为主）
    oilZones = [
      { x: 480, y: 1380, r: 96 },
      { x: 780, y: 1540, r: 112 },
      { x: 420, y: 1760, r: 102 },
      { x: 890, y: 1870, r: 108 },
      { x: 1150, y: 1460, r: 84 }
    ];

    // 可引爆红色油桶（散落在 4 区，炸毁后 55 秒刷新）
    const barrelCoords = [
      [740, 560], [1140, 620], [640, 920],
      [1660, 560], [2120, 420], [2420, 620],
      [680, 1340], [1080, 1740],
      [1680, 1660], [2100, 1660], [2440, 1720],
      [1260, 1020], [1560, 1220]
    ];
    barrels = barrelCoords.map(([x, y]) => ({
      x, y, r: 20, hp: 30, maxHp: 30, alive: true, respawnTimer: 0
    }));

    // 交互战术设施（极限模式下移除全部战地医疗站）
    landmarks = [
      {
        id: 'emp_tower',
        type: 'emp',
        name: 'EMP 干扰塔',
        desc: '释放电磁脉冲：范围内敌人减速 55% 并击破护盾',
        x: 2080, y: 520, r: 34,
        cd: 0, maxCd: 35, used: false
      },
      {
        id: 'defense_relay',
        type: 'relay',
        name: '防御中继站',
        desc: '激活防线增幅：7 秒内减伤 35% + 攻速提升 22%',
        x: 2080, y: 1650, r: 34,
        cd: 0, maxCd: 40, used: false
      }
    ];

    if (allowMedBeacons) {
      landmarks.push(
        {
          id: 'med_1',
          type: 'med',
          name: '战地医疗站',
          desc: '一次性回复 35% 生命并获得经验芯片',
          x: 720, y: 520, r: 30,
          cd: 0, maxCd: 0, used: false
        },
        {
          id: 'med_2',
          type: 'med',
          name: '战地医疗站',
          desc: '一次性回复 35% 生命并获得经验芯片',
          x: 680, y: 1660, r: 30,
          cd: 0, maxCd: 0, used: false
        },
        {
          id: 'med_3',
          type: 'med',
          name: '战地医疗站',
          desc: '一次性回复 35% 生命并获得经验芯片',
          x: 2440, y: 1120, r: 30,
          cd: 0, maxCd: 0, used: false
        }
      );
    }

    // 纯装饰地面碎物（铁丝网、枯枝、锈桶、警示栏），不阻挡移动
    const propTypes = ['wire', 'dead_tree', 'fence_hazard', 'barrel_rust'];
    for (let i = 0; i < 42; i++) {
      const px = 140 + rng() * (W - 280);
      const py = 140 + rng() * (H - 280);
      if (Math.hypot(px - W * 0.5, py - H * 0.5) < 180) continue;
      decorProps.push({
        x: px,
        y: py,
        prop: propTypes[Math.floor(rng() * propTypes.length)],
        scale: 0.65 + rng() * 0.35,
        rot: (rng() - 0.5) * 0.6
      });
    }
  }

  function getZoneAt(x, y) {
    for (let i = 0; i < ASH.ZONES.length; i++) {
      const z = ASH.ZONES[i];
      if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) return z;
    }
    return ASH.ZONES[0];
  }

  function isInOil(x, y) {
    for (let i = 0; i < oilZones.length; i++) {
      const o = oilZones[i];
      const dx = x - o.x;
      const dy = y - o.y;
      if (dx * dx + dy * dy <= o.r * o.r) return true;
    }
    return false;
  }

  // 圆形与掩体滑动碰撞解决
  function resolveObstacles(entity) {
    const pad = 42;
    if (entity.x < pad) entity.x = pad;
    if (entity.x > W - pad) entity.x = W - pad;
    if (entity.y < pad) entity.y = pad;
    if (entity.y > H - pad) entity.y = H - pad;

    for (let i = 0; i < obstacles.length; i++) {
      const ob = obstacles[i];
      const halfW = ob.w * 0.5;
      const halfH = ob.h * 0.5;
      const nearX = Math.max(ob.x - halfW, Math.min(entity.x, ob.x + halfW));
      const nearY = Math.max(ob.y - halfH, Math.min(entity.y, ob.y + halfH));
      const dx = entity.x - nearX;
      const dy = entity.y - nearY;
      const distSq = dx * dx + dy * dy;
      const r = entity.radius || 18;
      if (distSq < r * r) {
        const dist = Math.sqrt(distSq) || 0.001;
        const push = r - dist;
        entity.x += (dx / dist) * push;
        entity.y += (dy / dist) * push;
      }
    }
  }

  function pointHitsObstacle(x, y, radius = 4) {
    for (let i = 0; i < obstacles.length; i++) {
      const ob = obstacles[i];
      if (
        x + radius > ob.x - ob.w * 0.5 &&
        x - radius < ob.x + ob.w * 0.5 &&
        y + radius > ob.y - ob.h * 0.5 &&
        y - radius < ob.y + ob.h * 0.5
      ) {
        return true;
      }
    }
    return false;
  }

  function spawnAirdrop(player) {
    // 落在距离玩家 420~780px 的安全开阔点
    let ax = W * 0.5;
    let ay = H * 0.5;
    for (let tries = 0; tries < 20; tries++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 420 + Math.random() * 340;
      const tx = Math.max(180, Math.min(W - 180, player.x + Math.cos(ang) * dist));
      const ty = Math.max(180, Math.min(H - 180, player.y + Math.sin(ang) * dist));
      if (!pointHitsObstacle(tx, ty, 44)) {
        ax = tx;
        ay = ty;
        break;
      }
    }
    airdrops.push({
      x: ax,
      y: ay,
      r: 26,
      dropTimer: 2.2, // 2.2 秒伞降落地
      life: 48,
      opened: false
    });
    return { x: ax, y: ay };
  }

  function addAcidPool(x, y, r = 56, life = 5.5) {
    if (acidPools.length > 16) acidPools.shift();
    acidPools.push({ x, y, r, life, maxLife: life });
  }

  function update(dt) {
    for (let i = 0; i < barrels.length; i++) {
      const b = barrels[i];
      if (!b.alive) {
        b.respawnTimer -= dt;
        if (b.respawnTimer <= 0) {
          b.alive = true;
          b.hp = b.maxHp;
        }
      }
    }
    for (let i = 0; i < landmarks.length; i++) {
      if (landmarks[i].cd > 0) landmarks[i].cd = Math.max(0, landmarks[i].cd - dt);
    }
    for (let i = airdrops.length - 1; i >= 0; i--) {
      const ad = airdrops[i];
      if (ad.dropTimer > 0) ad.dropTimer = Math.max(0, ad.dropTimer - dt);
      else ad.life -= dt;
      if (ad.opened || ad.life <= 0) airdrops.splice(i, 1);
    }
    for (let i = acidPools.length - 1; i >= 0; i--) {
      acidPools[i].life -= dt;
      if (acidPools[i].life <= 0) acidPools.splice(i, 1);
    }
  }

  function getNearestInteractable(player) {
    let best = null;
    let bestDist = 78;
    for (let i = 0; i < landmarks.length; i++) {
      const lm = landmarks[i];
      if (lm.used || lm.cd > 0) continue;
      const d = Math.hypot(player.x - lm.x, player.y - lm.y);
      if (d < bestDist) {
        bestDist = d;
        best = lm;
      }
    }
    return best;
  }

  function drawGround(ctx, cam) {
    // 1. 绘制四大区域废土地表平铺底纹
    for (let i = 0; i < ASH.ZONES.length; i++) {
      const z = ASH.ZONES[i];
      const rx = Math.max(z.x, cam.x);
      const ry = Math.max(z.y, cam.y);
      const rw = Math.min(z.x + z.w, cam.x + cam.w) - rx;
      const rh = Math.min(z.y + z.h, cam.y + cam.h) - ry;
      if (rw <= 0 || rh <= 0) continue;

      const patImg = patternCache[z.id];
      if (patImg) {
        const pat = ctx.createPattern(patImg, 'repeat');
        ctx.fillStyle = pat;
      } else {
        ctx.fillStyle = z.groundColor;
      }
      ctx.fillRect(rx, ry, rw, rh);
    }

    // 2. 十字主干废弃柏油公路与褪色黄线
    ctx.save();
    ctx.fillStyle = '#242624';
    ctx.fillRect(0, H * 0.5 - 82, W, 164);
    ctx.fillRect(W * 0.5 - 82, 0, 164, H);

    // 路缘警示线
    ctx.strokeStyle = 'rgba(130, 118, 86, 0.25)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.5 - 76); ctx.lineTo(W, H * 0.5 - 76);
    ctx.moveTo(0, H * 0.5 + 76); ctx.lineTo(W, H * 0.5 + 76);
    ctx.moveTo(W * 0.5 - 76, 0); ctx.lineTo(W * 0.5 - 76, H);
    ctx.moveTo(W * 0.5 + 76, 0); ctx.lineTo(W * 0.5 + 76, H);
    ctx.stroke();

    // 虚线车道中线
    ctx.strokeStyle = 'rgba(186, 146, 70, 0.34)';
    ctx.lineWidth = 4;
    ctx.setLineDash([28, 28]);
    ctx.beginPath();
    ctx.moveTo(0, H * 0.5); ctx.lineTo(W, H * 0.5);
    ctx.moveTo(W * 0.5, 0); ctx.lineTo(W * 0.5, H);
    ctx.stroke();
    ctx.setLineDash([]);

    // 中央防线环岛标识
    ctx.strokeStyle = 'rgba(190, 152, 78, 0.24)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(W * 0.5, H * 0.5, 118, 0, Math.PI * 2);
    ctx.stroke();

    // 世界边界铁丝警戒框
    ctx.strokeStyle = 'rgba(181, 84, 54, 0.55)';
    ctx.lineWidth = 6;
    ctx.strokeRect(24, 24, W - 48, H - 48);
    ctx.restore();

    // 3. 辐射泥沼油污潭
    const oilSprite = ASH.Assets.getProp('oil_spill');
    for (let i = 0; i < oilZones.length; i++) {
      const o = oilZones[i];
      if (o.x + o.r < cam.x || o.x - o.r > cam.x + cam.w || o.y + o.r < cam.y || o.y - o.r > cam.y + cam.h) continue;
      ctx.save();
      ctx.globalAlpha = 0.72;
      if (oilSprite) {
        ctx.drawImage(oilSprite, o.x - o.r, o.y - o.r * 0.85, o.r * 2, o.r * 1.7);
      } else {
        ctx.fillStyle = 'rgba(26, 36, 24, 0.65)';
        ctx.beginPath();
        ctx.ellipse(o.x, o.y, o.r, o.r * 0.78, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 4. 酸液池（毒囊怪/Boss 残留）
    for (let i = 0; i < acidPools.length; i++) {
      const ap = acidPools[i];
      ctx.save();
      ctx.globalAlpha = Math.min(0.45, (ap.life / ap.maxLife) * 0.65);
      ctx.fillStyle = '#6f8b3c';
      ctx.beginPath();
      ctx.ellipse(ap.x, ap.y, ap.r, ap.r * 0.76, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(155, 184, 78, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    // 5. 地面装饰物
    for (let i = 0; i < decorProps.length; i++) {
      const dp = decorProps[i];
      if (dp.x < cam.x - 80 || dp.x > cam.x + cam.w + 80 || dp.y < cam.y - 80 || dp.y > cam.y + cam.h + 80) continue;
      const img = ASH.Assets.getProp(dp.prop);
      if (!img) continue;
      ctx.save();
      ctx.translate(dp.x, dp.y);
      ctx.rotate(dp.rot);
      ctx.globalAlpha = 0.72;
      const dw = img.width * dp.scale;
      const dh = img.height * dp.scale;
      ctx.drawImage(img, -dw * 0.5, -dh * 0.5, dw, dh);
      ctx.restore();
    }
  }

  function drawPropsAndLandmarks(ctx, cam, time) {
    // 1. 实体掩体障碍
    for (let i = 0; i < obstacles.length; i++) {
      const ob = obstacles[i];
      if (ob.x + ob.w < cam.x || ob.x - ob.w > cam.x + cam.w || ob.y + ob.h < cam.y || ob.y - ob.h > cam.y + cam.h) continue;
      // 柔和接地阴影
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.fillRect(ob.x - ob.w * 0.5 + 4, ob.y - ob.h * 0.5 + 6, ob.w, ob.h);

      const img = ASH.Assets.getProp(ob.prop);
      if (img) {
        ctx.drawImage(img, ob.x - ob.w * 0.5, ob.y - ob.h * 0.5, ob.w, ob.h);
      } else {
        ctx.fillStyle = '#4c4f49';
        ctx.fillRect(ob.x - ob.w * 0.5, ob.y - ob.h * 0.5, ob.w, ob.h);
        ctx.strokeStyle = '#71756b';
        ctx.strokeRect(ob.x - ob.w * 0.5, ob.y - ob.h * 0.5, ob.w, ob.h);
      }
    }

    // 2. 可引爆红色油桶
    const redBarrel = ASH.Assets.getProp('barrel_red');
    for (let i = 0; i < barrels.length; i++) {
      const b = barrels[i];
      if (!b.alive) continue;
      if (b.x < cam.x - 50 || b.x > cam.x + cam.w + 50 || b.y < cam.y - 50 || b.y > cam.y + cam.h + 50) continue;
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.ellipse(b.x, b.y + 14, 15, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      if (redBarrel) {
        ctx.drawImage(redBarrel, b.x - 16, b.y - 22, 32, 42);
      } else {
        ctx.fillStyle = '#9e382d';
        ctx.fillRect(b.x - 11, b.y - 16, 22, 32);
      }
      // 轻微爆破警示点
      if (b.hp < b.maxHp) {
        ctx.fillStyle = '#d45a3d';
        ctx.fillRect(b.x - 14, b.y - 28, 28 * (b.hp / b.maxHp), 3);
      }
    }

    // 3. 交互设施（EMP塔 / 防御中继 / 战地医疗站）
    for (let i = 0; i < landmarks.length; i++) {
      const lm = landmarks[i];
      if (lm.x < cam.x - 90 || lm.x > cam.x + cam.w + 90 || lm.y < cam.y - 90 || lm.y > cam.y + cam.h + 90) continue;
      const available = !lm.used && lm.cd <= 0;
      const color = lm.type === 'med' ? '#63a688' : (lm.type === 'emp' ? '#6b9ab8' : '#c89b4b');

      ctx.save();
      // 地面交互范围虚线圆
      ctx.strokeStyle = available ? color : 'rgba(110,115,110,0.35)';
      ctx.globalAlpha = available ? (0.42 + Math.sin(time * 3) * 0.12) : 0.25;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(lm.x, lm.y, 62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 设施主体
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#1b1f1d';
      ctx.strokeStyle = available ? color : '#505550';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(lm.x, lm.y, lm.r * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 标识字
      ctx.fillStyle = available ? '#ece8dc' : '#7b807a';
      ctx.font = '700 11px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      const iconText = lm.type === 'med' ? '+' : (lm.type === 'emp' ? 'EMP' : 'DEF');
      ctx.fillText(iconText, lm.x, lm.y + 4);

      // 顶部状态标签
      ctx.font = '600 10px "Microsoft YaHei", sans-serif';
      const status = lm.used ? '已耗尽' : (lm.cd > 0 ? `冷却 ${Math.ceil(lm.cd)}s` : lm.name);
      ctx.fillStyle = available ? color : '#868b84';
      ctx.fillText(status, lm.x, lm.y - lm.r - 4);
      ctx.restore();
    }

    // 4. 空投补给箱
    const crateImg = ASH.Assets.getProp('crate_wood');
    for (let i = 0; i < airdrops.length; i++) {
      const ad = airdrops[i];
      ctx.save();
      if (ad.dropTimer > 0) {
        // 伞降着陆圈提示
        const p = 1 - ad.dropTimer / 2.2;
        ctx.strokeStyle = 'rgba(200, 155, 75, 0.75)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(ad.x, ad.y, 34 * (1.2 - p * 0.35), 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        // 下落箱影
        const dropY = ad.y - ad.dropTimer * 95;
        ctx.fillStyle = '#c89b4b';
        ctx.fillRect(ad.x - 14, dropY - 14, 28, 28);
      } else {
        ctx.strokeStyle = 'rgba(216, 168, 80, 0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ad.x, ad.y, 30 + Math.sin(time * 4) * 3, 0, Math.PI * 2);
        ctx.stroke();
        if (crateImg) {
          ctx.drawImage(crateImg, ad.x - 20, ad.y - 20, 40, 40);
        } else {
          ctx.fillStyle = '#a87d3d';
          ctx.fillRect(ad.x - 16, ad.y - 16, 32, 32);
        }
        ctx.fillStyle = '#f2d996';
        ctx.font = '700 10px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('空投补给', ad.x, ad.y - 26);
      }
      ctx.restore();
    }
  }

  function drawMinimap(ctx, canvasW, canvasH, player, enemies) {
    ctx.clearRect(0, 0, canvasW, canvasH);
    const sx = canvasW / W;
    const sy = canvasH / H;

    // 四区域色块
    for (let i = 0; i < ASH.ZONES.length; i++) {
      const z = ASH.ZONES[i];
      ctx.fillStyle = z.mapColor;
      ctx.fillRect(z.x * sx, z.y * sy, z.w * sx, z.h * sy);
    }

    // 主干公路线
    ctx.fillStyle = 'rgba(20, 22, 20, 0.65)';
    ctx.fillRect(0, canvasH * 0.5 - 3, canvasW, 6);
    ctx.fillRect(canvasW * 0.5 - 3, 0, 6, canvasH);

    // 交互设施
    for (let i = 0; i < landmarks.length; i++) {
      const lm = landmarks[i];
      if (lm.used) continue;
      ctx.fillStyle = lm.type === 'med' ? '#6cc79f' : (lm.type === 'emp' ? '#79b2d9' : '#d8a64e');
      ctx.fillRect(lm.x * sx - 2.5, lm.y * sy - 2.5, 5, 5);
    }

    // 空投箱
    for (let i = 0; i < airdrops.length; i++) {
      const ad = airdrops[i];
      ctx.fillStyle = '#f3d476';
      ctx.beginPath();
      ctx.arc(ad.x * sx, ad.y * sy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 敌人点与首领菱形
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.isBoss) {
        ctx.fillStyle = '#e04f3e';
        const ex = e.x * sx;
        const ey = e.y * sy;
        ctx.beginPath();
        ctx.moveTo(ex, ey - 5);
        ctx.lineTo(ex + 5, ey);
        ctx.lineTo(ex, ey + 5);
        ctx.lineTo(ex - 5, ey);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = e.isElite ? '#d98c45' : 'rgba(204, 88, 72, 0.72)';
        ctx.fillRect(e.x * sx - 1.2, e.y * sy - 1.2, 2.4, 2.4);
      }
    }

    // 玩家白点
    ctx.fillStyle = '#f5f2e6';
    ctx.beginPath();
    ctx.arc(player.x * sx, player.y * sy, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#141614';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  return {
    W, H,
    init,
    update,
    getZoneAt,
    isInOil,
    resolveObstacles,
    pointHitsObstacle,
    spawnAirdrop,
    addAcidPool,
    getNearestInteractable,
    drawGround,
    drawPropsAndLandmarks,
    drawMinimap,
    getBarrels: () => barrels,
    getLandmarks: () => landmarks,
    getAirdrops: () => airdrops,
    getAcidPools: () => acidPools
  };
})();
