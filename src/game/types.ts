export type Rarity = 'Common' | 'Uncommon' | 'Rare' | 'Epic' | 'Legendary';

export type WeaponArchetype = 'Rifle' | 'Shotgun' | 'SMG' | 'Railgun' | 'Launcher';

export type ElementalAffix = 'None' | 'Cryo' | 'Explosive' | 'Arc' | 'Vampiric';

export interface WeaponItem {
  id: string;
  kind: 'weapon';
  name: string;
  archetype: WeaponArchetype;
  rarity: Rarity;
  level: number;
  damage: number;
  fireRate: number; // shots per second
  magSize: number;
  reloadTime: number; // seconds
  spread: number; // radians
  pellets: number;
  projectileSpeed: number;
  critChance: number; // 0..1
  affix: ElementalAffix;
  colorHex: string;
  scrapValue: number;
}

export type GearSlot = 'armor' | 'mod';

export interface GearItem {
  id: string;
  kind: 'gear';
  slot: GearSlot;
  name: string;
  rarity: Rarity;
  level: number;
  bonusHp: number;
  bonusArmor: number; // damage reduction % (0..0.5)
  bonusSpeed: number; // multiplier e.g. 0.08
  bonusDamage: number; // multiplier e.g. 0.12
  bonusCrit: number; // e.g. 0.05
  bonusMagnet: number; // meters
  scrapValue: number;
}

export interface ConsumableItem {
  id: string;
  kind: 'consumable';
  name: string;
  rarity: Rarity;
  healAmount: number;
  shieldAmount: number;
  scrapValue: number;
}

export type InventoryItem = WeaponItem | GearItem | ConsumableItem;

export interface EquippedLoadout {
  primary: WeaponItem;
  secondary: WeaponItem | null;
  armor: GearItem | null;
  mod: GearItem | null;
}

export type SkillId =
  | 'drone'
  | 'blades'
  | 'arc'
  | 'multishot'
  | 'fireRate'
  | 'damage'
  | 'speed'
  | 'magnet'
  | 'vitality'
  | 'vampiric';

export interface SkillDefinition {
  id: SkillId;
  name: string;
  category: 'Active' | 'Passive';
  maxLevel: number;
  accentColor: string;
  description: (nextLevel: number) => string;
}

export interface ActiveSkillState {
  id: SkillId;
  level: number;
}

export type EnemyType = 'stalker' | 'drone' | 'brute' | 'warden';

export type GamePhase = 'title' | 'playing' | 'inventory' | 'levelup' | 'paused' | 'devtools' | 'gameover';

export interface DevConfig {
  gravity: number;
  playerSpeedMult: number;
  jumpImpulse: number;
  throwForceMult: number;
  damageMult: number;
  fireRateMult: number;
  infiniteAmmo: boolean;
  explosionRadiusMult: number;
  enemySpeedMult: number;
  enemyDamageMult: number;
  xpGainMult: number;
  magnetRadiusMult: number;
  lootDropChanceMult: number;
}

export interface FloatingDamage {
  id: number;
  value: number;
  isCrit: boolean;
  x: number; // normalized screen 0..1
  y: number;
  color: string;
  createdAt: number;
}

export interface LootPickupToast {
  id: number;
  label: string;
  rarity: Rarity;
  createdAt: number;
}

export interface MinimapEntity {
  x: number;
  z: number;
  type: 'enemy' | 'warden' | 'loot' | 'crate' | 'portal';
}

export interface PlayerHudState {
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  xp: number;
  xpToNext: number;
  level: number;
  sector: number;
  scrap: number;
  kills: number;
  ammo: number;
  maxAmmo: number;
  isReloading: boolean;
  reloadProgress: number; // 0..1
  activeSlot: 'primary' | 'secondary';
  heldObjectName: string | null;
  interactPrompt: string | null;
  portalUnlocked: boolean;
  wardenAlive: boolean;
  wardenHpRatio: number;
  damageFlash: number; // 0..1
  hitMarker: 'none' | 'normal' | 'crit';
  playerX: number;
  playerZ: number;
  playerYaw: number;
  fps: number;
}

export interface DungeonRoom {
  id: number;
  gx: number;
  gz: number;
  gw: number;
  gh: number;
  cx: number;
  cz: number;
  type: 'start' | 'combat' | 'vault' | 'boss';
  cleared: boolean;
}

export interface DungeonData {
  gridWidth: number;
  gridHeight: number;
  tileSize: number;
  tiles: number[][]; // 0 = void/wall, 1 = floor
  explored: boolean[][];
  rooms: DungeonRoom[];
  spawnWorld: { x: number; z: number };
  portalWorld: { x: number; z: number };
}
