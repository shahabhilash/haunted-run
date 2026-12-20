# THE HAUNTED RUN

A 3D third-person horror endless runner and 1v1 arena combat game built with **Three.js**, **Vanilla JavaScript ES Modules**, **HTML5**, **CSS3**, **Web Audio API**, and **Vite**.

Created and developed by **Abhilash Shah**.

---

## Game Modes

### 1. Haunted Run (Endless Horror Runner)
- **Realistic Third-Person Survival**: Articulated human survivor with running, jumping, fast-falling, sliding, stumbling, blocking, melee strike, and lantern/projectile visuals.
- **Five Seamless Horror Biomes**: Endless transitions across **Cursed Temple**, **Haunted Forest**, **Dead Village**, **Forbidden Cave**, and **Haunted Palace**, each with distinct lighting, fog, audio ambience, and hazard theming.
- **26 Pooled Horror Obstacles & Branching Routes**: Solid, collision-accurate hazards with swinging, falling, rolling, and collapsing animations (including broken gravestones, coffins, rusted gates, abandoned vehicles, broken carts, wrecked carriages, snapped street lamps, collapsing masonry, swinging lanterns, hanging chains, hanging forest boughs, and suspended gallows timber), plus interactive **Left / Center / Right** route forks.
- **Smooth Distance Difficulty & Obstacle Combos**: Gradual distance/time scaling unlocks new hazards, increases multi-lane roadblock frequency, and introduces curated 2-step and 3-step obstacle combinations while preserving fair reaction windows and solvable lane transitions.
- **Dynamic Antagonist & Horror Enemies**: Pursued relentlessly by **The Hunter** (adaptive chase-pressure AI) alongside progressive encounters with **The Crawler**, **The Phantom**, **The Screamer**, **The Brute**, and **The Shadow Twins**.
- **Supernatural Projectile Combat & Balanced Power-Ups**: Collect limited ammunition orbs along open lanes to fire grounded projectiles while running, alongside coins, uncommon **Speed Boost** pickups, and rare timed **Safety Ball (Shield Ward)** pickups (`5.0s` limited duration with cooldown and HUD/3D aura indicators).

### 2. Nightmare Duel (1v1 Horror Combat Arena — Coming Soon)
> **Status**: Currently marked as **Coming Soon** in the main menu while in active development.
- **Best-of-Three Temple Arena Combat**: Standalone fighting mode set in a torchlit ruined temple arena with round timers, stamina management, stagger, knockback, and slow-motion finishing impacts.
- **Five Boss Opponents**: Battle **The Temple Guardian**, **The Cursed Monk**, **The Shadow Stalker**, **The Fallen Priest**, and **The Nightmare Beast**, each with distinct proportions, visuals, and telegraphed attack patterns.
- **Tactical Combat Moveset**: Light attacks, heavy attacks, combo chains, kicks, blocking, directional dodging, and special strikes with desktop and mobile virtual controls.

---

## Project File Structure

```text
haunted-run/
├── index.html                  # App shell, Main Menu, HUD overlays, Pause/Game Over & Duel UI
├── package.json                # Project metadata, Three.js dependency, and Vite scripts
├── package-lock.json           # Locked dependency versions
├── LICENSE                     # MIT License (Copyright 2026 Abhilash Shah)
├── README.md                   # Project documentation
├── .gitignore                  # Git ignore rules
└── src/
    ├── main.js                 # UI wiring, mode switching, audio/graphics controls & HUD updates
    ├── styles.css              # Dark horror UI, HUD pills, mobile controls & responsive layouts
    ├── config.js               # Lanes, speed curves, difficulty phases, biomes, combat & power-up tuning
    ├── game.js                 # Endless runner loop, physics orchestration, scoring, shields & capture flow
    ├── scene.js                # Three.js WebGLRenderer, shadows, moon/rim lighting, fog & camera controller
    ├── environment.js          # Pooled infinite road segments, biome architecture, fog & atmospheric props
    ├── player.js               # Articulated human protagonist model, animations, bounds & 3D shield aura
    ├── ghost.js                # Main pursuing horror antagonist ("The Hunter") AI & capture animation
    ├── enemies.js              # Multi-enemy spawner & behaviors (Crawler, Phantom, Screamer, Brute, Twins)
    ├── obstacles.js            # 26 pooled horror obstacles, animations, swept-Z collision & combo sequencer
    ├── pickups.js              # Pooled coins, ammo orbs, Speed Boost & rare cooldown-gated Safety Ball pickups
    ├── projectiles.js          # Grounded projectile pool, trails & enemy hit/recoil reactions
    ├── audio.js                # Procedural Web Audio API sound engine (ambience, footsteps, chase & combat SFX)
    └── duel/
        ├── duelEngine.js       # Standalone 1v1 Nightmare Duel state machine, hit detection & round loop
        ├── arena.js            # Torchlit cursed temple fighting arena environment & lighting
        ├── fighter.js          # Player combat wrapper, attack windows, stamina, block & dodge physics
        └── opponents.js        # Five Nightmare Duel boss models, AI patterns & animations
```

