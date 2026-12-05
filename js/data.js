'use strict';
/* ==========================================================================
   Deep Claim — game data & economy formulas
   ========================================================================== */

const TILE = 64;

const RARITIES = [
  { name: 'Common', color: '#c9d1d9' },
  { name: 'Uncommon', color: '#6ee36e' },
  { name: 'Rare', color: '#4fb0ff' },
  { name: 'Very Rare', color: '#c06bff' },
  { name: 'Extremely Rare', color: '#ff7ad9' },
  { name: 'Legendary', color: '#ffb52e' },
  { name: 'Mythic', color: '#ff4d5e' },
  { name: 'Divine', color: '#6ffcff' },
];

/* Fillers make up the ground; their layer starts at `from` meters.
   Ores roll on top of the filler: `min` = first depth, `chance` = per-block chance,
   `fade` = depth after which the ore slowly thins out. */
const MATERIALS = [
  // ----- fillers -----
  { id: 'dirt', name: 'Dirt', kind: 'filler', from: 0, hp: 3, value: 45, rarity: 0, style: 'dirt', c1: '#8a5a33', c2: '#5b391e', c3: '#b07a4c', layer: 'Topsoil' },
  { id: 'stone', name: 'Stone', kind: 'filler', from: 25, hp: 8, value: 160, rarity: 0, style: 'stone', c1: '#7d7f86', c2: '#50525a', c3: '#a3a6ad', layer: 'Stone Layer' },
  { id: 'deepslate', name: 'Deepslate', kind: 'filler', from: 90, hp: 20, value: 520, rarity: 0, style: 'slate', c1: '#4b4f5c', c2: '#2c2f38', c3: '#6b7182', layer: 'Deepslate Layer' },
  { id: 'basalt', name: 'Basalt', kind: 'filler', from: 220, hp: 50, value: 1800, rarity: 0, style: 'basalt', c1: '#3c3637', c2: '#211e1f', c3: '#5a5253', layer: 'Basalt Columns' },
  { id: 'magmarock', name: 'Magma Rock', kind: 'filler', from: 450, hp: 125, value: 7500, rarity: 0, style: 'magma', c1: '#4a2620', c2: '#2a1310', c3: '#ff6a1f', glow: 0.18, layer: 'Magma Belt' },
  { id: 'abyssal', name: 'Abyssal Stone', kind: 'filler', from: 800, hp: 320, value: 30000, rarity: 1, style: 'abyss', c1: '#1f2a44', c2: '#111829', c3: '#47c9ff', layer: 'The Abyss' },
  { id: 'voidstone', name: 'Voidstone', kind: 'filler', from: 1400, hp: 850, value: 140000, rarity: 1, style: 'void', c1: '#25173a', c2: '#120a1d', c3: '#a37bff', layer: 'Void Mantle' },
  { id: 'stardust', name: 'Stardust Rock', kind: 'filler', from: 2400, hp: 2400, value: 700000, rarity: 2, style: 'star', c1: '#151b31', c2: '#0a0d18', c3: '#f2eeff', layer: 'Star Core' },
  // ----- ores -----
  { id: 'coal', name: 'Coal', kind: 'ore', min: 3, chance: 0.085, fade: 260, hpMul: 1.3, value: 220, rarity: 0, style: 'coal', c1: '#34343a', c2: '#141417', c3: '#6d6d7a' },
  { id: 'copper', name: 'Copper', kind: 'ore', min: 8, chance: 0.06, fade: 380, hpMul: 1.6, value: 650, rarity: 0, style: 'metal', c1: '#d9773a', c2: '#8f4319', c3: '#ffb98a' },
  { id: 'iron', name: 'Iron', kind: 'ore', min: 22, chance: 0.045, fade: 520, hpMul: 2.0, value: 2200, rarity: 1, style: 'metal', c1: '#c9a48a', c2: '#76574a', c3: '#f3ddcd' },
  { id: 'silver', name: 'Silver', kind: 'ore', min: 40, chance: 0.032, fade: 700, hpMul: 2.3, value: 6800, rarity: 1, style: 'metal', c1: '#d8dde6', c2: '#7f8899', c3: '#ffffff', glow: 0.18 },
  { id: 'gold', name: 'Gold', kind: 'ore', min: 70, chance: 0.02, fade: 1000, hpMul: 2.8, value: 26000, rarity: 2, style: 'metal', c1: '#ffcc33', c2: '#b07d08', c3: '#fff3b0', glow: 0.45 },
  { id: 'sapphire', name: 'Sapphire', kind: 'ore', min: 110, chance: 0.013, fade: 1300, hpMul: 3.2, value: 72000, rarity: 2, style: 'gem', c1: '#3274ff', c2: '#14348f', c3: '#a8c6ff', glow: 0.5 },
  { id: 'emerald', name: 'Emerald', kind: 'ore', min: 150, chance: 0.009, fade: 1600, hpMul: 3.6, value: 190000, rarity: 3, style: 'gem', c1: '#1fd67a', c2: '#0a7140', c3: '#b0ffd8', glow: 0.6 },
  { id: 'ruby', name: 'Ruby', kind: 'ore', min: 200, chance: 0.0065, fade: 2000, hpMul: 4.0, value: 480000, rarity: 3, style: 'gem', c1: '#ff2b4f', c2: '#8f0b22', c3: '#ffb3c1', glow: 0.6 },
  { id: 'diamond', name: 'Diamond', kind: 'ore', min: 280, chance: 0.0038, fade: 3000, hpMul: 5.0, value: 1650000, rarity: 4, style: 'diamond', c1: '#c4f7ff', c2: '#58aecb', c3: '#ffffff', glow: 0.85 },
  { id: 'ancient', name: 'Ancient Crystal', kind: 'ore', min: 420, chance: 0.0014, fade: 5000, hpMul: 6.0, value: 12000000, rarity: 5, style: 'crystal', c1: '#ff9a3c', c2: '#a84600', c3: '#ffe6b0', glow: 1 },
  { id: 'mythril', name: 'Mythril', kind: 'ore', min: 600, chance: 0.0022, fade: 6000, hpMul: 6.5, value: 25000000, rarity: 5, style: 'metal', c1: '#5ce1e6', c2: '#1d7f91', c3: '#dcffff', glow: 0.7 },
  { id: 'voidshard', name: 'Void Shard', kind: 'ore', min: 850, chance: 0.0014, fade: 8000, hpMul: 7.0, value: 160e6, rarity: 6, style: 'crystal', c1: '#a05cff', c2: '#3a0d7a', c3: '#e8d4ff', glow: 1 },
  { id: 'starstone', name: 'Starstone', kind: 'ore', min: 1200, chance: 0.0009, fade: 1e6, hpMul: 8.0, value: 950e6, rarity: 6, style: 'gem', c1: '#ffe14d', c2: '#b86e00', c3: '#fffbe0', glow: 1 },
  { id: 'celestial', name: 'Celestial Ore', kind: 'ore', min: 1700, chance: 0.0006, fade: 1e6, hpMul: 9.0, value: 6.5e9, rarity: 7, style: 'crystal', c1: '#7dfcff', c2: '#237fa6', c3: '#ffffff', glow: 1 },
  { id: 'singularity', name: 'Singularity Gem', kind: 'ore', min: 2400, chance: 0.0003, fade: 1e6, hpMul: 10.0, value: 70e9, rarity: 7, style: 'singularity', c1: '#ff5cf0', c2: '#2b0040', c3: '#ffffff', glow: 1 },
];
MATERIALS.forEach((m, i) => { m.index = i; m.glow = m.glow || 0; });
const MAT = Object.fromEntries(MATERIALS.map((m) => [m.id, m]));
const FILLER_IDX = MATERIALS.filter((m) => m.kind === 'filler').map((m) => m.index);
const ORE_IDX = MATERIALS.filter((m) => m.kind === 'ore').map((m) => m.index);
// rarest first so cumulative rolls favour the lucky
const ORE_ROLL = ORE_IDX.slice().sort((a, b) => MATERIALS[a].chance - MATERIALS[b].chance);

