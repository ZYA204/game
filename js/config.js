// 灰烬防线 · ASHFALL 核心配置与数据表
window.ASH = window.ASH || {};

ASH.CONFIG = {
  WORLD_W: 2800,
  WORLD_H: 2240,
  WAVE_DURATION: 45,        // 每波 45 秒，节奏稳健
  BOSS_WAVE_INTERVAL: 4,    // 第 4、8、12 波出现首领
  AIRDROP_INTERVAL: 85,     // 每 85 秒触发空投补给
  OUT_OF_COMBAT_REGEN_DELAY: 6.5,
  OUT_OF_COMBAT_REGEN_CAP: 0.5,
  OUT_OF_COMBAT_REGEN_RATE: 3.5, // 每秒缓慢包扎回复
  MAX_WEAPONS: 4,
  MAX_PASSIVES: 4,
  MAX_ENEMIES: 72,          // 兼顾手机端流畅与压迫感
  XP_BASE: 120,             // 放慢升级节奏：Lv1->2 约 35~45 秒
  xpForLevel(lv, modeId = 'endless') {
    const base = 120 + (lv - 1) * 75 + Math.pow(lv - 1, 1.6) * 32;
    const mult = modeId === 'extreme' ? 1.55 : 1.0;
    return Math.round(base * mult);
  }
};

// 三大游戏模式配置
ASH.MODES = {
  stage: {
    id: 'stage',
    name: '关卡模式',
    shortTag: '关卡',
    desc: '3 个独立末日关卡，逐关迎战终极首领，通关解锁下一关并获得丰厚废料奖励。',
    allowMedDrops: true,
    allowMedBeacons: true,
    allowAirdrops: true,
    allowHealCards: true,
    allowRegen: true,
    revives: 2,
    xpMult: 1.0,
    bossHpMult: 1.0,
    bossDmgMult: 1.0,
    bossCdMult: 1.0,
    bossVulnBonus: 1.5,
    bossVulnDur: 2.8,
    scrapMult: 1.0
  },
  endless: {
    id: 'endless',
    name: '无尽模式',
    shortTag: '无尽',
    desc: '经典无尽尸潮防线，每 4 波轮换三大首领，空投与战地医疗站齐备，挑战最高生存波次。',
    allowMedDrops: true,
    allowMedBeacons: true,
    allowAirdrops: true,
    allowHealCards: true,
    allowRegen: true,
    revives: 2,
    xpMult: 1.0,
    bossHpMult: 1.0,
    bossDmgMult: 1.0,
    bossCdMult: 1.0,
    bossVulnBonus: 1.5,
    bossVulnDur: 2.8,
    scrapMult: 1.0
  },
  extreme: {
    id: 'extreme',
    name: '极限模式',
    shortTag: '极限',
    desc: '无医疗包 · 无医疗站 · 无空投 · 无脱战回血 · 无复苏器；升级更缓慢，每 3 波迎战强化首领（1.6x 废料收益）。',
    allowMedDrops: false,
    allowMedBeacons: false,
    allowAirdrops: false,
    allowHealCards: false,
    allowRegen: false,
    revives: 0,
    xpMult: 1.55,
    bossHpMult: 1.65,
    bossDmgMult: 1.35,
    bossCdMult: 0.78,
    bossVulnBonus: 1.3,
    bossVulnDur: 1.8,
    scrapMult: 1.6
  }
};

// 关卡模式：3 个递进式末日关卡
ASH.STAGES = [
  {
    id: 1,
    name: '第 1 关 · 灰烬高架',
    shortName: '灰烬高架',
    totalWaves: 4,
    waveDuration: 40,
    enemyHpMult: 1.0,
    enemyDmgMult: 1.0,
    bossSchedule: { 4: 0 }, // 第 4 波：铁锈屠夫
    clearBonus: 60,
    desc: '坚守 4 波并在第 4 波击溃首领「铁锈屠夫」。'
  },
  {
    id: 2,
    name: '第 2 关 · 辐射泥沼',
    shortName: '辐射泥沼',
    totalWaves: 5,
    waveDuration: 42,
    enemyHpMult: 1.24,
    enemyDmgMult: 1.15,
    bossSchedule: { 5: 1 }, // 第 5 波：瘟疫母体
    clearBonus: 100,
    desc: '高密度奔尸与毒囊尸潮，第 5 波击溃首领「瘟疫母体」。'
  },
  {
    id: 3,
    name: '第 3 关 · 赤沙终线',
    shortName: '赤沙终线',
    totalWaves: 6,
    waveDuration: 44,
    enemyHpMult: 1.48,
    enemyDmgMult: 1.28,
    bossSchedule: { 3: 0, 6: 2 }, // 第 3 波：铁锈屠夫，第 6 波：终极首领赤沙督军
    clearBonus: 160,
    desc: '双首领高压防线：第 3 波铁锈屠夫，第 6 波决战「赤沙督军」。'
  }
];

