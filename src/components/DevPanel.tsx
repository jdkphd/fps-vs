import {
  Box,
  Flame,
  Heart,
  PackagePlus,
  RotateCcw,
  SkipForward,
  Sliders,
  Sparkles,
  X,
} from 'lucide-react';
import { DevConfig } from '../game/types';

interface DevPanelProps {
  config: DevConfig;
  onChange: (partial: Partial<DevConfig>) => void;
  onReset: () => void;
  onTriggerLevelUp: () => void;
  onSpawnLoot: () => void;
  onSpawnProp: (kind: 'crate' | 'barrel') => void;
  onHealAndScrap: () => void;
  onNextSector: () => void;
  onClose: () => void;
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  formatValue: (v: number) => string;
  onChange: (v: number) => void;
}

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  formatValue,
  onChange,
}: SliderRowProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-300">{label}</span>
        <span className="font-mono-num text-amber-400 font-medium">
          {formatValue(value)}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-500"
      />
    </div>
  );
}

export function DevPanel({
  config,
  onChange,
  onReset,
  onTriggerLevelUp,
  onSpawnLoot,
  onSpawnProp,
  onHealAndScrap,
  onNextSector,
  onClose,
}: DevPanelProps) {
  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      {/* Subtle scrim over paused 3D scene; clicking resumes */}
      <div
        className="flex-1 bg-black/35 cursor-pointer"
        onClick={onClose}
        aria-label="Resume game"
      />

      {/* Right Side Drawer */}
      <aside className="w-full max-w-sm h-full bg-[#0F131C]/95 backdrop-blur-md border-l border-white/15 flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 bg-[#131926] flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-amber-400" />
              <h2 className="font-display text-base font-bold text-slate-100">
                Developer Panel
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Simulation paused · Press ` or Esc to resume
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={onReset}
              className="p-1.5 text-slate-300 hover:text-amber-400 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg transition-colors cursor-pointer"
              title="Reset to defaults"
              aria-label="Reset settings to defaults"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onClose}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Resume</span>
            </button>
          </div>
        </div>

        {/* Controls Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          {/* Physics & Movement */}
          <section className="space-y-3.5">
            <h3 className="font-display text-xs font-semibold text-slate-400 tracking-wide">
              Physics and Movement
            </h3>
            <SliderRow
              label="World Gravity"
              value={config.gravity}
              min={-36}
              max={-4}
              step={1}
              formatValue={(v) => `${v.toFixed(0)} m/s²`}
              onChange={(v) => onChange({ gravity: v })}
            />
            <SliderRow
              label="Player Move Speed"
              value={config.playerSpeedMult}
              min={0.5}
              max={3.0}
              step={0.1}
              formatValue={(v) => `${v.toFixed(1)}x`}
              onChange={(v) => onChange({ playerSpeedMult: v })}
            />
            <SliderRow
              label="Jump Impulse"
              value={config.jumpImpulse}
              min={4.0}
              max={18.0}
              step={0.5}
              formatValue={(v) => `${v.toFixed(1)}`}
              onChange={(v) => onChange({ jumpImpulse: v })}
            />
            <SliderRow
              label="Physics Throw Force"
              value={config.throwForceMult}
              min={0.5}
              max={4.0}
              step={0.25}
              formatValue={(v) => `${v.toFixed(2)}x`}
              onChange={(v) => onChange({ throwForceMult: v })}
            />
          </section>

          {/* Combat & Weapons */}
          <section className="pt-4 border-t border-white/10 space-y-3.5">
            <h3 className="font-display text-xs font-semibold text-slate-400 tracking-wide">
              Combat and Weapons
            </h3>
            <SliderRow
              label="Weapon & Skill Damage"
              value={config.damageMult}
              min={0.25}
              max={5.0}
              step={0.25}
              formatValue={(v) => `${v.toFixed(2)}x`}
              onChange={(v) => onChange({ damageMult: v })}
            />
            <SliderRow
              label="Fire Rate Multiplier"
              value={config.fireRateMult}
              min={0.5}
              max={4.0}
              step={0.1}
              formatValue={(v) => `${v.toFixed(1)}x`}
              onChange={(v) => onChange({ fireRateMult: v })}
            />
            <SliderRow
              label="Explosion Radius"
              value={config.explosionRadiusMult}
              min={0.5}
              max={3.0}
              step={0.1}
              formatValue={(v) => `${v.toFixed(1)}x`}
              onChange={(v) => onChange({ explosionRadiusMult: v })}
            />
            <label className="flex items-center justify-between py-1.5 cursor-pointer">
              <span className="text-xs text-slate-200">Infinite Magazine Ammo</span>
              <input
                type="checkbox"
                checked={config.infiniteAmmo}
                onChange={(e) => onChange({ infiniteAmmo: e.target.checked })}
                className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
              />
            </label>
          </section>

          {/* Enemies & Progression */}
          <section className="pt-4 border-t border-white/10 space-y-3.5">
            <h3 className="font-display text-xs font-semibold text-slate-400 tracking-wide">
              Enemies and Progression
            </h3>
            <SliderRow
              label="Enemy Speed"
              value={config.enemySpeedMult}
              min={0.1}
              max={2.5}
              step={0.1}
              formatValue={(v) => `${v.toFixed(1)}x`}
              onChange={(v) => onChange({ enemySpeedMult: v })}
            />
            <SliderRow
              label="Enemy Damage (0 = Invincible)"
              value={config.enemyDamageMult}
              min={0}
              max={3.0}
              step={0.25}
              formatValue={(v) => `${v.toFixed(2)}x`}
              onChange={(v) => onChange({ enemyDamageMult: v })}
            />
            <SliderRow
              label="XP Gain Multiplier"
              value={config.xpGainMult}
              min={0.5}
              max={5.0}
              step={0.25}
              formatValue={(v) => `${v.toFixed(2)}x`}
              onChange={(v) => onChange({ xpGainMult: v })}
            />
            <SliderRow
              label="Vacuum Magnet Range"
              value={config.magnetRadiusMult}
              min={0.5}
              max={5.0}
              step={0.25}
              formatValue={(v) => `${v.toFixed(2)}x`}
              onChange={(v) => onChange({ magnetRadiusMult: v })}
            />
            <SliderRow
              label="Loot Drop Chance"
              value={config.lootDropChanceMult}
              min={0.5}
              max={3.0}
              step={0.25}
              formatValue={(v) => `${v.toFixed(2)}x`}
              onChange={(v) => onChange({ lootDropChanceMult: v })}
            />
          </section>

          {/* Sandbox Triggers */}
          <section className="pt-4 border-t border-white/10 space-y-2.5">
            <h3 className="font-display text-xs font-semibold text-slate-400 tracking-wide">
              Sandbox Actions
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={onTriggerLevelUp}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#151B28] hover:bg-[#1C2436] text-emerald-300 border border-white/10 rounded-lg transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Level Up</span>
              </button>
              <button
                onClick={onSpawnLoot}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#151B28] hover:bg-[#1C2436] text-amber-300 border border-white/10 rounded-lg transition-colors cursor-pointer"
              >
                <PackagePlus className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Legendary Drop</span>
              </button>
              <button
                onClick={() => onSpawnProp('barrel')}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#151B28] hover:bg-[#1C2436] text-rose-300 border border-white/10 rounded-lg transition-colors cursor-pointer"
              >
                <Flame className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Spawn Barrel</span>
              </button>
              <button
                onClick={() => onSpawnProp('crate')}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#151B28] hover:bg-[#1C2436] text-slate-200 border border-white/10 rounded-lg transition-colors cursor-pointer"
              >
                <Box className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Spawn Crate</span>
              </button>
              <button
                onClick={onHealAndScrap}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#151B28] hover:bg-[#1C2436] text-cyan-300 border border-white/10 rounded-lg transition-colors cursor-pointer"
              >
                <Heart className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Heal + 100 Scrap</span>
              </button>
              <button
                onClick={onNextSector}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#151B28] hover:bg-[#1C2436] text-purple-300 border border-white/10 rounded-lg transition-colors cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Next Sector</span>
              </button>
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
}
