import { DungeonData, DungeonRoom } from './types';

export function generateProceduralDungeon(sector: number): DungeonData {
  const gridWidth = 42;
  const gridHeight = 42;
  const tileSize = 4.0;

  const tiles: number[][] = Array.from({ length: gridHeight }, () =>
    Array.from({ length: gridWidth }, () => 0)
  );
  const explored: boolean[][] = Array.from({ length: gridHeight }, () =>
    Array.from({ length: gridWidth }, () => false)
  );

  const rooms: DungeonRoom[] = [];
  const targetRooms = Math.min(9, 6 + Math.floor(sector / 2));

  const overlaps = (gx: number, gz: number, gw: number, gh: number): boolean => {
    for (const r of rooms) {
      if (
        gx - 2 < r.gx + r.gw &&
        gx + gw + 2 > r.gx &&
        gz - 2 < r.gz + r.gh &&
        gz + gh + 2 > r.gz
      ) {
        return true;
      }
    }
    return false;
  };

  for (let attempt = 0; attempt < 180 && rooms.length < targetRooms; attempt++) {
    const gw = 4 + Math.floor(Math.random() * 4); // 4..7 tiles (16..28m)
    const gh = 4 + Math.floor(Math.random() * 4);
    const gx = 2 + Math.floor(Math.random() * (gridWidth - gw - 4));
    const gz = 2 + Math.floor(Math.random() * (gridHeight - gh - 4));

    if (!overlaps(gx, gz, gw, gh)) {
      const id = rooms.length;
      rooms.push({
        id,
        gx,
        gz,
        gw,
        gh,
        cx: Math.floor(gx + gw / 2),
        cz: Math.floor(gz + gh / 2),
        type: id === 0 ? 'start' : 'combat',
        cleared: id === 0,
      });

      for (let z = gz; z < gz + gh; z++) {
        for (let x = gx; x < gx + gw; x++) {
          tiles[z][x] = 1;
        }
      }
    }
  }

  // Fallback guarantee if fewer than 3 rooms generated
  if (rooms.length < 3) {
    const fallbackSpecs = [
      { gx: 4, gz: 4, gw: 5, gh: 5 },
      { gx: 14, gz: 6, gw: 6, gh: 5 },
      { gx: 24, gz: 14, gw: 6, gh: 6 },
    ];
    rooms.length = 0;
    for (let z = 0; z < gridHeight; z++) {
      for (let x = 0; x < gridWidth; x++) tiles[z][x] = 0;
    }
    fallbackSpecs.forEach((s, i) => {
      rooms.push({
        id: i,
        ...s,
        cx: Math.floor(s.gx + s.gw / 2),
        cz: Math.floor(s.gz + s.gh / 2),
        type: i === 0 ? 'start' : 'combat',
        cleared: i === 0,
      });
      for (let z = s.gz; z < s.gz + s.gh; z++) {
        for (let x = s.gx; x < s.gx + s.gw; x++) {
          tiles[z][x] = 1;
        }
      }
    });
  }

  // Connect rooms sequentially with wide 2-tile corridors
  const carveCorridor = (x1: number, z1: number, x2: number, z2: number) => {
    const stepX = x1 < x2 ? 1 : -1;
    for (let x = x1; x !== x2 + stepX; x += stepX) {
      if (z1 >= 1 && z1 < gridHeight - 1 && x >= 1 && x < gridWidth - 1) {
        tiles[z1][x] = 1;
        if (z1 + 1 < gridHeight - 1) tiles[z1 + 1][x] = 1;
      }
    }
    const stepZ = z1 < z2 ? 1 : -1;
    for (let z = z1; z !== z2 + stepZ; z += stepZ) {
      if (z >= 1 && z < gridHeight - 1 && x2 >= 1 && x2 < gridWidth - 1) {
        tiles[z][x2] = 1;
        if (x2 + 1 < gridWidth - 1) tiles[z][x2 + 1] = 1;
      }
    }
  };

  for (let i = 1; i < rooms.length; i++) {
    const a = rooms[i - 1];
    const b = rooms[i];
    carveCorridor(a.cx, a.cz, b.cx, b.cz);
  }
  // Add one extra loop corridor for tactical flanking
  if (rooms.length >= 4) {
    carveCorridor(rooms[0].cx, rooms[0].cz, rooms[rooms.length - 1].cx, rooms[rooms.length - 1].cz);
  }

  // Assign farthest room from start as boss/extraction room, and one mid room as vault
  const startRoom = rooms[0];
  let farthestRoom = rooms[rooms.length - 1];
  let maxDist = -1;
  for (let i = 1; i < rooms.length; i++) {
    const r = rooms[i];
    const d = Math.hypot(r.cx - startRoom.cx, r.cz - startRoom.cz);
    if (d > maxDist) {
      maxDist = d;
      farthestRoom = r;
    }
  }
  farthestRoom.type = 'boss';

  const vaultCandidate = rooms.find((r) => r.id !== startRoom.id && r.id !== farthestRoom.id);
  if (vaultCandidate) {
    vaultCandidate.type = 'vault';
  }

  const toWorld = (gx: number, gz: number) => ({
    x: (gx + 0.5) * tileSize,
    z: (gz + 0.5) * tileSize,
  });

  return {
    gridWidth,
    gridHeight,
    tileSize,
    tiles,
    explored,
    rooms,
    spawnWorld: toWorld(startRoom.cx, startRoom.cz),
    portalWorld: toWorld(farthestRoom.cx, farthestRoom.cz),
  };
}