/* ---------- tools ---------- */
const TOOLS = [
  { name: 'Bare Hands', kind: 'hands', price: 0, power: 1, rate: 2.0, size: 0, handle: '#e0ac69', head: '#e0ac69', accent: '#b9824a', desc: 'Your own two fists. Slow, but free.' },
  { name: 'Small Shovel', kind: 'shovel', price: 3000, power: 2.5, rate: 2.2, size: 0, handle: '#9b6a3c', head: '#9aa3ad', accent: '#6b737c', desc: 'A garden shovel with big ambitions.' },
  { name: 'Better Shovel', kind: 'shovel', price: 15000, power: 5.5, rate: 2.4, size: 1, handle: '#8a5a2b', head: '#b8c2cc', accent: '#7d8792', desc: 'Longer handle, sharper blade.' },
  { name: 'Steel Shovel', kind: 'shovel', price: 60000, power: 11, rate: 2.6, size: 2, handle: '#2f3640', head: '#e2e8ef', accent: '#8fa0b3', desc: 'Forged steel. Eats stone for breakfast.' },
  { name: 'Mining Pickaxe', kind: 'pick', price: 250000, power: 24, rate: 2.6, size: 0, handle: '#8a5a2b', head: '#8e969f', accent: '#5f666e', desc: 'A real miner\'s tool at last.' },
  { name: 'Iron Pickaxe', kind: 'pick', price: 1.1e6, power: 52, rate: 2.8, size: 1, handle: '#6e4520', head: '#c9a48a', accent: '#8a6a55', desc: 'Heavy iron head for deepslate.' },
  { name: 'Steel Pickaxe', kind: 'pick', price: 5e6, power: 115, rate: 3.0, size: 2, handle: '#3a3f47', head: '#e3e9f0', accent: '#97a6b8', desc: 'Balanced, brutal, beautiful.' },
  { name: 'Professional Mining Pickaxe', kind: 'pick', price: 25e6, power: 250, rate: 3.3, size: 3, handle: '#e8562a', head: '#f4f7fb', accent: '#ffcc33', desc: 'Tournament-grade. Gold inlay included.' },
  { name: 'Jackhammer', kind: 'hammer', price: 130e6, power: 280, rate: 9, size: 0, handle: '#2b2f36', head: '#f2b632', accent: '#c9ced6', desc: 'Nine hits a second. Ears not included.' },
  { name: 'Electric Drill', kind: 'drill', price: 700e6, power: 560, rate: 12, size: 0, handle: '#1f6fe0', head: '#c9ced6', accent: '#ffd23f', desc: 'Spins through basalt like butter.' },
  { name: 'Heavy Industrial Drill', kind: 'drill', price: 4e9, power: 1400, rate: 12, size: 1, handle: '#f2b632', head: '#9aa3ad', accent: '#222222', desc: 'Two handles. You will need both.' },
  { name: 'Plasma Drill', kind: 'drill', price: 25e9, power: 3200, rate: 14, size: 2, handle: '#3a3f5c', head: '#62f0ff', accent: '#b06bff', glow: '#62f0ff', desc: 'A bit made of superheated plasma.' },
  { name: 'Advanced Laser Drill', kind: 'laser', price: 160e9, power: 6000, rate: 20, size: 0, handle: '#e9edf2', head: '#ff3355', accent: '#4a5568', glow: '#ff3355', desc: 'Cuts rock with focused light.' },
  { name: 'Quantum Disintegrator', kind: 'laser', price: 1.1e12, power: 17500, rate: 20, size: 1, handle: '#1d1f2e', head: '#b26bff', accent: '#62f0ff', glow: '#b26bff', desc: 'Rock simply stops existing.' },
  { name: 'Singularity Breaker', kind: 'laser', price: 8e12, power: 50000, rate: 20, size: 2, handle: '#0c0c12', head: '#ff5cf0', accent: '#ffffff', glow: '#ff5cf0', desc: 'A pocket black hole on a stick.' },
  // ----- heavy gear: everything from here digs more than one block at a time -----
  { name: 'Thunder Hammer', kind: 'hammer', area: 'row', aw: 3, price: 45e12, power: 110e3, rate: 9, size: 1, handle: '#1d2433', head: '#7ad7ff', accent: '#ffffff', glow: '#7ad7ff', desc: 'Lightning jumps to the blocks beside it.' },
  { name: 'Seismic Pounder', kind: 'hammer', area: 'cross', price: 220e12, power: 260e3, rate: 9, size: 2, handle: '#2b1d14', head: '#ff8a3d', accent: '#ffd23f', glow: '#ff8a3d', desc: 'Every hit sends a shockwave into the blocks all around.' },
  { name: 'Twin Plasma Cutter', kind: 'laser', area: 'row', aw: 3, price: 1e15, power: 320e3, rate: 20, size: 2, handle: '#14202c', head: '#3dff9a', accent: '#62f0ff', glow: '#3dff9a', desc: 'One trigger, three beams.' },
  { name: 'Mini Excavator', kind: 'mech', style: 'excavator', mw: 3, md: 1, price: 5e15, power: 1.8e6, rate: 5, body: '#f2b632', trim: '#2b2f36', glow: '#ffd76a', desc: 'Your first machine to drive! Its bucket scoops a row of 3.' },
  { name: 'Giant Drill Tank', kind: 'mech', style: 'drilltank', mw: 5, md: 1, price: 25e15, power: 4e6, rate: 6, body: '#e8434f', trim: '#24262c', glow: '#ff8a93', desc: 'As wide as your whole mine. Five drills dig a full row of 5.' },
  { name: 'Bucket Wheel Excavator', kind: 'mech', style: 'bucketwheel', mw: 5, md: 1, price: 120e15, power: 9e6, rate: 7, body: '#ff7a2f', trim: '#2b2f36', glow: '#ffb27a', desc: 'A giant spinning wheel of buckets eats whole rows.' },
  { name: 'Tunnel Boring Machine', kind: 'mech', style: 'tbm', mw: 5, md: 2, price: 600e15, power: 20e6, rate: 7, body: '#2fc6ff', trim: '#16232c', glow: '#a8ecff', desc: 'A cutter drum the size of a house. Digs 2 rows at once.' },
  { name: 'Magma Melter', kind: 'mech', style: 'melter', mw: 5, md: 2, price: 3e18, power: 45e6, rate: 8, body: '#3a2a26', trim: '#ff6a1f', glow: '#ffb03a', desc: 'Pours rivers of lava that melt 2 rows at once.' },
  { name: 'Titan Mech', kind: 'mech', style: 'titan', mw: 5, md: 3, price: 15e18, power: 100e6, rate: 6, body: '#9b5cff', trim: '#1f1a2c', glow: '#cfa8ff', desc: 'A giant walking robot. Its fists punch 3 rows deep.' },
  { name: 'Star Colossus', kind: 'mech', style: 'colossus', mw: 5, md: 3, price: 80e18, power: 250e6, rate: 7, body: '#e8f6ff', trim: '#2a8fb8', glow: '#7dfcff', desc: 'Built from fallen stars. Cosmic beams dig 3 rows deep.' },
];
/* how many blocks one hit can break */
const toolBlocks = (i) => { const T = TOOLS[i]; return T.kind === 'mech' ? T.mw * T.md : T.area === 'cross' ? 5 : T.area === 'row' ? T.aw : 1; };
const toolBlocksText = (i) => { const T = TOOLS[i]; return T.kind === 'mech' ? `${T.mw}×${T.md}` : T.area === 'cross' ? '5 (+ shape)' : T.area ? `${T.aw} in a row` : '1'; };
const gearTier = (toolIdx) => (toolIdx <= 0 ? 0 : toolIdx <= 3 ? 1 : toolIdx <= 7 ? 2 : toolIdx <= 10 ? 3 : 4);

