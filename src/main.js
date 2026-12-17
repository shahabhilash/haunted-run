import './styles.css';
import { Game } from './game.js';

const canvas = document.getElementById('game-canvas');
const loadingScreen = document.getElementById('loading-screen');
const loadingFill = document.getElementById('loading-progress-fill');
const loadingStatus = document.getElementById('loading-status');
const mainMenu = document.getElementById('main-menu');
const hud = document.getElementById('hud');
const startBtn = document.getElementById('start-btn');
const menuBtn = document.getElementById('menu-btn');
const errorScreen = document.getElementById('error-screen');

function updateUIForState(state) {
  mainMenu.classList.toggle('visible', state === 'menu');
  mainMenu.setAttribute('aria-hidden', state !== 'menu' ? 'true' : 'false');

  hud.classList.toggle('visible', state === 'playing');
  hud.setAttribute('aria-hidden', state !== 'playing' ? 'true' : 'false');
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
