import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Heart,
  Package,
  Pause,
  RotateCcw,
  Shield,
  Sliders,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DevPanel } from './components/DevPanel';
import { InventoryModal } from './components/InventoryModal';
import { LevelUpModal } from './components/LevelUpModal';
import { Minimap } from './components/Minimap';
import { soundEngine } from './game/audio';
import { BabylonGameEngine, DEFAULT_DEV_CONFIG } from './game/BabylonGameEngine';
import { createStarterWeapon, RARITY_COLORS, rollLevelUpChoices, SKILL_CATALOG } from './game/loot';
import {
  DevConfig,
  DungeonData,
  EquippedLoadout,
  FloatingDamage,
  GamePhase,
  InventoryItem,
  LootPickupToast,
  MinimapEntity,
  PlayerHudState,
  SkillDefinition,
  SkillId,
} from './game/types';

const INITIAL_HUD: PlayerHudState = {
  hp: 100,
  maxHp: 100,
  shield: 40,
  maxShield: 40,
  xp: 0,
  xpToNext: 45,
  level: 1,
  sector: 1,
  scrap: 30,
  kills: 0,
  ammo: 30,
  maxAmmo: 30,
  isReloading: false,
  reloadProgress: 1,
  activeSlot: 'primary',
  heldObjectName: null,
  interactPrompt: null,
  portalUnlocked: false,
  wardenAlive: true,
  wardenHpRatio: 1,
  damageFlash: 0,
  hitMarker: 'none',
  playerX: 0,
  playerZ: 0,
  playerYaw: 0,
  fps: 60,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<BabylonGameEngine | null>(null);

  const [phase, setPhase] = useState<GamePhase>('title');
  const [hud, setHud] = useState<PlayerHudState>(INITIAL_HUD);
  const [minimapEntities, setMinimapEntities] = useState<MinimapEntity[]>([]);
  const [dungeon, setDungeon] = useState<DungeonData | null>(null);
  const [loadout, setLoadout] = useState<EquippedLoadout>({
    primary: createStarterWeapon(),
    secondary: null,
    armor: null,
    mod: null,
  });
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [floatingDamages, setFloatingDamages] = useState<FloatingDamage[]>([]);
  const [toasts, setToasts] = useState<LootPickupToast[]>([]);
  const [levelUpChoices, setLevelUpChoices] = useState<
    { skill: SkillDefinition; nextLevel: number }[]
  >([]);
  const [muted, setMuted] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [isPointerLocked, setIsPointerLocked] = useState(false);
  const [devConfig, setDevConfig] = useState<DevConfig>({ ...DEFAULT_DEV_CONFIG });

  useEffect(() => {
    const onLockChange = () => {
      setIsPointerLocked(document.pointerLockElement === canvasRef.current);
    };
    document.addEventListener('pointerlockchange', onLockChange);
    return () => document.removeEventListener('pointerlockchange', onLockChange);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const game = new BabylonGameEngine(canvas, {
      onHudUpdate: (nextHud, minimap, nextDungeon) => {
        setHud(nextHud);
        setMinimapEntities(minimap);
        setDungeon(nextDungeon);
      },
      onFloatingDamage: (dmg) => {
        setFloatingDamages((prev) => [...prev.slice(-14), dmg]);
      },
      onLootToast: (toast) => {
        setToasts((prev) => [...prev.slice(-3), toast]);
      },
      onInventoryChange: (nextLoadout, nextInv) => {
        setLoadout(nextLoadout);
        setInventory(nextInv);
      },
      onLevelUp: () => {
        const currentSkills = engineRef.current?.getActiveSkillsSnapshot() ?? [];
        const choices = rollLevelUpChoices(currentSkills, 3);
        if (choices.length === 0) {
          engineRef.current?.resumeGame();
        } else {
          setLevelUpChoices(choices);
        }
      },
      onPhaseChange: (nextPhase) => {
        setPhase(nextPhase);
      },
      onWebGLContextLost: (lost) => {
        setContextLost(lost);
      },
    });

    engineRef.current = game;
    return () => {
      game.dispose();
      engineRef.current = null;
    };
  }, []);

  // Prune expired floating damage numbers and loot toasts
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = performance.now();
      setFloatingDamages((prev) => prev.filter((d) => now - d.createdAt < 650));
      setToasts((prev) => prev.filter((t) => now - t.createdAt < 3400));
    }, 100);
    return () => window.clearInterval(timer);
  }, []);

  const handleStartRun = useCallback(() => {
    setFloatingDamages([]);
    setToasts([]);
    engineRef.current?.startNewRun();
  }, []);

  const handleToggleMute = useCallback(() => {
    const next = !muted;
    soundEngine.muted = next;
    setMuted(next);
  }, [muted]);

  const handleSelectSkill = useCallback((skillId: SkillId) => {
    engineRef.current?.applySkillUpgrade(skillId);
  }, []);

  const handleDevConfigChange = useCallback((partial: Partial<DevConfig>) => {
    setDevConfig((prev) => ({ ...prev, ...partial }));
    engineRef.current?.updateDevConfig(partial);
  }, []);

  const handleResetDevConfig = useCallback(() => {
    setDevConfig({ ...DEFAULT_DEV_CONFIG });
    engineRef.current?.resetDevConfig();
  }, []);

  const activeWeapon =
    hud.activeSlot === 'secondary' && loadout.secondary
      ? loadout.secondary
      : loadout.primary;

  const activeSkills = engineRef.current?.getActiveSkillsSnapshot() ?? [];

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0B0E14]">
      {/* Babylon.js Full-Viewport 3D Canvas */}
      <canvas
        ref={canvasRef}
        className="w-full h-full block outline-none"
      />

      {/* WebGL Context Lost Fallback */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0E14]/95 p-6">
          <div className="max-w-md text-center p-6 rounded-xl bg-[#151B28] border border-white/10">
            <h2 className="font-display text-xl font-bold text-slate-100">
              Graphics Context Suspended
            </h2>
            <p className="text-sm text-slate-400 mt-2">
              The WebGL rendering context was interrupted by the browser. Reload the page to restore the 3D viewport.
            </p>
          </div>
        </div>
      )}

      {/* Damage Flash Vignette */}
      {phase === 'playing' && hud.damageFlash > 0 && (
        <div
          className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-75"
          style={{
            opacity: hud.damageFlash * 0.55,
            background:
              'radial-gradient(circle at center, transparent 48%, rgba(239, 68, 68, 0.8) 100%)',
          }}
        />
      )}

      {/* Floating 3D->2D Damage Numbers */}
      {phase === 'playing' && (
        <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
          {floatingDamages.map((d) => {
            const age = Math.min(1, (performance.now() - d.createdAt) / 650);
            return (
              <div
                key={d.id}
                className={`absolute font-mono-num font-bold -translate-x-1/2 -translate-y-1/2 ${
                  d.isCrit ? 'text-lg' : 'text-sm'
                }`}
                style={{
                  left: `${d.x * 100}%`,
                  top: `${(d.y - age * 0.045) * 100}%`,
                  color: d.color,
                  opacity: 1 - age,
                  textShadow: '0 2px 6px rgba(0,0,0,0.9)',
                }}
              >
                {d.value}
                {d.isCrit ? '!' : ''}
              </div>
            );
          })}
        </div>
      )}

      {/* Playing HUD */}
      {phase === 'playing' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 md:p-5">
          {/* Top Row */}
          <div className="flex items-start justify-between gap-4">
            {/* Top-Left: Vitals, XP & Skills */}
            <div className="w-72 space-y-2.5">
              <div className="bg-[#0B0E14]/85 backdrop-blur-md border border-white/10 rounded-lg p-3.5 shadow-xl space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-display font-bold text-slate-100 text-sm">
                    Level {hud.level}
                  </span>
                  <span className="font-mono-num text-slate-400">
                    Kills {hud.kills} · Scrap {hud.scrap}
                  </span>
                </div>

                {/* Shield Bar */}
                <div>
                  <div className="flex items-center justify-between text-[11px] font-mono-num text-cyan-300 mb-1">
                    <span className="flex items-center gap-1">
                      <Shield className="w-3 h-3" /> Shield
                    </span>
                    <span>
                      {hud.shield}/{hud.maxShield}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-cyan-400 transition-all duration-100"
                      style={{
                        width: `${hud.maxShield > 0 ? (hud.shield / hud.maxShield) * 100 : 0}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Health Bar */}
                <div>
                  <div className="flex items-center justify-between text-[11px] font-mono-num text-rose-300 mb-1">
                    <span className="flex items-center gap-1">
                      <Heart className="w-3 h-3" /> Integrity
                    </span>
                    <span>
                      {hud.hp}/{hud.maxHp}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-rose-500 transition-all duration-100"
                      style={{ width: `${(hud.hp / hud.maxHp) * 100}%` }}
                    />
                  </div>
                </div>

                {/* XP Bar */}
                <div>
                  <div className="flex items-center justify-between text-[11px] font-mono-num text-emerald-300 mb-1">
                    <span>Experience</span>
                    <span>
                      {hud.xp}/{hud.xpToNext}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-150"
                      style={{ width: `${Math.min(100, (hud.xp / hud.xpToNext) * 100)}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Active Skills Summary */}
              {activeSkills.length > 0 && (
                <div className="bg-[#0B0E14]/80 backdrop-blur-md border border-white/10 rounded-lg px-3 py-2 flex flex-wrap gap-x-3 gap-y-1">
                  {activeSkills.map((s) => {
                    const def = SKILL_CATALOG.find((d) => d.id === s.id);
                    if (!def) return null;
                    return (
                      <span
                        key={s.id}
                        className="text-[11px] font-mono-num text-slate-300"
                      >
                        <span style={{ color: def.accentColor }}>{def.name}</span>{' '}
                        <span className="text-slate-400">Lv{s.level}</span>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Top-Center: Warden Boss Bar */}
            {hud.wardenAlive && (
              <div className="hidden md:block w-80 bg-[#0B0E14]/85 backdrop-blur-md border border-white/10 rounded-lg px-4 py-2.5 shadow-xl">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-display font-semibold text-amber-400">
                    Sector {hud.sector} Warden
                  </span>
                  <span className="font-mono-num text-slate-400">
                    {Math.ceil(hud.wardenHpRatio * 100)}%
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-amber-500 transition-all duration-100"
                    style={{ width: `${hud.wardenHpRatio * 100}%` }}
                  />
                </div>
              </div>
            )}

            {/* Top-Right: Minimap & Quick Actions */}
            <div className="flex flex-col items-end gap-2">
              <Minimap
                dungeon={dungeon}
                entities={minimapEntities}
                playerX={hud.playerX}
                playerZ={hud.playerZ}
                playerYaw={hud.playerYaw}
                sector={hud.sector}
                portalUnlocked={hud.portalUnlocked}
              />
              <div className="pointer-events-auto flex items-center gap-1.5">
                <button
                  onClick={() => engineRef.current?.setPhase('inventory')}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#0B0E14]/85 hover:bg-slate-800 text-slate-200 border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Package className="w-3.5 h-3.5 text-amber-400" />
                  <span>Inventory</span>
                </button>
                <button
                  onClick={() => engineRef.current?.setPhase('devtools')}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#0B0E14]/85 hover:bg-slate-800 text-slate-200 border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title="Open Developer Panel (` or F9)"
                >
                  <Sliders className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Dev</span>
                </button>
                <button
                  onClick={handleToggleMute}
                  className="p-1.5 bg-[#0B0E14]/85 hover:bg-slate-800 text-slate-200 border border-white/10 rounded-lg transition-colors cursor-pointer"
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                >
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <button
                  onClick={() => engineRef.current?.setPhase('paused')}
                  className="p-1.5 bg-[#0B0E14]/85 hover:bg-slate-800 text-slate-200 border border-white/10 rounded-lg transition-colors cursor-pointer"
                  aria-label="Pause game"
                >
                  <Pause className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Center Crosshair & Prompts */}
          <div className="fixed inset-0 pointer-events-none flex items-center justify-center">
            <div className="relative flex items-center justify-center">
              {/* Reticle */}
              <div className="w-1.5 h-1.5 rounded-full bg-white/90 shadow" />
              <div className="absolute w-5 h-[1px] bg-white/45 -left-6" />
              <div className="absolute w-5 h-[1px] bg-white/45 -right-6" />
              <div className="absolute h-5 w-[1px] bg-white/45 -top-6" />
              <div className="absolute h-5 w-[1px] bg-white/45 -bottom-6" />

              {/* Hitmarker */}
              {hud.hitMarker !== 'none' && (
                <div
                  className={`absolute w-6 h-6 rotate-45 border-2 ${
                    hud.hitMarker === 'crit' ? 'border-amber-400 scale-125' : 'border-white'
                  } opacity-90`}
                />
              )}
            </div>

            {/* Pointer Lock Reminder or Interact Prompt */}
            <div className="absolute top-[58%] flex flex-col items-center gap-2">
              {!isPointerLocked && (
                <div className="px-4 py-2 rounded-lg bg-[#0B0E14]/90 border border-amber-500/40 text-xs font-medium text-amber-300 shadow-lg">
                  Click viewport to lock mouse aim
                </div>
              )}
              {hud.interactPrompt && (
                <div className="px-4 py-2 rounded-lg bg-[#0B0E14]/90 border border-cyan-500/40 text-xs font-medium text-cyan-200 shadow-lg">
                  {hud.interactPrompt}
                </div>
              )}
            </div>
          </div>

          {/* Bottom Row */}
          <div className="flex items-end justify-between gap-4">
            {/* Bottom-Left: Loot Pickup Toasts */}
            <div className="w-72 space-y-1.5">
              {toasts.map((t) => {
                const rStyle = RARITY_COLORS[t.rarity];
                return (
                  <div
                    key={t.id}
                    className={`px-3 py-2 rounded-lg bg-[#0B0E14]/88 backdrop-blur-md border ${rStyle.border} text-xs shadow-lg`}
                  >
                    <span className={`font-semibold ${rStyle.text}`}>{t.label}</span>
                  </div>
                );
              })}
            </div>

            {/* Bottom-Center: Discreet Controls Helper */}
            <div className="hidden lg:flex items-center gap-3 px-3.5 py-1.5 rounded-lg bg-[#0B0E14]/75 backdrop-blur-sm border border-white/10 text-[11px] text-slate-400">
              <span>WASD Move</span>
              <span aria-hidden="true">·</span>
              <span>Click Shoot</span>
              <span aria-hidden="true">·</span>
              <span>R Reload</span>
              <span aria-hidden="true">·</span>
              <span>F Grab/Throw</span>
              <span aria-hidden="true">·</span>
              <span>E Interact</span>
              <span aria-hidden="true">·</span>
              <span>Tab Inventory</span>
              <span aria-hidden="true">·</span>
              <span>` Dev Panel</span>
            </div>

            {/* Bottom-Right: Weapon & Ammo */}
            <div className="w-72 bg-[#0B0E14]/85 backdrop-blur-md border border-white/10 rounded-lg p-3.5 shadow-xl">
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                <span>
                  {activeWeapon.rarity} · {activeWeapon.archetype}
                  {activeWeapon.affix !== 'None' ? ` · ${activeWeapon.affix}` : ''}
                </span>
                <span className="font-mono-num">
                  [1]{hud.activeSlot === 'primary' ? '*' : ''}{' '}
                  {loadout.secondary ? `[2]${hud.activeSlot === 'secondary' ? '*' : ''}` : ''}
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-2">
                <span className={`font-display font-bold text-sm truncate ${RARITY_COLORS[activeWeapon.rarity].text}`}>
                  {activeWeapon.name}
                </span>
                <div className="font-mono-num text-xl font-bold text-slate-100 shrink-0">
                  {hud.ammo}
                  <span className="text-xs text-slate-400 font-normal">/{hud.maxAmmo}</span>
                </div>
              </div>

              {hud.isReloading && (
                <div className="mt-2">
                  <div className="h-1 w-full bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-400 transition-all duration-75"
                      style={{ width: `${hud.reloadProgress * 100}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Title / Deployment Screen */}
      {phase === 'title' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0B0E14]/65 backdrop-blur-sm p-6">
          <div className="w-full max-w-2xl bg-[#0F131C]/95 border border-white/15 rounded-2xl p-8 md:p-10 shadow-2xl">
            <div className="text-xs font-mono-num text-amber-400 tracking-wide mb-2">
              First-Person Loot and Shoot
            </div>
            <h1 className="font-display text-4xl md:text-5xl font-bold text-slate-100 tracking-tight">
              Iron Vault
            </h1>
            <p className="text-slate-300 text-base leading-relaxed mt-3 max-w-xl">
              Explore procedurally generated industrial sectors, hurl pressurized physics canisters into hostile squads, salvage randomized weapons and armor, and draft auto-firing augments as you level up.
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-6 py-5 border-y border-white/10 text-xs">
              <div>
                <div className="font-mono-num text-slate-200 font-semibold">WASD + Space</div>
                <div className="text-slate-400 mt-0.5">Move, sprint (Shift), jump</div>
              </div>
              <div>
                <div className="font-mono-num text-slate-200 font-semibold">Mouse + Left Click</div>
                <div className="text-slate-400 mt-0.5">Aim and fire equipped weapon</div>
              </div>
              <div>
                <div className="font-mono-num text-slate-200 font-semibold">F Key</div>
                <div className="text-slate-400 mt-0.5">Grab and throw crates or barrels</div>
              </div>
              <div>
                <div className="font-mono-num text-slate-200 font-semibold">E Key</div>
                <div className="text-slate-400 mt-0.5">Open vault chests and portal</div>
              </div>
              <div>
                <div className="font-mono-num text-slate-200 font-semibold">Tab or I</div>
                <div className="text-slate-400 mt-0.5">Manage gear and salvage</div>
              </div>
              <div>
                <div className="font-mono-num text-slate-200 font-semibold">R / 1 / 2</div>
                <div className="text-slate-400 mt-0.5">Reload and swap weapons</div>
              </div>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-4">
              <button
                onClick={handleStartRun}
                className="flex items-center gap-2 px-7 py-3.5 text-sm font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-lg"
              >
                <Crosshair className="w-4 h-4" />
                <span>Deploy to Sector 1</span>
              </button>
              <button
                onClick={handleToggleMute}
                className="flex items-center gap-2 px-4 py-3.5 text-sm font-medium bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                <span>{muted ? 'Audio Muted' : 'Audio Enabled'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inventory Modal */}
      {phase === 'inventory' && (
        <InventoryModal
          loadout={loadout}
          inventory={inventory}
          activeSlot={hud.activeSlot}
          scrap={hud.scrap}
          hp={hud.hp}
          maxHp={hud.maxHp}
          shield={hud.shield}
          maxShield={hud.maxShield}
          onEquip={(id) => engineRef.current?.equipItem(id)}
          onSalvage={(id) => engineRef.current?.salvageItem(id)}
          onUpgradeWeapon={() => engineRef.current?.upgradeActiveWeaponWithScrap()}
          onRepair={() => engineRef.current?.repairWithScrap()}
          onClose={() => engineRef.current?.resumeGame()}
        />
      )}

      {/* Vampire Survivors-style Level Up Modal */}
      {phase === 'levelup' && (
        <LevelUpModal
          level={hud.level}
          choices={levelUpChoices}
          onSelect={handleSelectSkill}
        />
      )}

      {/* Developer Side Panel */}
      {phase === 'devtools' && (
        <DevPanel
          config={devConfig}
          onChange={handleDevConfigChange}
          onReset={handleResetDevConfig}
          onTriggerLevelUp={() => engineRef.current?.devTriggerLevelUp()}
          onSpawnLoot={() => engineRef.current?.devSpawnLoot('Legendary')}
          onSpawnProp={(kind) => engineRef.current?.devSpawnProp(kind)}
          onHealAndScrap={() => engineRef.current?.devHealAndScrap()}
          onNextSector={() => engineRef.current?.devNextSector()}
          onClose={() => engineRef.current?.resumeGame()}
        />
      )}

      {/* Pause Modal */}
      {phase === 'paused' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 backdrop-blur-md p-4">
          <div className="w-full max-w-sm bg-[#0F131C] border border-white/15 rounded-xl p-6 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-slate-100">
              Game Paused
            </h2>
            <p className="text-xs font-mono-num text-slate-400 mt-1">
              Sector {hud.sector} · Level {hud.level} · {hud.kills} Eliminations
            </p>
            <div className="mt-6 space-y-2.5">
              <button
                onClick={() => engineRef.current?.resumeGame()}
                className="w-full py-2.5 text-sm font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg transition-colors cursor-pointer"
              >
                Resume
              </button>
              <button
                onClick={() => engineRef.current?.setPhase('inventory')}
                className="w-full py-2.5 text-sm font-medium bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 rounded-lg transition-colors cursor-pointer"
              >
                Open Inventory
              </button>
              <button
                onClick={() => engineRef.current?.setPhase('devtools')}
                className="w-full py-2.5 text-sm font-medium bg-white/5 hover:bg-white/10 text-cyan-300 border border-white/10 rounded-lg transition-colors cursor-pointer"
              >
                Open Developer Panel
              </button>
              <button
                onClick={handleStartRun}
                className="w-full py-2.5 text-sm font-medium bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-200 border border-white/10 rounded-lg transition-colors cursor-pointer"
              >
                Restart Run
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Modal */}
      {phase === 'gameover' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
          <div className="w-full max-w-md bg-[#0F131C] border border-rose-500/40 rounded-xl p-7 text-center shadow-2xl">
            <div className="text-xs font-mono-num text-rose-400 mb-1">
              Rig Integrity Depleted
            </div>
            <h2 className="font-display text-3xl font-bold text-slate-100">
              Run Terminated
            </h2>

            <div className="grid grid-cols-3 gap-3 my-6 py-4 border-y border-white/10 font-mono-num">
              <div>
                <div className="text-2xl font-bold text-amber-400">{hud.sector}</div>
                <div className="text-xs text-slate-400 mt-0.5">Sector</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-emerald-400">{hud.level}</div>
                <div className="text-xs text-slate-400 mt-0.5">Level</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-slate-100">{hud.kills}</div>
                <div className="text-xs text-slate-400 mt-0.5">Eliminations</div>
              </div>
            </div>

            <button
              onClick={handleStartRun}
              className="w-full flex items-center justify-center gap-2 py-3 text-sm font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Deploy Again</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
