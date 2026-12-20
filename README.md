# Save Your Brothers — Tactical FPS (Three.js)

A polished, modular browser-based tactical first-person shooter built with Three.js (r180), procedural PBR textures, spatial Web Audio, articulated tactical soldier rigs with optional GLTF `Soldier.glb` upgrade, a 10-state enemy AI FSM, dynamic hostage squad-follow AI, and a responsive tactical military HUD.

## Quick Start (Local Server)

Because this project uses ES Modules and an import map, serve the folder over HTTP (do not open `index.html` directly via `file://`):

```bash
# Option 1: Python 3
python3 -m http.server 8080

# Option 2: Node.js
npx serve .
```

Then open `http://localhost:8080` in Chrome, Edge, Firefox, or Safari.

Alternatively, open the standalone bundled `save-your-brothers.html` file directly on any static HTTP server.

## Project Structure

- `index.html` — Semantic shell & Three.js r180 import map
- `css/styles.css` — Tactical military HUD, compass, markers, hitmarker, menus & settings UI
- `js/config.js` — Quality presets, player/weapon constants, spawn points, cover nodes, shared `getTerrainHeight(x, z)`
- `js/textures.js` — Procedural PBR CanvasTextures (albedo, bump, roughness for ground, dirt road, concrete, wood, sandbags, tent canvas, helipad, smoke)
- `js/audio.js` — Procedural Web Audio engine (forest wind, distant birds, walk/sprint footsteps, rifle shot + echo, reload foley, spatial enemy gunfire, alerts, rescue chime, victory/defeat stings)
- `js/environment.js` — Gradient sky dome, heightfield terrain, dirt approach road, helipad with smoke flare, perimeter barbed-wire fence, concrete bunker, open-front tents, watchtower with sweeping spotlight, stacked sandbag cover walls, instanced pine forest, bushes, rocks & grass
- `js/characters.js` — Articulated procedural PBR tactical soldier rig (`idle`, `scared`, `patrol`, `walk`, `run`, `aim`, `shoot`, `dead`) + async loader for Three.js `Soldier.glb` with `SkeletonUtils.clone` & `AnimationMixer`
- `js/weapon.js` — Detailed M4-style assault rifle with holographic sight, animated magazine reload, ADS zoom, spring recoil, muzzle flash/light, tracers, spinning brass shell casings & impact particle bursts
- `js/player.js` — Pointer Lock FPS controller, smooth acceleration/deceleration, sprint, jump/gravity, shared sliding circle-vs-box/cylinder collision resolver
- `js/enemyAI.js` — 10-state FSM (`IDLE`, `PATROL`, `SUSPICIOUS`, `DETECT`, `CHASE`, `TAKE_COVER`, `AIM`, `ATTACK`, `SEARCH`, `DEAD`), vision cone + world LOS raycast, gunshot hearing alerts, cover seeking
- `js/hostages.js` — Captive teammate rescue (`E` key) + dynamic formation-follow AI with obstacle collision resolution
- `js/mission.js` — Objective tracker, extraction validation, kills/accuracy/time stats
- `js/ui.js` — Main menu, pause/settings menu, compass bar, world-space objective markers, hitmarker, notifications
- `js/main.js` — Engine bootstrap, Three.js WebGLRenderer (`ACESFilmicToneMapping`, `PCFSoftShadowMap`), game loop & clean state resets

## Controls

| Action | Key |
| --- | --- |
| Move | `W` `A` `S` `D` (or Arrow keys) |
| Look | Mouse (Pointer Lock) |
| Shoot | Left Click (hold for auto fire) |
| Aim Down Sights (ADS) | Right Click (hold) |
| Reload | `R` |
| Sprint | `Shift` (with `W`) |
| Jump | `Space` |
| Rescue Teammate | `E` (within 3.6m) |
| Pause / Settings | `ESC` |

## Assets & Sources

- **Three.js (`three@0.180.0`)** — MIT License — Loaded via jsDelivr CDN (`https://cdn.jsdelivr.net/npm/three@0.180.0/`).
- **Rigged Soldier Model (`Soldier.glb`)** — Three.js Official Examples repository (`https://threejs.org/examples/models/gltf/Soldier.glb`) — Loaded asynchronously with automatic fallback to the built-in articulated procedural PBR tactical soldier rig if unavailable/offline.
- **Textures & Audio** — 100% procedurally synthesized in-browser via HTML5 Canvas (`js/textures.js`) and Web Audio API (`js/audio.js`). Zero external audio or image dependencies.

## Known Limitations

- The external `Soldier.glb` model does not ship with separate `aim`, `shoot`, or `scared` clips; when it loads, it smoothly uses its `Idle`, `Walk`, and `Run` skeletal clips with a procedural collapse on death, while the built-in procedural rig has bespoke poses for every state.
- Collision uses lightweight sliding circle-vs-AABB/cylinder math without a full navmesh, so enemies navigating around long walls may occasionally hug a corner briefly before re-acquiring line of sight.
- Pointer Lock requires a desktop browser with a mouse and a user click; in restricted iframe environments that block Pointer Lock, movement and shooting still work.