---

## Controls

### Haunted Run (Endless Runner)
- **Desktop**:
  - `A` / `D` or `Left` / `Right` Arrow: Switch lanes
  - `W`, `Up` Arrow, or `Space`: Jump
  - `S` or `Down` Arrow: Slide (or fast-fall while airborne)
  - `E` or `F`: Fire supernatural projectile
  - `Q`: Melee strike
  - `C` or `Left Shift`: Guard / Block
  - `P` or `Escape`: Pause / Resume
- **Mobile**:
  - Swipe `Left` / `Right`: Switch lanes
  - Swipe `Up`: Jump
  - Swipe `Down`: Slide / Fast-fall
  - On-screen `Shoot` & `Pause` buttons

### Nightmare Duel (1v1 Arena)
- **Desktop**:
  - `W` / `A` / `S` / `D` or Arrow Keys: Move in arena
  - `Left Click` or `J`: Light attack
  - `Right Click` or `K`: Heavy attack
  - `Space`: Dodge
  - `Shift` or `L`: Block
  - `E`: Special attack
  - `P` or `Escape`: Pause / Resume
- **Mobile**:
  - On-screen D-pad movement controls and dedicated **Light**, **Heavy**, **Dodge**, **Block**, **Special**, and **Pause** buttons

---

## Running Locally

Prerequisites: **Node.js** (v18+ recommended) and **npm**.

1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the local development server:
   ```bash
   npm run dev
   ```
   Open the local URL printed in the terminal (default `http://localhost:5173/`).
3. Build and preview the production bundle:
   ```bash
   npm run build
   npm run preview
   ```

---

## Graphics & Audio Options

- **Graphics Presets**: Switch between **Low**, **Medium**, and **High** on the Main Menu to balance pixel ratio, shadow resolution, particle density, water reflections, and distortion effects.
- **Audio Mixer**: Built entirely with the **Web Audio API**, featuring adaptive biome ambience, surface-aware footsteps (stone, dirt, wood, metal, water), dynamic chase tension, combat impacts, and independent **Master / Music / SFX** controls unlocked after user interaction.

---

## Privacy & Zero-Storage Policy

- **No Persistence**: Zero databases, backends, cookies, `localStorage`, `sessionStorage`, `IndexedDB`, service workers, user accounts, or analytics/telemetry.
- **In-Memory Only**: All scores, coins, combos, distances, chapters, audio mute state, and graphics settings live strictly in temporary JavaScript memory and reset completely when refreshing or closing the page.

---

## License & Author

- **Author**: **Abhilash Shah**
- **Project License**: [MIT License](LICENSE) — Copyright (c) 2026 Abhilash Shah
- **Third-Party Libraries**:
  - **Three.js** (`^0.174.0`) — MIT License
  - **Vite** (`^6.2.0`, dev/build tooling) — MIT License
- **Assets**: All 3D models, canvas textures, shaders, animations, and audio effects are original procedural assets built specifically for this project.
