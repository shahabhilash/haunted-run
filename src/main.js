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
const finalBanishedEl = document.getElementById('final-banished');
const terrorVignette = document.getElementById('terror-vignette');
const distortionOverlay = document.getElementById('supernatural-distortion');
const banishFlashEl = document.getElementById('banish-flash');
const dangerIndicator = document.getElementById('danger-indicator');
const dangerLabel = document.getElementById('danger-label');
const hudDistance = document.getElementById('hud-distance');
const ammoPill = document.getElementById('ammo-pill');
const hudAmmo = document.getElementById('hud-ammo');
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
    dangerIndicator.classList.remove('visible');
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

  // Minimal danger indicator shown only when the ghost closes in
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

function bootstrap() {
  let game = null;

  try {
    setLoadingProgress(30, 'Summoning the night...');
    game = new Game(canvas, {
      onStateChange: updateUIForState,
      onHudUpdate: updateHud,
    });

    setLoadingProgress(70, 'Lighting the path...');
    game.init();

    setLoadingProgress(100, 'Ready');
  } catch (err) {
    console.error('Failed to initialize THE HAUNTED RUN:', err);
    loadingScreen.classList.add('hidden');
    errorScreen.classList.add('visible');
    errorScreen.setAttribute('aria-hidden', 'false');
    return;
  }

  for (const btn of modeButtons) {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mode || 'standard';
      game.setGameMode(mode);
      syncModeUI(mode);
    });
  }

  startBtn.addEventListener('click', () => {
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
  syncGraphicsUI(game.getGraphicsQuality());
  syncModeUI(game.getGameMode());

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