/* ---------- mining plots (one long horizontal row) ---------- */
const PLOTS = [
  { name: 'Greenfield Claim', price: 0, valueMult: 1, hard: 1, depthScale: 1, bias: null, tint: null, flag: '#4caf50', perk: 'Balanced starter ground' },
  { name: 'Copper Canyon', price: 1e6, valueMult: 3.5, hard: 2.2, depthScale: 0.85, bias: 'copper', tint: '#c2562a', flag: '#ff8a3d', perk: 'Rich copper veins' },
  { name: 'Silverstone Quarry', price: 30e6, valueMult: 12, hard: 5.5, depthScale: 0.75, bias: 'silver', tint: '#7f93b8', flag: '#cfd8e6', perk: 'Silver runs shallow here' },
  { name: 'Golden Gulch', price: 900e6, valueMult: 45, hard: 14, depthScale: 0.65, bias: 'gold', tint: '#d6a63a', flag: '#ffcc33', perk: 'The old gold rush site' },
  { name: 'Emerald Hollow', price: 30e9, valueMult: 170, hard: 36, depthScale: 0.55, bias: 'emerald', tint: '#2e9e62', flag: '#1fd67a', perk: 'Emerald pockets everywhere' },
  { name: 'Ruby Rift', price: 1e12, valueMult: 650, hard: 95, depthScale: 0.5, bias: 'ruby', tint: '#b0283c', flag: '#ff2b4f', perk: 'Ruby seams in red rock' },
  { name: 'Diamond Deep', price: 35e12, valueMult: 2500, hard: 250, depthScale: 0.45, bias: 'diamond', tint: '#5fb8d6', flag: '#bff6ff', perk: 'Diamonds near the surface' },
  { name: 'Crystal Abyss', price: 1.2e15, valueMult: 9500, hard: 650, depthScale: 0.4, bias: 'ancient', tint: '#8a4fd6', flag: '#ff9a3c', perk: 'Ancient Crystal nests' },
  { name: 'Void Expanse', price: 40e15, valueMult: 36000, hard: 1700, depthScale: 0.35, bias: 'voidshard', tint: '#4a2a7a', flag: '#a05cff', perk: 'Void Shards in the dark' },
  { name: 'Celestial Pit', price: 1.5e18, valueMult: 140000, hard: 4500, depthScale: 0.3, bias: 'celestial', tint: '#2a8fb8', flag: '#7dfcff', perk: 'Fallen-star ore' },
];

