// Save Your Brothers — Main Game Orchestrator
import * as THREE from 'three';
import { DEFAULT_SETTINGS, QUALITY_PRESETS, WEAPON_CONFIG } from './config.js';
import { createPBRTextures, disposeTextures } from './textures.js';
import { TacticalAudio } from './audio.js';
import { Environment } from './environment.js';
import { loadSoldierGLTF, applyGLTFToActor } from './characters.js';
import { WeaponSystem } from './weapon.js';
import { PlayerController } from './player.js';
import { EnemyManager } from './enemyAI.js';
import { HostageManager } from './hostages.js';
import { MissionTracker } from './mission.js';
import { TacticalUI } from './ui.js';

class SaveYourBrothersGame {
  constructor() {
    this.settings = { ...DEFAULT_SETTINGS };
    try {
      const saved = JSON.parse(localStorage.getItem('syb_settings_v2') || 'null');
      if (saved && typeof saved === 'object') Object.assign(this.settings, saved);
    } catch (_) {}

    this.keys = {};
    this.mouseDown = false;
    this.pointerLocked = false;
    this.rafId = null;
    this.lastTime = 0;
    this.elapsedSim = 0;
    this.cachedGLTF = null;
    this.alertState = 'CLEAR';

    this._initRenderer();
    this._initWorld();
    this._initEvents();

    // Load optional high-detail rigged GLTF soldier upgrade
    loadSoldierGLTF(
      (gltf) => {
        this.cachedGLTF = gltf;
        this._applyGLTFToAll();
      },
      (msg) => this.ui.setLoadingStatus(msg, true)
    );

    this.ui.showScreen('MENU');
    this._updateHudFrame(0);
    this.lastTime = performance.now();
    this._loop(this.lastTime);
  }

  _initRenderer() {
    const preset = QUALITY_PRESETS[this.settings.quality] || QUALITY_PRESETS.medium;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9fb2ac);
    this.scene.fog = new THREE.FogExp2(0xa6b6ac, preset.fogDensity);

