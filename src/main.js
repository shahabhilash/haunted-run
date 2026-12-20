import './styles.css';
import { Game } from './game.js';
import { DuelEngine } from './duel/duelEngine.js';

const canvas = document.getElementById('game-canvas');
const loadingScreen = document.getElementById('loading-screen');
const loadingFill = document.getElementById('loading-progress-fill');
const loadingStatus = document.getElementById('loading-status');
const mainMenu = document.getElementById('main-menu');
const menuSubtitle = document.getElementById('menu-subtitle');
const controlsHint = document.getElementById('controls-hint');
const mainModeButtons = Array.from(document.querySelectorAll('.main-mode-btn'));
const runOptionsGroup = document.getElementById('run-options-group');
const duelComingSoon = document.getElementById('duel-coming-soon');
const duelBossGroup = document.getElementById('duel-boss-group');
const duelBossSelect = document.getElementById('duel-boss-select');

const hud = document.getElementById('hud');
const pauseScreen = document.getElementById('pause-screen');
const caughtScreen = document.getElementById('caught-screen');
const caughtSummary = document.getElementById('caught-summary');
const finalScoreEl = document.getElementById('final-score');
const finalDistanceEl = document.getElementById('final-distance');
const finalCoinsEl = document.getElementById('final-coins');
const finalBanishedEl = document.getElementById('final-banished');
const terrorVignette = document.getElementById('terror-vignette');
const distortionOverlay = document.getElementById('supernatural-distortion');
const banishFlashEl = document.getElementById('banish-flash');
const dangerIndicator = document.getElementById('danger-indicator');
const dangerLabel = document.getElementById('danger-label');
const hudDistance = document.getElementById('hud-distance');
const ammoPill = document.getElementById('ammo-pill');
const hudAmmo = document.getElementById('hud-ammo');
const shieldPill = document.getElementById('shield-pill');
const hudShieldTime = document.getElementById('hud-shield-time');
const shootBtn = document.getElementById('shoot-btn');
const shootBtnAmmo = document.getElementById('shoot-btn-ammo');
const startBtn = document.getElementById('start-btn');
const modeButtons = Array.from(document.querySelectorAll('.mode-btn'));
const menuSoundBtn = document.getElementById('menu-sound-btn');
const menuMixerBtn = document.getElementById('menu-mixer-btn');
const menuMixerDrawer = document.getElementById('menu-mixer-drawer');
const menuGfxBtn = document.getElementById('menu-gfx-btn');
const pauseBtn = document.getElementById('pause-btn');
const resumeBtn = document.getElementById('resume-btn');
const pauseSoundBtn = document.getElementById('pause-sound-btn');
const pauseRestartBtn = document.getElementById('pause-restart-btn');
const pauseMenuBtn = document.getElementById('pause-menu-btn');
const volumeSliders = Array.from(document.querySelectorAll('.vol-slider'));
const retryBtn = document.getElementById('retry-btn');
const caughtMenuBtn = document.getElementById('caught-menu-btn');
const errorScreen = document.getElementById('error-screen');

// Duel UI elements
const duelHud = document.getElementById('duel-hud');
const duelPHp = document.getElementById('duel-p-hp');
const duelPStam = document.getElementById('duel-p-stam');
const duelPWins = Array.from(document.querySelectorAll('#duel-p-wins .round-dot'));
const duelRoundTag = document.getElementById('duel-round-tag');
const duelTimerEl = document.getElementById('duel-timer');
const duelPauseBtn = document.getElementById('duel-pause-btn');
const duelEName = document.getElementById('duel-e-name');
const duelEHp = document.getElementById('duel-e-hp');
const duelEWins = Array.from(document.querySelectorAll('#duel-e-wins .round-dot'));
const duelComboBadge = document.getElementById('duel-combo-badge');
const duelBanner = document.getElementById('duel-banner');
const duelEndScreen = document.getElementById('duel-end-screen');
const duelEndTitle = document.getElementById('duel-end-title');
const duelEndSummary = document.getElementById('duel-end-summary');
const duelRematchBtn = document.getElementById('duel-rematch-btn');
const duelMenuBtn = document.getElementById('duel-menu-btn');