/* ---------- automatic mining machines (each purchase is the next model) ---------- */
const MACHINE_MODELS = [
  { name: 'Auto-Miner Mk I', price: 8e6, dps: 700, body: '#f2b632', trim: '#2b2f36', glow: '#ffd76a' },
  { name: 'Auto-Miner Mk II', price: 250e6, dps: 6000, body: '#ff7a2f', trim: '#2b2f36', glow: '#ffb27a' },
  { name: 'Auto-Miner Mk III', price: 8e9, dps: 50000, body: '#e8434f', trim: '#24262c', glow: '#ff8a93' },
  { name: 'Auto-Miner Mk IV', price: 280e9, dps: 400000, body: '#9b5cff', trim: '#1f1a2c', glow: '#cfa8ff' },
  { name: 'Auto-Miner Mk V', price: 10e12, dps: 3.2e6, body: '#2fc6ff', trim: '#16232c', glow: '#a8ecff' },
  { name: 'Auto-Miner Mk VI', price: 350e12, dps: 25e6, body: '#2fe08a', trim: '#142a20', glow: '#a8ffd2' },
  { name: 'Auto-Miner Mk VII', price: 12e15, dps: 200e6, body: '#dfe6ee', trim: '#2a2f38', glow: '#ffffff' },
  { name: 'Auto-Miner Mk VIII', price: 400e15, dps: 1.6e9, body: '#ffd700', trim: '#3a2a00', glow: '#fff3a0' },
  { name: 'Auto-Miner Mk IX', price: 14e18, dps: 13e9, body: '#ff4fd8', trim: '#2c0f28', glow: '#ffb3f0' },
  { name: 'Auto-Miner Mk X', price: 500e18, dps: 100e9, body: '#1b1b24', trim: '#62f0ff', glow: '#62f0ff' },
];

