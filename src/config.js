export const CONFIG = {
  // Three running lanes: left (-1), center (0), right (+1)
  LANES: [-2.5, 0, 2.5],
  DEFAULT_LANE_INDEX: 1,
  LANE_WIDTH: 2.5,
  ROAD_WIDTH: 8.4,

  // Infinite scrolling track segments
  SEGMENT_LENGTH: 28,
  SEGMENT_COUNT: 7,

  // Player movement & physics
  RUN_SPEED: 11.5,
  MAX_RUN_SPEED: 19.5,
  SPEED_RAMP_PER_SEC: 0.085,
  LANE_SWITCH_SPEED: 15,
  JUMP_VELOCITY: 12.6,
  GRAVITY: 34,
  FAST_FALL_GRAVITY: 68,
  SLIDE_DURATION: 0.72,
  JUMP_BUFFER_TIME: 0.14,
  SLIDE_BUFFER_TIME: 0.14,

  // Player collision boundaries
  PLAYER_BOUNDS: {
    WIDTH: 0.64,
    DEPTH: 0.54,
    STAND_HEIGHT: 1.98,
    SLIDE_HEIGHT: 0.96,
    MIN_X: -2.65,
    MAX_X: 2.65,
    GROUND_Y: 0,
  },

  // Touch gesture threshold (pixels) for zero-lag swipe detection
  SWIPE_THRESHOLD_PX: 24,

  // Supernatural Ghost Antagonist & Chase-Pressure System
  GHOST: {
    MIN_CHASE_Z: 1.15,
    MAX_CHASE_Z: 4.4,
    LUNGE_Z: 0.88,
    REAPPEAR_START_Z: -4.2,
    AGGRESSION_RAMP_SECONDS: 90,
    BASE_PRESSURE: 0.18,
    MISTAKE_CURB_BUMP: 0.22,
    CLEAN_DECAY_RATE: 0.045,
    PASSIVE_CREEP_BASE: 0.015,
    PASSIVE_CREEP_MAX: 0.055,
    LATERAL_OFFSET: 1.05,
  },

  // Camera framing
  CAMERA: {
    FOV: 58,
    NEAR: 0.1,
    FAR: 180,
    MENU_POS: { x: 2.9, y: 2.5, z: 5.4 },
    MENU_LOOK_AT: { x: -0.3, y: 1.4, z: -6.0 },
    PLAY_POS: { x: 0, y: 4.1, z: 7.2 },
    PLAY_LOOK_AT: { x: 0, y: 1.4, z: -9.5 },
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
};
