// UI 界面管理、营地存档、升级三选一抽卡与 HUD 刷新
window.ASH = window.ASH || {};

ASH.UI = (function () {
  const SAVE_KEY = 'ashfall_save_v1';

  let save = {
    scrap: 0,
    bestWave: 0,
    bestExtremeWave: 0,
    selectedSurvivor: 'ranger',
    selectedMode: 'stage',
    selectedStage: 1,
    unlockedStage: 1,
    clearedStages: [],
    armory: { hp: 0, dmg: 0, spd: 0, xp: 0, pickup: 0, reroll: 0 }
  };

  let currentChoices = [];
  let lastOfferedIds = new Set();
  let toastTimer = 0;

  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        save = {
          scrap: Number(parsed.scrap) || 0,
          bestWave: Number(parsed.bestWave) || 0,
          bestExtremeWave: Number(parsed.bestExtremeWave) || 0,
          selectedSurvivor: parsed.selectedSurvivor || 'ranger',
          selectedMode: parsed.selectedMode || 'stage',
          selectedStage: Number(parsed.selectedStage) || 1,
          unlockedStage: Math.max(1, Number(parsed.unlockedStage) || 1),
          clearedStages: Array.isArray(parsed.clearedStages) ? parsed.clearedStages : [],
          armory: Object.assign({ hp: 0, dmg: 0, spd: 0, xp: 0, pickup: 0, reroll: 0 }, parsed.armory || {})
        };
      }
    } catch (_) {}
  }

  function persistSave() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {}
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function renderSurvivorCards() {
    const grid = document.getElementById('survivorGrid');
    if (!grid) return;
    grid.innerHTML = '';

    ASH.SURVIVORS.forEach(s => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'survivor-card' + (save.selectedSurvivor === s.id ? ' selected' : '');

      const preview = document.createElement('div');
      preview.className = 'survivor-preview';
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 80;
      const g = c.getContext('2d');
      const frame = ASH.Assets.getPreviewFrame(s.spriteSet);
      if (frame) {
        const scale = Math.min(58 / frame.width, 72 / frame.height);
        const dw = frame.width * scale;
        const dh = frame.height * scale;
        g.drawImage(frame, (64 - dw) * 0.5, 76 - dh, dw, dh);
      } else {
        g.fillStyle = '#7e8e68';
        g.beginPath();
        g.arc(32, 40, 18, 0, Math.PI * 2);
        g.fill();
      }
      preview.appendChild(c);

      const info = document.createElement('div');
      info.className = 'survivor-info';
      const startW = ASH.WEAPONS[s.startWeapon];
      info.innerHTML = `
        <div class="survivor-name">${s.name}</div>
        <div class="survivor-weapon">初始: ${startW ? startW.name : ''} · 技: ${s.skillName}</div>
        <div class="survivor-desc">${s.desc}</div>
      `;

      btn.appendChild(preview);
      btn.appendChild(info);
      btn.addEventListener('click', () => {
        ASH.Audio.unlock();
        ASH.Audio.uiClick();
        save.selectedSurvivor = s.id;
        persistSave();
        renderSurvivorCards();
      });
      grid.appendChild(btn);
    });
  }

  function renderModeSelector() {
    const tabsEl = document.getElementById('modeTabs');
    const ruleEl = document.getElementById('modeRuleBar');
    const stageWrap = document.getElementById('stagePickerWrap');
    const stageGrid = document.getElementById('stageGrid');
    const startMain = document.getElementById('btnStartMainText');
    const startSub = document.getElementById('btnStartSubText');
    if (!tabsEl) return;

    const modes = [
      { id: 'stage', sub: '3 关逐级首领' },
      { id: 'endless', sub: '无限波次生存' },
      { id: 'extreme', sub: '无医疗 · 无空投' }
    ];

    tabsEl.innerHTML = '';
    modes.forEach(m => {
      const cfg = ASH.MODES[m.id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.className = 'mode-tab' +
        (m.id === 'extreme' ? ' mode-extreme' : '') +
        (save.selectedMode === m.id ? ' selected' : '');
      btn.setAttribute('aria-selected', save.selectedMode === m.id ? 'true' : 'false');
      btn.innerHTML = `<span>${cfg.name}</span><span class="mode-tab-sub">${m.sub}</span>`;
      btn.addEventListener('click', () => {
        ASH.Audio.unlock();
        ASH.Audio.uiClick();
        save.selectedMode = m.id;
        persistSave();
        renderModeSelector();
      });
      tabsEl.appendChild(btn);
    });

    const activeCfg = ASH.MODES[save.selectedMode] || ASH.MODES.stage;
    if (ruleEl) {
      ruleEl.textContent = activeCfg.desc;
      ruleEl.classList.toggle('extreme-rule', save.selectedMode === 'extreme');
    }

    if (save.selectedMode === 'stage') {
      if (stageWrap) stageWrap.classList.remove('hidden');
      if (stageGrid) {
        stageGrid.innerHTML = '';
        if (save.selectedStage > save.unlockedStage) save.selectedStage = save.unlockedStage;
        ASH.STAGES.forEach(st => {
          const locked = st.id > save.unlockedStage;
          const cleared = save.clearedStages.includes(st.id);
          const card = document.createElement('button');
          card.type = 'button';
          card.disabled = locked;
          card.className = 'stage-card' + (save.selectedStage === st.id ? ' selected' : '');
          card.innerHTML = `
            <div class="stage-card-head">
              <span>${st.name}</span>
              <span class="stage-badge${cleared ? ' cleared' : ''}">${locked ? '未解锁' : (cleared ? '已通关' : `${st.totalWaves} 波`)}</span>
            </div>
            <div class="stage-desc">${locked ? '通关前一关后解锁' : st.desc}</div>
          `;
          if (!locked) {
            card.addEventListener('click', () => {
              ASH.Audio.unlock();
              ASH.Audio.uiClick();
              save.selectedStage = st.id;
              persistSave();
              renderModeSelector();
            });
          }
          stageGrid.appendChild(card);
        });
      }
      const st = ASH.STAGES.find(s => s.id === save.selectedStage) || ASH.STAGES[0];
      if (startMain) startMain.textContent = `出击 · ${st.name}`;
      if (startSub) startSub.textContent = `STAGE ${st.id} // ${st.totalWaves} WAVES`;
    } else if (save.selectedMode === 'extreme') {
      if (stageWrap) stageWrap.classList.add('hidden');
      if (startMain) startMain.textContent = '进入极限防线';
      if (startSub) startSub.textContent = 'EXTREME // NO HEAL · NO AIRDROP · STRONG BOSS';
    } else {
      if (stageWrap) stageWrap.classList.add('hidden');
      if (startMain) startMain.textContent = '进入无尽防线';
      if (startSub) startSub.textContent = 'ENDLESS SURVIVAL // 无限尸潮';
    }
  }

  function updateTitleMeta(loadText) {
    const scrapChip = document.getElementById('titleScrapChip');
    const stageChip = document.getElementById('titleStageChip');
    const bestChip = document.getElementById('titleBestChip');
    const extremeChip = document.getElementById('titleExtremeChip');
    const loadChip = document.getElementById('titleLoadChip');
    if (scrapChip) scrapChip.innerHTML = `废料零件: <strong>${save.scrap}</strong>`;
    if (stageChip) stageChip.innerHTML = `关卡进度: <strong>${save.clearedStages.length}/${ASH.STAGES.length}</strong>`;
    if (bestChip) bestChip.innerHTML = `无尽最高: <strong>${save.bestWave}</strong>`;
    if (extremeChip) extremeChip.innerHTML = `极限最高: <strong>${save.bestExtremeWave}</strong>`;
    if (loadChip && loadText !== undefined) loadChip.textContent = loadText;
    renderModeSelector();
  }

  function renderArmory() {
    const scrapEl = document.getElementById('armoryScrapVal');
    const list = document.getElementById('armoryList');
    if (scrapEl) scrapEl.textContent = save.scrap;
    if (!list) return;
    list.innerHTML = '';

    ASH.ARMORY_UPGRADES.forEach(u => {
      const lv = save.armory[u.id] || 0;
      const maxed = lv >= u.maxLv;
      const cost = u.baseCost + lv * u.stepCost;

      const card = document.createElement('div');
      card.className = 'armory-item';

      let pipsHtml = '';
      for (let i = 0; i < u.maxLv; i++) {
        pipsHtml += `<span class="armory-pip${i < lv ? ' filled' : ''}"></span>`;
      }

      card.innerHTML = `
        <div class="armory-item-head">
          <span>${u.name}</span>
          <span style="font-family:var(--font-mono);color:var(--accent-amber);font-size:12px;">LV.${lv}/${u.maxLv}</span>
        </div>
        <div class="armory-item-desc">${u.desc}</div>
        <div class="armory-item-foot">
          <div class="armory-pips">${pipsHtml}</div>
          <button type="button" class="btn-secondary" ${maxed || save.scrap < cost ? 'disabled' : ''}>
            ${maxed ? '已满级' : `改装 (${cost})`}
          </button>
        </div>
      `;

      const btn = card.querySelector('button');
      if (btn && !maxed) {
        btn.addEventListener('click', () => {
          if (save.scrap < cost) return;
          ASH.Audio.uiClick();
          save.scrap -= cost;
          save.armory[u.id] = lv + 1;
          persistSave();
          renderArmory();
          updateTitleMeta();
        });
      }
      list.appendChild(card);
    });
  }

  function resetArmory() {
    let refund = 0;
    ASH.ARMORY_UPGRADES.forEach(u => {
      const lv = save.armory[u.id] || 0;
      for (let i = 0; i < lv; i++) refund += u.baseCost + i * u.stepCost;
      save.armory[u.id] = 0;
    });
    save.scrap += refund;
    persistSave();
    renderArmory();
    updateTitleMeta();
  }

  // 构建 3 选 1 战术升级卡池（含武器进化优先 + 缺席加权保底 + 极限模式禁医疗卡）
  function buildUpgradeChoices(player, modeCfg) {
    const allowHeal = !modeCfg || modeCfg.allowHealCards !== false;
    const pool = [];

    // 1. 武器进化（最高优先级）
    player.weapons.forEach(w => {
      const def = ASH.WEAPONS[w.id];
      if (!w.evolved && w.lv >= def.maxLv && player.getPassiveLv(def.evoPassive) >= 1) {
        pool.push({
          kind: 'evolve',
          id: 'evo_' + w.id,
          weaponId: w.id,
          tag: '武器进化',
          title: def.evoName,
          lvText: `${def.name} MAX → 进化`,
          desc: def.evoDesc,
          synergy: `已触发模组协同：${ASH.PASSIVES[def.evoPassive].name}`,
          weight: 90
        });
      }
    });

    // 2. 已有武器升级
    player.weapons.forEach(w => {
      const def = ASH.WEAPONS[w.id];
      if (w.lv < def.maxLv) {
        const nextLv = w.lv + 1;
        const pDef = ASH.PASSIVES[def.evoPassive];
        pool.push({
          kind: 'weapon_up',
          id: 'w_' + w.id,
          weaponId: w.id,
          tag: def.tag,
          title: def.name,
          lvText: `LV.${w.lv} → LV.${nextLv}`,
          desc: def.descByLv[nextLv - 1] || '提升伤害与火力稳定度。',
          synergy: pDef ? `满级协同进化模组：${pDef.name}` : '',
          weight: lastOfferedIds.has('w_' + w.id) ? 8 : 16
        });
      }
    });

    // 3. 获取新武器（未满 4 槽）
    if (player.weapons.length < ASH.CONFIG.MAX_WEAPONS) {
      Object.values(ASH.WEAPONS).forEach(def => {
        if (player.weapons.some(w => w.id === def.id)) return;
        const pDef = ASH.PASSIVES[def.evoPassive];
        pool.push({
          kind: 'weapon_new',
          id: 'w_' + def.id,
          weaponId: def.id,
          tag: '新装备 · ' + def.tag,
          title: def.name,
          lvText: '解锁 LV.1',
          desc: def.descByLv[0],
          synergy: pDef ? `进化搭配：${pDef.name}` : '',
          weight: lastOfferedIds.has('w_' + def.id) ? 7 : 14
        });
      });
    }

    // 4. 被动模组（已拥有升级 或 新解锁）
    const ownedPassiveCount = Object.keys(player.passives).length;
    Object.values(ASH.PASSIVES).forEach(pDef => {
      const lv = player.getPassiveLv(pDef.id);
      if (lv >= pDef.maxLv) return;
      if (lv === 0 && ownedPassiveCount >= ASH.CONFIG.MAX_PASSIVES) return;
      const hasSynergyW = player.weapons.some(w => w.id === pDef.synergyWeapon);
      const descTxt = (!allowHeal && pDef.id === 'kevlar')
        ? '最大生命 +22，减伤 +5%（极限模式不触发回复）。'
        : pDef.desc;
      pool.push({
        kind: 'passive',
        id: 'p_' + pDef.id,
        passiveId: pDef.id,
        tag: lv === 0 ? '新战术模组' : '模组强化',
        title: pDef.name,
        lvText: lv === 0 ? '解锁 LV.1' : `LV.${lv} → LV.${lv + 1}`,
        desc: descTxt,
        synergy: `进化协同武器：${ASH.WEAPONS[pDef.synergyWeapon].name}${hasSynergyW ? '（已持有）' : ''}`,
        weight: (hasSynergyW ? 15 : 9) * (lastOfferedIds.has('p_' + pDef.id) ? 0.6 : 1.2)
      });
    });

    // 5. 低血量急救补给卡（极限模式严格禁用）
    if (allowHeal && (player.hp < player.maxHp * 0.55 || pool.length < 3)) {
      pool.push({
        kind: 'heal',
        id: 'field_medkit',
        tag: '应急补给',
        title: '战地急救包',
        lvText: '立即生效',
        desc: '立即回复 42% 最大生命值，并永久提升 12 点最大生命上限。',
        synergy: '在高压波次中稳住防线血线',
        weight: player.hp < player.maxHp * 0.4 ? 22 : 6
      });
    }

    // 6. 满编兜底卡（极限模式不回血）
    while (pool.length < 3) {
      pool.push({
        kind: 'supply_bonus',
        id: 'bonus_' + pool.length,
        tag: '废料补给',
        title: '高纯度废料箱',
        lvText: '立即生效',
        desc: allowHeal ? '回复 25% 生命值并额外获得 18 份营地废料零件。' : '额外获得 18 份营地废料零件（极限模式无生命回复）。',
        synergy: '可用于局外营地永久改装',
        weight: 5
      });
    }

    // 按权重无放回抽 3 张
    const picked = [];
    const copy = pool.slice();
    while (picked.length < 3 && copy.length > 0) {
      const totalW = copy.reduce((acc, it) => acc + it.weight, 0);
      let r = Math.random() * totalW;
      let idx = 0;
      for (let i = 0; i < copy.length; i++) {
        r -= copy[i].weight;
        if (r <= 0) { idx = i; break; }
      }
      picked.push(copy.splice(idx, 1)[0]);
    }
    lastOfferedIds = new Set(picked.map(c => c.id));
    return picked;
  }

  function showLevelUp(player, titleText, onPick, modeCfg) {
    currentChoices = buildUpgradeChoices(player, modeCfg);
    const modal = document.getElementById('levelUpModal');
    const titleEl = document.getElementById('levelUpTitle');
    const cardsWrap = document.getElementById('upgradeCards');
    const rerollSpan = document.getElementById('rerollCount');
    const rerollBtn = document.getElementById('btnReroll');

    if (titleEl) titleEl.textContent = titleText || `等级提升至 LV.${player.level} · 选择一项改装`;
    if (rerollSpan) rerollSpan.textContent = player.rerolls;
    if (rerollBtn) rerollBtn.disabled = player.rerolls <= 0;

    cardsWrap.innerHTML = '';
    currentChoices.forEach((c, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'upgrade-card' +
        (c.kind === 'evolve' ? ' card-evo' : '') +
        (c.kind === 'heal' ? ' card-heal' : '');
      btn.innerHTML = `
        <div class="card-top-row">
          <span class="card-tag">${c.tag}</span>
          <span class="card-key">[${idx + 1}]</span>
        </div>
        <div class="card-title">${c.title}</div>
        <div class="card-lv">${c.lvText}</div>
        <div class="card-desc">${c.desc}</div>
        ${c.synergy ? `<div class="card-synergy">${c.synergy}</div>` : ''}
      `;
      btn.addEventListener('click', () => {
        ASH.Audio.uiClick();
        onPick(c);
      });
      cardsWrap.appendChild(btn);
    });

    modal.classList.remove('hidden');
  }

  function hideLevelUp() {
    document.getElementById('levelUpModal').classList.add('hidden');
  }

  function pickChoiceByIndex(idx, onPick) {
    if (!currentChoices[idx]) return;
    ASH.Audio.uiClick();
    onPick(currentChoices[idx]);
  }

  function updateHUD(player, state, activeBoss, nearLandmark) {
    const hpPct = Math.max(0, Math.min(100, (player.hp / player.maxHp) * 100));
    const xpPct = Math.max(0, Math.min(100, (player.xp / player.xpNext) * 100));

    document.getElementById('hudHeroName').textContent = player.survivor.name;
    document.getElementById('hudLevel').textContent = `LV.${player.level}`;
    document.getElementById('hudHpText').textContent = `${Math.ceil(player.hp)} / ${Math.round(player.maxHp)}`;
    document.getElementById('hudHpBar').style.width = hpPct + '%';
    document.getElementById('hudXpText').textContent = `${Math.floor(player.xp)} / ${player.xpNext}`;
    document.getElementById('hudXpBar').style.width = xpPct + '%';
    document.getElementById('hudRevives').textContent = player.maxRevives > 0
      ? `复苏器 ${player.revives}/${player.maxRevives}`
      : '极限 · 无复苏';
    document.getElementById('hudOvercharge').textContent = `穿甲充能 ${player.overchargeCount}/${player.overchargeNeed}`;
    document.getElementById('hudScrapRun').textContent = `废料 +${player.scrapEarned}`;

    const waveEl = document.getElementById('hudWave');
    const waveBanner = waveEl ? waveEl.closest('.wave-banner') : null;
    if (state.modeId === 'stage' && state.stageDef) {
      waveEl.textContent = `${state.stageDef.shortName} · ${state.wave}/${state.stageDef.totalWaves}波`;
    } else if (state.modeId === 'extreme') {
      waveEl.textContent = `极限 · 第 ${state.wave} 波`;
    } else {
      waveEl.textContent = `无尽 · 第 ${state.wave} 波`;
    }
    if (waveBanner) waveBanner.classList.toggle('extreme-banner', state.modeId === 'extreme');
    document.getElementById('hudTime').textContent = formatTime(state.elapsed);
    document.getElementById('hudKills').textContent = player.kills;

    const zone = ASH.World.getZoneAt(player.x, player.y);
    document.getElementById('hudZoneName').textContent = zone.name;
    document.getElementById('minimapCaption').textContent = zone.name;

    // 装备与模组徽章
    const loadoutEl = document.getElementById('hudLoadout');
    let html = '';
    player.weapons.forEach(w => {
      const def = ASH.WEAPONS[w.id];
      const label = w.evolved ? def.evoName : def.name;
      html += `<span class="loadout-chip${w.evolved ? ' evolved' : ''}">${label} <span class="loadout-lv">${w.evolved ? 'EVO' : 'L' + w.lv}</span></span>`;
    });
    Object.entries(player.passives).forEach(([pid, lv]) => {
      const pDef = ASH.PASSIVES[pid];
      if (!pDef) return;
      html += `<span class="loadout-chip passive">${pDef.name} <span class="loadout-lv">L${lv}</span></span>`;
    });
    if (loadoutEl.dataset.prev !== html) {
      loadoutEl.innerHTML = html;
      loadoutEl.dataset.prev = html;
    }

    // 首领血条
    const bossWrap = document.getElementById('bossBarWrap');
    if (activeBoss && activeBoss.alive) {
      bossWrap.classList.remove('hidden');
      document.getElementById('bossName').textContent = activeBoss.name;
      document.getElementById('bossHpText').textContent = `${Math.max(0, Math.ceil(activeBoss.hp))} / ${activeBoss.maxHp}`;
      document.getElementById('bossHpFill').style.width = `${Math.max(0, (activeBoss.hp / activeBoss.maxHp) * 100)}%`;
      const tag = document.getElementById('bossStateTag');
      if (activeBoss.vulnerableTimer > 0) {
        const bonusPct = Math.round(((state.modeCfg.bossVulnBonus || 1.5) - 1) * 100);
        tag.textContent = `过热破防 · 伤害 +${bonusPct}%`;
        tag.classList.remove('hidden');
      } else {
        tag.classList.add('hidden');
      }
    } else {
      bossWrap.classList.add('hidden');
    }

    // 右下角按钮冷却
    document.getElementById('skillBtnName').textContent = player.survivor.skillName;
    const dashOnCd = player.dashCd > 0.05;
    const dashPct = player.dashCd > 0 ? Math.min(100, (player.dashCd / player.survivor.dashCd) * 100) : 0;
    document.getElementById('dashCdOverlay').style.height = dashPct + '%';
    document.getElementById('dashCdText').textContent = dashOnCd ? player.dashCd.toFixed(1) : '';
    const dashBtn = document.getElementById('btnActionDash');
    dashBtn.classList.toggle('ready', !dashOnCd);
    dashBtn.classList.toggle('on-cd', dashOnCd);

    const skillOnCd = player.skillCd > 0.05;
    const skillPct = player.skillCd > 0 ? Math.min(100, (player.skillCd / player.survivor.skillCd) * 100) : 0;
    document.getElementById('skillCdOverlay').style.height = skillPct + '%';
    document.getElementById('skillCdText').textContent = skillOnCd ? Math.ceil(player.skillCd) : '';
    const skillBtn = document.getElementById('btnActionSkill');
    skillBtn.classList.toggle('ready', !skillOnCd);
    skillBtn.classList.toggle('on-cd', skillOnCd);

    // 交互设施提示
    const promptEl = document.getElementById('interactPrompt');
    const touchInteractBtn = document.getElementById('btnActionInteract');
    if (nearLandmark) {
      promptEl.classList.remove('hidden');
      touchInteractBtn.classList.remove('hidden');
      document.getElementById('interactText').textContent = `${nearLandmark.name} · ${nearLandmark.desc}`;
    } else {
      promptEl.classList.add('hidden');
      touchInteractBtn.classList.add('hidden');
    }
  }

  function showToast(msg, duration = 3.2) {
    const el = document.getElementById('eventToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    toastTimer = duration;
  }

  function tickToast(dt) {
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) {
        document.getElementById('eventToast').classList.add('hidden');
      }
    }
  }

  function syncSettingsUI(autoSkill) {
    const sTxt = ASH.Audio.isEnabled() ? '开' : '关';
    const vTxt = ASH.Effects.isLowVfx() ? '低（清晰优先）' : '标准';
    const dTxt = ASH.Effects.isShowDmg() ? '开' : '关';
    const aTxt = autoSkill ? '开' : '关';

    const elTitleSound = document.getElementById('btnTitleSound');
    const elHudSound = document.getElementById('btnHudSound');
    if (elTitleSound) elTitleSound.textContent = `音效: ${sTxt}`;
    if (elHudSound) elHudSound.textContent = ASH.Audio.isEnabled() ? '🔊' : '🔇';

    const elAuto = document.getElementById('btnToggleAutoSkill');
    const elVfx = document.getElementById('btnToggleVfx');
    const elDmg = document.getElementById('btnToggleDmgNum');
    const elSnd = document.getElementById('btnToggleSound');
    if (elAuto) elAuto.textContent = `自动释放战术技: ${aTxt}`;
    if (elVfx) elVfx.textContent = `特效等级: ${vTxt}`;
    if (elDmg) elDmg.textContent = `伤害数字: ${dTxt}`;
    if (elSnd) elSnd.textContent = `战斗音效: ${sTxt}`;
  }

  function showPause(player, state) {
    document.getElementById('pauseWave').textContent = state.wave;
    document.getElementById('pauseTime').textContent = formatTime(state.elapsed);
    document.getElementById('pauseKills').textContent = player.kills;
    document.getElementById('pauseLevel').textContent = player.level;
    document.getElementById('pauseModal').classList.remove('hidden');
  }

  function hidePause() {
    document.getElementById('pauseModal').classList.add('hidden');
  }

  function showRevive(player) {
    document.getElementById('reviveSub').textContent =
      `剩余复苏器 ${player.revives}/2 · 恢复 65% 生命并击退周围尸潮，获得 2.5 秒无敌`;
    document.getElementById('reviveModal').classList.remove('hidden');
  }

  function hideRevive() {
    document.getElementById('reviveModal').classList.add('hidden');
  }

  function showGameOver(player, state) {
    const scrapMult = (state.modeCfg && state.modeCfg.scrapMult) || 1;
    let clearBonus = 0;
    if (state.victory && state.modeId === 'stage' && state.stageDef) {
      const sid = state.stageDef.id;
      const firstClear = !save.clearedStages.includes(sid);
      if (firstClear) {
        save.clearedStages.push(sid);
        clearBonus = state.stageDef.clearBonus;
      } else {
        clearBonus = Math.round(state.stageDef.clearBonus * 0.45);
      }
      if (sid >= save.unlockedStage && sid < ASH.STAGES.length) {
        save.unlockedStage = sid + 1;
      }
    }

    const baseScrap = Math.floor(state.elapsed / 12) + state.wave * 4 + player.scrapEarned;
    const totalScrap = Math.round(baseScrap * scrapMult) + clearBonus;
    save.scrap += totalScrap;

    if (state.modeId === 'endless' && state.wave > save.bestWave) {
      save.bestWave = state.wave;
    } else if (state.modeId === 'extreme' && state.wave > save.bestExtremeWave) {
      save.bestExtremeWave = state.wave;
    }
    persistSave();

    const kickerEl = document.getElementById('gameOverKicker');
    const titleEl = document.getElementById('gameOverTitle');
    const nextBtn = document.getElementById('btnNextStage');
    if (state.victory && state.stageDef) {
      kickerEl.textContent = `STAGE ${state.stageDef.id} CLEARED // 防线守卫成功`;
      kickerEl.classList.add('victory-kicker');
      titleEl.textContent = `${state.stageDef.name} 通关！`;
      if (nextBtn) {
        nextBtn.classList.toggle('hidden', state.stageDef.id >= ASH.STAGES.length);
      }
    } else {
      kickerEl.textContent = state.modeId === 'extreme'
        ? 'EXTREME FALLEN // 极限防线失守'
        : 'SIGNAL LOST // 防线失守';
      kickerEl.classList.remove('victory-kicker');
      titleEl.textContent = state.modeId === 'extreme' ? '极限防线报告' : '防线报告';
      if (nextBtn) nextBtn.classList.add('hidden');
    }

    document.getElementById('endTime').textContent = formatTime(state.elapsed);
    document.getElementById('endWave').textContent = (state.modeId === 'stage' && state.stageDef)
      ? `${state.wave}/${state.stageDef.totalWaves} 波`
      : `第 ${state.wave} 波`;
    document.getElementById('endKills').textContent = player.kills;
    document.getElementById('endScrap').textContent = clearBonus > 0 ? `+${totalScrap} (含通关)` : `+${totalScrap}`;

    const wSummary = player.weapons.map(w => {
      const def = ASH.WEAPONS[w.id];
      return `${w.evolved ? def.evoName : def.name}(${w.evolved ? 'EVO' : 'Lv.' + w.lv})`;
    }).join(' · ');
    const modeName = (state.modeCfg && state.modeCfg.name) || '无尽模式';
    document.getElementById('endBuildSummary').innerHTML =
      `<strong>${modeName} · 构筑（LV.${player.level}）：</strong>${wSummary || '无'}`;

    document.getElementById('gameOverModal').classList.remove('hidden');
    updateTitleMeta();
  }

  function hideGameOver() {
    document.getElementById('gameOverModal').classList.add('hidden');
  }

  function setScreen(screenName) {
    document.getElementById('app').dataset.screen = screenName;
    const titleEl = document.getElementById('titleScreen');
    const hudEl = document.getElementById('hudLayer');
    if (screenName === 'title') {
      titleEl.classList.remove('hidden');
      hudEl.classList.add('hidden');
    } else {
      titleEl.classList.add('hidden');
      hudEl.classList.remove('hidden');
    }
  }

  return {
    loadSave,
    getSave: () => save,
    renderSurvivorCards,
    updateTitleMeta,
    renderArmory,
    resetArmory,
    showLevelUp,
    hideLevelUp,
    pickChoiceByIndex,
    updateHUD,
    showToast,
    tickToast,
    syncSettingsUI,
    showPause,
    hidePause,
    showRevive,
    hideRevive,
    showGameOver,
    hideGameOver,
    setScreen
  };
})();