/* ---------- leveled upgrades ---------- */
const UPGRADES = {
  strength: { name: 'Strength Training', desc: '+15% mining power per level', base: 4000, growth: 2.15, max: 60, where: 'upgrades', fmt: (l) => `x${(1 + 0.15 * l).toFixed(2)} power` },
  luck: { name: "Prospector's Luck", desc: '+8% ore chance per level', base: 25000, growth: 2.5, max: 40, where: 'upgrades', fmt: (l) => `x${(1 + 0.08 * l).toFixed(2)} ore chance` },
  market: { name: 'Market Contracts', desc: '+10% selling price per level', base: 40000, growth: 2.45, max: 60, where: 'upgrades', fmt: (l) => `+${l * 10}% sell price` },
  xp: { name: 'Fast Learner', desc: '+10% XP from everything per level', base: 12000, growth: 2.35, max: 30, where: 'upgrades', fmt: (l) => `x${(1 + 0.1 * l).toFixed(1)} XP` },
  boots: { name: 'Running Boots', desc: '+7% walking speed per level', base: 2500, growth: 2.3, max: 15, where: 'upgrades', fmt: (l) => `+${l * 7}% speed` },
  elevator: { name: 'Elevator Motor', desc: '+25% elevator speed per level', base: 8000, growth: 2.6, max: 15, where: 'upgrades', fmt: (l) => `x${(1 + 0.25 * l).toFixed(2)} speed` },
  lamp: { name: 'Headlamp Upgrade', desc: 'Lights up more of the dark', base: 6000, growth: 3.1, max: 10, where: 'upgrades', fmt: (l) => `${(4.2 + 0.6 * l).toFixed(1)}m light radius` },
  overdrive: { name: 'Machine Overdrive', desc: '+25% Auto-Miner speed per level', base: 15e6, growth: 2.25, max: 60, where: 'workshop', fmt: (l) => `x${(1 + 0.25 * l).toFixed(2)} machine speed` },
};
const upgradeCost = (key, level) => Math.floor(UPGRADES[key].base * Math.pow(UPGRADES[key].growth, level));

