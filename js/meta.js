// Meta progression: persistent save, shop items, in-run upgrade pool.

const SAVE_KEY = 'toonstrike.save.v2';

const DEFAULT_SAVE = {
  coins: 0,
  bestScore: 0,
  bestWave: 0,
  bestAccuracy: 0,
  shop: {},          // id -> level
  unlocked: ['pistol'],
  sensitivity: 1,
  muted: false,
};

export function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { ...DEFAULT_SAVE, shop: {}, unlocked: ['pistol'] };
    const s = JSON.parse(raw);
    return { ...DEFAULT_SAVE, ...s, shop: { ...(s.shop || {}) }, unlocked: s.unlocked || ['pistol'] };
  } catch {
    return { ...DEFAULT_SAVE, shop: {}, unlocked: ['pistol'] };
  }
}

export function writeSave(save) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* storage may be blocked */ }
}

// ---------------------------------------------------------------- shop
// Each item has levels; cost rises per level. Effects are read by main.js.
export const SHOP_ITEMS = [
  {
    id: 'hp', icon: '❤️', name: '生命强化', max: 5,
    desc: '每级 +20 最大生命',
    cost: lv => 60 + lv * 45,
  },
  {
    id: 'damage', icon: '💥', name: '火力强化', max: 5,
    desc: '每级 +8% 全武器伤害',
    cost: lv => 80 + lv * 60,
  },
  {
    id: 'reload', icon: '⚡', name: '快速换弹', max: 4,
    desc: '每级 -10% 换弹时间',
    cost: lv => 70 + lv * 50,
  },
  {
    id: 'dash', icon: '💨', name: '冲刺引擎', max: 4,
    desc: '每级 -12% 冲刺冷却',
    cost: lv => 70 + lv * 50,
  },
  {
    id: 'crit', icon: '🎯', name: '精准瞄具', max: 5,
    desc: '每级 +6% 暴击伤害',
    cost: lv => 90 + lv * 70,
  },
  {
    id: 'coin', icon: '<i class="coin-ico"></i>', name: '金币磁铁', max: 5,
    desc: '每级 +15% 金币获取',
    cost: lv => 100 + lv * 80,
  },
  {
    id: 'shield', icon: '🛡️', name: '护盾发生器', max: 3,
    desc: '每级 +15 护盾，脱战后自动恢复',
    cost: lv => 140 + lv * 110,
  },
  // weapon unlocks
  {
    id: 'w_shotgun', icon: '🔫', name: '解锁：散弹泡泡枪', max: 1,
    desc: '近距离霰弹，一枪一片',
    cost: () => 180,
  },
  {
    id: 'w_rifle', icon: '🔫', name: '解锁：连发水枪', max: 1,
    desc: '高射速全自动，弹匣更大',
    cost: () => 320,
  },
  {
    id: 'w_rocket', icon: '🚀', name: '解锁：火箭筒', max: 1,
    desc: '范围爆炸伤害，清场利器',
    cost: () => 520,
  },
];

export function shopLevel(save, id) {
  return save.shop[id] || 0;
}

export function buyShopItem(save, id) {
  const item = SHOP_ITEMS.find(i => i.id === id);
  if (!item) return { ok: false, reason: 'unknown' };
  const lv = shopLevel(save, id);
  if (lv >= item.max) return { ok: false, reason: 'maxed' };
  const cost = item.cost(lv);
  if (save.coins < cost) return { ok: false, reason: 'poor' };
  save.coins -= cost;
  save.shop[id] = lv + 1;
  if (id.startsWith('w_')) {
    const weapon = id.slice(2);
    if (!save.unlocked.includes(weapon)) save.unlocked.push(weapon);
  }
  writeSave(save);
  return { ok: true, cost, level: lv + 1 };
}

