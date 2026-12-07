import { useEffect, useRef } from 'react';
import { DungeonData, MinimapEntity } from '../game/types';

interface MinimapProps {
  dungeon: DungeonData | null;
  entities: MinimapEntity[];
  playerX: number;
  playerZ: number;
  playerYaw: number;
  sector: number;
  portalUnlocked: boolean;
}

export function Minimap({
  dungeon,
  entities,
  playerX,
  playerZ,
  playerYaw,
  sector,
  portalUnlocked,
}: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !dungeon) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    ctx.clearRect(0, 0, size, size);

    // Background
    ctx.fillStyle = '#090C11';
    ctx.fillRect(0, 0, size, size);

    const tilePx = size / dungeon.gridWidth;

    // Draw explored floor tiles
    for (let z = 0; z < dungeon.gridHeight; z++) {
      for (let x = 0; x < dungeon.gridWidth; x++) {
        if (dungeon.tiles[z][x] === 1 && dungeon.explored[z][x]) {
          ctx.fillStyle = '#1E293B';
          ctx.fillRect(
            x * tilePx,
            size - (z + 1) * tilePx,
            Math.ceil(tilePx),
            Math.ceil(tilePx)
          );
        }
      }
    }

    // Draw entities
    for (const ent of entities) {
      const gx = ent.x / dungeon.tileSize;
      const gz = ent.z / dungeon.tileSize;
      const tx = Math.floor(gx);
      const tz = Math.floor(gz);
      const isExplored =
        tx >= 0 &&
        tx < dungeon.gridWidth &&
        tz >= 0 &&
        tz < dungeon.gridHeight &&
        dungeon.explored[tz][tx];

      if (!isExplored && ent.type !== 'portal' && ent.type !== 'warden') continue;

      const px = gx * tilePx;
      const py = size - gz * tilePx;

      if (ent.type === 'portal') {
        ctx.strokeStyle = portalUnlocked ? '#06B6D4' : '#EF4444';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, 4.5, 0, Math.PI * 2);
        ctx.stroke();
      } else if (ent.type === 'warden') {
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.arc(px, py, 3.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (ent.type === 'enemy') {
        ctx.fillStyle = '#EF4444';
        ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
      } else if (ent.type === 'loot') {
        ctx.fillStyle = '#22D3EE';
        ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
      }
    }

    // Draw player arrow
    const pgx = (playerX / dungeon.tileSize) * tilePx;
    const pgy = size - (playerZ / dungeon.tileSize) * tilePx;

    ctx.save();
    ctx.translate(pgx, pgy);
    ctx.rotate(playerYaw);
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(3.5, 4);
    ctx.lineTo(0, 2);
    ctx.lineTo(-3.5, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }, [dungeon, entities, playerX, playerZ, playerYaw, portalUnlocked]);

  return (
    <div className="bg-[#0B0E14]/85 backdrop-blur-md border border-white/10 rounded-lg p-2.5 shadow-xl">
      <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5 px-0.5">
        <span className="font-display font-semibold text-slate-200 tracking-wide">
          Sector {sector} Radar
        </span>
        <span className="font-mono-num text-[11px]">
          {portalUnlocked ? 'Portal Open' : 'Boss Active'}
        </span>
      </div>
      <canvas
        ref={canvasRef}
        width={156}
        height={156}
        className="rounded border border-white/10 block"
      />
    </div>
  );
}