/* ---------- formulas ---------- */
const hpDepthFactor = (r) => Math.pow(1 + r / 40, 1.25);
const valueDepthFactor = (r) => 1 + r / 150;
const toolDamage = (toolIdx, strength) => TOOLS[toolIdx].power * (1 + 0.15 * strength);
const toolDps = (toolIdx, strength) => toolDamage(toolIdx, strength) * TOOLS[toolIdx].rate;
const machineDps = (mk, overdrive) => MACHINE_MODELS[Math.min(mk, MACHINE_MODELS.length - 1)].dps * (1 + 0.25 * overdrive);
/* every model can be bought any number of times; each copy you already own makes the next one 25% pricier */
const machinesOwned = (mk) => (typeof Net !== 'undefined' && Net.teamGuest() ? Net.teamMachines(mk) : G.machines.filter((m) => m.mk === mk).length);
const machinePrice = (mk, owned = machinesOwned(mk)) => Math.floor(MACHINE_MODELS[mk].price * Math.pow(1.25, owned));
/* selling an Auto-Miner back to Dex pays half of what the last copy of that model cost */
const MACHINE_REFUND = 0.5;
const machineRefund = (mk) => Math.floor(MACHINE_REFUND * machinePrice(mk, Math.max(0, machinesOwned(mk) - 1)));
const machineSellable = (m) => m && (m.state === 'storage' || m.state === 'working');
const machineUnlocked = (mk) => mk === 0 || machinesOwned(mk - 1) > 0;
const machineLevelOk = (mk) => gateLevel() >= MACH_REQ[mk];

/* ---------- NPCs ---------- */
const NPC_TIPS = [
  'Rare ores glow in the dark. Follow the light!',
  'The deeper the rock, the richer the haul.',
  'Auto-Miners keep digging while you explore your other plots.',
  'Inside an elevator, hold W or S to ride. R takes you straight up.',
  'Dig out the block beside the elevator so you can step off at that depth.',
  'Market Contracts make every single sale worth more.',
  'Each plot has its own rock. Copper Canyon is full of copper!',
  'A new plot costs less than an Auto-Miner. Expand first, automate later.',
  'Strength Training makes any tool hit harder.',
  'Every block you dig gives XP. Levels unlock new tools, plots and machines.',
  'Mabel, Bruno, Dex and Prof. Ida all have contracts for you. Press C!',
  'Every rebirth doubles what everything you sell is worth, forever.',
  'Your backpack has no limit, but cash only comes from the Selling Stand.',
  "Prospector's Luck makes ore veins more common everywhere.",
  'Harder rock takes more swings. A better tool fixes that.',
];

