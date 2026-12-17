# THE HAUNTED RUN

A 3D Horror Endless Runner built with Three.js, Vanilla JavaScript ES Modules, HTML5, CSS3, and the Web Audio API.

## Running Locally

Prerequisites: **Node.js** (v18+ recommended) and **npm**.

1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the development server:
   ```bash
   npm run dev
   ```
   Open the local URL printed in the terminal (default `http://localhost:5173/`).
3. Build and preview the production bundle:
   ```bash
   npm run build
   npm run preview
   ```

## Controls

- **Desktop**:
  - `A` / `D` or `Left` / `Right` Arrow: Switch lanes
  - `Space`, `W`, or `Up` Arrow: Jump
  - `S` or `Down` Arrow: Slide (fast-fall when airborne)
  - `P` or `Escape`: Pause / Resume
- **Mobile**:
  - Swipe Left / Right: Switch lanes
  - Swipe Up: Jump
  - Swipe Down: Slide

## Graphics Quality Presets

Select **Low**, **Medium**, or **High** on the Main Menu or cycle presets in-game (`GFX` button) to balance shadow resolution, pixel ratio, particle counts, water reflections, and screen distortion.

## Privacy & Storage

- Zero databases, backends, cookies, `localStorage`, `sessionStorage`, `IndexedDB`, service workers, or analytics/tracking.
- All scores, coins, combos, chapters, audio mute state, and graphics settings exist strictly in temporary JavaScript memory and reset completely on page refresh or close.

## Licenses & Assets

- Project code: [MIT License](LICENSE)
- **Three.js** (`0.174.0`): MIT License
- **Vite** (`6.4.6`, dev/build): MIT License
- All 3D models, textures, and audio are 100% original procedural Three.js geometry, HTML5 Canvas textures, and Web Audio API synthesis.
