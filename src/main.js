import './styles.css';
import { Game } from './game.js';

const canvas = document.getElementById('game-canvas');
const loadingScreen = document.getElementById('loading-screen');
const loadingFill = document.getElementById('loading-progress-fill');
const loadingStatus = document.getElementById('loading-status');
const mainMenu = document.getElementById('main-menu');
const hud = document.getElementById('hud');
const pauseScreen = document.getElementById('pause-screen');
const caughtScreen = document.getElementById('caught-screen');
const caughtSummary = document.getElementById('caught-summary');
const finalScoreEl = document.getElementById('final-score');
const finalDistanceEl = document.getElementById('final-distance');
const finalCoinsEl = document.getElementById('final-coins');
const finalChapterEl = document.getElementById('final-chapter');
const terrorVignette = document.getElementById('terror-vignette');
const distortionOverlay = document.getElementById('supernatural-distortion');
const banishFlashEl = document.getElementById('banish-flash');
const dreadFill = document.getElementById('dread-fill');
const dreadStatus = document.getElementById('dread-status');
const hudDistance = document.getElementById('hud-distance');
const hudScore = document.getElementById('hud-score');
const hudCombo = document.getElementById('hud-combo');
const hudCoins = document.getElementById('hud-coins');
const ammoPill = document.getElementById('ammo-pill');
const hudAmmo = document.getElementById('hud-ammo');
const shootBtn = document.getElementById('shoot-btn');
const shootBtnAmmo = document.getElementById('shoot-btn-ammo');
const biomeBadge = document.getElementById('biome-badge');
const routePill = document.getElementById('route-pill');
const routeName = document.getElementById('route-name');
const shieldPill = document.getElementById('shield-pill');
const shieldTime = document.getElementById('shield-time');
const boostPill = document.getElementById('boost-pill');
const boostTime = document.getElementById('boost-time');
const eventAlertEl = document.getElementById('event-alert');
const startBtn = document.getElementById('start-btn');
const menuSoundBtn = document.getElementById('menu-sound-btn');
const pauseBtn = document.getElementById('pause-btn');
const resumeBtn = document.getElementById('resume-btn');
const pauseSoundBtn = document.getElementById('pause-sound-btn');
const pauseRestartBtn = document.getElementById('pause-restart-btn');
const pauseMenuBtn = document.getElementById('pause-menu-btn');
const hudGfxBtn = document.getElementById('hud-gfx-btn');
const gfxButtons = Array.from(document.querySelectorAll('.gfx-btn'));
const volumeSliders = Array.from(document.querySelectorAll('.vol-slider'));
const retryBtn = document.getElementById('retry-btn');
const caughtMenuBtn = document.getElementById('caught-menu-btn');
const errorScreen = document.getElementById('error-screen');

function updateUIForState(state) {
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
    eventAlertEl.classList.remove('visible');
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
  for (const btn of gfxButtons) {
    btn.classList.toggle('active', btn.dataset.gfx === level);
  }
  const shortLabel = level === 'low' ? 'Low' : level === 'high' ? 'High' : 'Med';
  hudGfxBtn.textContent = `GFX: ${shortLabel}`;
}