/* ---------- melee weapons (Weapon Shop): only for whacking townspeople, never for digging ----------
   dmg: a woman can take 6, a man 9 (a shovel does 3: 2 and 3 hits). rate: swings per second.
   reach: extra tiles of reach. swing: 'swing' arcs over, 'stab' pokes forward. */
const WEAPONS = [
  { name: 'Kitchen Knife', style: 'knife', price: 500, dmg: 3, rate: 3.2, reach: 0, swing: 'stab', snd: 'slash', blade: '#dfe5ec', grip: '#3a2a1a', desc: 'Small, quick and pointy.' },
  { name: 'Frying Pan', style: 'pan', price: 2000, dmg: 3.5, rate: 2.2, reach: 0, swing: 'swing', snd: 'bong', blade: '#2b2f36', grip: '#6b4423', desc: 'BONG! A kitchen classic.' },
  { name: 'Baseball Bat', style: 'bat', price: 8000, dmg: 4.5, rate: 2.3, reach: 0.3, swing: 'swing', snd: 'crack', blade: '#c8945a', grip: '#2b2f36', desc: 'Swing for the fences.' },
  { name: 'Knight Sword', style: 'sword', price: 25000, dmg: 5, rate: 2.8, reach: 0.5, swing: 'swing', snd: 'slash', blade: '#e8edf3', grip: '#7a2a2a', guard: '#d9b44a', desc: 'A real blade with a golden guard.' },
  { name: 'Long Spear', style: 'spear', price: 60000, dmg: 5, rate: 2.4, reach: 1.6, swing: 'stab', snd: 'slash', blade: '#cfd6de', grip: '#8a5a2b', desc: 'Pokes people from far away.' },
  { name: 'Battle Axe', style: 'axe', price: 150000, dmg: 6, rate: 2.0, reach: 0.5, swing: 'swing', snd: 'chop', blade: '#b8c2cc', grip: '#5a3b2e', desc: 'Two heavy blades.' },
  { name: 'Spiked Mace', style: 'mace', price: 400000, dmg: 6.5, rate: 2.2, reach: 0.4, swing: 'swing', snd: 'crack', blade: '#6b737c', grip: '#3a2a1a', desc: 'A ball of spikes on a stick.' },
  { name: 'Katana', style: 'katana', price: 1e6, dmg: 7, rate: 3.4, reach: 0.8, swing: 'swing', snd: 'slash', blade: '#f2f6fa', grip: '#1b1d22', guard: '#c0392b', desc: 'Fast as lightning.' },
  { name: 'War Hammer', style: 'warhammer', price: 3e6, dmg: 9, rate: 1.6, reach: 0.6, swing: 'swing', snd: 'crack', blade: '#4a4f58', grip: '#6b4423', shake: 0.35, desc: 'One hit knocks anyone out.' },
  { name: 'Reaper Scythe', style: 'scythe', price: 1e7, dmg: 9, rate: 2.4, reach: 1.4, swing: 'swing', snd: 'slash', blade: '#d8dde6', grip: '#2b1d14', desc: 'Long reach and one-hit knock-outs.' },
  { name: 'Plasma Sword', style: 'plasma', price: 5e7, dmg: 12, rate: 3.6, reach: 1, swing: 'swing', snd: 'zap', blade: '#3df2ff', grip: '#9aa3ad', glow: true, desc: 'A glowing energy blade that hums.' },
  { name: 'Thunder Hammer', style: 'thunder', price: 2.5e8, dmg: 20, rate: 2.0, reach: 1, swing: 'swing', snd: 'thunder', blade: '#7fb2ff', grip: '#d9b44a', glow: true, area: 2.5, shake: 0.5, desc: 'Lightning knocks out everyone around you.' },
];