// 3 位可选幸存者（对应 GitHub Kenney 3 套不同角色模型）
ASH.SURVIVORS = [
  {
    id: 'ranger',
    name: '游侠 · 凯恩',
    title: '荒原巡逻兵',
    spriteSet: 'hero_m',
    startWeapon: 'rifle',
    skillName: '震荡雷',
    skillId: 'shock_grenade',
    skillCd: 11,
    hp: 110,
    speed: 196,
    armor: 0.04,
    crit: 0.08,
    dashCd: 3.4,
    overchargeHits: 12,
    weaponSprite: 'weapon_rifle',
    desc: '均衡型幸存者，每 12 次射击触发穿甲过载弹；主动技投掷震荡雷击退并减速敌群。'
  },
  {
    id: 'scout',
    name: '猎手 · 艾拉',
    title: '废墟侦察员',
    spriteSet: 'hero_f',
    startWeapon: 'shotgun',
    skillName: '烟幕急行',
    skillId: 'adrenaline',
    skillCd: 10,
    hp: 95,
    speed: 214,
    armor: 0.0,
    crit: 0.18,
    dashCd: 2.7,
    overchargeHits: 10,
    weaponSprite: 'weapon_smg',
    desc: '高机动暴击型，翻滚冷却更短；主动技激发肾上腺素，4.5 秒内大幅提升移速与射速。'
  },
  {
    id: 'veteran',
    name: '老兵 · 铁砧',
    title: '重装工兵',
    spriteSet: 'soldier_hero',
    startWeapon: 'turret',
    skillName: '防爆力场',
    skillId: 'fortify',
    skillCd: 13,
    hp: 140,
    speed: 180,
    armor: 0.16,
    crit: 0.06,
    dashCd: 3.9,
    overchargeHits: 14,
    weaponSprite: 'weapon_pistol',
    desc: '重甲阵地型，开局携带便携机枪哨塔与副手手枪；主动技展开 5 秒防爆减伤并震退近身敌人。'
  }
];

