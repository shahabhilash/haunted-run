import './styles.css';
import { Game } from './game.js';

const canvas = document.getElementById('game-canvas');
const loadingScreen = document.getElementById('loading-screen');
const loadingFill = document.getElementById('loading-progress-fill');
const loadingStatus = document.getElementById('loading-status');
const mainMenu = document.getElementById('main-menu');
const hud = document.getElementById('hud');
const caughtScreen = document.getElementById('caught-screen');
const caughtSummary = document.getElementById('caught-summary');
const terrorVignette = document.getElementById('terror-vignette');
const distortionOverlay = document.getElementById('supernatural-distortion');
const dreadFill = document.getElementById('dread-fill');
const dreadStatus = document.getElementById('dread-status');
const hudDistance = document.getElementById('hud-distance');
const hudScore = document.getElementById('hud-score');
const hudCombo = document.getElementById('hud-combo');
const hudCoins = document.getElementById('hud-coins');
const biomeBadge = document.getElementById('biome-badge');
const shieldPill = document.getElementById('shield-pill');
const shieldTime = document.getElementById('shield-time');
const boostPill = document.getElementById('boost-pill');
const boostTime = document.getElementById('boost-time');
const eventAlertEl = document.getElementById('event-alert');
const startBtn = document.getElementById('start-btn');
const menuBtn = document.getElementById('menu-btn');
const hudGfxBtn = document.getElementById('hud-gfx-btn');
const gfxButtons = Array.from(document.querySelectorAll('.gfx-btn'));
const retryBtn = document.getElementById('retry-btn');
const caughtMenuBtn = document.getElementById('caught-menu-btn');
const errorScreen = document.getElementById('error-screen');

function updateUIForState(state) {
  mainMenu.classList.toggle('visible', state === 'menu');
  mainMenu.setAttribute('aria-hidden', state !== 'menu' ? 'true' : 'false');

  hud.classList.toggle('visible', state === 'playing');
  hud.setAttribute('aria-hidden', state !== 'playing' ? 'true' : 'false');

  caughtScreen.classList.toggle('visible', state === 'caught');
  caughtScreen.setAttribute('aria-hidden', state !== 'caught' ? 'true' : 'false');

  if (state !== 'playing') {
    terrorVignette.style.opacity = '0';
    distortionOverlay.style.opacity = '0';
    eventAlertEl.classList.remove('visible');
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
  biomeName,
}) {
  const pct = Math.round(pressure * 100);
  dreadFill.style.width = `${pct}%`;
  terrorVignette.style.opacity = terrorIntensity.toFixed(3);
  distortionOverlay.style.opacity = distortionIntensity.toFixed(3);
  hudDistance.textContent = String(Math.floor(distance));
  hudScore.textContent = score.toLocaleString();
  hudCombo.textContent = `${multiplier}x`;
  hudCoins.textContent = String(coins);

  if (biomeName) {
    biomeBadge.textContent = `Ch ${chapter} \u2022 ${biomeName}`;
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

  caughtSummary.textContent = `Score ${score.toLocaleString()} \u2022 ${Math.floor(distance)}m \u2022 ${coins} Coins \u2022 Ch ${chapter} \u2022 ${dodged} Dodged (${nearMisses} Near Misses)`;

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

  menuBtn.addEventListener('click', () => {
    game.returnToMenu();
  });

  retryBtn.addEventListener('click', () => {
    game.startRun();
  });

  caughtMenuBtn.addEventListener('click', () => {
    game.returnToMenu();
  });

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