const PLAYER_HP = 9; // a friend's punches: 4 with bare hands, 3 with a shovel, fewer with a weapon
const NPC_DEFS = [
  { id: 'merchant', name: 'Mabel', role: 'Merchant', g: 'f', x: -8.9, fixed: true, skin: '#f1c27d', shirt: '#2f9e5b', pants: '#3b3b48', hat: 'bandana', hatColor: '#e04f5f', apron: '#f5e6c8', hairLong: '#7a3b1e',
    lines: ['Bring me rocks, I bring you riches!', 'Fresh from the ground? I pay top dollar.', 'Every pebble has a price. Usually a good one.'] },
  { id: 'smith', name: 'Bruno', role: 'Blacksmith', g: 'm', x: -14.2, fixed: true, skin: '#c68642', shirt: '#5a3b2e', pants: '#2c2c34', hat: 'none', apron: '#3d2a20', beard: '#2b1d14',
    lines: ['Steel sings when it bites stone.', 'Hands are for holding tools, kid.', 'Each tool I forge doubles what you can do.'] },
  { id: 'engineer', name: 'Dex', role: 'Engineer', g: 'm', x: -22.4, fixed: true, skin: '#8d5524', shirt: '#2d6cdf', pants: '#2a3342', hat: 'hardhat', hatColor: '#ffb43a',
    lines: ['My Auto-Miners never sleep. Neither do I.', 'Drop one in a hole and watch it go.', 'Overdrive voids the warranty. Worth it.'] },
  { id: 'prof', name: 'Prof. Ida', role: 'Scientist', g: 'f', x: -32.2, fixed: true, skin: '#ffdbac', shirt: '#f4f7fb', pants: '#3a3f55', hat: 'none', hair: '#9aa3ad', glasses: true,
    lines: ['Science says: dig deeper.', 'I can make your boots faster. Probably safely.', 'Luck is just statistics you can buy.'] },
  { id: 'armorer', name: 'Rex', role: 'Weapon Smith', g: 'm', x: -40.3, fixed: true, skin: '#d29b6c', shirt: '#3a2328', pants: '#24262c', hat: 'bandana', hatColor: '#2b2f36', apron: '#5a3b2e', beard: '#6b3a1e',
    lines: ['Sharp blades, fair prices.', 'Careful where you swing that.', 'The Thunder Hammer? Not for beginners.'] },
  { id: 'sal', name: 'Old Sal', role: 'Retired Miner', g: 'm', range: [-38, -3], skin: '#e0ac69', shirt: '#7a4a2a', pants: '#3b4a6b', hat: 'cap', hatColor: '#4a6b3b', beard: '#d8d8d8' },
  { id: 'pip', name: 'Pip', role: 'Apprentice', g: 'f', range: [-30, -4], skin: '#ffdbac', shirt: '#e8562a', pants: '#2f3a52', hat: 'hardhat', hatColor: '#f2d23c', pony: '#c0582a' },
  { id: 'lily', name: 'Lily', role: 'Florist', g: 'f', range: [-44, -6], skin: '#ffdbac', shirt: '#ff7eb6', pants: '#f7c8dc', dress: '#ff4f9a', hat: 'none', hair: '#f2c94c', hairLong: '#f2c94c',
    lines: ['Flowers for the miner? No? Rude.', 'Watch the tulips!', 'You smell like rocks.'] },
  { id: 'noa', name: 'Noa', role: 'Tourist', g: 'f', range: [-28, -3], skin: '#c68642', shirt: '#ffd23f', pants: '#2f3a52', hat: 'cap', hatColor: '#ff5d5d', pony: '#2b1d14',
    lines: ['Is this the famous mine? I want a selfie!', 'Five stars. Would get lost again.', 'Do you take credit cards?'] },
  { id: 'maya', name: 'Maya', role: 'Geologist', g: 'f', range: [-46, -12], skin: '#e0ac69', shirt: '#8b5cf6', pants: '#2a2f3a', dress: '#6d3fd6', hat: 'none', hair: '#4a2414', hairLong: '#4a2414', glasses: true,
    lines: ['That rock is older than your grandma.', 'Ooh, a quartz! Sorry, a pebble.', 'Mind the layers, please.'] },
  { id: 'rocco', name: 'Rocco', role: 'Surveyor', g: 'm', range: [-13, -2], skin: '#a86b3c', shirt: '#3f8f8a', pants: '#3a3226', hat: 'cap', hatColor: '#2b2f36' },
];
