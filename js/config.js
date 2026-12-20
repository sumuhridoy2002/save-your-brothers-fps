// Save Your Brothers — Core Configuration & Level Layout

export const QUALITY_PRESETS = {
  low: {
    label: 'Low',
    pixelRatioCap: 1.0,
    shadowMapSize: 1024,
    shadowsEnabled: true,
    grassCount: 600,
    bushCount: 45,
    treeCount: 75,
    fogDensity: 0.0085,
  },
  medium: {
    label: 'Medium',
    pixelRatioCap: 1.5,
    shadowMapSize: 2048,
    shadowsEnabled: true,
    grassCount: 1600,
    bushCount: 85,
    treeCount: 115,
    fogDensity: 0.0072,
  },
  high: {
    label: 'High',
    pixelRatioCap: 2.0,
    shadowMapSize: 2048,
    shadowsEnabled: true,
    grassCount: 2800,
    bushCount: 120,
    treeCount: 145,
    fogDensity: 0.0065,
  },
};

export const DEFAULT_SETTINGS = {
  sensitivity: 1.0,       // multiplier
  masterVolume: 0.72,
  sfxVolume: 0.85,
  ambienceVolume: 0.48,
  muted: false,
  quality: 'medium',
};

export const PLAYER_CONFIG = {
  spawn: { x: 0, z: 40 },
  spawnYaw: 0,            // Facing North (-Z) straight toward extraction & outpost gate
  eyeHeight: 1.68,
  radius: 0.45,
  walkSpeed: 5.4,
  sprintSpeed: 8.8,
  adsSpeed: 3.1,
  accel: 18.0,
  decel: 16.0,
  jumpVelocity: 6.4,
  gravity: 19.5,
  maxHealth: 100,
  bounds: 64,
};

export const WEAPON_CONFIG = {
  magSize: 30,
  reserveStart: 120,
  fireRate: 0.105,        // ~570 RPM
  reloadTime: 1.45,       // seconds
  damage: 36,             // 3 body shots, 1-2 headshots
  headshotMult: 2.2,
  maxRange: 140,
  hipFov: 74,
  adsFov: 48,
};

export const EXTRACTION_ZONE = {
  x: 0,
  z: 30,
  radius: 5.2,
};

export const ENEMY_SPAWNS = [
  {
    id: 'gate-sentry',
    x: 0, z: 12.5,
    patrol: [{ x: -3.5, z: 12.5 }, { x: 3.5, z: 12.5 }],
  },
  {
    id: 'east-guard',
    x: 7.5, z: 9.0,
    patrol: [{ x: 7.5, z: 11.0 }, { x: 7.5, z: 2.5 }, { x: 13.0, z: 2.5 }],
  },
  {
    id: 'west-guard',
    x: -7.5, z: 3.0,
    patrol: [{ x: -7.5, z: 6.5 }, { x: -7.5, z: -2.0 }, { x: -3.0, z: -2.0 }],
  },
  {
    id: 'center-gunner',
    x: 1.2, z: -2.5,
    patrol: [{ x: -1.5, z: -2.5 }, { x: 4.5, z: -2.5 }],
  },
  {
    id: 'nw-bunker-guard',
    x: -7.5, z: -10.5,
    patrol: [{ x: -12.0, z: -12.0 }, { x: -4.0, z: -11.0 }],
  },
  {
    id: 'north-flank',
    x: 9.5, z: -11.5,
    patrol: [{ x: 5.0, z: -12.0 }, { x: 14.0, z: -11.0 }, { x: 14.0, z: -3.0 }],
  },
];

export const HOSTAGE_SPAWNS = [
  { id: 'bravo-1', name: 'SGT. REYES', x: -11.0, z: -5.2, rotY: 0.4 },
  { id: 'bravo-2', name: 'CPL. MILLER', x: 11.2, z: 4.2, rotY: -0.5 },
];

export const COVER_POINTS = [
  { x: -3.8, z: 14.2 },
  { x: 3.8, z: 14.2 },
  { x: -0.4, z: 5.2 },
  { x: -5.2, z: 0.8 },
  { x: 5.8, z: -0.8 },
  { x: -0.6, z: -6.8 },
  { x: -6.8, z: -12.2 },
  { x: 6.8, z: -12.2 },
  { x: 13.8, z: 1.5 },
  { x: -13.5, z: 1.2 },
];

export const SOLDIER_GLB_URL = 'https://threejs.org/examples/models/gltf/Soldier.glb';

// Deterministic terrain heightfield shared by environment, player, AI, and props
export function getTerrainHeight(x, z) {
  // Keep outpost core & approach road flat so structures sit cleanly
  const inOutpost = Math.abs(x) < 22 && Math.abs(z) < 19;
  const onRoad = Math.abs(x) < 8 && z >= 16 && z <= 46;
  if (inOutpost || onRoad) return 0;

  const distOutpost = Math.max(
    Math.hypot(Math.max(0, Math.abs(x) - 22), Math.max(0, Math.abs(z) - 19)),
    0
  );
  const distRoad = Math.max(0, Math.abs(x) - 8);
  const roadMask = z >= 15 && z <= 48 ? Math.min(1, distRoad / 12) : 1;
  const flatBlend = Math.min(1, distOutpost / 18) * roadMask;

  const h =
    Math.sin(x * 0.045) * Math.cos(z * 0.042) * 2.2 +
    Math.sin(x * 0.11 + z * 0.08) * 0.65 +
    Math.cos(x * 0.024 - z * 0.03) * 1.4;

  // Raise outer forest rim slightly to enclose the valley
  const r = Math.hypot(x, z);
  const rim = Math.max(0, (r - 50) * 0.08);
  return Math.max(-0.25, h * flatBlend + rim * 0.85);
}
