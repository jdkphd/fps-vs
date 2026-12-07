import {
  Color3,
  Color4,
  DirectionalLight,
  DynamicTexture,
  Engine,
  FreeCamera,
  HemisphericLight,
  LinesMesh,
  Matrix,
  Mesh,
  MeshBuilder,
  PhysicsImpostor,
  PointLight,
  Ray,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import { CannonJSPlugin } from '@babylonjs/core/Physics/v1/Plugins/cannonJSPlugin';
import * as CANNON from 'cannon-es';
import { soundEngine } from './audio';
import { generateProceduralDungeon } from './dungeon';
import {
  createStarterWeapon,
  generateRandomLoot,
  generateWeapon,
  RARITY_COLORS,
} from './loot';
import {
  ActiveSkillState,
  DevConfig,
  DungeonData,
  EnemyType,
  EquippedLoadout,
  FloatingDamage,
  GamePhase,
  InventoryItem,
  LootPickupToast,
  MinimapEntity,
  PlayerHudState,
  Rarity,
  SkillId,
} from './types';

export const DEFAULT_DEV_CONFIG: DevConfig = {
  gravity: -18,
  playerSpeedMult: 1.0,
  jumpImpulse: 7.4,
  throwForceMult: 1.0,
  damageMult: 1.0,
  fireRateMult: 1.0,
  infiniteAmmo: false,
  explosionRadiusMult: 1.0,
  enemySpeedMult: 1.0,
  enemyDamageMult: 1.0,
  xpGainMult: 1.0,
  magnetRadiusMult: 1.0,
  lootDropChanceMult: 1.0,
};

interface PhysicsProp {
  id: string;
  kind: 'crate' | 'barrel' | 'chest';
  mesh: Mesh;
  hp: number;
  maxHp: number;
  explosive: boolean;
  opened?: boolean;
}

interface EnemyEntity {
  id: string;
  type: EnemyType;
  root: TransformNode;
  hitboxMesh: Mesh;
  bodyMat: StandardMaterial;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  attackRange: number;
  attackCooldown: number;
  hitFlashTimer: number;
  slowTimer: number;
  velocity: Vector3;
  xpReward: number;
  hoverOffset: number;
}

interface ProjectileEntity {
  mesh: Mesh;
  velocity: Vector3;
  fromPlayer: boolean;
  damage: number;
  isCrit: boolean;
  affix: string;
  life: number;
  explosiveRadius: number;
}

interface XpGemEntity {
  mesh: Mesh;
  value: number;
  velocityY: number;
  age: number;
}

interface LootDropEntity {
  id: string;
  root: TransformNode;
  beacon: Mesh;
  item: InventoryItem;
  age: number;
}

interface DebrisEntity {
  mesh: Mesh;
  life: number;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: PlayerHudState, minimap: MinimapEntity[], dungeon: DungeonData | null) => void;
  onFloatingDamage: (dmg: FloatingDamage) => void;
  onLootToast: (toast: LootPickupToast) => void;
  onInventoryChange: (loadout: EquippedLoadout, inventory: InventoryItem[]) => void;
  onLevelUp: (newLevel: number) => void;
  onPhaseChange: (phase: GamePhase) => void;
  onWebGLContextLost: (lost: boolean) => void;
}

export class BabylonGameEngine {
  private canvas: HTMLCanvasElement;
  private engine: Engine;
  private scene: Scene;
  private camera!: FreeCamera;
  private callbacks: EngineCallbacks;

  private phase: GamePhase = 'title';
  private dungeon: DungeonData | null = null;
  private sectorMeshes: Mesh[] = [];
  private sectorLights: PointLight[] = [];

  // Entities
  private props: PhysicsProp[] = [];
  private enemies: EnemyEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private xpGems: XpGemEntity[] = [];
  private lootDrops: LootDropEntity[] = [];
  private debris: DebrisEntity[] = [];
  private arcLines: { mesh: LinesMesh; life: number }[] = [];

  // Portal
  private portalMesh: Mesh | null = null;
  private portalInnerMat: StandardMaterial | null = null;

  // Viewmodel
  private weaponRoot!: TransformNode;
  private weaponCoreMat!: StandardMaterial;
  private muzzleLight!: PointLight;
  private muzzleFlashMesh!: Mesh;
  private recoilOffset = 0;
  private muzzleFlashTimer = 0;
  private walkBobTime = 0;

  // Active Skills 3D visuals
  private droneMesh: Mesh | null = null;
  private droneAngle = 0;
  private droneCooldown = 0;
  private bladeMeshes: Mesh[] = [];
  private bladeAngle = 0;
  private bladeHitCooldowns = new Map<string, number>();
  private arcCooldown = 0;

  // Grabbed physics object
  private grabbedProp: PhysicsProp | null = null;

  // Input state
  private keys = new Set<string>();
  private isMouseDown = false;
  private pointerLocked = false;
  private isGrounded = true;
  private verticalVelocity = 0;

  // Player stats & inventory
  private loadout: EquippedLoadout = {
    primary: createStarterWeapon(),
    secondary: null,
    armor: null,
    mod: null,
  };
  private inventory: InventoryItem[] = [];
  private activeSlot: 'primary' | 'secondary' = 'primary';
  private skills: ActiveSkillState[] = [];

  private hp = 100;
  private maxHp = 100;
  private shield = 40;
  private maxShield = 40;
  private shieldRegenDelay = 0;
  private xp = 0;
  private xpToNext = 50;
  private level = 1;
  private sector = 1;
  private scrap = 25;
  private kills = 0;

  private ammo = 30;
  private isReloading = false;
  private reloadTimer = 0;
  private fireCooldown = 0;
  private damageFlash = 0;
  private hitMarker: 'none' | 'normal' | 'crit' = 'none';
  private hitMarkerTimer = 0;
  private xpCombo = 0;
  private xpComboTimer = 0;

  private hudSyncAccum = 0;
  private damageIdCounter = 1;
  private toastIdCounter = 1;
  private disposed = false;
  private devConfig: DevConfig = { ...DEFAULT_DEV_CONFIG };

  // Shared materials cache
  private crateMat!: StandardMaterial;
  private barrelMat!: StandardMaterial;
  private chestMat!: StandardMaterial;
  private wallMat!: StandardMaterial;
  private floorMat!: StandardMaterial;
  private ceilMat!: StandardMaterial;
  private xpMat!: StandardMaterial;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.engine = new Engine(canvas, true, {
      preserveDrawingBuffer: true,
      stencil: true,
      antialias: true,
    });

    this.scene = new Scene(this.engine);
    this.scene.clearColor = new Color4(0.03, 0.04, 0.06, 1);
    this.scene.collisionsEnabled = true;
    this.scene.fogMode = Scene.FOGMODE_EXP2;
    this.scene.fogColor = new Color3(0.03, 0.04, 0.06);
    this.scene.fogDensity = 0.016;

    // Initialize CannonJS Physics
    this.scene.enablePhysics(new Vector3(0, -18, 0), new CannonJSPlugin(true, 10, CANNON));

    this.setupLighting();
    this.createSharedMaterials();
    this.setupCameraAndWeapon();
    this.bindInputs();
    this.bindWebGLContextEvents();

    // Build initial sector preview behind title screen
    this.buildSector(1, true);

    this.engine.runRenderLoop(() => {
      if (this.disposed) return;
      const dt = Math.min(this.engine.getDeltaTime() / 1000, 0.05);
      if (this.phase === 'playing') {
        this.updateGameplay(dt);
      } else if (this.phase === 'title') {
        // Gentle idle camera pan on title screen
        this.camera.rotation.y += dt * 0.12;
      }
      this.scene.render();
    });