// ---------------------------------------------------------------- in-run upgrades
// Each card is offered after a wave. `apply` mutates the run stats object.
export const UPGRADES = [
  { id: 'dmg', icon: '💥', name: '火力全开', rarity: '普通', color: '#ffe066',
    desc: '所有武器伤害 +18%', max: 6,
    apply: r => { r.damageMul *= 1.18; } },
  { id: 'rate', icon: '⚡', name: '扳机狂热', rarity: '普通', color: '#ffe066',
    desc: '射速 +15%', max: 6,
    apply: r => { r.fireRateMul *= 0.87; } },
  { id: 'mag', icon: '📦', name: '扩容弹匣', rarity: '普通', color: '#ffe066',
    desc: '弹匣容量 +30%', max: 5,
    apply: r => { r.magMul *= 1.3; r.refillOnPick = true; } },
  { id: 'reload', icon: '🔄', name: '快手换弹', rarity: '普通', color: '#ffe066',
    desc: '换弹时间 -20%', max: 5,
    apply: r => { r.reloadMul *= 0.8; } },
  { id: 'speed', icon: '👟', name: '轻盈步伐', rarity: '普通', color: '#ffe066',
    desc: '移动速度 +12%', max: 5,
    apply: r => { r.speedMul *= 1.12; } },
  { id: 'hp', icon: '❤️', name: '强健体魄', rarity: '普通', color: '#ffe066',
    desc: '最大生命 +25，并立即回复 25', max: 6,
    apply: r => { r.maxHp += 25; r.healOnPick = 25; } },
  { id: 'crit', icon: '🎯', name: '弱点洞察', rarity: '稀有', color: '#7ee8ff',
    desc: '暴击伤害 +35%', max: 4,
    apply: r => { r.critMul += 0.35; } },
  { id: 'pierce', icon: '🏹', name: '穿透弹', rarity: '稀有', color: '#7ee8ff',
    desc: '子弹可多穿透 1 个敌人', max: 3,
    apply: r => { r.pierce += 1; } },
  { id: 'explode', icon: '💣', name: '爆裂弹头', rarity: '稀有', color: '#7ee8ff',
    desc: '击杀敌人时产生小范围爆炸', max: 3,
    apply: r => { r.explodeOnKill += 1; } },
  { id: 'lifesteal', icon: '🩸', name: '吸血弹', rarity: '稀有', color: '#7ee8ff',
    desc: '每次击杀回复 4 点生命', max: 4,
    apply: r => { r.lifesteal += 4; } },
  { id: 'dash', icon: '💨', name: '冲刺大师', rarity: '稀有', color: '#7ee8ff',
    desc: '冲刺冷却 -30%，冲刺后 1 秒加速', max: 3,
    apply: r => { r.dashCdMul *= 0.7; r.dashBoost = true; } },
  { id: 'coin', icon: '<i class="coin-ico"></i>', name: '淘金热', rarity: '稀有', color: '#7ee8ff',
    desc: '金币获取 +40%', max: 4,
    apply: r => { r.coinMul *= 1.4; } },
  { id: 'shield', icon: '🛡️', name: '能量护盾', rarity: '史诗', color: '#b48cff',
    desc: '获得 30 点护盾，脱战后恢复', max: 4,
    apply: r => { r.maxShield += 30; r.shield = r.maxShield; } },
  { id: 'multi', icon: '✨', name: '分裂弹', rarity: '史诗', color: '#b48cff',
    desc: '每次射击额外发射 1 发子弹', max: 2,
    apply: r => { r.extraShots += 1; } },
  { id: 'freeze', icon: '❄️', name: '冰冻弹', rarity: '史诗', color: '#b48cff',
    desc: '命中使敌人减速 35%，持续 1.5 秒', max: 2,
    apply: r => { r.freeze += 1; } },
  { id: 'nuke', icon: '☄️', name: '天降正义', rarity: '史诗', color: '#b48cff',
    desc: '每波开始时对全场敌人造成 60 伤害', max: 3,
    apply: r => { r.waveNuke += 60; } },
];

export function rollUpgrades(runUpgrades, count = 3) {
  const pool = UPGRADES.filter(u => (runUpgrades[u.id] || 0) < u.max);
  // weight: common 10, rare 5, epic 2.5
  const weight = { '普通': 10, '稀有': 5, '史诗': 2.5 };
  const picks = [];
  const avail = [...pool];
  while (picks.length < count && avail.length) {
    let total = 0;
    for (const u of avail) total += weight[u.rarity] || 1;
    let roll = Math.random() * total;
    let idx = 0;
    for (let i = 0; i < avail.length; i++) {
      roll -= weight[avail[i].rarity] || 1;
      if (roll <= 0) { idx = i; break; }
    }
    picks.push(avail.splice(idx, 1)[0]);
  }
  return picks;
}