const duelUpBtn = document.getElementById('duel-up');
const duelDownBtn = document.getElementById('duel-down');
const duelLeftBtn = document.getElementById('duel-left');
const duelRightBtn = document.getElementById('duel-right');
const duelLightBtn = document.getElementById('duel-light-btn');
const duelHeavyBtn = document.getElementById('duel-heavy-btn');
const duelDodgeBtn = document.getElementById('duel-dodge-btn');
const duelBlockBtn = document.getElementById('duel-block-btn');
const duelSpecialBtn = document.getElementById('duel-special-btn');

let activeMainMode = 'run'; // 'run' | 'duel'
let lastDuelSnap = { playerWins: 0, enemyWins: 0, enemyName: '' };

function syncMainModeUI(mode) {
  activeMainMode = mode;
  for (const btn of mainModeButtons) {
    btn.classList.toggle('active', btn.dataset.mainMode === mode);
  }
  const isDuel = mode === 'duel';
  if (isDuel) {
    runOptionsGroup.setAttribute('hidden', '');
    duelBossGroup.setAttribute('hidden', '');
    if (duelComingSoon) duelComingSoon.removeAttribute('hidden');
    startBtn.textContent = 'Coming Soon';
    startBtn.disabled = true;
    menuSubtitle.textContent = '1v1 Arena Combat is currently in development.';
    controlsHint.textContent = 'Select Haunted Run above to play now.';
  } else {
    runOptionsGroup.removeAttribute('hidden');
    duelBossGroup.setAttribute('hidden', '');
    if (duelComingSoon) duelComingSoon.setAttribute('hidden', '');
    startBtn.textContent = 'Start Run';
    startBtn.disabled = false;
    menuSubtitle.textContent = 'Outrun the dark. Survive the night.';
    controlsHint.textContent =
      'Move: A / D / Swipe \u2022 Jump / Slide: Space / S \u2022 Shoot: E';
  }
}

function updateUIForState(state) {
  if (state === 'external') {
    mainMenu.classList.remove('visible');
    mainMenu.setAttribute('aria-hidden', 'true');
    hud.classList.remove('visible');
    hud.setAttribute('aria-hidden', 'true');
    caughtScreen.classList.remove('visible');
    caughtScreen.setAttribute('aria-hidden', 'true');
    return;
  }

  mainMenu.classList.toggle('visible', state === 'menu');
  mainMenu.setAttribute('aria-hidden', state !== 'menu' ? 'true' : 'false');

  hud.classList.toggle('visible', state === 'playing');
  hud.setAttribute('aria-hidden', state !== 'playing' ? 'true' : 'false');

  pauseScreen.classList.toggle('visible', state === 'paused');
  pauseScreen.setAttribute('aria-hidden', state !== 'paused' ? 'true' : 'false');

  caughtScreen.classList.toggle('visible', state === 'caught');
  caughtScreen.setAttribute('aria-hidden', state !== 'caught' ? 'true' : 'false');

  if (state !== 'playing') {
    terrorVignette.style.opacity = '0';
    distortionOverlay.style.opacity = '0';
    banishFlashEl.style.opacity = '0';
    dangerIndicator.classList.remove('visible');
    if (shieldPill) {
      shieldPill.setAttribute('hidden', '');
      shieldPill.classList.remove('expiring');
    }
  }
}