    this.camera = new THREE.PerspectiveCamera(WEAPON_CONFIG.hipFov, window.innerWidth / window.innerHeight, 0.08, 260);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap));
    this.renderer.shadowMap.enabled = preset.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    const mount = document.getElementById('game');
    mount.innerHTML = '';
    mount.appendChild(this.renderer.domElement);

    // Three-point outdoor golden-hour tactical lighting
    this.hemiLight = new THREE.HemisphereLight(0xd9e8f2, 0x3b482e, 1.35);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe1b8, 3.1);
    this.sunLight.position.set(-42, 62, 34);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
    this.sunLight.shadow.camera.left = -58;
    this.sunLight.shadow.camera.right = 58;
    this.sunLight.shadow.camera.top = 58;
    this.sunLight.shadow.camera.bottom = -58;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 160;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.04;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight(0x9ec0d4, 0.72);
    this.fillLight.position.set(38, 22, -28);
    this.scene.add(this.fillLight);
  }

  _initWorld() {
    this.textures = createPBRTextures();
    this.audio = new TacticalAudio(this.settings);
    this.env = new Environment(this.scene, this.textures, this.settings.quality);
    this.player = new PlayerController(this.camera, this.audio, this.settings);
    this.weapon = new WeaponSystem(this.scene, this.camera, this.textures, this.audio);
    this.enemies = new EnemyManager(this.scene, this.audio);
    this.hostages = new HostageManager(this.scene, this.audio);
    this.mission = new MissionTracker();

    this.ui = new TacticalUI(this.settings, {
      onStart: () => this.startMission(),
      onResume: () => this.resumeMission(),
      onRestart: () => this.restartMission(),
      onMainMenu: () => this.returnToMenu(),
      onSettingsChanged: () => this._saveAndApplySettings(),
      onQualityChanged: (q) => this._applyQuality(q),
    });
  }

  _applyGLTFToAll() {
    if (!this.cachedGLTF) return;
    for (const e of this.enemies.enemies) applyGLTFToActor(e, this.cachedGLTF, false);
    for (const h of this.hostages.hostages) applyGLTFToActor(h, this.cachedGLTF, true);
  }

  _saveAndApplySettings() {
    try { localStorage.setItem('syb_settings_v2', JSON.stringify(this.settings)); } catch (_) {}
    this.audio.applyVolumes();
  }

  _applyQuality(q) {
    const preset = QUALITY_PRESETS[q] || QUALITY_PRESETS.medium;
    this._saveAndApplySettings();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap));
    this.sunLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
    if (this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose();
      this.sunLight.shadow.map = null;
    }
    this.scene.fog.density = preset.fogDensity;
    this.ui.showToast(`GRAPHICS: ${preset.label.toUpperCase()}`);
  }

  startMission() {
    this.audio.init();
    this.mission.status = 'PLAYING';
    this.ui.showScreen('PLAYING');
    this.ui.showToast('OPERATION STARTED — MOVE NORTH', 2.4);
    this._requestLock();
  }

  pauseMission() {
    if (this.mission.status !== 'PLAYING') return;
    this.mission.status = 'PAUSED';
    this.mouseDown = false;
    this.weapon.isAds = false;
    Object.keys(this.keys).forEach((k) => (this.keys[k] = false));
    this.ui.showScreen('PAUSED');
  }

  resumeMission() {
    if (this.mission.status !== 'PAUSED') return;
    this.audio.init();
    this.mission.status = 'PLAYING';
    this.lastTime = performance.now();
    this.ui.showScreen('PLAYING');
    this._requestLock();
  }

  returnToMenu() {
    this.keys = {};
    this.mouseDown = false;
    this.alertState = 'CLEAR';
    this.player.reset();
    this.weapon.reset();
    this.enemies.spawnAll();
    this.hostages.spawnAll();
    if (this.cachedGLTF) this._applyGLTFToAll();
    this.mission.reset();
    this.mission.status = 'MENU';
    this.ui.showScreen('MENU');
  }

  restartMission() {
    this.audio.init();
    this.keys = {};
    this.mouseDown = false;
    this.alertState = 'CLEAR';
    this.player.reset();
    this.weapon.reset();
    this.enemies.spawnAll();
    this.hostages.spawnAll();
    if (this.cachedGLTF) this._applyGLTFToAll();
    this.mission.reset();
    this.mission.status = 'PLAYING';
    this.lastTime = performance.now();
    this.ui.showScreen('PLAYING');
    this.ui.showToast('MISSION RESTARTED', 1.8);
    this._requestLock();
  }

  _finishMission(win) {
    this.mission.status = win ? 'VICTORY' : 'DEFEAT';
    this.mouseDown = false;
    this.weapon.isAds = false;
    Object.keys(this.keys).forEach((k) => (this.keys[k] = false));
    document.exitPointerLock?.();
    if (win) this.audio.playMissionSuccess();
    else this.audio.playMissionFail();

    this.ui.showResult(win, {
      kills: this.mission.kills,
      totalEnemies: this.mission.totalEnemies,
      rescued: this.mission.rescued,
      totalHostages: this.mission.totalHostages,
      accuracy: this.mission.getAccuracy(),
      time: this.mission.getFormattedTime(),
    });
  }

  _requestLock() {
    try {
      const el = this.renderer.domElement;
      if (el.requestPointerLock) {
        const res = el.requestPointerLock();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch (_) {}
  }

  _initEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
      if (!this.pointerLocked && this.mission.status === 'PLAYING') {
        this.pauseMission();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      this.keys[e.code] = true;

      if (this.mission.status === 'PLAYING') {
        if (e.code === 'KeyR') {
          this.weapon.startReload((t) => this.ui.showToast(t, 1.3));
        } else if (e.code === 'KeyE') {
          this._tryRescue();
        } else if (e.code === 'Escape') {
          this.pauseMission();
        }
      }
    });

    document.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    document.addEventListener('mousemove', (e) => {
      if (this.mission.status !== 'PLAYING' || !this.pointerLocked) return;
      this.player.onMouseMove(e.movementX, e.movementY);
    });

    document.addEventListener('mousedown', (e) => {
      if (this.mission.status !== 'PLAYING') return;
      // Allow clicking canvas inside iframes where pointer lock may be restricted
      if (!this.pointerLocked && e.target === this.renderer.domElement) {
        this._requestLock();
      }
      if (e.button === 0) {
        this.mouseDown = true;
        this._fireOnce();
      } else if (e.button === 2) {
        this.weapon.isAds = true;
      }
    });

    document.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDown = false;
      if (e.button === 2) this.weapon.isAds = false;
    });

    document.addEventListener('contextmenu', (e) => {
      if (this.mission.status === 'PLAYING') e.preventDefault();
    });
  }

  _tryRescue() {
    const target = this.hostages.findInteractable(this.player.pos, 3.6);
    if (!target) return;
    if (this.hostages.rescue(target)) {
      this.mission.rescued = this.hostages.getRescuedCount();
      this.ui.showToast(
        this.hostages.allRescued()
          ? 'BOTH BROTHERS RESCUED — REACH EXTRACTION!'
          : `${target.name} RESCUED — FOLLOWING`,
        2.8
      );
    }
  }

  _fireOnce() {
    if (this.mission.status !== 'PLAYING') return;
    this.weapon.tryFire(this.enemies.enemies, this.env.occluders, {
      onShot: () => {
        this.mission.shotsFired++;
        this.player.addRecoil(0.011, (Math.random() - 0.5) * 0.006);
        this.enemies.onGunshotHeard(this.player.pos, 36);
      },
      onEmpty: () => {
        this.ui.showToast('MAGAZINE EMPTY — PRESS R', 1.4);
      },
      onEnemyHit: (enemy, dmg, isHead) => {
        this.mission.shotsHit++;
        if (isHead) this.mission.headshots++;
        const killed = this.enemies.damageEnemy(enemy, dmg, this.player.pos, this.player.yaw);
        this.ui.flashHitmarker(killed);
        if (killed) {
          this.mission.kills++;
          this.ui.showToast(isHead ? 'HEADSHOT — HOSTILE DOWN' : 'HOSTILE NEUTRALIZED', 1.6);
        }
        return killed;
      },
    });
  }

  _updateHudFrame(movingNorm) {
    const alive = this.enemies.getAliveCount();
    const obj = this.mission.getObjectiveText(this.hostages.allRescued(), alive);
    this.ui.updateHud({
      health: this.player.health,
      ammo: this.weapon.ammo,
      reserve: this.weapon.reserve,
      reloading: this.weapon.reloading,
      rescued: this.hostages.getRescuedCount(),
      totalHostages: this.mission.totalHostages,
      aliveEnemies: alive,
      obj,
      alertState: this.alertState,
      adsFactor: this.weapon.adsFactor,
      movingNorm,
    });
  }

  _loop(now) {
    this.rafId = requestAnimationFrame((t) => this._loop(t));
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    this.elapsedSim += dt;

    // Subtle atmospheric camera drift on menu screen
    if (this.mission.status === 'MENU') {
      const sway = Math.sin(this.elapsedSim * 0.25) * 2.2;
      this.camera.position.set(sway, 3.6, 40.5);
      this.camera.lookAt(0, 1.8, 8);
      this.weapon.root.visible = false;
      this.env.update(dt, this.elapsedSim, false);
      this.env.billboardSmoke(this.camera);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    this.weapon.root.visible = true;

    if (this.mission.status === 'PLAYING') {
      this.mission.elapsed += dt;
      const movingNorm = this.player.update(dt, this.keys, this.env.colliders, this.weapon.isAds);

      if (this.mouseDown) this._fireOnce();

      this.weapon.update(dt, this.elapsedSim, movingNorm, this.player.sprinting, () => {
        this.ui.showToast('RELOADED', 1.1);
      });

      this.alertState = this.enemies.update(
        dt,
        this.player.pos,
        this.player.yaw,
        this.env.colliders,
        this.env.occluders,
        (dmg) => {
          this.player.health -= dmg;
          this.audio.playPlayerHit();
          this.ui.flashDamage();
          if (this.player.health <= 0) {
            this.player.health = 0;
            this._finishMission(false);
          }
        }
      );

      this.hostages.update(dt, this.elapsedSim, this.player.pos, this.player.yaw, this.env.colliders);
      this.env.update(dt, this.elapsedSim, this.hostages.allRescued());
      this.env.billboardSmoke(this.camera);

      // Interactive proximity hint
      const nearHostage = this.hostages.findInteractable(this.player.pos, 3.6);
      if (nearHostage) {
        this.ui.setHint(`<kbd>E</kbd> RESCUE ${nearHostage.name}`);
      } else if (this.mission.canExtract(this.player.pos, false) && !this.hostages.allRescued()) {
        this.ui.setHint('EXTRACTION LOCKED — RESCUE BOTH BROTHERS FIRST');
      } else {
        this.ui.setHint('');
      }

      // Check extraction victory
      if (this.mission.canExtract(this.player.pos, this.hostages.allRescued())) {
        this._finishMission(true);
      }

      this._updateHudFrame(movingNorm);
      this.ui.updateCompassAndMarkers(
        this.camera,
        this.player.yaw,
        this.hostages.hostages,
        this.enemies.enemies,
        this.hostages.allRescued()
      );
      this.ui.tickTimers(dt);
    } else {
      // Keep smoke & lights softly alive while paused/finished
      this.env.update(dt, this.elapsedSim, this.hostages.allRescued());
      this.env.billboardSmoke(this.camera);
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.env?.dispose();
    this.audio?.dispose();
    if (this.textures) disposeTextures(this.textures);
    this.renderer?.dispose();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__SYB_GAME__ = new SaveYourBrothersGame();
});