// 6 种自动攻击武器 + 进化形态（Lv.5 + 对应模组可进化）
ASH.WEAPONS = {
  rifle: {
    id: 'rifle',
    name: '改装步枪',
    evoName: '穿甲脉冲步枪',
    evoPassive: 'quick_mag',
    tag: '自动点射',
    maxLv: 5,
    descByLv: [
      '自动锁定最近敌人发射精准步枪弹。',
      '伤害 +22%，射击间隔缩短 10%。',
      '每次连射增加 1 发弹药，射程提升。',
      '伤害 +25%，子弹附加轻度穿透（+1）。',
      '连射稳定度大幅提升，准备进化穿甲脉冲。'
    ],
    evoDesc: '进化完成：发射高速穿甲脉冲弹，穿透 3 个目标并显著提升击退。'
  },
  shotgun: {
    id: 'shotgun',
    name: '短管霰弹',
    evoName: '龙息破片霰弹',
    evoPassive: 'incendiary',
    tag: '近中扇射',
    maxLv: 5,
    descByLv: [
      '朝最近威胁倾泻 4 发铁砂弹丸，附带击退。',
      '弹丸数量 +1，伤害 +20%。',
      '冷却缩短 14%，击退力增强。',
      '弹丸数量 +2，射程与扇面扩大。',
      '高密度破片压制，准备进化龙息霰弹。'
    ],
    evoDesc: '进化完成：每次轰出 8 发炽热破片并附加持续灼烧效果。'
  },
  sawblade: {
    id: 'sawblade',
    name: '回旋锯片',
    evoName: '高频链锯阵',
    evoPassive: 'servo',
    tag: '环绕防身',
    maxLv: 5,
    descByLv: [
      '2 枚锈铁锯片围绕周身旋转，切碎贴脸感染体。',
      '锯片数量 +1，旋转速度提高。',
      '切割伤害 +28%，半径略微扩大。',
      '锯片数量 +1，可拦截敌方小型投射物。',
      '高频率切割防线，准备进化高频链锯阵。'
    ],
    evoDesc: '进化完成：5 枚高速链锯持续环绕，造成撕裂流血并格挡弹丸。'
  },
  turret: {
    id: 'turret',
    name: '便携哨塔',
    evoName: '双联压制哨塔',
    evoPassive: 'battery',
    tag: '阵地部署',
    maxLv: 5,
    descByLv: [
      '定时在脚下部署自动机枪哨塔，持续 11 秒协同射击。',
      '哨塔射速 +20%，持续时间 +2 秒。',
      '单发伤害 +28%，场上可同时存在 2 座。',
      '部署冷却缩短 16%，索敌范围扩大。',
      '火力强化，准备进化双联压制哨塔。'
    ],
    evoDesc: '进化完成：部署双联装压制哨塔，双管高速连射并附带轻微减速。'
  },
  mortar: {
    id: 'mortar',
    name: '破片迫击雷',
    evoName: '集束破片炮',
    evoPassive: 'powder',
    tag: '区域轰炸',
    maxLv: 5,
    descByLv: [
      '自动向敌群密集处抛射破片手雷，落地范围杀伤。',
      '爆炸范围 +16%，伤害 +25%。',
      '发射间隔缩短 15%。',
      '每次齐射增加 1 枚迫击雷。',
      '重型破片装药，准备进化集束破片炮。'
    ],
    evoDesc: '进化完成：主炮落地后额外分裂 3 枚微型子母雷进行二次清场。'
  },
  arc: {
    id: 'arc',
    name: '电弧线圈',
    evoName: '高压电磁链',
    evoPassive: 'kevlar',
    tag: '连锁麻痹',
    maxLv: 5,
    descByLv: [
      '释放克制的高压电弧，在 2 名近距离敌人间跳跃并短暂减速。',
      '连锁目标 +1，伤害 +24%。',
      '触发间隔缩短 14%，减速时间延长。',
      '连锁目标 +1，跳跃距离增大。',
      '高压稳定输出，准备进化高压电磁链。'
    ],
    evoDesc: '进化完成：同时连锁 6 名敌人并施加 0.6 秒强力麻痹停顿。'
  }
};

// 6 种被动战术模组
ASH.PASSIVES = {
  quick_mag: {
    id: 'quick_mag',
    name: '高速弹匣',
    synergyWeapon: 'rifle',
    maxLv: 5,
    desc: '所有武器攻击冷却缩短 9%（每级）。',
    statLabel: '射速 +9%'
  },
  incendiary: {
    id: 'incendiary',
    name: '燃烧弹头',
    synergyWeapon: 'shotgun',
    maxLv: 5,
    desc: '所有武器伤害提升 12%（每级）。',
    statLabel: '伤害 +12%'
  },
  servo: {
    id: 'servo',
    name: '伺服马达',
    synergyWeapon: 'sawblade',
    maxLv: 5,
    desc: '移动速度 +8%，弹道速度 +10%（每级）。',
    statLabel: '移速 +8%'
  },
  battery: {
    id: 'battery',
    name: '扩容电池',
    synergyWeapon: 'turret',
    maxLv: 5,
    desc: '攻击范围/持续时间 +12%，经验拾取范围 +18%（每级）。',
    statLabel: '范围 +12%'
  },
  powder: {
    id: 'powder',
    name: '高爆火药',
    synergyWeapon: 'mortar',
    maxLv: 5,
    desc: '暴击率 +7%，暴击伤害 +18%（每级）。',
    statLabel: '暴击 +7%'
  },
  kevlar: {
    id: 'kevlar',
    name: '防弹插板',
    synergyWeapon: 'arc',
    maxLv: 5,
    desc: '最大生命 +22，并立即回复 18 生命，减伤 +5%（每级）。',
    statLabel: '生命 +22 / 减伤'
  }
};