function updateUIForDuelState(state) {
  const showHud =
    state === 'round_intro' || state === 'fighting' || state === 'round_end';
  duelHud.classList.toggle('visible', showHud);
  duelHud.setAttribute('aria-hidden', !showHud ? 'true' : 'false');

  if (state === 'paused') {
    pauseScreen.classList.add('visible');
    pauseScreen.setAttribute('aria-hidden', 'false');
  } else {
    pauseScreen.classList.remove('visible');
    pauseScreen.setAttribute('aria-hidden', 'true');
  }

  const finished = state === 'victory' || state === 'defeat';
  duelEndScreen.classList.toggle('visible', finished);
  duelEndScreen.setAttribute('aria-hidden', !finished ? 'true' : 'false');
  if (finished) {
    duelEndTitle.textContent = state === 'victory' ? 'Victory' : 'Defeat';
    duelEndSummary.textContent = `${lastDuelSnap.enemyName} \u2022 Rounds ${lastDuelSnap.playerWins} - ${lastDuelSnap.enemyWins}`;
  }
}

function updateDuelHud({
  round,
  roundTimer,
  playerHp,
  playerMaxHp,
  playerStamina,
  playerMaxStamina,
  specialCooldown,
  playerWins,
  enemyWins,
  enemyName,
  enemyHp,
  enemyMaxHp,
  comboHits,
  bannerText,
}) {
  lastDuelSnap = { playerWins, enemyWins, enemyName };
  duelRoundTag.textContent = `R${round}`;
  duelTimerEl.textContent = String(Math.ceil(roundTimer));
  duelPHp.style.width = `${Math.max(0, (playerHp / playerMaxHp) * 100)}%`;
  duelPStam.style.width = `${Math.max(0, (playerStamina / playerMaxStamina) * 100)}%`;
  duelEName.textContent = enemyName;
  duelEHp.style.width = `${Math.max(0, (enemyHp / enemyMaxHp) * 100)}%`;

  duelPWins.forEach((dot, i) => dot.classList.toggle('won', i < playerWins));
  duelEWins.forEach((dot, i) => dot.classList.toggle('won', i < enemyWins));

  duelComboBadge.textContent = comboHits >= 2 ? `${comboHits} HIT` : '';
  duelSpecialBtn.classList.toggle('cooldown', specialCooldown > 0 || playerStamina < 30);

  if (bannerText) {
    duelBanner.textContent = bannerText;
    duelBanner.classList.add('visible');
  } else {
    duelBanner.classList.remove('visible');
  }
}

function syncSoundUI(muted) {
  const label = muted ? 'Sound: Off' : 'Sound: On';
  menuSoundBtn.textContent = label;
  menuSoundBtn.classList.toggle('muted', muted);
  menuSoundBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  pauseSoundBtn.textContent = label;
  pauseSoundBtn.classList.toggle('muted', muted);
}

function syncVolumeSliders(volumes) {
  for (const slider of volumeSliders) {
    const channel = slider.dataset.vol;
    if (channel && typeof volumes[channel] === 'number') {
      slider.value = String(Math.round(volumes[channel] * 100));
    }
  }
}

function syncGraphicsUI(level) {
  const shortLabel = level === 'low' ? 'Low' : level === 'high' ? 'High' : 'Med';
  menuGfxBtn.textContent = `Quality: ${shortLabel}`;
}

function syncModeUI(modeId) {
  for (const btn of modeButtons) {
    btn.classList.toggle('active', btn.dataset.mode === modeId);
  }
}

