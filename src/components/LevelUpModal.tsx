import { useEffect } from 'react';
import { Cpu, Flame, Heart, Magnet, Orbit, Shield, Sparkles, Wind, Zap } from 'lucide-react';
import { SkillDefinition, SkillId } from '../game/types';

interface LevelUpModalProps {
  level: number;
  choices: { skill: SkillDefinition; nextLevel: number }[];
  onSelect: (id: SkillId) => void;
}

function getSkillIcon(id: SkillId) {
  switch (id) {
    case 'drone':
      return Cpu;
    case 'blades':
      return Orbit;
    case 'arc':
      return Zap;
    case 'multishot':
      return Sparkles;
    case 'fireRate':
      return Flame;
    case 'damage':
      return Flame;
    case 'speed':
      return Wind;
    case 'magnet':
      return Magnet;
    case 'vitality':
      return Shield;
    case 'vampiric':
      return Heart;
  }
}

export function LevelUpModal({ level, choices, onSelect }: LevelUpModalProps) {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === '1' && choices[0]) onSelect(choices[0].skill.id);
      if (e.key === '2' && choices[1]) onSelect(choices[1].skill.id);
      if (e.key === '3' && choices[2]) onSelect(choices[2].skill.id);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [choices, onSelect]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
      <div className="w-full max-w-4xl bg-[#0F131C] border border-white/15 rounded-xl p-6 md:p-8 shadow-2xl">
        <div className="text-center mb-6">
          <div className="text-xs font-mono-num text-amber-400 tracking-wide mb-1">
            Level {level} Reached
          </div>
          <h2 className="font-display text-2xl md:text-3xl font-bold text-slate-100">
            Select Combat Augment
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Choose one randomized upgrade to integrate into your combat rig (or press 1, 2, 3).
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {choices.map(({ skill, nextLevel }, index) => {
            const Icon = getSkillIcon(skill.id);
            return (
              <button
                key={skill.id}
                onClick={() => onSelect(skill.id)}
                className="group flex flex-col justify-between text-left p-5 rounded-xl bg-[#151B28] border border-white/10 hover:border-amber-400/70 hover:bg-[#192131] transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-3">
                    <span>
                      {skill.category} · Lv {nextLevel}/{skill.maxLevel}
                    </span>
                    <span className="font-mono-num text-slate-500">[{index + 1}]</span>
                  </div>

                  <div
                    className="w-11 h-11 rounded-lg flex items-center justify-center mb-3.5 border border-white/10"
                    style={{ backgroundColor: `${skill.accentColor}1F` }}
                  >
                    <Icon className="w-5 h-5" style={{ color: skill.accentColor }} />
                  </div>

                  <h3 className="font-display text-lg font-bold text-slate-100 group-hover:text-amber-300 transition-colors">
                    {skill.name}
                  </h3>

                  <p className="text-sm text-slate-300 leading-relaxed mt-2">
                    {skill.description(nextLevel)}
                  </p>
                </div>

                <div className="mt-5 pt-3 border-t border-white/10 flex items-center justify-between text-xs font-semibold text-amber-400">
                  <span>{nextLevel === 1 ? 'Unlock Skill' : `Upgrade to Lv ${nextLevel}`}</span>
                  <span className="opacity-0 group-hover:opacity-100 transition-opacity">
                    Select →
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