function updateHud({
  pressure,
  terrorIntensity,
  distortionIntensity = 0,
  aiState,
  distance,
  score,
  coins,
  multiplier,
  chapter,
  nearMisses,
  dodged,
  shieldTimer,
  boostTimer,
  eventAlert,
  ammo = 0,
  ammoEmptyFlash = 0,
  banishFlash = 0,
  defeatedGhosts = 0,
  biomeName,
  activeRoute,
}) {
  const pct = Math.round(pressure * 100);
  dreadFill.style.width = `${pct}%`;
  terrorVignette.style.opacity = terrorIntensity.toFixed(3);
  distortionOverlay.style.opacity = distortionIntensity.toFixed(3);
  banishFlashEl.style.opacity = banishFlash.toFixed(3);
  hudDistance.textContent = String(Math.floor(distance));
  hudScore.textContent = score.toLocaleString();
  hudCombo.textContent = `${multiplier}x`;
  hudCoins.textContent = String(coins);
  hudAmmo.textContent = String(ammo);
  shootBtnAmmo.textContent = String(ammo);
  ammoPill.classList.toggle('low', ammo > 0 && ammo <= 2);
  ammoPill.classList.toggle('empty', ammo <= 0 || ammoEmptyFlash > 0);
  shootBtn.classList.toggle('empty', ammo <= 0 || ammoEmptyFlash > 0);

  if (biomeName) {
    biomeBadge.textContent = `Ch ${chapter} \u2022 ${biomeName}`;
  }

  routePill.classList.toggle('active', Boolean(activeRoute));
  if (activeRoute) {
    routeName.textContent = activeRoute.toUpperCase();
  }

  shieldPill.classList.toggle('active', shieldTimer > 0);
  if (shieldTimer > 0) {
    shieldTime.textContent = `${shieldTimer.toFixed(1)}s`;
  }

  boostPill.classList.toggle('active', boostTimer > 0);
  if (boostTimer > 0) {
    boostTime.textContent = `${boostTimer.toFixed(1)}s`;
  }

  if (eventAlert) {
    eventAlertEl.textContent = eventAlert;
    eventAlertEl.classList.add('visible');
  } else {
    eventAlertEl.classList.remove('visible');
  }

  finalScoreEl.textContent = score.toLocaleString();
  finalDistanceEl.textContent = `${Math.floor(distance)}m`;
  finalCoinsEl.textContent = String(coins);
  finalChapterEl.textContent = String(chapter);
  caughtSummary.textContent = `${dodged} hazards dodged \u2022 ${defeatedGhosts} ghosts banished \u2022 ${nearMisses} near misses`;

  if (aiState === 'hidden' || aiState === 'vanishing') {
    dreadStatus.textContent = 'Vanished...';
  } else if (aiState === 'lunging' || aiState === 'caught') {
    dreadStatus.textContent = 'BEHIND YOU!';
  } else if (aiState === 'reappearing') {
    dreadStatus.textContent = 'Manifesting!';
  } else if (pressure >= 0.72) {
    dreadStatus.textContent = 'Closing In';
  } else if (pressure >= 0.42) {
    dreadStatus.textContent = 'Hunting';
  } else {
    dreadStatus.textContent = 'Stalking';
  }
}

function setLoadingProgress(percent, message) {
  loadingFill.style.width = `${percent}%`;
  loadingStatus.textContent = message;
}

function bootstrap() {
  let game = null;

  try {
    setLoadingProgress(25, 'Summoning the moonlit mist...');
    game = new Game(canvas, {
      onStateChange: updateUIForState,
      onHudUpdate: updateHud,
    });

    setLoadingProgress(65, 'Carving the three haunted lanes...');
    game.init();

    setLoadingProgress(100, 'Lighting the lantern...');
  } catch (err) {
    console.error('Failed to initialize THE HAUNTED RUN:', err);
    loadingScreen.classList.add('hidden');
    errorScreen.classList.add('visible');
    errorScreen.setAttribute('aria-hidden', 'false');
    return;
  }

  startBtn.addEventListener('click', () => {
    game.startRun();
  });

  menuSoundBtn.addEventListener('click', () => {
    syncSoundUI(game.toggleMute());
  });

  pauseBtn.addEventListener('click', () => {
    game.pauseRun();
  });

  // Prevent mobile Shoot taps from leaking into canvas swipe handlers or firing twice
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
  shootBtn.addEventListener('touchend', (e) => {
    e.stopPropagation();
  });
  shootBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    game.shoot();
  });

  resumeBtn.addEventListener('click', () => {
    game.resumeRun();
  });

  pauseSoundBtn.addEventListener('click', () => {
    syncSoundUI(game.toggleMute());
  });

  pauseRestartBtn.addEventListener('click', () => {
    game.startRun();
  });

  pauseMenuBtn.addEventListener('click', () => {
    game.returnToMenu();
  });

  retryBtn.addEventListener('click', () => {
    game.startRun();
  });

  caughtMenuBtn.addEventListener('click', () => {
    game.returnToMenu();
  });

  syncSoundUI(game.isMuted());
  syncVolumeSliders(game.getVolumes());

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

  for (const btn of gfxButtons) {
    btn.addEventListener('click', () => {
      const level = btn.dataset.gfx || 'medium';
      game.setGraphicsQuality(level);
      syncGraphicsUI(level);
    });
  }

  hudGfxBtn.addEventListener('click', () => {
    const order = ['low', 'medium', 'high'];
    const current = game.getGraphicsQuality();
    const next = order[(order.indexOf(current) + 1) % order.length];
    game.setGraphicsQuality(next);
    syncGraphicsUI(next);
  });

  syncGraphicsUI(game.getGraphicsQuality());

  // Allow the initial WebGL frame and progress bar to settle before revealing menu
  requestAnimationFrame(() => {
    setTimeout(() => {
      loadingScreen.classList.add('hidden');
      loadingScreen.setAttribute('aria-hidden', 'true');
      game.setMenuReady();
    }, 350);
  });

  window.addEventListener('beforeunload', () => {
    game.dispose();
  });
}

bootstrap();