function updateHud({
  pressure,
  dangerActive = false,
  terrorIntensity,
  distortionIntensity = 0,
  aiState,
  distance,
  score,
  coins,
  ammo = 0,
  ammoEmptyFlash = 0,
  banishFlash = 0,
  defeatedGhosts = 0,
  dodged = 0,
  nearMisses = 0,
  shieldTimer = 0,
}) {
  terrorVignette.style.opacity = terrorIntensity.toFixed(3);
  distortionOverlay.style.opacity = distortionIntensity.toFixed(3);
  banishFlashEl.style.opacity = banishFlash.toFixed(3);

  hudDistance.textContent = String(Math.floor(distance));
  hudAmmo.textContent = String(ammo);
  shootBtnAmmo.textContent = String(ammo);
  ammoPill.classList.toggle('low', ammo > 0 && ammo <= 2);
  ammoPill.classList.toggle('empty', ammo <= 0 || ammoEmptyFlash > 0);
  shootBtn.classList.toggle('empty', ammo <= 0 || ammoEmptyFlash > 0);

  if (shieldPill && hudShieldTime) {
    if (shieldTimer > 0) {
      shieldPill.removeAttribute('hidden');
      hudShieldTime.textContent = `${shieldTimer.toFixed(1)}s`;
      shieldPill.classList.toggle('expiring', shieldTimer <= 1.8);
    } else {
      shieldPill.setAttribute('hidden', '');
      shieldPill.classList.remove('expiring');
    }
  }

  dangerIndicator.classList.toggle('visible', Boolean(dangerActive));
  if (dangerActive) {
    if (aiState === 'lunging' || aiState === 'caught') {
      dangerLabel.textContent = 'BEHIND YOU';
    } else if (aiState === 'reappearing') {
      dangerLabel.textContent = 'MANIFESTING';
    } else if (pressure >= 0.72) {
      dangerLabel.textContent = 'CLOSING IN';
    } else {
      dangerLabel.textContent = 'DANGER';
    }
  }

  finalDistanceEl.textContent = `${Math.floor(distance)}m`;
  finalScoreEl.textContent = score.toLocaleString();
  finalBanishedEl.textContent = String(defeatedGhosts);
  finalCoinsEl.textContent = String(coins);
  caughtSummary.textContent = `${dodged} dodged \u2022 ${nearMisses} near misses`;
}

function setLoadingProgress(percent, message) {
  loadingFill.style.width = `${percent}%`;
  loadingStatus.textContent = message;
}

function bindHoldControl(el, onDown, onUp) {
  const down = (e) => {
    e.preventDefault();
    e.stopPropagation();
    onDown();
  };
  const up = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (onUp) onUp();
  };
  el.addEventListener('touchstart', down, { passive: false });
  el.addEventListener('touchend', up, { passive: false });
  el.addEventListener('touchcancel', up, { passive: false });
  el.addEventListener('mousedown', down);
  if (onUp) {
    el.addEventListener('mouseup', up);
    el.addEventListener('mouseleave', up);
  }
}