    window.addEventListener('resize', this.handleResize);
  }

  private handleResize = () => {
    this.engine.resize();
  };

  private bindWebGLContextEvents() {
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.callbacks.onWebGLContextLost(true);
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.callbacks.onWebGLContextLost(false);
    });
  }

  private setupLighting() {
    const hemi = new HemisphericLight('hemi', new Vector3(0, 1, 0), this.scene);
    hemi.intensity = 0.42;
    hemi.diffuse = new Color3(0.75, 0.84, 0.95);
    hemi.groundColor = new Color3(0.14, 0.16, 0.22);

    const dir = new DirectionalLight('dir', new Vector3(-0.35, -1, 0.25), this.scene);
    dir.intensity = 0.55;
    dir.diffuse = new Color3(1.0, 0.92, 0.8);
  }

  private createSharedMaterials() {
    // Floor Grid Texture
    const floorTex = new DynamicTexture('floorTex', 256, this.scene, true);
    const fCtx = floorTex.getContext();
    fCtx.fillStyle = '#141923';
    fCtx.fillRect(0, 0, 256, 256);
    fCtx.strokeStyle = '#232C3D';
    fCtx.lineWidth = 4;
    fCtx.strokeRect(2, 2, 252, 252);
    fCtx.strokeStyle = '#1B2230';
    fCtx.lineWidth = 2;
    fCtx.beginPath();
    fCtx.moveTo(128, 0);
    fCtx.lineTo(128, 256);
    fCtx.moveTo(0, 128);
    fCtx.lineTo(256, 128);
    fCtx.stroke();
    fCtx.fillStyle = '#2A3548';
    fCtx.fillRect(8, 8, 8, 8);
    fCtx.fillRect(240, 8, 8, 8);
    fCtx.fillRect(8, 240, 8, 8);
    fCtx.fillRect(240, 240, 8, 8);
    floorTex.update();
    floorTex.uScale = 40;
    floorTex.vScale = 40;

    this.floorMat = new StandardMaterial('floorMat', this.scene);
    this.floorMat.diffuseTexture = floorTex;
    this.floorMat.specularColor = new Color3(0.15, 0.18, 0.24);

    // Wall Panel Texture
    const wallTex = new DynamicTexture('wallTex', 256, this.scene, true);
    const wCtx = wallTex.getContext();
    wCtx.fillStyle = '#1D2432';
    wCtx.fillRect(0, 0, 256, 256);
    wCtx.fillStyle = '#131822';
    wCtx.fillRect(0, 0, 256, 28);
    wCtx.fillRect(0, 224, 256, 32);
    wCtx.strokeStyle = '#2E394E';
    wCtx.lineWidth = 3;
    wCtx.strokeRect(10, 36, 108, 180);
    wCtx.strokeRect(138, 36, 108, 180);
    // Amber caution strip
    wCtx.fillStyle = '#B45309';
    wCtx.fillRect(0, 214, 256, 6);
    wallTex.update();

    this.wallMat = new StandardMaterial('wallMat', this.scene);
    this.wallMat.diffuseTexture = wallTex;
    this.wallMat.specularColor = new Color3(0.12, 0.14, 0.18);

    this.ceilMat = new StandardMaterial('ceilMat', this.scene);
    this.ceilMat.diffuseColor = new Color3(0.06, 0.08, 0.11);
    this.ceilMat.specularColor = new Color3(0.05, 0.05, 0.05);

    // Supply Crate Texture
    const crateTex = new DynamicTexture('crateTex', 128, this.scene, true);
    const cCtx = crateTex.getContext();
    cCtx.fillStyle = '#6B4E2E';
    cCtx.fillRect(0, 0, 128, 128);
    cCtx.strokeStyle = '#3E2C18';
    cCtx.lineWidth = 10;
    cCtx.strokeRect(5, 5, 118, 118);
    cCtx.beginPath();
    cCtx.moveTo(10, 10);
    cCtx.lineTo(118, 118);
    cCtx.stroke();
    cCtx.fillStyle = '#F59E0B';
    cCtx.fillRect(46, 56, 36, 16);
    crateTex.update();

    this.crateMat = new StandardMaterial('crateMat', this.scene);
    this.crateMat.diffuseTexture = crateTex;

    // Explosive Barrel Material
    const barrelTex = new DynamicTexture('barrelTex', 128, this.scene, true);
    const bCtx = barrelTex.getContext();
    bCtx.fillStyle = '#B91C1C';
    bCtx.fillRect(0, 0, 128, 128);
    bCtx.fillStyle = '#F59E0B';
    bCtx.fillRect(0, 48, 128, 22);
    bCtx.fillStyle = '#1E293B';
    bCtx.fillRect(0, 10, 128, 10);
    bCtx.fillRect(0, 108, 128, 10);
    barrelTex.update();

    this.barrelMat = new StandardMaterial('barrelMat', this.scene);
    this.barrelMat.diffuseTexture = barrelTex;
    this.barrelMat.emissiveColor = new Color3(0.18, 0.02, 0.02);

    this.chestMat = new StandardMaterial('chestMat', this.scene);
    this.chestMat.diffuseColor = new Color3(0.14, 0.65, 0.8);
    this.chestMat.emissiveColor = new Color3(0.04, 0.25, 0.35);

    this.xpMat = new StandardMaterial('xpMat', this.scene);
    this.xpMat.diffuseColor = new Color3(0.15, 0.95, 0.55);
    this.xpMat.emissiveColor = new Color3(0.1, 0.75, 0.42);
  }

  private setupCameraAndWeapon() {
    this.camera = new FreeCamera('fpsCam', new Vector3(12, 1.85, 12), this.scene);
    this.camera.minZ = 0.15;
    this.camera.maxZ = 220;
    this.camera.fov = 1.05; // ~60 deg vertical FOV
    this.camera.ellipsoid = new Vector3(0.55, 0.9, 0.55);
    this.camera.ellipsoidOffset = new Vector3(0, -0.45, 0);
    this.camera.checkCollisions = true;
    this.camera.applyGravity = false; // We manage crisp FPS gravity/jump manually

    // First-person weapon viewmodel
    this.weaponRoot = new TransformNode('weaponRoot', this.scene);
    this.weaponRoot.parent = this.camera;
    this.weaponRoot.position = new Vector3(0.32, -0.26, 0.52);

    const bodyMat = new StandardMaterial('wpnBody', this.scene);
    bodyMat.diffuseColor = new Color3(0.16, 0.19, 0.24);
    bodyMat.specularColor = new Color3(0.4, 0.45, 0.5);

    this.weaponCoreMat = new StandardMaterial('wpnCore', this.scene);
    this.weaponCoreMat.diffuseColor = new Color3(0.96, 0.62, 0.04);
    this.weaponCoreMat.emissiveColor = new Color3(0.8, 0.45, 0.02);

    const receiver = MeshBuilder.CreateBox(
      'wpnReceiver',
      { width: 0.11, height: 0.14, depth: 0.48 },
      this.scene
    );
    receiver.parent = this.weaponRoot;
    receiver.material = bodyMat;

    const barrel = MeshBuilder.CreateCylinder(
      'wpnBarrel',
      { diameter: 0.055, height: 0.36, tessellation: 10 },
      this.scene
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position = new Vector3(0, 0.02, 0.32);
    barrel.parent = this.weaponRoot;
    barrel.material = bodyMat;

    const coreStrip = MeshBuilder.CreateBox(
      'wpnCoreStrip',
      { width: 0.116, height: 0.032, depth: 0.34 },
      this.scene
    );
    coreStrip.position = new Vector3(0, 0.03, 0.04);
    coreStrip.parent = this.weaponRoot;
    coreStrip.material = this.weaponCoreMat;

    const flashMat = new StandardMaterial('flashMat', this.scene);
    flashMat.emissiveColor = new Color3(1, 0.78, 0.3);
    flashMat.disableLighting = true;

    this.muzzleFlashMesh = MeshBuilder.CreatePolyhedron(
      'muzzleFlash',
      { type: 1, size: 0.09 },
      this.scene
    );
    this.muzzleFlashMesh.parent = this.weaponRoot;
    this.muzzleFlashMesh.position = new Vector3(0, 0.02, 0.56);
    this.muzzleFlashMesh.material = flashMat;
    this.muzzleFlashMesh.isVisible = false;

    this.muzzleLight = new PointLight('muzzleLight', new Vector3(0, 0.1, 0.6), this.scene);
    this.muzzleLight.parent = this.weaponRoot;
    this.muzzleLight.intensity = 0;
    this.muzzleLight.range = 10;
    this.muzzleLight.diffuse = new Color3(1, 0.72, 0.25);

    this.syncWeaponAppearance();
  }

  private syncWeaponAppearance() {
    const w = this.getActiveWeapon();
    const color = Color3.FromHexString(w.colorHex);
    this.weaponCoreMat.diffuseColor = color;
    this.weaponCoreMat.emissiveColor = color.scale(0.85);
    this.muzzleLight.diffuse = color;
  }

  private bindInputs() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    this.keys.add(code);

    if (this.phase === 'playing') {
      if (code === 'KeyR') {
        this.startReload();
      } else if (code === 'KeyE') {
        this.handleInteract();
      } else if (code === 'KeyF') {
        this.handlePhysicsGrabOrThrow();
      } else if (code === 'Digit1') {
        this.switchWeaponSlot('primary');
      } else if (code === 'Digit2') {
        this.switchWeaponSlot('secondary');
      } else if (code === 'Tab' || code === 'KeyI') {
        e.preventDefault();
        this.setPhase('inventory');
      } else if (code === 'KeyP') {
        this.setPhase('paused');
      } else if (code === 'Backquote' || code === 'F9') {
        e.preventDefault();
        this.setPhase('devtools');
      }
    } else if (this.phase === 'inventory' && (code === 'Tab' || code === 'KeyI' || code === 'Escape')) {
      e.preventDefault();
      this.setPhase('playing');
      this.requestPointerLock();
    } else if (this.phase === 'paused' && (code === 'KeyP' || code === 'Escape')) {
      this.setPhase('playing');
      this.requestPointerLock();
    } else if (this.phase === 'devtools' && (code === 'Backquote' || code === 'F9' || code === 'Escape')) {
      e.preventDefault();
      this.setPhase('playing');
      this.requestPointerLock();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.phase !== 'playing' || !this.pointerLocked) return;
    const sensitivity = 0.0022;
    this.camera.rotation.y += e.movementX * sensitivity;
    this.camera.rotation.x += e.movementY * sensitivity;
    const maxPitch = Math.PI / 2 - 0.08;
    this.camera.rotation.x = Math.max(-maxPitch, Math.min(maxPitch, this.camera.rotation.x));
  };

  private onMouseDown = (e: MouseEvent) => {
    if (e.button !== 0) return;
    if (this.phase === 'playing') {
      if (!this.pointerLocked) {
        this.requestPointerLock();
        return;
      }
      if (this.grabbedProp) {
        this.throwGrabbedProp();
        return;
      }
      this.isMouseDown = true;
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.isMouseDown = false;
    }
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
    if (!this.pointerLocked) {
      this.isMouseDown = false;
      this.keys.clear();
    }
  };

  public requestPointerLock() {
    if (this.canvas.requestPointerLock) {
      try {
        this.canvas.requestPointerLock();
      } catch {
        // Ignore if browser blocks pointer lock outside gesture
      }
    }
  }

  public exitPointerLock() {
    if (document.pointerLockElement && document.exitPointerLock) {
      document.exitPointerLock();
    }
  }

  public setPhase(next: GamePhase) {
    this.phase = next;
    if (next !== 'playing') {
      this.isMouseDown = false;
      this.keys.clear();
      this.exitPointerLock();
    }
    this.callbacks.onPhaseChange(next);
  }

  public startNewRun() {
    this.loadout = {
      primary: createStarterWeapon(),
      secondary: generateWeapon(1, 'Uncommon'),
      armor: null,
      mod: null,
    };
    this.inventory = [];
    this.activeSlot = 'primary';
    this.skills = [];
    this.hp = 100;
    this.maxHp = 100;
    this.shield = 40;
    this.maxShield = 40;
    this.xp = 0;
    this.xpToNext = 45;
    this.level = 1;
    this.sector = 1;
    this.scrap = 30;
    this.kills = 0;
    this.ammo = this.loadout.primary.magSize;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.grabbedProp = null;

    this.recomputeVitals(true);
    this.syncWeaponAppearance();
    this.rebuildSkillVisuals();
    this.buildSector(1, false);
    this.callbacks.onInventoryChange({ ...this.loadout }, [...this.inventory]);
    this.setPhase('playing');
    this.requestPointerLock();
    this.pushHudState();
  }

  public resumeGame() {
    this.setPhase('playing');
    this.requestPointerLock();
  }

  private clearCurrentSector() {
    this.grabbedProp = null;
    for (const m of this.sectorMeshes) {
      m.physicsImpostor?.dispose();
      m.dispose();
    }
    this.sectorMeshes = [];

    for (const l of this.sectorLights) {
      l.dispose();
    }
    this.sectorLights = [];

    for (const p of this.props) {
      p.mesh.physicsImpostor?.dispose();
      p.mesh.dispose();
    }
    this.props = [];

    for (const e of this.enemies) {
      e.root.dispose();
    }
    this.enemies = [];

    for (const pr of this.projectiles) {
      pr.mesh.dispose();
    }
    this.projectiles = [];

    for (const g of this.xpGems) {
      g.mesh.dispose();
    }
    this.xpGems = [];

    for (const ld of this.lootDrops) {
      ld.root.dispose();
    }
    this.lootDrops = [];

    for (const db of this.debris) {
      db.mesh.physicsImpostor?.dispose();
      db.mesh.dispose();
    }
    this.debris = [];

    for (const al of this.arcLines) {
      al.mesh.dispose();
    }
    this.arcLines = [];

    if (this.portalMesh) {
      this.portalMesh.dispose();
      this.portalMesh = null;
    }
  }

  private buildSector(sectorNum: number, isTitlePreview: boolean) {
    this.clearCurrentSector();
    this.sector = sectorNum;
    const d = generateProceduralDungeon(sectorNum);
    this.dungeon = d;

    const ts = d.tileSize;
    const wallHeight = 4.8;
    const worldW = d.gridWidth * ts;
    const worldH = d.gridHeight * ts;

    // Large static floor slab with physics
    const floor = MeshBuilder.CreateBox(
      'sectorFloor',
      { width: worldW, height: 0.5, depth: worldH },
      this.scene
    );
    floor.position = new Vector3(worldW / 2, -0.25, worldH / 2);
    floor.material = this.floorMat;
    floor.checkCollisions = true;
    floor.physicsImpostor = new PhysicsImpostor(
      floor,
      PhysicsImpostor.BoxImpostor,
      { mass: 0, restitution: 0.2, friction: 0.85 },
      this.scene
    );
    this.sectorMeshes.push(floor);

    // Ceiling slab
    const ceiling = MeshBuilder.CreateBox(
      'sectorCeiling',
      { width: worldW, height: 0.5, depth: worldH },
      this.scene
    );
    ceiling.position = new Vector3(worldW / 2, wallHeight + 0.25, worldH / 2);
    ceiling.material = this.ceilMat;
    ceiling.checkCollisions = true;
    this.sectorMeshes.push(ceiling);

    // Build boundary walls around walkable tiles
    const wallPartMeshes: Mesh[] = [];
    const hasWalkableNeighbor = (gx: number, gz: number) => {
      const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
        [-1, -1],
        [1, -1],
        [-1, 1],
      ];
      for (const [dx, dz] of dirs) {
        const nx = gx + dx;
        const nz = gz + dz;
        if (nx >= 0 && nx < d.gridWidth && nz >= 0 && nz < d.gridHeight) {
          if (d.tiles[nz][nx] === 1) return true;
        }
      }
      return false;
    };

    for (let z = 0; z < d.gridHeight; z++) {
      for (let x = 0; x < d.gridWidth; x++) {
        if (d.tiles[z][x] === 0 && hasWalkableNeighbor(x, z)) {
          const wall = MeshBuilder.CreateBox(
            `w_${x}_${z}`,
            { width: ts, height: wallHeight, depth: ts },
            this.scene
          );
          wall.position = new Vector3((x + 0.5) * ts, wallHeight / 2, (z + 0.5) * ts);
          // Add physics impostor on boundary walls for crates/barrels
          wall.physicsImpostor = new PhysicsImpostor(
            wall,
            PhysicsImpostor.BoxImpostor,
            { mass: 0, restitution: 0.25, friction: 0.7 },
            this.scene
          );
          wall.checkCollisions = true;
          wall.material = this.wallMat;
          wallPartMeshes.push(wall);
        }
      }
    }
    this.sectorMeshes.push(...wallPartMeshes);

    // Populate rooms with lighting, cover pillars, physics props, and enemies
    d.rooms.forEach((room) => {
      const rx = room.cx * ts + ts * 0.5;
      const rz = room.cz * ts + ts * 0.5;

      const light = new PointLight(`rmLight_${room.id}`, new Vector3(rx, 4.1, rz), this.scene);
      light.range = 28;
      light.intensity = 1.1;
      if (room.type === 'boss') {
        light.diffuse = new Color3(1.0, 0.35, 0.25);
      } else if (room.type === 'vault') {
        light.diffuse = new Color3(1.0, 0.75, 0.3);
      } else if (room.type === 'start') {
        light.diffuse = new Color3(0.45, 0.85, 1.0);
      } else {
        light.diffuse = new Color3(0.85, 0.9, 1.0);
      }
      this.sectorLights.push(light);

      // Room corner pillars for larger rooms
      if (room.gw >= 5 && room.gh >= 5 && room.type !== 'start') {
        const px1 = (room.gx + 1.3) * ts;
        const pz1 = (room.gz + 1.3) * ts;
        const px2 = (room.gx + room.gw - 1.3) * ts;
        const pz2 = (room.gz + room.gh - 1.3) * ts;
        const pillarCoords = [
          [px1, pz1],
          [px2, pz2],
        ];
        pillarCoords.forEach(([px, pz], idx) => {
          const pillar = MeshBuilder.CreateBox(
            `pillar_${room.id}_${idx}`,
            { width: 1.3, height: wallHeight, depth: 1.3 },
            this.scene
          );
          pillar.position = new Vector3(px, wallHeight / 2, pz);
          pillar.material = this.wallMat;
          pillar.checkCollisions = true;
          pillar.physicsImpostor = new PhysicsImpostor(
            pillar,
            PhysicsImpostor.BoxImpostor,
            { mass: 0, restitution: 0.2 },
            this.scene
          );
          this.sectorMeshes.push(pillar);
        });
      }

      if (isTitlePreview) return;

      // Spawn physics crates & barrels in rooms
      const crateCount = room.type === 'vault' ? 5 : room.type === 'start' ? 2 : 3;
      for (let i = 0; i < crateCount; i++) {
        const ox = (Math.random() - 0.5) * (room.gw - 1.8) * ts;
        const oz = (Math.random() - 0.5) * (room.gh - 1.8) * ts;
        this.spawnCrate(new Vector3(rx + ox, 0.75, rz + oz));
      }

      if (room.type !== 'start') {
        const barrelCount = room.type === 'boss' ? 3 : 2;
        for (let i = 0; i < barrelCount; i++) {
          const ox = (Math.random() - 0.5) * (room.gw - 2) * ts;
          const oz = (Math.random() - 0.5) * (room.gh - 2) * ts;
          this.spawnBarrel(new Vector3(rx + ox, 0.85, rz + oz));
        }
      }

      if (room.type === 'vault') {
        this.spawnSupplyChest(new Vector3(rx, 0.45, rz));
      }

      // Spawn enemies
      if (room.type === 'combat' || room.type === 'vault') {
        const count = 3 + Math.min(5, Math.floor(sectorNum * 1.1));
        for (let i = 0; i < count; i++) {
          const ox = (Math.random() - 0.5) * (room.gw - 1.6) * ts;
          const oz = (Math.random() - 0.5) * (room.gh - 1.6) * ts;
          const roll = Math.random();
          const type: EnemyType =
            roll < 0.45 ? 'stalker' : roll < 0.82 ? 'drone' : 'brute';
          this.spawnEnemy(type, new Vector3(rx + ox, 0, rz + oz));
        }
      } else if (room.type === 'boss') {
        this.spawnEnemy('warden', new Vector3(rx, 0, rz));
        this.spawnEnemy('drone', new Vector3(rx - 3.5, 0, rz + 2.5));
        this.spawnEnemy('drone', new Vector3(rx + 3.5, 0, rz - 2.5));
        this.spawnExtractionPortal(new Vector3(d.portalWorld.x, 0.08, d.portalWorld.z));
      }
    });

    // Position player at start room
    this.camera.position = new Vector3(d.spawnWorld.x, 1.85, d.spawnWorld.z);
    this.camera.rotation = new Vector3(0, 0, 0);
    this.verticalVelocity = 0;
    this.isGrounded = true;
    this.revealFogOfWar();
  }

  private spawnCrate(pos: Vector3) {
    const size = 1.05;
    const mesh = MeshBuilder.CreateBox(`crate_${Math.random()}`, { size }, this.scene);
    mesh.position = pos;
    mesh.material = this.crateMat;
    mesh.checkCollisions = true;
    mesh.physicsImpostor = new PhysicsImpostor(
      mesh,
      PhysicsImpostor.BoxImpostor,
      { mass: 16, restitution: 0.2, friction: 0.65 },
      this.scene
    );
    const id = `prop_${Math.random().toString(36).slice(2, 9)}`;
    mesh.metadata = { propId: id };
    this.props.push({
      id,
      kind: 'crate',
      mesh,
      hp: 35,
      maxHp: 35,
      explosive: false,
    });
  }

  private spawnBarrel(pos: Vector3) {
    const mesh = MeshBuilder.CreateCylinder(
      `barrel_${Math.random()}`,
      { diameter: 0.88, height: 1.35, tessellation: 14 },
      this.scene
    );
    mesh.position = pos;
    mesh.material = this.barrelMat;
    mesh.checkCollisions = true;
    mesh.physicsImpostor = new PhysicsImpostor(
      mesh,
      PhysicsImpostor.CylinderImpostor,
      { mass: 20, restitution: 0.25, friction: 0.6 },
      this.scene
    );
    const id = `prop_${Math.random().toString(36).slice(2, 9)}`;
    mesh.metadata = { propId: id };
    this.props.push({
      id,
      kind: 'barrel',
      mesh,
      hp: 24,
      maxHp: 24,
      explosive: true,
    });
  }

  private spawnSupplyChest(pos: Vector3) {
    const mesh = MeshBuilder.CreateBox(
      `chest_${Math.random()}`,
      { width: 1.5, height: 0.85, depth: 0.95 },
      this.scene
    );
    mesh.position = pos;
    mesh.material = this.chestMat;
    mesh.checkCollisions = true;
    mesh.physicsImpostor = new PhysicsImpostor(
      mesh,
      PhysicsImpostor.BoxImpostor,
      { mass: 0, restitution: 0.1 },
      this.scene
    );
    const id = `chest_${Math.random().toString(36).slice(2, 9)}`;
    mesh.metadata = { propId: id };
    this.props.push({
      id,
      kind: 'chest',
      mesh,
      hp: 9999,
      maxHp: 9999,
      explosive: false,
      opened: false,
    });
  }

  private spawnExtractionPortal(pos: Vector3) {
    const ring = MeshBuilder.CreateTorus(
      'portalRing',
      { diameter: 3.4, thickness: 0.22, tessellation: 28 },
      this.scene
    );
    ring.position = new Vector3(pos.x, 1.85, pos.z);
    ring.rotation.x = Math.PI / 2;

    const ringMat = new StandardMaterial('portalRingMat', this.scene);
    ringMat.diffuseColor = new Color3(0.4, 0.45, 0.5);
    ringMat.emissiveColor = new Color3(0.4, 0.15, 0.15);
    ring.material = ringMat;

    this.portalMesh = ring;
    this.portalInnerMat = ringMat;
  }

  private spawnEnemy(type: EnemyType, pos: Vector3) {
    const scaleMult = 1 + (this.sector - 1) * 0.28;
    const id = `enemy_${Math.random().toString(36).slice(2, 10)}`;
    const root = new TransformNode(id, this.scene);
    root.position = new Vector3(pos.x, 0, pos.z);

    const bodyMat = new StandardMaterial(`emat_${id}`, this.scene);
    const visorMat = new StandardMaterial(`vmat_${id}`, this.scene);

    let hitboxMesh: Mesh;
    let hp = 60;
    let speed = 5.2;
    let damage = 10;
    let attackRange = 2.1;
    let xpReward = 18;

    if (type === 'stalker') {
      hp = Math.round(52 * scaleMult);
      speed = 6.4;
      damage = Math.round(11 * scaleMult);
      attackRange = 2.1;
      xpReward = 18;

      bodyMat.diffuseColor = new Color3(0.24, 0.27, 0.33);
      visorMat.emissiveColor = new Color3(1.0, 0.22, 0.22);

      hitboxMesh = MeshBuilder.CreateBox(
        `ehit_${id}`,
        { width: 0.95, height: 1.45, depth: 0.95 },
        this.scene
      );
      hitboxMesh.position.y = 0.75;
      hitboxMesh.parent = root;
      hitboxMesh.material = bodyMat;

      const visor = MeshBuilder.CreateBox(
        `evis_${id}`,
        { width: 0.7, height: 0.22, depth: 0.15 },
        this.scene
      );
      visor.position = new Vector3(0, 1.15, 0.45);
      visor.parent = root;
      visor.material = visorMat;
    } else if (type === 'drone') {
      hp = Math.round(68 * scaleMult);
      speed = 4.1;
      damage = Math.round(13 * scaleMult);
      attackRange = 19;
      xpReward = 24;

      bodyMat.diffuseColor = new Color3(0.18, 0.3, 0.42);
      visorMat.emissiveColor = new Color3(0.05, 0.8, 1.0);

      hitboxMesh = MeshBuilder.CreateSphere(
        `ehit_${id}`,
        { diameter: 1.15, segments: 12 },
        this.scene
      );
      hitboxMesh.position.y = 2.05;
      hitboxMesh.parent = root;
      hitboxMesh.material = bodyMat;

      const core = MeshBuilder.CreateTorus(
        `ecore_${id}`,
        { diameter: 1.45, thickness: 0.14, tessellation: 16 },
        this.scene
      );
      core.position.y = 2.05;
      core.parent = root;
      core.material = visorMat;
    } else if (type === 'brute') {
      hp = Math.round(165 * scaleMult);
      speed = 3.5;
      damage = Math.round(20 * scaleMult);
      attackRange = 2.6;
      xpReward = 45;

      bodyMat.diffuseColor = new Color3(0.32, 0.22, 0.16);
      visorMat.emissiveColor = new Color3(1.0, 0.55, 0.08);

      hitboxMesh = MeshBuilder.CreateBox(
        `ehit_${id}`,
        { width: 1.45, height: 2.35, depth: 1.35 },
        this.scene
      );
      hitboxMesh.position.y = 1.2;
      hitboxMesh.parent = root;
      hitboxMesh.material = bodyMat;

      const visor = MeshBuilder.CreateBox(
        `evis_${id}`,
        { width: 0.9, height: 0.28, depth: 0.2 },
        this.scene
      );
      visor.position = new Vector3(0, 1.95, 0.65);
      visor.parent = root;
      visor.material = visorMat;
    } else {
      // Sector Warden (Boss)
      hp = Math.round(420 * scaleMult);
      speed = 3.9;
      damage = Math.round(24 * scaleMult);
      attackRange = 22;
      xpReward = 135;

      bodyMat.diffuseColor = new Color3(0.14, 0.14, 0.19);
      visorMat.emissiveColor = new Color3(1.0, 0.65, 0.05);

      hitboxMesh = MeshBuilder.CreateCylinder(
        `ehit_${id}`,
        { diameterTop: 1.6, diameterBottom: 2.1, height: 3.1, tessellation: 12 },
        this.scene
      );
      hitboxMesh.position.y = 1.55;
      hitboxMesh.parent = root;
      hitboxMesh.material = bodyMat;

      const halo = MeshBuilder.CreateTorus(
        `ehalo_${id}`,
        { diameter: 2.6, thickness: 0.18, tessellation: 20 },
        this.scene
      );
      halo.position.y = 2.6;
      halo.parent = root;
      halo.material = visorMat;
    }

    hitboxMesh.metadata = { enemyId: id };

    this.enemies.push({
      id,
      type,
      root,
      hitboxMesh,
      bodyMat,
      hp,
      maxHp: hp,
      speed,
      damage,
      attackRange,
      attackCooldown: 0.6 + Math.random() * 0.8,
      hitFlashTimer: 0,
      slowTimer: 0,
      velocity: Vector3.Zero(),
      xpReward,
      hoverOffset: Math.random() * Math.PI * 2,
    });
  }

  private getSkillLevel(id: SkillId): number {
    return this.skills.find((s) => s.id === id)?.level ?? 0;
  }

  private getActiveWeapon() {
    if (this.activeSlot === 'secondary' && this.loadout.secondary) {
      return this.loadout.secondary;
    }
    return this.loadout.primary;
  }

  private getTotalDamageMultiplier(): number {
    const skillLv = this.getSkillLevel('damage');
    const modBonus = this.loadout.mod?.bonusDamage ?? 0;
    return (1 + skillLv * 0.2 + modBonus) * this.devConfig.damageMult;
  }

  private getTotalSpeedMultiplier(): number {
    const skillLv = this.getSkillLevel('speed');
    const armorSpd = this.loadout.armor?.bonusSpeed ?? 0;
    const modSpd = this.loadout.mod?.bonusSpeed ?? 0;
    return (1 + skillLv * 0.12 + armorSpd + modSpd) * this.devConfig.playerSpeedMult;
  }

  private getTotalCritChance(): number {
    const w = this.getActiveWeapon();
    const skillLv = this.getSkillLevel('damage');
    const modCrit = this.loadout.mod?.bonusCrit ?? 0;
    return Math.min(0.85, w.critChance + skillLv * 0.05 + modCrit);
  }

  private getMagnetRadius(): number {
    const skillLv = this.getSkillLevel('magnet');
    const modMag = this.loadout.mod?.bonusMagnet ?? 0;
    return (4.2 * (1 + skillLv * 0.45) + modMag) * this.devConfig.magnetRadiusMult;
  }

  private recomputeVitals(healProportionally = false) {
    const prevMaxHp = this.maxHp;
    const vitalityLv = this.getSkillLevel('vitality');
    const armorHp = this.loadout.armor?.bonusHp ?? 0;
    this.maxHp = 100 + vitalityLv * 25 + armorHp;
    this.maxShield = 40 + (this.loadout.armor ? Math.round(this.loadout.armor.bonusArmor * 120) : 0);

    if (healProportionally && prevMaxHp > 0) {
      const diff = Math.max(0, this.maxHp - prevMaxHp);
      this.hp = Math.min(this.maxHp, this.hp + diff);
    }
    this.hp = Math.min(this.hp, this.maxHp);
    this.shield = Math.min(this.shield, this.maxShield);
  }

  public applySkillUpgrade(id: SkillId) {
    const existing = this.skills.find((s) => s.id === id);
    if (existing) {
      existing.level += 1;
    } else {
      this.skills.push({ id, level: 1 });
    }

    if (id === 'vitality') {
      this.recomputeVitals(true);
      this.hp = Math.min(this.maxHp, this.hp + Math.round(this.maxHp * 0.35));
    }
    this.rebuildSkillVisuals();
    this.setPhase('playing');
    this.requestPointerLock();
    this.pushHudState();
  }

  private rebuildSkillVisuals() {
    // Sentinel Drone
    const droneLv = this.getSkillLevel('drone');
    if (droneLv > 0 && !this.droneMesh) {
      const drone = MeshBuilder.CreatePolyhedron('sentinelDrone', { type: 1, size: 0.28 }, this.scene);
      const dMat = new StandardMaterial('droneSkillMat', this.scene);
      dMat.diffuseColor = new Color3(0.05, 0.72, 0.85);
      dMat.emissiveColor = new Color3(0.05, 0.55, 0.75);
      drone.material = dMat;
      this.droneMesh = drone;
    }

    // Orbital Sawblades
    const bladesLv = this.getSkillLevel('blades');
    const targetBlades = bladesLv > 0 ? bladesLv + 1 : 0;
    while (this.bladeMeshes.length < targetBlades) {
      const blade = MeshBuilder.CreateCylinder(
        `orbitalBlade_${this.bladeMeshes.length}`,
        { diameter: 0.65, height: 0.08, tessellation: 6 },
        this.scene
      );
      const bMat = new StandardMaterial(`bladeMat_${this.bladeMeshes.length}`, this.scene);
      bMat.diffuseColor = new Color3(0.96, 0.62, 0.04);
      bMat.emissiveColor = new Color3(0.85, 0.42, 0.02);
      blade.material = bMat;
      this.bladeMeshes.push(blade);
    }
  }

  private switchWeaponSlot(slot: 'primary' | 'secondary') {
    if (slot === 'secondary' && !this.loadout.secondary) return;
    if (this.activeSlot === slot) return;
    this.activeSlot = slot;
    const w = this.getActiveWeapon();
    this.ammo = w.magSize;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.syncWeaponAppearance();
    this.pushHudState();
  }

  private startReload() {
    const w = this.getActiveWeapon();
    if (this.isReloading || this.ammo >= w.magSize) return;
    this.isReloading = true;
    const fireRateLv = this.getSkillLevel('fireRate');
    this.reloadTimer = w.reloadTime / (1 + fireRateLv * 0.12);
    soundEngine.playReload();
  }

  private fireWeapon() {
    const w = this.getActiveWeapon();
    if (this.isReloading) return;
    if (this.ammo <= 0) {
      this.startReload();
      return;
    }

    const fireRateLv = this.getSkillLevel('fireRate');
    const effectiveFireRate = w.fireRate * (1 + fireRateLv * 0.18) * this.devConfig.fireRateMult;
    this.fireCooldown = 1 / effectiveFireRate;
    if (!this.devConfig.infiniteAmmo) {
      this.ammo -= 1;
    }

    soundEngine.playShoot(w.archetype);
    this.recoilOffset = w.archetype === 'Shotgun' || w.archetype === 'Launcher' ? 0.14 : 0.07;
    this.muzzleFlashTimer = 0.055;
    this.muzzleFlashMesh.isVisible = true;
    this.muzzleFlashMesh.rotation.z = Math.random() * Math.PI;
    this.muzzleLight.intensity = 4.5;

    const multishotLv = this.getSkillLevel('multishot');
    const totalPellets = w.pellets + multishotLv;

    const forward = this.camera.getDirection(Vector3.Forward()).normalize();
    const right = this.camera.getDirection(Vector3.Right()).normalize();
    const up = this.camera.getDirection(Vector3.Up()).normalize();

    const origin = this.camera.position
      .add(forward.scale(0.85))
      .add(right.scale(0.18))
      .add(up.scale(-0.1));

    const dmgMult = this.getTotalDamageMultiplier();
    const critChance = this.getTotalCritChance();

    for (let i = 0; i < totalPellets; i++) {
      const spreadX = (Math.random() - 0.5) * w.spread * 2;
      const spreadY = (Math.random() - 0.5) * w.spread * 2;
      const dir = forward
        .add(right.scale(spreadX))
        .add(up.scale(spreadY))
        .normalize();

      const isCrit = Math.random() < critChance;
      const damage = Math.round(w.damage * dmgMult * (isCrit ? 1.85 : 1));

      this.spawnProjectile(
        origin,
        dir.scale(w.projectileSpeed),
        true,
        damage,
        isCrit,
        w.affix,
        w.colorHex,
        w.archetype === 'Launcher' || w.affix === 'Explosive' ? (w.archetype === 'Launcher' ? 5.2 : 3.2) : 0
      );
    }

    if (this.ammo === 0) {
      this.startReload();
    }
  }

  private spawnProjectile(
    pos: Vector3,
    velocity: Vector3,
    fromPlayer: boolean,
    damage: number,
    isCrit: boolean,
    affix: string,
    colorHex: string,
    explosiveRadius = 0
  ) {
    const mesh = MeshBuilder.CreateSphere(
      `proj_${Math.random()}`,
      { diameter: fromPlayer ? (explosiveRadius > 0 ? 0.28 : 0.16) : 0.34, segments: 6 },
      this.scene
    );
    mesh.position = pos.clone();
    const mat = new StandardMaterial(`pmat_${Math.random()}`, this.scene);
    const col = Color3.FromHexString(colorHex);
    mat.diffuseColor = col;
    mat.emissiveColor = col;
    mat.disableLighting = true;
    mesh.material = mat;

    this.projectiles.push({
      mesh,
      velocity,
      fromPlayer,
      damage,
      isCrit,
      affix,
      life: fromPlayer ? 1.8 : 3.2,
      explosiveRadius,
    });
  }

  private handlePhysicsGrabOrThrow() {
    if (this.grabbedProp) {
      this.throwGrabbedProp();
      return;
    }

    const forward = this.camera.getDirection(Vector3.Forward()).normalize();
    const ray = new Ray(this.camera.position, forward, 7.5);
    const hit = this.scene.pickWithRay(ray, (mesh) => {
      return Boolean(mesh.metadata?.propId);
    });

    if (hit?.hit && hit.pickedMesh?.metadata?.propId) {
      const prop = this.props.find((p) => p.id === hit.pickedMesh!.metadata.propId);
      if (prop && prop.kind !== 'chest') {
        this.grabbedProp = prop;
        prop.mesh.physicsImpostor?.setLinearVelocity(Vector3.Zero());
        prop.mesh.physicsImpostor?.setAngularVelocity(Vector3.Zero());
      }
    }
  }

  private throwGrabbedProp() {
    if (!this.grabbedProp) return;
    const prop = this.grabbedProp;
    this.grabbedProp = null;
    const forward = this.camera.getDirection(Vector3.Forward()).normalize();
    prop.mesh.physicsImpostor?.wakeUp();
    prop.mesh.physicsImpostor?.applyImpulse(
      forward.scale((prop.kind === 'barrel' ? 540 : 420) * this.devConfig.throwForceMult),
      prop.mesh.getAbsolutePosition()
    );
  }

  private handleInteract() {
    // Check nearby extraction portal
    if (this.portalMesh && this.isPortalUnlocked()) {
      const distToPortal = Vector3.Distance(this.camera.position, this.portalMesh.position);
      if (distToPortal < 4.5) {
        soundEngine.playLevelUp();
        this.buildSector(this.sector + 1, false);
        this.hp = Math.min(this.maxHp, this.hp + Math.round(this.maxHp * 0.25));
        this.shield = this.maxShield;
        this.pushToast(`Entered Sector ${this.sector}`, 'Rare');
        this.pushHudState();
        return;
      }
    }

    // Check nearby unopened chest
    for (const p of this.props) {
      if (p.kind === 'chest' && !p.opened) {
        const dist = Vector3.Distance(this.camera.position, p.mesh.position);
        if (dist < 4.0) {
          p.opened = true;
          (p.mesh.material as StandardMaterial).emissiveColor = new Color3(0.02, 0.05, 0.08);
          soundEngine.playLootPickup();
          const dropPos = p.mesh.position.add(new Vector3(0, 0.7, 0));
          this.spawnLootDrop(dropPos, generateRandomLoot(this.sector, Math.random() < 0.45 ? 'Epic' : 'Rare'));
          this.spawnLootDrop(dropPos.add(new Vector3(1.1, 0, 0)), generateRandomLoot(this.sector));
          for (let i = 0; i < 4; i++) {
            this.spawnXpGem(dropPos, 12);
          }
          return;
        }
      }
    }

    // Check nearby loot drops to pick up manually if outside auto-loot
    for (let i = this.lootDrops.length - 1; i >= 0; i--) {
      const ld = this.lootDrops[i];
      if (Vector3.Distance(this.camera.position, ld.root.position) < 4.5) {
        this.collectLootDrop(i);
        return;
      }
    }
  }

  private isPortalUnlocked(): boolean {
    return !this.enemies.some((e) => e.type === 'warden');
  }

  private updateGameplay(dt: number) {
    // 1. Player locomotion & collisions
    this.updatePlayerMovement(dt);

    // 2. Grabbed physics object suspension
    if (this.grabbedProp) {
      const prop = this.grabbedProp;
      const forward = this.camera.getDirection(Vector3.Forward()).normalize();
      const targetPos = this.camera.position.add(forward.scale(2.6));
      targetPos.y = Math.max(0.75, targetPos.y - 0.15);
      prop.mesh.position = Vector3.Lerp(prop.mesh.position, targetPos, Math.min(1, dt * 16));
      prop.mesh.physicsImpostor?.setLinearVelocity(Vector3.Zero());
      prop.mesh.physicsImpostor?.setAngularVelocity(Vector3.Zero());

      // Check impact against enemies if thrown/held
      for (const e of this.enemies) {
        if (Vector3.Distance(prop.mesh.position, e.root.position.add(new Vector3(0, 1, 0))) < 1.5) {
          if (prop.explosive) {
            this.grabbedProp = null;
            this.detonateBarrel(prop);
            break;
          }
        }
      }
    }

    // 3. Weapon cooldown, reload, firing
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        this.ammo = this.getActiveWeapon().magSize;
      }
    }
    if (this.isMouseDown && this.fireCooldown <= 0 && !this.isReloading && this.pointerLocked) {
      this.fireWeapon();
    }

    // Weapon viewmodel animation
    this.recoilOffset = Math.max(0, this.recoilOffset - dt * 0.75);
    const reloadTilt = this.isReloading ? -0.45 : 0;
    this.weaponRoot.position.z = 0.52 - this.recoilOffset + Math.sin(this.walkBobTime) * 0.012;
    this.weaponRoot.position.y = -0.26 + Math.abs(Math.cos(this.walkBobTime)) * 0.015 + reloadTilt * 0.25;
    this.weaponRoot.rotation.x = -this.recoilOffset * 1.4 + reloadTilt;

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) {
        this.muzzleFlashMesh.isVisible = false;
        this.muzzleLight.intensity = 0;
      }
    }

    // 4. Shield regeneration
    if (this.shieldRegenDelay > 0) {
      this.shieldRegenDelay -= dt;
    } else if (this.shield < this.maxShield) {
      this.shield = Math.min(this.maxShield, this.shield + dt * 7.5);
    }

    // 5. Update active Vampire Survivors skills
    this.updateSkills(dt);

    // 6. Update projectiles
    this.updateProjectiles(dt);

    // 7. Update physics prop velocity impacts (thrown crates/barrels hitting enemies!)
    this.updatePropImpacts();

    // 8. Update enemies
    this.updateEnemies(dt);

    // 9. Update XP gems & Loot drops
    this.updatePickups(dt);

    // 10. Update debris & lightning visuals & portal animation
    this.updateEffects(dt);

    // 11. Timers & HUD sync
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 2.5);
    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer -= dt;
      if (this.hitMarkerTimer <= 0) this.hitMarker = 'none';
    }
    if (this.xpComboTimer > 0) {
      this.xpComboTimer -= dt;
      if (this.xpComboTimer <= 0) this.xpCombo = 0;
    }

    this.hudSyncAccum += dt;
    if (this.hudSyncAccum >= 0.05) {
      this.hudSyncAccum = 0;
      this.revealFogOfWar();
      this.pushHudState();
    }
  }

  private updatePlayerMovement(dt: number) {
    const forward = this.camera.getDirection(Vector3.Forward());
    forward.y = 0;
    if (forward.lengthSquared() > 0.0001) forward.normalize();

    const right = this.camera.getDirection(Vector3.Right());
    right.y = 0;
    if (right.lengthSquared() > 0.0001) right.normalize();

    let move = Vector3.Zero();
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) move.addInPlace(forward);
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) move.subtractInPlace(forward);
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) move.addInPlace(right);
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) move.subtractInPlace(right);

    const isMoving = move.lengthSquared() > 0.001;
    if (isMoving) {
      move.normalize();
      this.walkBobTime += dt * (this.keys.has('ShiftLeft') ? 13 : 9);
    }

    const isSprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const baseSpeed = isSprinting ? 10.8 : 7.6;
    const speed = baseSpeed * this.getTotalSpeedMultiplier();

    if (this.keys.has('Space') && this.isGrounded) {
      this.verticalVelocity = this.devConfig.jumpImpulse * (1 + this.getSkillLevel('speed') * 0.04);
      this.isGrounded = false;
    }

    this.verticalVelocity += this.devConfig.gravity * dt;
    const displacement = move.scale(speed * dt);
    displacement.y = this.verticalVelocity * dt;

    // Use Babylon's ellipsoid collision moveWithCollisions for smooth sliding along walls & crates
    this.camera.position.addInPlace(new Vector3(0, 0, 0));
    const prevY = this.camera.position.y;
    // Call internal collision via FreeCamera moveWithCollisions if available on target, or manual camera move
    (this.camera as unknown as { _collideWithWorld: (d: Vector3) => void })._collideWithWorld?.(displacement);

    // Clamp floor height at eye level 1.85m
    if (this.camera.position.y <= 1.85) {
      this.camera.position.y = 1.85;
      this.verticalVelocity = 0;
      this.isGrounded = true;
    } else if (this.camera.position.y === prevY && this.verticalVelocity < 0) {
      this.verticalVelocity = 0;
      this.isGrounded = true;
    }

    // Clamp within dungeon outer bounds as safety net
    if (this.dungeon) {
      const maxX = this.dungeon.gridWidth * this.dungeon.tileSize - 2;
      const maxZ = this.dungeon.gridHeight * this.dungeon.tileSize - 2;
      this.camera.position.x = Math.max(2, Math.min(maxX, this.camera.position.x));
      this.camera.position.z = Math.max(2, Math.min(maxZ, this.camera.position.z));
    }
  }

  private updateSkills(dt: number) {
    // 1. Sentinel Drone
    const droneLv = this.getSkillLevel('drone');
    if (droneLv > 0 && this.droneMesh) {
      this.droneAngle += dt * 1.9;
      const px = this.camera.position.x + Math.cos(this.droneAngle) * 1.35;
      const pz = this.camera.position.z + Math.sin(this.droneAngle) * 1.35;
      const py = this.camera.position.y + 0.45 + Math.sin(this.droneAngle * 2) * 0.12;
      this.droneMesh.position.set(px, py, pz);
      this.droneMesh.rotation.y += dt * 3;

      this.droneCooldown -= dt;
      if (this.droneCooldown <= 0 && this.enemies.length > 0) {
        let nearest: EnemyEntity | null = null;
        let minDist = 20;
        for (const e of this.enemies) {
          const d = Vector3.Distance(this.droneMesh.position, e.root.position);
          if (d < minDist) {
            minDist = d;
            nearest = e;
          }
        }
        if (nearest) {
          this.droneCooldown = Math.max(0.28, 0.85 - droneLv * 0.11);
          const targetPt = nearest.root.position.add(new Vector3(0, 1.1, 0));
          const dir = targetPt.subtract(this.droneMesh.position).normalize();
          const dmg = Math.round((16 + droneLv * 9) * this.getTotalDamageMultiplier());
          this.spawnProjectile(
            this.droneMesh.position,
            dir.scale(68),
            true,
            dmg,
            false,
            'None',
            '#06B6D4',
            0
          );
        }
      }
    }

    // 2. Orbital Sawblades
    const bladesLv = this.getSkillLevel('blades');
    if (bladesLv > 0 && this.bladeMeshes.length > 0) {
      this.bladeAngle += dt * (3.2 + bladesLv * 0.5);
      const radius = 2.4;
      const count = this.bladeMeshes.length;

      // Tick cooldowns
      for (const [eid, cd] of this.bladeHitCooldowns.entries()) {
        if (cd - dt <= 0) this.bladeHitCooldowns.delete(eid);
        else this.bladeHitCooldowns.set(eid, cd - dt);
      }

      this.bladeMeshes.forEach((blade, idx) => {
        const a = this.bladeAngle + (idx * Math.PI * 2) / count;
        blade.position.set(
          this.camera.position.x + Math.cos(a) * radius,
          1.15,
          this.camera.position.z + Math.sin(a) * radius
        );
        blade.rotation.y += dt * 12;

        for (const e of [...this.enemies]) {
          if (this.bladeHitCooldowns.has(e.id)) continue;
          const dist = Vector3.Distance(blade.position, e.root.position.add(new Vector3(0, 1, 0)));
          if (dist < 1.35) {
            this.bladeHitCooldowns.set(e.id, 0.35);
            const dmg = Math.round((20 + bladesLv * 10) * this.getTotalDamageMultiplier());
            const knock = e.root.position.subtract(this.camera.position).normalize().scale(7);
            this.damageEnemy(e, dmg, false, knock, 'None');
          }
        }
      });
    }

    // 3. Arc Discharge
    const arcLv = this.getSkillLevel('arc');
    if (arcLv > 0) {
      this.arcCooldown -= dt;
      if (this.arcCooldown <= 0 && this.enemies.length > 0) {
        const inRange = this.enemies
          .map((e) => ({ e, d: Vector3.Distance(this.camera.position, e.root.position) }))
          .filter((x) => x.d < 17)
          .sort((a, b) => a.d - b.d)
          .slice(0, arcLv + 1);

        if (inRange.length > 0) {
          this.arcCooldown = Math.max(0.9, 2.6 - arcLv * 0.25);
          const dmg = Math.round((28 + arcLv * 14) * this.getTotalDamageMultiplier());
          let prevPt = this.camera.position.add(new Vector3(0, -0.25, 0));

          for (const item of inRange) {
            const targetPt = item.e.root.position.add(new Vector3(0, 1.2, 0));
            const midPt = Vector3.Lerp(prevPt, targetPt, 0.5).add(
              new Vector3((Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 1.2)
            );
            const line = MeshBuilder.CreateLines(
              `arc_${Math.random()}`,
              { points: [prevPt, midPt, targetPt] },
              this.scene
            );
            line.color = new Color3(0.22, 0.74, 0.97);
            this.arcLines.push({ mesh: line, life: 0.16 });
            this.damageEnemy(item.e, dmg, false, Vector3.Zero(), 'Arc');
            prevPt = targetPt;
          }
        }
      }
    }
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.dispose();
        this.projectiles.splice(i, 1);
        continue;
      }

      const step = p.velocity.scale(dt);
      const stepLen = step.length();
      const dir = stepLen > 0.0001 ? step.scale(1 / stepLen) : Vector3.Forward();
      const ray = new Ray(p.mesh.position, dir, stepLen + 0.35);

      if (p.fromPlayer) {
        const hit = this.scene.pickWithRay(ray, (mesh) => {
          return (
            Boolean(mesh.metadata?.enemyId) ||
            Boolean(mesh.metadata?.propId) ||
            mesh.name.startsWith('w_') ||
            mesh.name.startsWith('pillar_') ||
            mesh.name === 'sectorFloor' ||
            mesh.name === 'sectorCeiling'
          );
        });

        if (hit?.hit && hit.pickedMesh) {
          const hitPt = hit.pickedPoint ?? p.mesh.position;
          if (hit.pickedMesh.metadata?.enemyId) {
            const enemy = this.enemies.find((e) => e.id === hit.pickedMesh!.metadata.enemyId);
            if (enemy) {
              this.damageEnemy(enemy, p.damage, p.isCrit, dir.scale(5.5), p.affix);
            }
          } else if (hit.pickedMesh.metadata?.propId) {
            const prop = this.props.find((pr) => pr.id === hit.pickedMesh!.metadata.propId);
            if (prop && prop.kind !== 'chest') {
              prop.mesh.physicsImpostor?.wakeUp();
              prop.mesh.physicsImpostor?.applyImpulse(dir.scale(65), hitPt);
              this.damageProp(prop, p.damage);
            }
          }

          if (p.explosiveRadius > 0) {
            this.triggerExplosion(hitPt, p.explosiveRadius, Math.round(p.damage * 0.9));
          }

          p.mesh.dispose();
          this.projectiles.splice(i, 1);
          continue;
        }
      } else {
        // Enemy projectile hitting player or walls
        const distToPlayer = Vector3.Distance(p.mesh.position, this.camera.position);
        if (distToPlayer < 0.95) {
          this.damagePlayer(p.damage);
          p.mesh.dispose();
          this.projectiles.splice(i, 1);
          continue;
        }
        const wallHit = this.scene.pickWithRay(ray, (mesh) => {
          return mesh.name.startsWith('w_') || mesh.name.startsWith('pillar_') || mesh.name === 'sectorFloor';
        });
        if (wallHit?.hit) {
          p.mesh.dispose();
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      p.mesh.position.addInPlace(step);
    }
  }

  private updatePropImpacts() {
    for (let i = this.props.length - 1; i >= 0; i--) {
      const prop = this.props[i];
      if (!prop.mesh.physicsImpostor || prop.kind === 'chest') continue;
      const vel = prop.mesh.physicsImpostor.getLinearVelocity();
      if (!vel) continue;
      const speed = vel.length();
      if (speed > 7.5) {
        for (const e of [...this.enemies]) {
          const dist = Vector3.Distance(prop.mesh.position, e.root.position.add(new Vector3(0, 1, 0)));
          if (dist < 1.6) {
            if (prop.explosive) {
              this.detonateBarrel(prop);
              break;
            } else {
              this.damageEnemy(e, Math.round(speed * 4.5), true, vel.scale(0.8), 'None');
              this.damageProp(prop, 20);
              break;
            }
          }
        }
      }
    }
  }

  private damageProp(prop: PhysicsProp, amount: number) {
    prop.hp -= amount;
    if (prop.hp > 0) return;

    if (prop.explosive) {
      this.detonateBarrel(prop);
    } else {
      this.shatterCrate(prop);
    }
  }

  private shatterCrate(prop: PhysicsProp) {
    const pos = prop.mesh.position.clone();
    if (this.grabbedProp?.id === prop.id) this.grabbedProp = null;
    prop.mesh.physicsImpostor?.dispose();
    prop.mesh.dispose();
    this.props = this.props.filter((p) => p.id !== prop.id);
    soundEngine.playExplosion();

    // Spawn physics wood/metal splinters
    for (let i = 0; i < 6; i++) {
      const chunk = MeshBuilder.CreateBox(
        `debris_${Math.random()}`,
        { width: 0.28, height: 0.22, depth: 0.34 },
        this.scene
      );
      chunk.position = pos.add(new Vector3((Math.random() - 0.5) * 0.5, 0.2, (Math.random() - 0.5) * 0.5));
      chunk.material = this.crateMat;
      chunk.physicsImpostor = new PhysicsImpostor(
        chunk,
        PhysicsImpostor.BoxImpostor,
        { mass: 1.5, restitution: 0.35 },
        this.scene
      );
      chunk.physicsImpostor.applyImpulse(
        new Vector3((Math.random() - 0.5) * 14, 5 + Math.random() * 6, (Math.random() - 0.5) * 14),
        chunk.position
      );
      this.debris.push({ mesh: chunk, life: 3.5 });
    }

    // Spawn XP gems & chance for loot
    for (let i = 0; i < 3; i++) {
      this.spawnXpGem(pos, 10);
    }
    if (Math.random() < 0.55) {
      this.spawnLootDrop(pos, generateRandomLoot(this.sector));
    }
  }

  private detonateBarrel(prop: PhysicsProp) {
    const pos = prop.mesh.position.clone();
    if (this.grabbedProp?.id === prop.id) this.grabbedProp = null;
    prop.mesh.physicsImpostor?.dispose();
    prop.mesh.dispose();
    this.props = this.props.filter((p) => p.id !== prop.id);
    this.triggerExplosion(pos, 7.5, Math.round(95 * (1 + (this.sector - 1) * 0.25)));
  }

  private triggerExplosion(center: Vector3, radius: number, damage: number) {
    soundEngine.playExplosion();
    const scaledRadius = radius * this.devConfig.explosionRadiusMult;

    // Visual shockwave sphere
    const boom = MeshBuilder.CreateSphere(`boom_${Math.random()}`, { diameter: scaledRadius * 1.2 }, this.scene);
    boom.position = center.clone();
    const bMat = new StandardMaterial(`boomMat_${Math.random()}`, this.scene);
    bMat.diffuseColor = new Color3(1, 0.45, 0.08);
    bMat.emissiveColor = new Color3(1, 0.38, 0.05);
    bMat.alpha = 0.65;
    boom.material = bMat;
    this.debris.push({ mesh: boom, life: 0.22 });

    // Damage & knockback nearby enemies
    for (const e of [...this.enemies]) {
      const diff = e.root.position.subtract(center);
      const dist = diff.length();
      if (dist <= scaledRadius) {
        const falloff = 1 - (dist / scaledRadius) * 0.55;
        const knock = diff.normalize().scale(14 * falloff);
        this.damageEnemy(e, Math.round(damage * falloff), true, knock, 'Explosive');
      }
    }

    // Push & chain-detonate nearby physics props
    for (const p of [...this.props]) {
      if (p.kind === 'chest') continue;
      const diff = p.mesh.position.subtract(center);
      const dist = diff.length();
      if (dist <= scaledRadius && dist > 0.1) {
        p.mesh.physicsImpostor?.wakeUp();
        p.mesh.physicsImpostor?.applyImpulse(diff.normalize().scale(220), p.mesh.position);
        this.damageProp(p, Math.round(damage * 0.6));
      }
    }
  }

  private updateEnemies(dt: number) {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.hoverOffset += dt * 3;

      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer -= dt;
        if (e.hitFlashTimer <= 0) {
          e.bodyMat.emissiveColor = Color3.Black();
        }
      }
      if (e.slowTimer > 0) {
        e.slowTimer -= dt;
      }

      // Apply knockback velocity decay
      if (e.velocity.lengthSquared() > 0.01) {
        e.root.position.addInPlace(e.velocity.scale(dt));
        e.velocity.scaleInPlace(Math.max(0, 1 - dt * 6));
      }

      const toPlayer = this.camera.position.subtract(e.root.position);
      toPlayer.y = 0;
      const dist = toPlayer.length();

      // Only activate AI when within reasonable aggro range or line-of-sight
      if (dist > 34) continue;

      const dir = dist > 0.05 ? toPlayer.scale(1 / dist) : Vector3.Forward();
      e.root.rotation.y = Math.atan2(dir.x, dir.z);

      if (e.type === 'drone') {
        e.hitboxMesh.position.y = 2.05 + Math.sin(e.hoverOffset) * 0.18;
      }

      const moveSpeed = e.speed * (e.slowTimer > 0 ? 0.5 : 1) * this.devConfig.enemySpeedMult;
      const desiredStopDist = e.type === 'drone' ? 11 : e.type === 'warden' ? 9 : 1.75;

      if (dist > desiredStopDist) {
        const nextPos = e.root.position.add(dir.scale(moveSpeed * dt));
        if (this.isWalkableWorld(nextPos.x, nextPos.z)) {
          e.root.position.x = nextPos.x;
          e.root.position.z = nextPos.z;
        } else if (this.isWalkableWorld(nextPos.x, e.root.position.z)) {
          e.root.position.x = nextPos.x;
        } else if (this.isWalkableWorld(e.root.position.x, nextPos.z)) {
          e.root.position.z = nextPos.z;
        }
      }

      // Attacks
      e.attackCooldown -= dt;
      if (dist <= e.attackRange && e.attackCooldown <= 0) {
        if (e.type === 'stalker' || e.type === 'brute') {
          e.attackCooldown = e.type === 'brute' ? 1.5 : 1.05;
          this.damagePlayer(e.damage);
        } else if (e.type === 'drone') {
          e.attackCooldown = 1.9;
          const origin = e.root.position.add(new Vector3(0, 2.0, 0));
          const aim = this.camera.position.subtract(origin).normalize();
          this.spawnProjectile(origin, aim.scale(26), false, e.damage, false, 'None', '#EF4444');
        } else if (e.type === 'warden') {
          e.attackCooldown = 1.65;
          const origin = e.root.position.add(new Vector3(0, 2.2, 0));
          const aim = this.camera.position.subtract(origin).normalize();
          // 3-bolt fan volley
          [-0.14, 0, 0.14].forEach((angle) => {
            const rot = Matrix.RotationY(angle);
            const fanDir = Vector3.TransformNormal(aim, rot);
            this.spawnProjectile(origin, fanDir.scale(28), false, e.damage, false, 'None', '#F59E0B');
          });
        }
      }
    }
  }

  private isWalkableWorld(wx: number, wz: number): boolean {
    if (!this.dungeon) return true;
    const gx = Math.floor(wx / this.dungeon.tileSize);
    const gz = Math.floor(wz / this.dungeon.tileSize);
    if (gx < 0 || gx >= this.dungeon.gridWidth || gz < 0 || gz >= this.dungeon.gridHeight) {
      return false;
    }
    return this.dungeon.tiles[gz][gx] === 1;
  }

  private damageEnemy(
    enemy: EnemyEntity,
    amount: number,
    isCrit: boolean,
    knockback: Vector3,
    affix: string
  ) {
    enemy.hp -= amount;
    enemy.hitFlashTimer = 0.09;
    enemy.bodyMat.emissiveColor = new Color3(0.95, 0.95, 0.95);
    if (enemy.type !== 'warden') {
      enemy.velocity.addInPlace(knockback);
    } else {
      enemy.velocity.addInPlace(knockback.scale(0.25));
    }

    if (affix === 'Cryo') {
      enemy.slowTimer = 2.5;
    }

    soundEngine.playHit(isCrit);
    this.hitMarker = isCrit ? 'crit' : 'normal';
    this.hitMarkerTimer = 0.14;

    // Emit floating screen-space damage number
    this.emitFloatingDamage(enemy.root.position.add(new Vector3(0, 1.8, 0)), amount, isCrit, affix);

    // Affix: Vampiric weapon proc
    if (affix === 'Vampiric' && Math.random() < 0.25) {
      this.hp = Math.min(this.maxHp, this.hp + 2);
    }

    if (enemy.hp <= 0) {
      this.killEnemy(enemy);
    }
  }

  private emitFloatingDamage(worldPos: Vector3, value: number, isCrit: boolean, affix: string) {
    const engine = this.engine;
    const viewport = this.camera.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight());
    const projected = Vector3.Project(
      worldPos,
      Matrix.Identity(),
      this.scene.getTransformMatrix(),
      viewport
    );
    if (projected.z < 0 || projected.z > 1) return;

    const nx = projected.x / engine.getRenderWidth();
    const ny = projected.y / engine.getRenderHeight();
    let color = isCrit ? '#F59E0B' : '#F8FAFC';
    if (affix === 'Cryo') color = '#38BDF8';
    if (affix === 'Arc') color = '#22D3EE';

    this.callbacks.onFloatingDamage({
      id: this.damageIdCounter++,
      value,
      isCrit,
      x: nx + (Math.random() - 0.5) * 0.03,
      y: ny - 0.02,
      color,
      createdAt: performance.now(),
    });
  }

  private killEnemy(enemy: EnemyEntity) {
    const pos = enemy.root.position.clone();
    const wasWarden = enemy.type === 'warden';
    enemy.root.dispose();
    this.enemies = this.enemies.filter((e) => e.id !== enemy.id);
    this.kills += 1;

    // Siphon Matrix skill heal on kill
    const vampLv = this.getSkillLevel('vampiric');
    if (vampLv > 0) {
      this.hp = Math.min(this.maxHp, this.hp + vampLv * 2);
      this.shield = Math.min(this.maxShield, this.shield + vampLv * 2);
    }

    // Spawn XP gems
    const gemCount = wasWarden ? 10 : enemy.type === 'brute' ? 4 : 2;
    const perGem = Math.max(5, Math.round(enemy.xpReward / gemCount));
    for (let i = 0; i < gemCount; i++) {
      this.spawnXpGem(pos.add(new Vector3(0, 0.8, 0)), perGem);
    }

    // Loot drop chance
    if (wasWarden) {
      this.spawnLootDrop(pos, generateRandomLoot(this.sector, Math.random() < 0.4 ? 'Legendary' : 'Epic'));
      this.spawnLootDrop(pos.add(new Vector3(1.2, 0, 0)), generateRandomLoot(this.sector, 'Rare'));
      this.pushToast('Sector Warden Defeated · Extraction Portal Unlocked', 'Legendary');
    } else if (enemy.type === 'brute' || Math.random() < Math.min(1, 0.34 * this.devConfig.lootDropChanceMult)) {
      this.spawnLootDrop(pos, generateRandomLoot(this.sector, enemy.type === 'brute' ? 'Rare' : undefined));
    }
  }

  private damagePlayer(rawAmount: number) {
    if (this.devConfig.enemyDamageMult <= 0) return;
    const armorMitigation = Math.min(
      0.65,
      this.getSkillLevel('vitality') * 0.05 + (this.loadout.armor?.bonusArmor ?? 0)
    );
    const dmg = Math.max(1, Math.round(rawAmount * this.devConfig.enemyDamageMult * (1 - armorMitigation)));
    this.shieldRegenDelay = 3.5;
    this.damageFlash = 0.75;

    if (this.shield >= dmg) {
      this.shield -= dmg;
    } else {
      const overflow = dmg - this.shield;
      this.shield = 0;
      this.hp = Math.max(0, this.hp - overflow);
    }

    if (this.hp <= 0) {
      this.setPhase('gameover');
    }
  }

  private spawnXpGem(pos: Vector3, value: number) {
    const mesh = MeshBuilder.CreatePolyhedron(`xp_${Math.random()}`, { type: 1, size: 0.22 }, this.scene);
    mesh.position = pos.add(new Vector3((Math.random() - 0.5) * 1.1, 0.3, (Math.random() - 0.5) * 1.1));
    mesh.material = this.xpMat;
    this.xpGems.push({
      mesh,
      value,
      velocityY: 3.5 + Math.random() * 2.5,
      age: 0,
    });
  }

  private spawnLootDrop(pos: Vector3, item: InventoryItem) {
    const id = `loot_${Math.random().toString(36).slice(2, 9)}`;
    const root = new TransformNode(id, this.scene);
    root.position = new Vector3(pos.x, 0.45, pos.z);

    const rColor = Color3.FromHexString(RARITY_COLORS[item.rarity].hex);
    const mat = new StandardMaterial(`lmat_${id}`, this.scene);
    mat.diffuseColor = rColor;
    mat.emissiveColor = rColor.scale(0.8);

    const core =
      item.kind === 'weapon'
        ? MeshBuilder.CreateBox(`lbox_${id}`, { width: 0.58, height: 0.24, depth: 0.24 }, this.scene)
        : item.kind === 'gear'
        ? MeshBuilder.CreatePolyhedron(`lbox_${id}`, { type: 1, size: 0.26 }, this.scene)
        : MeshBuilder.CreateCylinder(`lbox_${id}`, { diameter: 0.32, height: 0.4 }, this.scene);
    core.parent = root;
    core.material = mat;

    const beaconMat = new StandardMaterial(`lbmat_${id}`, this.scene);
    beaconMat.emissiveColor = rColor;
    beaconMat.alpha = 0.25;
    beaconMat.disableLighting = true;

    const beacon = MeshBuilder.CreateCylinder(
      `lbeacon_${id}`,
      { diameter: 0.16, height: 3.2, tessellation: 8 },
      this.scene
    );
    beacon.position.y = 1.4;
    beacon.parent = root;
    beacon.material = beaconMat;

    this.lootDrops.push({ id, root, beacon, item, age: 0 });
  }

  private updatePickups(dt: number) {
    const magnetRadius = this.getMagnetRadius();
    const magnetLv = this.getSkillLevel('magnet');

    // XP Gems
    for (let i = this.xpGems.length - 1; i >= 0; i--) {
      const g = this.xpGems[i];
      g.age += dt;
      g.mesh.rotation.y += dt * 4;

      if (g.mesh.position.y > 0.35 || g.velocityY > 0) {
        g.velocityY -= 14 * dt;
        g.mesh.position.y += g.velocityY * dt;
        if (g.mesh.position.y < 0.35) {
          g.mesh.position.y = 0.35;
          g.velocityY = 0;
        }
      }

      const toPlayer = this.camera.position.subtract(new Vector3(0, 0.8, 0)).subtract(g.mesh.position);
      const dist = toPlayer.length();

      if (dist < magnetRadius) {
        const pullSpeed = 14 + (1 - dist / magnetRadius) * 14;
        g.mesh.position.addInPlace(toPlayer.normalize().scale(pullSpeed * dt));
      }

      if (dist < 1.25) {
        const xpMult = (1 + magnetLv * 0.1) * this.devConfig.xpGainMult;
        this.gainXp(Math.round(g.value * xpMult));
        soundEngine.playXpGem(this.xpCombo);
        this.xpCombo += 1;
        this.xpComboTimer = 1.2;
        g.mesh.dispose();
        this.xpGems.splice(i, 1);
      }
    }

    // Loot drops
    for (let i = this.lootDrops.length - 1; i >= 0; i--) {
      const ld = this.lootDrops[i];
      ld.age += dt;
      ld.root.rotation.y += dt * 1.8;
      ld.root.position.y = 0.5 + Math.sin(ld.age * 3) * 0.12;

      const dist = Vector3.Distance(
        new Vector3(this.camera.position.x, 0.5, this.camera.position.z),
        new Vector3(ld.root.position.x, 0.5, ld.root.position.z)
      );

      if (dist < 2.2) {
        this.collectLootDrop(i);
      }
    }
  }

  private collectLootDrop(index: number) {
    const ld = this.lootDrops[index];
    const item = ld.item;
    ld.root.dispose();
    this.lootDrops.splice(index, 1);
    soundEngine.playLootPickup();

    // Auto-equip into empty secondary/armor/mod slots for immediate gratification!
    if (item.kind === 'weapon' && !this.loadout.secondary) {
      this.loadout.secondary = item;
      this.pushToast(`Equipped Secondary: ${item.name}`, item.rarity);
    } else if (item.kind === 'gear' && item.slot === 'armor' && !this.loadout.armor) {
      this.loadout.armor = item;
      this.recomputeVitals(true);
      this.pushToast(`Equipped Armor: ${item.name}`, item.rarity);
    } else if (item.kind === 'gear' && item.slot === 'mod' && !this.loadout.mod) {
      this.loadout.mod = item;
      this.pushToast(`Equipped Mod: ${item.name}`, item.rarity);
    } else {
      this.inventory.unshift(item);
      this.pushToast(`Looted: ${item.name}`, item.rarity);
    }

    this.callbacks.onInventoryChange({ ...this.loadout }, [...this.inventory]);
  }

  private gainXp(amount: number) {
    this.xp += amount;
    if (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level += 1;
      this.xpToNext = Math.round(45 + this.level * 28 + Math.pow(this.level, 1.35) * 8);
      soundEngine.playLevelUp();
      this.setPhase('levelup');
      this.callbacks.onLevelUp(this.level);
    }
  }

  private updateEffects(dt: number) {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      this.debris[i].life -= dt;
      if (this.debris[i].life <= 0) {
        this.debris[i].mesh.physicsImpostor?.dispose();
        this.debris[i].mesh.dispose();
        this.debris.splice(i, 1);
      }
    }

    for (let i = this.arcLines.length - 1; i >= 0; i--) {
      this.arcLines[i].life -= dt;
      if (this.arcLines[i].life <= 0) {
        this.arcLines[i].mesh.dispose();
        this.arcLines.splice(i, 1);
      }
    }

    if (this.portalMesh && this.portalInnerMat) {
      const unlocked = this.isPortalUnlocked();
      this.portalMesh.rotation.y += dt * (unlocked ? 2.6 : 0.4);
      this.portalInnerMat.emissiveColor = unlocked
        ? new Color3(0.05, 0.85, 0.95)
        : new Color3(0.55, 0.14, 0.14);
    }
  }

  private revealFogOfWar() {
    if (!this.dungeon) return;
    const gx = Math.floor(this.camera.position.x / this.dungeon.tileSize);
    const gz = Math.floor(this.camera.position.z / this.dungeon.tileSize);
    const radius = 5;
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const nx = gx + dx;
        const nz = gz + dz;
        if (nx >= 0 && nx < this.dungeon.gridWidth && nz >= 0 && nz < this.dungeon.gridHeight) {
          if (dx * dx + dz * dz <= radius * radius) {
            this.dungeon.explored[nz][nx] = true;
          }
        }
      }
    }
  }

  private getInteractPrompt(): string | null {
    if (this.grabbedProp) {
      return 'Click or [F] Launch · Holding Physics Object';
    }
    if (this.portalMesh) {
      const dist = Vector3.Distance(this.camera.position, this.portalMesh.position);
      if (dist < 4.8) {
        return this.isPortalUnlocked()
          ? '[E] Descend to Next Sector'
          : 'Eliminate Sector Warden to Unlock Extraction';
      }
    }
    for (const p of this.props) {
      if (p.kind === 'chest' && !p.opened) {
        if (Vector3.Distance(this.camera.position, p.mesh.position) < 4.0) {
          return '[E] Open Supply Vault Chest';
        }
      }
    }
    return null;
  }

  private pushToast(label: string, rarity: Rarity) {
    this.callbacks.onLootToast({
      id: this.toastIdCounter++,
      label,
      rarity,
      createdAt: performance.now(),
    });
  }

  private pushHudState() {
    const w = this.getActiveWeapon();
    const fireRateLv = this.getSkillLevel('fireRate');
    const totalReload = w.reloadTime / (1 + fireRateLv * 0.12);
    const warden = this.enemies.find((e) => e.type === 'warden');

    const hud: PlayerHudState = {
      hp: Math.round(this.hp),
      maxHp: Math.round(this.maxHp),
      shield: Math.round(this.shield),
      maxShield: Math.round(this.maxShield),
      xp: Math.round(this.xp),
      xpToNext: this.xpToNext,
      level: this.level,
      sector: this.sector,
      scrap: this.scrap,
      kills: this.kills,
      ammo: this.ammo,
      maxAmmo: w.magSize,
      isReloading: this.isReloading,
      reloadProgress: this.isReloading ? Math.max(0, Math.min(1, 1 - this.reloadTimer / totalReload)) : 1,
      activeSlot: this.activeSlot,
      heldObjectName: this.grabbedProp
        ? this.grabbedProp.kind === 'barrel'
          ? 'Pressurized Canister'
          : 'Supply Crate'
        : null,
      interactPrompt: this.getInteractPrompt(),
      portalUnlocked: this.isPortalUnlocked(),
      wardenAlive: Boolean(warden),
      wardenHpRatio: warden ? Math.max(0, warden.hp / warden.maxHp) : 0,
      damageFlash: this.damageFlash,
      hitMarker: this.hitMarker,
      playerX: this.camera.position.x,
      playerZ: this.camera.position.z,
      playerYaw: this.camera.rotation.y,
      fps: Math.round(this.engine.getFps()),
    };

    const minimap: MinimapEntity[] = [
      ...this.enemies.map((e) => ({
        x: e.root.position.x,
        z: e.root.position.z,
        type: (e.type === 'warden' ? 'warden' : 'enemy') as MinimapEntity['type'],
      })),
      ...this.lootDrops.map((l) => ({
        x: l.root.position.x,
        z: l.root.position.z,
        type: 'loot' as const,
      })),
    ];

    if (this.portalMesh) {
      minimap.push({
        x: this.portalMesh.position.x,
        z: this.portalMesh.position.z,
        type: 'portal',
      });
    }

    this.callbacks.onHudUpdate(hud, minimap, this.dungeon);
  }

  // Inventory actions called from React UI
  public equipItem(itemId: string) {
    const idx = this.inventory.findIndex((i) => i.id === itemId);
    if (idx === -1) return;
    const item = this.inventory[idx];

    if (item.kind === 'consumable') {
      this.hp = Math.min(this.maxHp, this.hp + item.healAmount);
      this.shield = Math.min(this.maxShield, this.shield + item.shieldAmount);
      this.inventory.splice(idx, 1);
      soundEngine.playLootPickup();
    } else if (item.kind === 'weapon') {
      const targetSlot = this.activeSlot;
      const old = targetSlot === 'primary' ? this.loadout.primary : this.loadout.secondary;
      if (targetSlot === 'primary') {
        this.loadout.primary = item;
      } else {
        this.loadout.secondary = item;
      }
      this.inventory.splice(idx, 1);
      if (old) this.inventory.push(old);
      this.ammo = item.magSize;
      this.isReloading = false;
      this.syncWeaponAppearance();
      soundEngine.playReload();
    } else if (item.kind === 'gear') {
      if (item.slot === 'armor') {
        const old = this.loadout.armor;
        this.loadout.armor = item;
        this.inventory.splice(idx, 1);
        if (old) this.inventory.push(old);
      } else {
        const old = this.loadout.mod;
        this.loadout.mod = item;
        this.inventory.splice(idx, 1);
        if (old) this.inventory.push(old);
      }
      this.recomputeVitals(true);
      soundEngine.playLootPickup();
    }

    this.callbacks.onInventoryChange({ ...this.loadout }, [...this.inventory]);
    this.pushHudState();
  }

  public salvageItem(itemId: string) {
    const idx = this.inventory.findIndex((i) => i.id === itemId);
    if (idx === -1) return;
    const item = this.inventory[idx];
    this.scrap += item.scrapValue;
    this.inventory.splice(idx, 1);
    soundEngine.playHit(false);
    this.callbacks.onInventoryChange({ ...this.loadout }, [...this.inventory]);
    this.pushHudState();
  }

  public upgradeActiveWeaponWithScrap() {
    const cost = 40;
    if (this.scrap < cost) return;
    this.scrap -= cost;
    const w = this.getActiveWeapon();
    w.damage = Math.round(w.damage * 1.15);
    w.level += 1;
    soundEngine.playLevelUp();
    this.callbacks.onInventoryChange({ ...this.loadout }, [...this.inventory]);
    this.pushHudState();
  }

  public repairWithScrap() {
    const cost = 25;
    if (this.scrap < cost || (this.hp >= this.maxHp && this.shield >= this.maxShield)) return;
    this.scrap -= cost;
    this.hp = Math.min(this.maxHp, this.hp + 45);
    this.shield = Math.min(this.maxShield, this.shield + 25);
    soundEngine.playLootPickup();
    this.pushHudState();
  }

  public getActiveSkillsSnapshot(): ActiveSkillState[] {
    return [...this.skills];
  }

  public getDevConfig(): DevConfig {
    return { ...this.devConfig };
  }

  public updateDevConfig(partial: Partial<DevConfig>) {
    this.devConfig = { ...this.devConfig, ...partial };
    if (partial.gravity !== undefined) {
      this.scene.getPhysicsEngine()?.setGravity(new Vector3(0, this.devConfig.gravity, 0));
    }
    if (partial.infiniteAmmo) {
      this.ammo = this.getActiveWeapon().magSize;
      this.isReloading = false;
    }
    this.pushHudState();
  }

  public resetDevConfig() {
    this.updateDevConfig({ ...DEFAULT_DEV_CONFIG });
  }

  public devTriggerLevelUp() {
    const needed = Math.max(1, this.xpToNext - this.xp);
    this.gainXp(needed);
  }

  public devSpawnLoot(rarity: Rarity = 'Legendary') {
    const forward = this.camera.getDirection(Vector3.Forward());
    forward.y = 0;
    if (forward.lengthSquared() < 0.001) forward.set(0, 0, 1);
    forward.normalize();
    const pos = this.camera.position.add(forward.scale(3.2));
    pos.y = 0.5;
    this.spawnLootDrop(pos, generateRandomLoot(this.sector, rarity));
    soundEngine.playLootPickup();
  }

  public devSpawnProp(kind: 'crate' | 'barrel') {
    const forward = this.camera.getDirection(Vector3.Forward());
    forward.y = 0;
    if (forward.lengthSquared() < 0.001) forward.set(0, 0, 1);
    forward.normalize();
    const pos = this.camera.position.add(forward.scale(3.6));
    pos.y = 1.2;
    if (kind === 'barrel') {
      this.spawnBarrel(pos);
    } else {
      this.spawnCrate(pos);
    }
  }

  public devHealAndScrap() {
    this.hp = this.maxHp;
    this.shield = this.maxShield;
    this.scrap += 100;
    soundEngine.playLootPickup();
    this.pushHudState();
  }

  public devNextSector() {
    soundEngine.playLevelUp();
    this.buildSector(this.sector + 1, false);
    this.hp = this.maxHp;
    this.shield = this.maxShield;
    this.pushToast(`Warped to Sector ${this.sector}`, 'Rare');
    this.pushHudState();
  }

  public dispose() {
    this.disposed = true;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.exitPointerLock();
    this.scene.dispose();
    this.engine.dispose();
  }
}
