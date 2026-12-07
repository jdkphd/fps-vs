import { useState } from 'react';
import { Crosshair, Package, Shield, Trash2, Wrench, X, Zap } from 'lucide-react';
import { RARITY_COLORS } from '../game/loot';
import {
  EquippedLoadout,
  GearItem,
  InventoryItem,
  WeaponItem,
} from '../game/types';

interface InventoryModalProps {
  loadout: EquippedLoadout;
  inventory: InventoryItem[];
  activeSlot: 'primary' | 'secondary';
  scrap: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  onEquip: (id: string) => void;
  onSalvage: (id: string) => void;
  onUpgradeWeapon: () => void;
  onRepair: () => void;
  onClose: () => void;
}

type FilterTab = 'all' | 'weapon' | 'gear' | 'consumable';

export function InventoryModal({
  loadout,
  inventory,
  activeSlot,
  scrap,
  hp,
  maxHp,
  shield,
  maxShield,
  onEquip,
  onSalvage,
  onUpgradeWeapon,
  onRepair,
  onClose,
}: InventoryModalProps) {
  const [filter, setFilter] = useState<FilterTab>('all');

  const filteredItems = inventory.filter((item) => {
    if (filter === 'all') return true;
    return item.kind === filter;
  });

  const activeWeapon =
    activeSlot === 'secondary' && loadout.secondary ? loadout.secondary : loadout.primary;

  const renderWeaponStats = (w: WeaponItem, compareTo?: WeaponItem | null) => {
    const dmgDiff = compareTo ? w.damage - compareTo.damage : 0;
    return (
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs font-mono-num text-slate-300 mt-2">
        <div className="flex justify-between">
          <span className="text-slate-400">Damage</span>
          <span>
            {w.damage * w.pellets}
            {compareTo && dmgDiff !== 0 && (
              <span className={dmgDiff > 0 ? 'text-emerald-400 ml-1' : 'text-rose-400 ml-1'}>
                ({dmgDiff > 0 ? `+${dmgDiff}` : dmgDiff})
              </span>
            )}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-400">Rate</span>
          <span>{w.fireRate}/s</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-400">Mag</span>
          <span>{w.magSize}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-400">Crit</span>
          <span>{Math.round(w.critChance * 100)}%</span>
        </div>
      </div>
    );
  };

  const renderGearStats = (g: GearItem) => (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-mono-num text-slate-300 mt-2">
      {g.bonusHp > 0 && <span>+{g.bonusHp} HP</span>}
      {g.bonusArmor > 0 && <span>+{Math.round(g.bonusArmor * 100)}% Armor</span>}
      {g.bonusDamage > 0 && <span>+{Math.round(g.bonusDamage * 100)}% DMG</span>}
      {g.bonusSpeed > 0 && <span>+{Math.round(g.bonusSpeed * 100)}% Speed</span>}
      {g.bonusCrit > 0 && <span>+{Math.round(g.bonusCrit * 100)}% Crit</span>}
      {g.bonusMagnet > 0 && <span>+{g.bonusMagnet}m Magnet</span>}
    </div>
  );

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
      <div className="w-full max-w-5xl max-h-[88vh] bg-[#0F131C] border border-white/10 rounded-xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#131926]">
          <div className="flex items-center gap-6">
            <h2 className="font-display text-xl font-bold text-slate-100">
              Loadout and Backpack
            </h2>
            <div className="flex items-center gap-3 text-xs text-slate-400 font-mono-num">
              <span>Scrap: <strong className="text-amber-400">{scrap}</strong></span>
              <span aria-hidden="true">·</span>
              <span>HP: <strong className="text-slate-200">{hp}/{maxHp}</strong></span>
              <span aria-hidden="true">·</span>
              <span>Shield: <strong className="text-cyan-400">{shield}/{maxShield}</strong></span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Resume</span>
          </button>
        </div>

        {/* Main Body */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left Column: Equipped Loadout & Fabrication */}
          <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-white/10 p-5 overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-300">
                Equipped Gear
              </h3>
              <span className="text-xs text-slate-500">Press 1 or 2 in combat to swap</span>
            </div>

            {/* Primary Weapon */}
            <div className={`p-3.5 rounded-lg border ${RARITY_COLORS[loadout.primary.rarity].border} bg-[#151B28]`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-slate-400">
                  Primary · {loadout.primary.rarity} · Lv {loadout.primary.level}
                </span>
                {activeSlot === 'primary' && (
                  <span className="text-[11px] font-medium text-amber-400">Active</span>
                )}
              </div>
              <div className={`font-display font-semibold text-sm mt-0.5 ${RARITY_COLORS[loadout.primary.rarity].text}`}>
                {loadout.primary.name}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                {loadout.primary.archetype}
                {loadout.primary.affix !== 'None' ? ` · ${loadout.primary.affix} Rounds` : ''}
              </div>
              {renderWeaponStats(loadout.primary)}
            </div>

            {/* Secondary Weapon */}
            <div className={`p-3.5 rounded-lg border ${loadout.secondary ? RARITY_COLORS[loadout.secondary.rarity].border : 'border-white/10'} bg-[#151B28]`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-slate-400">
                  Secondary {loadout.secondary ? `· ${loadout.secondary.rarity} · Lv ${loadout.secondary.level}` : ''}
                </span>
                {activeSlot === 'secondary' && loadout.secondary && (
                  <span className="text-[11px] font-medium text-amber-400">Active</span>
                )}
              </div>
              {loadout.secondary ? (
                <>
                  <div className={`font-display font-semibold text-sm mt-0.5 ${RARITY_COLORS[loadout.secondary.rarity].text}`}>
                    {loadout.secondary.name}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {loadout.secondary.archetype}
                    {loadout.secondary.affix !== 'None' ? ` · ${loadout.secondary.affix} Rounds` : ''}
                  </div>
                  {renderWeaponStats(loadout.secondary)}
                </>
              ) : (
                <div className="text-xs text-slate-500 mt-1">Empty secondary slot</div>
              )}
            </div>

            {/* Armor & Mod */}
            <div className="grid grid-cols-2 gap-3">
              <div className={`p-3 rounded-lg border ${loadout.armor ? RARITY_COLORS[loadout.armor.rarity].border : 'border-white/10'} bg-[#151B28]`}>
                <div className="flex items-center gap-1.5 text-xs text-slate-400">
                  <Shield className="w-3.5 h-3.5" />
                  <span>Armor</span>
                </div>
                {loadout.armor ? (
                  <>
                    <div className={`font-display font-semibold text-xs mt-1 truncate ${RARITY_COLORS[loadout.armor.rarity].text}`}>
                      {loadout.armor.name}
                    </div>
                    {renderGearStats(loadout.armor)}
                  </>
                ) : (
                  <div className="text-xs text-slate-500 mt-1.5">None equipped</div>
                )}
              </div>

              <div className={`p-3 rounded-lg border ${loadout.mod ? RARITY_COLORS[loadout.mod.rarity].border : 'border-white/10'} bg-[#151B28]`}>
                <div className="flex items-center gap-1.5 text-xs text-slate-400">
                  <Zap className="w-3.5 h-3.5" />
                  <span>Core Mod</span>
                </div>
                {loadout.mod ? (
                  <>
                    <div className={`font-display font-semibold text-xs mt-1 truncate ${RARITY_COLORS[loadout.mod.rarity].text}`}>
                      {loadout.mod.name}
                    </div>
                    {renderGearStats(loadout.mod)}
                  </>
                ) : (
                  <div className="text-xs text-slate-500 mt-1.5">None equipped</div>
                )}
              </div>
            </div>

            {/* Field Workbench */}
            <div className="pt-3 border-t border-white/10 space-y-2.5">
              <h3 className="font-display text-sm font-semibold text-slate-300">
                Field Workbench
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={onUpgradeWeapon}
                  disabled={scrap < 40}
                  className="flex flex-col items-start p-3 rounded-lg border border-white/10 bg-[#151B28] hover:border-amber-500/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                    <Wrench className="w-3.5 h-3.5" />
                    <span>Tune Weapon</span>
                  </div>
                  <span className="text-[11px] text-slate-400 mt-1">
                    +15% DMG · 40 Scrap
                  </span>
                </button>
                <button
                  onClick={onRepair}
                  disabled={scrap < 25 || (hp >= maxHp && shield >= maxShield)}
                  className="flex flex-col items-start p-3 rounded-lg border border-white/10 bg-[#151B28] hover:border-cyan-500/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-400">
                    <Shield className="w-3.5 h-3.5" />
                    <span>Field Patch</span>
                  </div>
                  <span className="text-[11px] text-slate-400 mt-1">
                    +45 HP, +25 SH · 25 Scrap
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Backpack Items */}
          <div className="lg:col-span-7 p-5 flex flex-col overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-1 p-1 bg-[#151B28] border border-white/10 rounded-lg">
                {(['all', 'weapon', 'gear', 'consumable'] as FilterTab[]).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setFilter(tab)}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      filter === tab
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {tab === 'all'
                      ? `All (${inventory.length})`
                      : tab === 'weapon'
                      ? 'Weapons'
                      : tab === 'gear'
                      ? 'Gear'
                      : 'Consumables'}
                  </button>
                ))}
              </div>
              <span className="text-xs text-slate-400">
                Equips weapons into active slot ({activeSlot})
              </span>
            </div>

            {filteredItems.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-slate-500 py-12">
                <Package className="w-9 h-9 mb-2 opacity-50" />
                <p className="text-sm">No items in this category yet.</p>
                <p className="text-xs text-slate-600 mt-1">
                  Smash crates, open vault chests, or eliminate enemies to collect loot.
                </p>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 gap-3 content-start">
                {filteredItems.map((item) => {
                  const rStyle = RARITY_COLORS[item.rarity];
                  return (
                    <div
                      key={item.id}
                      className={`p-3.5 rounded-lg border ${rStyle.border} bg-[#151B28] flex flex-col justify-between`}
                    >
                      <div>
                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span>
                            {item.rarity} ·{' '}
                            {item.kind === 'weapon'
                              ? `${item.archetype} · Lv ${item.level}`
                              : item.kind === 'gear'
                              ? `${item.slot === 'armor' ? 'Armor' : 'Mod'} · Lv ${item.level}`
                              : 'Consumable'}
                          </span>
                          <span className="font-mono-num text-amber-400/90">
                            {item.scrapValue} Scrap
                          </span>
                        </div>

                        <div className={`font-display font-semibold text-sm mt-1 ${rStyle.text}`}>
                          {item.name}
                        </div>

                        {item.kind === 'weapon' && (
                          <>
                            {item.affix !== 'None' && (
                              <div className="text-xs text-cyan-300 mt-0.5">
                                {item.affix} Payload
                              </div>
                            )}
                            {renderWeaponStats(item, activeWeapon)}
                          </>
                        )}

                        {item.kind === 'gear' && renderGearStats(item)}

                        {item.kind === 'consumable' && (
                          <div className="text-xs font-mono-num text-emerald-400 mt-2">
                            {item.healAmount > 0 ? `Restores +${item.healAmount} HP` : ''}
                            {item.shieldAmount > 0 ? `Restores +${item.shieldAmount} Shield` : ''}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 mt-3 pt-2.5 border-t border-white/10">
                        <button
                          onClick={() => onEquip(item.id)}
                          className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Crosshair className="w-3.5 h-3.5" />
                          <span>{item.kind === 'consumable' ? 'Use' : 'Equip'}</span>
                        </button>
                        <button
                          onClick={() => onSalvage(item.id)}
                          className="flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 border border-white/10 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          title="Salvage into Scrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Salvage</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
