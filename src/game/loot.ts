import {
  ActiveSkillState,
  ConsumableItem,
  ElementalAffix,
  GearItem,
  InventoryItem,
  Rarity,
  SkillDefinition,
  SkillId,
  WeaponArchetype,
  WeaponItem,
} from './types';

let idCounter = 1;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter}`;
}

export const RARITY_ORDER: Rarity[] = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];

export const RARITY_COLORS: Record<Rarity, { hex: string; text: string; border: string; bg: string }> = {
  Common: {
    hex: '#94A3B8',
    text: 'text-slate-300',
    border: 'border-slate-500/40',
    bg: 'bg-slate-500/10',
  },
  Uncommon: {
    hex: '#22C55E',
    text: 'text-emerald-400',
    border: 'border-emerald-500/45',
    bg: 'bg-emerald-500/10',
  },
  Rare: {
    hex: '#06B6D4',
    text: 'text-cyan-400',
    border: 'border-cyan-500/50',
    bg: 'bg-cyan-500/10',
  },
  Epic: {
    hex: '#A855F7',
    text: 'text-purple-400',
    border: 'border-purple-500/50',
    bg: 'bg-purple-500/10',
  },
  Legendary: {
    hex: '#F59E0B',
    text: 'text-amber-400',
    border: 'border-amber-500/60',
    bg: 'bg-amber-500/15',
  },
};

const RARITY_MULTIPLIER: Record<Rarity, number> = {
  Common: 1.0,
  Uncommon: 1.22,
  Rare: 1.48,
  Epic: 1.82,
  Legendary: 2.3,
};

export function rollRarity(sector: number, bonusLuck = 0): Rarity {
  const roll = Math.random() + sector * 0.04 + bonusLuck;
  if (roll > 1.12) return 'Legendary';
  if (roll > 0.92) return 'Epic';
  if (roll > 0.68) return 'Rare';
  if (roll > 0.36) return 'Uncommon';
  return 'Common';
}

const WEAPON_PREFIXES: Record<Rarity, string[]> = {
  Common: ['Standard', 'Issued', 'Surplus', 'Field'],
  Uncommon: ['Calibrated', 'Reinforced', 'Tuned', 'Hardened'],
  Rare: ['Precision', 'Tactical', 'Vanguard', 'Striker'],
  Epic: ['Phantom', 'Apex', 'Obsidian', 'Valkyrie'],
  Legendary: ['Helios', 'Hyperion', 'Aegis', 'Omega'],
};

const ARCHETYPE_BASES: Record<
  WeaponArchetype,
  {
    names: string[];
    damage: number;
    fireRate: number;
    magSize: number;
    reloadTime: number;
    spread: number;
    pellets: number;
    speed: number;
    crit: number;
    color: string;
  }
> = {
  Rifle: {
    names: ['Pulse Carbine', 'MK-4 Assault Rifle', 'Kinetic Rifle'],
    damage: 24,
    fireRate: 6.2,
    magSize: 28,
    reloadTime: 1.45,
    spread: 0.018,
    pellets: 1,
    speed: 95,
    crit: 0.12,
    color: '#F59E0B',
  },
  Shotgun: {
    names: ['Breacher SG-12', 'Scatter Cannon', 'Flak Sweeper'],
    damage: 14,
    fireRate: 1.75,
    magSize: 8,
    reloadTime: 1.8,
    spread: 0.085,
    pellets: 7,
    speed: 78,
    crit: 0.1,
    color: '#EF4444',
  },
  SMG: {
    names: ['Viper SMG', 'Vector Needle', 'Rapid Shredder'],
    damage: 13,
    fireRate: 11.5,
    magSize: 42,
    reloadTime: 1.25,
    spread: 0.036,
    pellets: 1,
    speed: 88,
    crit: 0.14,
    color: '#06B6D4',
  },
  Railgun: {
    names: ['Gauss Lance', 'Coil Accelerator', 'Voltaic Railgun'],
    damage: 68,
    fireRate: 1.35,
    magSize: 6,
    reloadTime: 1.9,
    spread: 0.004,
    pellets: 1,
    speed: 145,
    crit: 0.25,
    color: '#38BDF8',
  },
  Launcher: {
    names: ['Thumper GL', 'Plasma Mortar', 'Siege Lobber'],
    damage: 58,
    fireRate: 1.2,
    magSize: 5,
    reloadTime: 2.1,
    spread: 0.02,
    pellets: 1,
    speed: 52,
    crit: 0.08,
    color: '#FB923C',
  },
};

const AFFIXES: ElementalAffix[] = ['Cryo', 'Explosive', 'Arc', 'Vampiric'];

export function createStarterWeapon(): WeaponItem {
  return {
    id: nextId('wpn'),
    kind: 'weapon',
    name: 'Issued Pulse Carbine',
    archetype: 'Rifle',
    rarity: 'Common',
    level: 1,
    damage: 25,
    fireRate: 6.5,
    magSize: 30,
    reloadTime: 1.35,
    spread: 0.015,
    pellets: 1,
    projectileSpeed: 98,
    critChance: 0.12,
    affix: 'None',
    colorHex: '#F59E0B',
    scrapValue: 15,
  };
}

export function generateWeapon(sector: number, forcedRarity?: Rarity): WeaponItem {
  const rarity = forcedRarity ?? rollRarity(sector);
  const archetypes: WeaponArchetype[] = ['Rifle', 'Shotgun', 'SMG', 'Railgun', 'Launcher'];
  const archetype = archetypes[Math.floor(Math.random() * archetypes.length)];
  const base = ARCHETYPE_BASES[archetype];
  const mult = RARITY_MULTIPLIER[rarity] * (1 + (sector - 1) * 0.18);
  const variance = () => 0.9 + Math.random() * 0.22;

  const prefixList = WEAPON_PREFIXES[rarity];
  const prefix = prefixList[Math.floor(Math.random() * prefixList.length)];
  const baseName = base.names[Math.floor(Math.random() * base.names.length)];

  let affix: ElementalAffix = 'None';
  if (archetype === 'Launcher') {
    affix = 'Explosive';
  } else if (rarity === 'Rare' && Math.random() < 0.55) {
    affix = AFFIXES[Math.floor(Math.random() * AFFIXES.length)];
  } else if (rarity === 'Epic' || rarity === 'Legendary') {
    affix = AFFIXES[Math.floor(Math.random() * AFFIXES.length)];
  }

  const affixLabel = affix !== 'None' && archetype !== 'Launcher' ? `${affix} ` : '';
  const rarityBonusIndex = RARITY_ORDER.indexOf(rarity);

  return {
    id: nextId('wpn'),
    kind: 'weapon',
    name: `${prefix} ${affixLabel}${baseName}`,
    archetype,
    rarity,
    level: sector,
    damage: Math.round(base.damage * mult * variance()),
    fireRate: Number((base.fireRate * (1 + rarityBonusIndex * 0.05) * (0.95 + Math.random() * 0.12)).toFixed(2)),
    magSize: Math.round(base.magSize * (1 + rarityBonusIndex * 0.1)),
    reloadTime: Number(Math.max(0.75, base.reloadTime * (1 - rarityBonusIndex * 0.06)).toFixed(2)),
    spread: Number(Math.max(0.003, base.spread * (1 - rarityBonusIndex * 0.05)).toFixed(4)),
    pellets: base.pellets + (archetype === 'Shotgun' && rarityBonusIndex >= 3 ? 2 : 0),
    projectileSpeed: base.speed,
    critChance: Number(Math.min(0.5, base.crit + rarityBonusIndex * 0.03).toFixed(2)),
    affix,
    colorHex: base.color,
    scrapValue: Math.round(12 * mult),
  };
}

export function generateGear(sector: number, forcedRarity?: Rarity): GearItem {
  const rarity = forcedRarity ?? rollRarity(sector);
  const slot = Math.random() < 0.5 ? 'armor' : 'mod';
  const mult = RARITY_MULTIPLIER[rarity] * (1 + (sector - 1) * 0.15);
  const prefix = WEAPON_PREFIXES[rarity][Math.floor(Math.random() * WEAPON_PREFIXES[rarity].length)];

  if (slot === 'armor') {
    const names = ['Titan Chassis', 'Reactive Exo-Plate', 'Ballistic Rig', 'Vanguard Vest'];
    const baseName = names[Math.floor(Math.random() * names.length)];
    return {
      id: nextId('gear'),
      kind: 'gear',
      slot: 'armor',
      name: `${prefix} ${baseName}`,
      rarity,
      level: sector,
      bonusHp: Math.round((15 + Math.random() * 14) * mult),
      bonusArmor: Number(Math.min(0.45, 0.05 + RARITY_ORDER.indexOf(rarity) * 0.045 + Math.random() * 0.03).toFixed(2)),
      bonusSpeed: Math.random() < 0.35 ? Number((0.04 + RARITY_ORDER.indexOf(rarity) * 0.015).toFixed(2)) : 0,
      bonusDamage: 0,
      bonusCrit: 0,
      bonusMagnet: 0,
      scrapValue: Math.round(10 * mult),
    };
  } else {
    const names = ['Neural Targeting Core', 'Magneto Coil', 'Overdrive Capacitor', 'Kinetic Stabilizer'];
    const baseName = names[Math.floor(Math.random() * names.length)];
    return {
      id: nextId('gear'),
      kind: 'gear',
      slot: 'mod',
      name: `${prefix} ${baseName}`,
      rarity,
      level: sector,
      bonusHp: 0,
      bonusArmor: 0,
      bonusSpeed: Number((0.03 + RARITY_ORDER.indexOf(rarity) * 0.02).toFixed(2)),
      bonusDamage: Number((0.06 + RARITY_ORDER.indexOf(rarity) * 0.05).toFixed(2)),
      bonusCrit: Number((0.02 + RARITY_ORDER.indexOf(rarity) * 0.025).toFixed(2)),
      bonusMagnet: Number((1.2 + RARITY_ORDER.indexOf(rarity) * 0.7).toFixed(1)),
      scrapValue: Math.round(10 * mult),
    };
  }
}

export function generateConsumable(sector: number): ConsumableItem {
  const isShield = Math.random() < 0.4;
  const rarity: Rarity = Math.random() < 0.3 ? 'Rare' : 'Uncommon';
  const mult = rarity === 'Rare' ? 1.5 : 1.0;
  if (isShield) {
    return {
      id: nextId('cons'),
      kind: 'consumable',
      name: rarity === 'Rare' ? 'Aegis Shield Cell' : 'Capacitor Shield Cell',
      rarity,
      healAmount: 0,
      shieldAmount: Math.round((35 + sector * 6) * mult),
      scrapValue: 8,
    };
  }
  return {
    id: nextId('cons'),
    kind: 'consumable',
    name: rarity === 'Rare' ? 'Trauma Med-Injector' : 'Field Med-Gel',
    rarity,
    healAmount: Math.round((40 + sector * 8) * mult),
    shieldAmount: 0,
    scrapValue: 8,
  };
}

export function generateRandomLoot(sector: number, forcedRarity?: Rarity): InventoryItem {
  const r = Math.random();
  if (r < 0.52) return generateWeapon(sector, forcedRarity);
  if (r < 0.85) return generateGear(sector, forcedRarity);
  return generateConsumable(sector);
}

export const SKILL_CATALOG: SkillDefinition[] = [
  {
    id: 'drone',
    name: 'Sentinel Drone',
    category: 'Active',
    maxLevel: 5,
    accentColor: '#06B6D4',
    description: (lv) =>
      lv === 1
        ? 'Deploys an autonomous hovering drone that fires plasma bolts at nearby hostiles.'
        : `Increases Sentinel Drone fire rate by +25% and bolt damage to ${Math.round(16 + lv * 9)}.`,
  },
  {
    id: 'blades',
    name: 'Orbital Sawblades',
    category: 'Active',
    maxLevel: 5,
    accentColor: '#F59E0B',
    description: (lv) =>
      lv === 1
        ? 'Summons 2 spinning kinetic blades that orbit you and shred nearby enemies.'
        : `Adds +1 orbital blade (${lv + 1} total) and increases spin speed & knockback.`,
  },
  {
    id: 'arc',
    name: 'Arc Discharge',
    category: 'Active',
    maxLevel: 5,
    accentColor: '#38BDF8',
    description: (lv) =>
      lv === 1
        ? 'Periodically unleashes high-voltage lightning at the nearest enemy.'
        : `Strikes up to ${lv + 1} chained targets every ${(2.6 - lv * 0.25).toFixed(1)}s for ${Math.round(28 + lv * 14)} DMG.`,
  },
  {
    id: 'multishot',
    name: 'Twin Trigger',
    category: 'Passive',
    maxLevel: 4,
    accentColor: '#EF4444',
    description: (lv) =>
      `Adds +${lv} extra projectile per trigger pull across all equipped weapons.`,
  },
  {
    id: 'fireRate',
    name: 'Overclocked Receiver',
    category: 'Passive',
    maxLevel: 5,
    accentColor: '#FB923C',
    description: (lv) =>
      `Increases weapon fire rate by +${lv * 18}% and reload speed by +${lv * 12}%.`,
  },
  {
    id: 'damage',
    name: 'Hollow-Point Core',
    category: 'Passive',
    maxLevel: 5,
    accentColor: '#F43F5E',
    description: (lv) =>
      `Boosts all weapon and skill damage by +${lv * 20}% and critical chance by +${lv * 5}%.`,
  },
  {
    id: 'speed',
    name: 'Kinetic Thrusters',
    category: 'Passive',
    maxLevel: 5,
    accentColor: '#22C55E',
    description: (lv) =>
      `Increases sprint and strafe velocity by +${lv * 12}% and jump impulse.`,
  },
  {
    id: 'magnet',
    name: 'Magnetic Harvester',
    category: 'Passive',
    maxLevel: 5,
    accentColor: '#A855F7',
    description: (lv) =>
      `Expands XP gem and loot vacuum range by +${lv * 45}% and boosts XP gain by +${lv * 10}%.`,
  },
  {
    id: 'vitality',
    name: 'Reactive Plating',
    category: 'Passive',
    maxLevel: 5,
    accentColor: '#10B981',
    description: (lv) =>
      `Grants +${lv * 25} Max HP, +${lv * 5}% armor mitigation, and restores 35% health immediately.`,
  },
  {
    id: 'vampiric',
    name: 'Siphon Matrix',
    category: 'Passive',
    maxLevel: 5,
    accentColor: '#E11D48',
    description: (lv) =>
      `Restores ${lv * 2} HP and ${lv * 2} Shield on every enemy elimination.`,
  },
];

export function rollLevelUpChoices(currentSkills: ActiveSkillState[], count = 3): {
  skill: SkillDefinition;
  nextLevel: number;
}[] {
  const available = SKILL_CATALOG.filter((def) => {
    const existing = currentSkills.find((s) => s.id === def.id);
    return !existing || existing.level < def.maxLevel;
  });

  const shuffled = [...available].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count).map((skill) => {
    const existing = currentSkills.find((s) => s.id === skill.id);
    return {
      skill,
      nextLevel: existing ? existing.level + 1 : 1,
    };
  });
}