// 营地局外永久改装（存档于 localStorage）
ASH.ARMORY_UPGRADES = [
  { id: 'hp', name: '强化防弹衣', maxLv: 5, baseCost: 25, stepCost: 25, desc: '每级 +15 初始最大生命' },
  { id: 'dmg', name: '精密膛线', maxLv: 5, baseCost: 30, stepCost: 30, desc: '每级 +7% 全局伤害' },
  { id: 'spd', name: '战术军靴', maxLv: 5, baseCost: 25, stepCost: 25, desc: '每级 +5% 基础移动速度' },
  { id: 'xp', name: '信号解析器', maxLv: 5, baseCost: 30, stepCost: 35, desc: '每级 +8% 经验获取效率' },
  { id: 'pickup', name: '磁力回收爪', maxLv: 4, baseCost: 20, stepCost: 25, desc: '每级 +20% 经验芯片拾取半径' },
  { id: 'reroll', name: '备用空投信标', maxLv: 3, baseCost: 35, stepCost: 45, desc: '每级 +1 局内升级刷新次数' }
];

// 四大废土区域定义
ASH.ZONES = [
  {
    id: 'overpass',
    name: '旧高架枢纽',
    hint: '开阔公路 · 红色油桶可引爆',
    x: 0, y: 0, w: 1400, h: 1120,
    groundColor: '#2a2b28',
    mapColor: '#3a3c37'
  },
  {
    id: 'rustyard',
    name: '锈铁集装箱区',
    hint: '掩体密集 · EMP 干扰塔',
    x: 1400, y: 0, w: 1400, h: 1120,
    groundColor: '#2d2823',
    mapColor: '#4a3b30'
  },
  {
    id: 'mire',
    name: '辐射泥沼浅滩',
    hint: '油污泥地减速 · 易拉扯尸潮',
    x: 0, y: 1120, w: 1400, h: 1120,
    groundColor: '#232924',
    mapColor: '#324034'
  },
  {
    id: 'outpost',
    name: '废弃检查站',
    hint: '沙袋防线 · 防御中继站',
    x: 1400, y: 1120, w: 1400, h: 1120,
    groundColor: '#2c2a24',
    mapColor: '#474336'
  }
];

// 敌人配置
ASH.ENEMY_TYPES = {
  walker: {
    name: '废土行尸',
    spriteSet: 'zombie_walker',
    hp: 42,
    speed: 68,
    dmg: 11,
    radius: 19,
    xp: 4,
    scrap: 1,
    scale: 0.34
  },
  runner: {
    name: '狂化奔尸',
    spriteSet: 'zombie_runner',
    hp: 32,
    speed: 124,
    dmg: 13,
    radius: 17,
    xp: 6,
    scrap: 1,
    scale: 0.31
  },
  bot: {
    name: '失控哨兵机',
    spriteSet: 'robot_scout',
    hp: 62,
    speed: 74,
    dmg: 14,
    radius: 20,
    xp: 9,
    scrap: 2,
    scale: 0.35,
    ranged: true,
    rangeDist: 290
  },
  bloater: {
    name: '毒囊畸变体',
    spriteSet: 'zombie_bloater',
    hp: 88,
    speed: 54,
    dmg: 16,
    radius: 24,
    xp: 11,
    scrap: 2,
    scale: 0.42,
    explodesOnDeath: true
  },
  elite: {
    name: '铁标掠夺者',
    spriteSet: 'soldier_elite',
    hp: 340,
    speed: 92,
    dmg: 20,
    radius: 25,
    xp: 36,
    scrap: 8,
    scale: 0.86,
    isElite: true,
    hasShield: true
  }
};

// 3 位轮换废土首领
ASH.BOSSES = [
  {
    id: 'juggernaut',
    name: '铁锈屠夫',
    subtitle: '重型失控机甲',
    spriteSet: 'robot_boss',
    hp: 1750,
    speed: 86,
    dmg: 24,
    radius: 36,
    xp: 110,
    scrap: 26,
    scale: 0.56,
    pattern: 'charge_slam'
  },
  {
    id: 'matriarch',
    name: '瘟疫母体',
    subtitle: '辐射变异源',
    spriteSet: 'zombie_boss',
    hp: 2150,
    speed: 74,
    dmg: 22,
    radius: 38,
    xp: 130,
    scrap: 32,
    scale: 0.58,
    pattern: 'spore_fan'
  },
  {
    id: 'warlord',
    name: '赤沙督军',
    subtitle: '外骨骼掠夺首领',
    spriteSet: 'soldier_boss',
    hp: 2600,
    speed: 90,
    dmg: 26,
    radius: 36,
    xp: 150,
    scrap: 38,
    scale: 1.25,
    pattern: 'barrage'
  }
];