function bootstrap() {
  let game = null;
  let duel = null;

  try {
    setLoadingProgress(30, 'Summoning the night...');
    game = new Game(canvas, {
      onStateChange: updateUIForState,
      onHudUpdate: updateHud,
    });

    setLoadingProgress(65, 'Carving the dueling temple...');
    duel = new DuelEngine(game.hauntedScene.renderer, game.audio, {
      onStateChange: updateUIForDuelState,
      onHudUpdate: updateDuelHud,
    });

    game.init();
    setLoadingProgress(100, 'Ready');
  } catch (err) {
    console.error('Failed to initialize THE HAUNTED RUN:', err);
    loadingScreen.classList.add('hidden');
    errorScreen.classList.add('visible');
    errorScreen.setAttribute('aria-hidden', 'false');
    return;
  }

  window.addEventListener('resize', () => {
    if (duel.active) duel.resize(window.innerWidth, window.innerHeight);
  });

  for (const btn of mainModeButtons) {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mainMode || 'run';
      syncMainModeUI(mode);
      if (game) game.menuStartBlocked = mode === 'duel';
    });
  }

  for (const btn of modeButtons) {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mode || 'standard';
      game.setGameMode(mode);
      syncModeUI(mode);
    });
  }

  startBtn.addEventListener('click', () => {
    if (activeMainMode === 'duel') {
      return;
    }
    duel.stopMatch();
    game.setExternalModeActive(false);
    game.startRun();
  });

  menuSoundBtn.addEventListener('click', () => {
    syncSoundUI(game.toggleMute());
  });

  menuMixerBtn.addEventListener('click', () => {
    const isHidden = menuMixerDrawer.hasAttribute('hidden');
    if (isHidden) {
      menuMixerDrawer.removeAttribute('hidden');
      menuMixerBtn.setAttribute('aria-expanded', 'true');
    } else {
      menuMixerDrawer.setAttribute('hidden', '');
      menuMixerBtn.setAttribute('aria-expanded', 'false');
    }
  });

  menuGfxBtn.addEventListener('click', () => {
    const order = ['low', 'medium', 'high'];
    const current = game.getGraphicsQuality();
    const next = order[(order.indexOf(current) + 1) % order.length];
    game.setGraphicsQuality(next);
    syncGraphicsUI(next);
  });

  pauseBtn.addEventListener('click', () => game.pauseRun());
  duelPauseBtn.addEventListener('click', () => duel.pauseMatch());

  // Runner Shoot button (prevents swipe leaks)
  shootBtn.addEventListener(
    'touchstart',
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      game.shoot();
    },
    { passive: false }
  );
  shootBtn.addEventListener(
    'touchmove',
    (e) => {
      e.preventDefault();
      e.stopPropagation();
    },
    { passive: false }
  );
  shootBtn.addEventListener('touchend', (e) => e.stopPropagation());
  shootBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    game.shoot();
  });

  // Mobile Duel virtual movement & combat controls
  const mobileVec = { x: 0, z: 0 };
  const pushMove = () => duel.setVirtualMove(mobileVec.x, mobileVec.z);
  bindHoldControl(duelUpBtn, () => { mobileVec.z = -1; pushMove(); }, () => { mobileVec.z = 0; pushMove(); });
  bindHoldControl(duelDownBtn, () => { mobileVec.z = 1; pushMove(); }, () => { mobileVec.z = 0; pushMove(); });
  bindHoldControl(duelLeftBtn, () => { mobileVec.x = -1; pushMove(); }, () => { mobileVec.x = 0; pushMove(); });
  bindHoldControl(duelRightBtn, () => { mobileVec.x = 1; pushMove(); }, () => { mobileVec.x = 0; pushMove(); });

  bindHoldControl(duelLightBtn, () => duel.triggerLightAttack());
  bindHoldControl(duelHeavyBtn, () => duel.triggerHeavyAttack());
  bindHoldControl(duelDodgeBtn, () => duel.triggerDodge());
  bindHoldControl(duelSpecialBtn, () => duel.triggerSpecialAttack());
  bindHoldControl(duelBlockBtn, () => duel.setBlock(true), () => duel.setBlock(false));

  // Shared Pause Overlay routes cleanly based on active mode
  resumeBtn.addEventListener('click', () => {
    if (duel.active) duel.resumeMatch();
    else game.resumeRun();
  });

  pauseSoundBtn.addEventListener('click', () => {
    syncSoundUI(game.toggleMute());
  });

  pauseRestartBtn.addEventListener('click', () => {
    if (duel.active) duel.startMatch(duelBossSelect.value);
    else game.startRun();
  });

  pauseMenuBtn.addEventListener('click', () => {
    if (duel.active) {
      duel.stopMatch();
      game.setExternalModeActive(false);
    }
    game.returnToMenu();
  });

  retryBtn.addEventListener('click', () => game.startRun());
  caughtMenuBtn.addEventListener('click', () => game.returnToMenu());

  duelRematchBtn.addEventListener('click', () => duel.startMatch(duelBossSelect.value));
  duelMenuBtn.addEventListener('click', () => {
    duel.stopMatch();
    game.setExternalModeActive(false);
    game.returnToMenu();
  });

  syncSoundUI(game.isMuted());
  syncVolumeSliders(game.getVolumes());
  syncGraphicsUI(game.getGraphicsQuality());
  syncModeUI(game.getGameMode());
  syncMainModeUI('run');

  for (const slider of volumeSliders) {
    slider.addEventListener('input', () => {
      const val = Number(slider.value) / 100;
      const channel = slider.dataset.vol;
      if (channel === 'master') game.setMasterVolume(val);
      else if (channel === 'music') game.setMusicVolume(val);
      else if (channel === 'sfx') game.setSfxVolume(val);
      syncVolumeSliders(game.getVolumes());
    });
  }

  requestAnimationFrame(() => {
    loadingScreen.classList.add('hidden');
    game.setMenuReady();
  });
}

bootstrap();
