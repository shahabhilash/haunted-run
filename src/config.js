export const CONFIG = {
  // Three running lanes: left (-1), center (0), right (+1)
  LANES: [-2.5, 0, 2.5],
  DEFAULT_LANE_INDEX: 1,
  LANE_WIDTH: 2.5,
  ROAD_WIDTH: 8.4,

  // Infinite scrolling track segments
  SEGMENT_LENGTH: 28,
  SEGMENT_COUNT: 7,
  BIOME_SPAN_METERS: 110,

  // Progression, Scoring, Combo & Power-Ups (strictly in-memory)
  PROGRESSION: {
    SCORE_PER_METER: 10,
    COIN_VALUE: 50,
    DODGE_BONUS: 25,
    NEAR_MISS_BONUS: 120,
    ROUTE_EXPLORER_BONUS: 100,
    CHAPTER_BONUS: 300,
    MILESTONE_METERS: [100, 250, 500, 750, 1000],
    MAX_COMBO_MULTIPLIER: 5,
    COMBO_STEP_PER_MULTIPLIER: 4,
    SHIELD_DURATION: 5.0,
    SHIELD_COOLDOWN_SEC: 24,
    SHIELD_MIN_DISTANCE: 340,
    SHIELD_MAX_EXTRA_DISTANCE: 220,
    BOOST_DURATION: 3.2,
    BOOST_SPEED_BONUS: 3.5,
    BOOST_COOLDOWN_SEC: 14,
    BOOST_MIN_DISTANCE: 190,
    BOOST_MAX_EXTRA_DISTANCE: 110,
    ANY_POWERUP_MIN_GAP_M: 85,
    ANY_POWERUP_COOLDOWN_SEC: 7,
    CHASE_SEQUENCE_DURATION: 6.5,
    LETHAL_SEVERITY: 0.55,
    HIT_COOLDOWN: 0.28,
  },

  // Smooth time-based difficulty curve (0-30s, 30-60s, 60-90s, 90-120s, 120s+)
  DIFFICULTY_PHASES: [
    { startSec: 0, endSec: 30, startSpeed: 11.2, endSpeed: 14.5, minGapSec: 2.65, maxGapSec: 2.35 },
    { startSec: 30, endSec: 60, startSpeed: 14.5, endSpeed: 18.2, minGapSec: 2.35, maxGapSec: 1.95 },
    { startSec: 60, endSec: 90, startSpeed: 18.2, endSpeed: 22.0, minGapSec: 1.95, maxGapSec: 1.6 },
    { startSec: 90, endSec: 120, startSpeed: 22.0, endSpeed: 25.5, minGapSec: 1.6, maxGapSec: 1.32 },
  ],

  // Supernatural Projectile Combat & Limited Ammo (strictly in-memory)
  COMBAT: {
    INITIAL_AMMO: 3,
    MAX_AMMO: 8,
    AMMO_PICKUP_AMOUNT: 2,
    PROJECTILE_SPEED: 52,
    FIRE_COOLDOWN: 0.26,
    PROJECTILE_MAX_Z: -76,
    KILL_BONUS_BASE: 180,
    BOSS_KILL_BONUS: 360,
    BANISH_PRESSURE_RELIEF: 0.12,
  },

  // Player movement & physics
  RUN_SPEED: 11.2,
  MAX_RUN_SPEED: 28.5,
  EXTREME_START_SPEED: 25.5,
  SPEED_RAMP_PER_SEC: 0.12,
  LANE_SWITCH_SPEED: 18.5,
  JUMP_VELOCITY: 12.8,
  GRAVITY: 35,
  FAST_FALL_GRAVITY: 70,
  SLIDE_DURATION: 0.72,
  JUMP_BUFFER_TIME: 0.16,
  SLIDE_BUFFER_TIME: 0.16,

  // Player collision boundaries (tight core bounds prevent unfair invisible hits)
  PLAYER_BOUNDS: {
    WIDTH: 0.5,
    DEPTH: 0.44,
    STAND_HEIGHT: 1.94,
    SLIDE_HEIGHT: 0.94,
    MIN_X: -2.65,
    MAX_X: 2.65,
    GROUND_Y: 0,
  },

  // Touch gesture threshold (pixels) for zero-lag swipe detection
  SWIPE_THRESHOLD_PX: 24,

  // Three graphics quality presets (stored in memory only)
  GRAPHICS_PRESETS: {
    low: {
      id: 'low',
      label: 'Low',
      pixelRatioCap: 1.0,
      shadows: false,
      shadowSize: 512,
      particleScale: 0.35,
      postDistortion: false,
      waterReflections: false,
      cameraFovEffects: false,
    },
    medium: {
      id: 'medium',
      label: 'Medium',
      pixelRatioCap: 1.5,
      shadows: true,
      shadowSize: 1024,
      particleScale: 0.7,
      postDistortion: true,
      waterReflections: true,
      cameraFovEffects: true,
    },
    high: {
      id: 'high',
      label: 'High',
      pixelRatioCap: 2.0,
      shadows: true,
      shadowSize: 2048,
      particleScale: 1.0,
      postDistortion: true,
      waterReflections: true,
      cameraFovEffects: true,
    },
  },
  DEFAULT_GRAPHICS: 'medium',

  // Run modes (strictly in-memory)
  GAME_MODES: {
    standard: {
      id: 'standard',
      label: 'Standard',
      speedScale: 1.0,
      pressureScale: 1.0,
    },
    nightmare: {
      id: 'nightmare',
      label: 'Nightmare',
      speedScale: 1.14,
      pressureScale: 1.35,
    },
  },
  DEFAULT_MODE: 'standard',

  // Supernatural Ghost Antagonist & Chase-Pressure System
  GHOST: {
    MIN_CHASE_Z: 1.1,
    MAX_CHASE_Z: 4.3,
    LUNGE_Z: 0.85,
    REAPPEAR_START_Z: -4.2,
    AGGRESSION_RAMP_SECONDS: 90,
    CATCH_DURATION: 0.62,
    BASE_PRESSURE: 0.18,
    MISTAKE_CURB_BUMP: 0.28,
    CLEAN_DECAY_RATE: 0.042,
    PASSIVE_CREEP_BASE: 0.022,
    PASSIVE_CREEP_MAX: 0.088,
    LATERAL_OFFSET: 1.05,
  },

  // Camera framing (clear third-person perspective with unobstructed runner & track ahead)
  CAMERA: {
    FOV: 60,
    NEAR: 0.1,
    FAR: 180,
    MENU_POS: { x: 3.1, y: 2.65, z: 6.2 },
    MENU_LOOK_AT: { x: -0.45, y: 1.45, z: -7.5 },
    PLAY_POS: { x: 0, y: 4.75, z: 8.8 },
    PLAY_LOOK_AT: { x: 0, y: 1.35, z: -12.5 },
    TRANSITION_SPEED: 4.2,
  },

  // Atmospheric horror palette
  COLORS: {
    SKY_BG: 0x070910,
    FOG: 0x090d17,
    FOG_DENSITY: 0.024,
    HEMI_SKY: 0x4f689c,
    HEMI_GROUND: 0x100e16,
    MOONLIGHT: 0xa2beff,
    RIM_LIGHT: 0x4a6494,
    MOON_DISC: 0xdce8ff,
    LANTERN_WARM: 0xff9a3c,
    GROUND_OUTER: 0x11141c,
    STONE_CURB: 0x2a2e39,
    BARK: 0x1c181a,
    IRON: 0x171920,
  },

  // Five distinct horror environments cycled seamlessly during endless play
  BIOMES: [
    {
      id: 'cursed_temple',
      name: 'Cursed Temple',
      skyBg: 0x0c0e18,
      fogColor: 0x141522,
      fogDensity: 0.017,
      hemiSky: 0x7b88b8,
      hemiGround: 0x1b1518,
      hemiIntensity: 0.95,
      moonColor: 0xffd2a6, // Warm golden-dusk directional sunlight through temple ruins
      moonIntensity: 1.75,
      rimColor: 0x5c76a8,
      skyVisible: 1,
      sunGlow: 1,
      obstacles: ['falling_pillar', 'collapsing_tunnel', 'fire_wall', 'broken_bridge', 'iron_spikes', 'fallen_structure', 'hanging_chains', 'swinging_lanterns', 'suspended_beam'],
    },
    {
      id: 'haunted_forest',
      name: 'Haunted Forest',
      skyBg: 0x060d10,
      fogColor: 0x0a1619,
      fogDensity: 0.026,
      hemiSky: 0x4d807d,
      hemiGround: 0x0d1510,
      hemiIntensity: 0.85,
      moonColor: 0x9de6d8, // Cool silver-teal moonlight filtering through dense canopy
      moonIntensity: 1.48,
      rimColor: 0x3b7068,
      skyVisible: 1,
      sunGlow: 0,
      obstacles: ['falling_tree', 'cursed_statue', 'spiked_barricade', 'shadow_barrier', 'iron_spikes', 'broken_cart', 'abandoned_vehicle', 'hanging_branches', 'swinging_lanterns', 'suspended_beam'],
    },
    {
      id: 'dead_village',
      name: 'Dead Village',
      skyBg: 0x11090c,
      fogColor: 0x180d11,
      fogDensity: 0.022,
      hemiSky: 0x965b4f,
      hemiGround: 0x180e0c,
      hemiIntensity: 0.88,
      moonColor: 0xffbe94, // Ember-tinted moonlight & burning rooftops
      moonIntensity: 1.52,
      rimColor: 0x8f412a,
      skyVisible: 1,
      sunGlow: 0.25,
      obstacles: ['fire_wall', 'spiked_barricade', 'broken_bridge', 'cracked_road', 'shadow_barrier', 'broken_cart', 'abandoned_vehicle', 'damaged_lamp', 'wrecked_carriage', 'fallen_structure', 'swinging_lanterns', 'hanging_branches', 'suspended_beam'],
    },
    {
      id: 'forbidden_cave',
      name: 'Forbidden Cave',
      skyBg: 0x040712,
      fogColor: 0x060b18,
      fogDensity: 0.025,
      hemiSky: 0x36729e,
      hemiGround: 0x080c16,
      hemiIntensity: 0.8,
      moonColor: 0x76d2ff, // Bioluminescent crystal & cavern-mouth light
      moonIntensity: 1.25,
      rimColor: 0x563f9e,
      skyVisible: 0,
      sunGlow: 0,
      obstacles: ['collapsing_tunnel', 'falling_pillar', 'broken_bridge', 'underground_crystal', 'shadow_barrier', 'hanging_chains', 'suspended_beam'],
    },
    {
      id: 'haunted_palace',
      name: 'Haunted Palace',
      skyBg: 0x0b0716,
      fogColor: 0x120a20,
      fogDensity: 0.02,
      hemiSky: 0x7855a6,
      hemiGround: 0x150d1b,
      hemiIntensity: 0.92,
      moonColor: 0xcfb4ff, // Pale violet moonlight across grand gothic halls
      moonIntensity: 1.55,
      rimColor: 0x8c2f4f,
      skyVisible: 1,
      sunGlow: 0,
      obstacles: ['shadow_barrier', 'broken_bridge', 'iron_spikes', 'fire_wall', 'collapsing_tunnel', 'cursed_statue', 'wrecked_carriage', 'damaged_lamp', 'fallen_structure', 'swinging_lanterns', 'hanging_chains', 'suspended_beam'],
    },
  ],
};
