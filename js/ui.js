// Save Your Brothers — Tactical HUD, Compass, World Markers, Hitmarker & Settings UI
import * as THREE from 'three';
import { EXTRACTION_ZONE } from './config.js';

const $ = (id) => document.getElementById(id);

export class TacticalUI {
  constructor(settings, callbacks) {
    this.settings = settings;
    this.callbacks = callbacks;

    this.toastTimer = 0;
    this.hitTimer = 0;
    this.damageTimer = 0;
    this.projVec = new THREE.Vector3();

    this._bindControls();
    this._syncSettingsUI();
  }

  _bindControls() {
    $('start')?.addEventListener('click', () => this.callbacks.onStart?.());
    $('resume')?.addEventListener('click', () => this.callbacks.onResume?.());
    $('restartPause')?.addEventListener('click', () => this.callbacks.onRestart?.());
    $('again')?.addEventListener('click', () => this.callbacks.onRestart?.());
    $('menuBack')?.addEventListener('click', () => this.callbacks.onMainMenu?.());

    const bindRange = (id, valId, key, fmt) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener('input', () => {
        this.settings[key] = parseFloat(el.value);
        if ($(valId)) $(valId).textContent = fmt(this.settings[key]);
        this.callbacks.onSettingsChanged?.();
      });
    };

    bindRange('sensSlider', 'sensVal', 'sensitivity', (v) => v.toFixed(1) + 'x');
    bindRange('masterVol', 'masterVolVal', 'masterVolume', (v) => Math.round(v * 100) + '%');
    bindRange('sfxVol', 'sfxVolVal', 'sfxVolume', (v) => Math.round(v * 100) + '%');
    bindRange('ambVol', 'ambVolVal', 'ambienceVolume', (v) => Math.round(v * 100) + '%');

    $('muteToggle')?.addEventListener('change', (e) => {
      this.settings.muted = e.target.checked;
      this.callbacks.onSettingsChanged?.();
    });

    $('qualitySelect')?.addEventListener('change', (e) => {
      this.settings.quality = e.target.value;
      this.callbacks.onQualityChanged?.(e.target.value);
    });
  }

  _syncSettingsUI() {
    if ($('sensSlider')) $('sensSlider').value = this.settings.sensitivity;
    if ($('sensVal')) $('sensVal').textContent = this.settings.sensitivity.toFixed(1) + 'x';
    if ($('masterVol')) $('masterVol').value = this.settings.masterVolume;
    if ($('masterVolVal')) $('masterVolVal').textContent = Math.round(this.settings.masterVolume * 100) + '%';
    if ($('sfxVol')) $('sfxVol').value = this.settings.sfxVolume;
    if ($('sfxVolVal')) $('sfxVolVal').textContent = Math.round(this.settings.sfxVolume * 100) + '%';
    if ($('ambVol')) $('ambVol').value = this.settings.ambienceVolume;
    if ($('ambVolVal')) $('ambVolVal').textContent = Math.round(this.settings.ambienceVolume * 100) + '%';
    if ($('muteToggle')) $('muteToggle').checked = this.settings.muted;
    if ($('qualitySelect')) $('qualitySelect').value = this.settings.quality;
  }

  setLoadingStatus(text, ready = false) {
    const label = $('loadingText');
    const dot = $('loadingDot');
    if (label) label.textContent = text;
    if (dot) dot.classList.toggle('ready', ready);
  }

  showScreen(mode) {
    $('menu').style.display = mode === 'MENU' ? 'grid' : 'none';
    $('pause').style.display = mode === 'PAUSED' ? 'grid' : 'none';
    $('result').style.display = mode === 'RESULT' ? 'grid' : 'none';
    const playing = mode === 'PLAYING';
    $('hud').style.display = playing ? 'block' : 'none';
    $('crosshair').style.display = playing ? 'block' : 'none';
    $('hitmarker').style.display = playing ? 'block' : 'none';
    $('markers').style.display = playing ? 'block' : 'none';
    if (!playing) {
      $('hint').style.display = 'none';
      $('adsVignette').style.opacity = '0';
    }
  }

  showToast(text, duration = 2.0) {
    const el = $('toast');
    if (!el) return;
    el.textContent = text;
    el.style.opacity = '1';
    this.toastTimer = duration;
  }

  setHint(html) {
    const el = $('hint');
    if (!el) return;
    if (html) {
      el.innerHTML = html;
      el.style.display = 'block';
    } else {
      el.style.display = 'none';
    }
  }

  flashHitmarker(isKill = false) {
    const el = $('hitmarker');
    if (!el) return;
    el.classList.toggle('kill', isKill);
    el.style.opacity = '1';
    this.hitTimer = isKill ? 0.24 : 0.12;
  }

  flashDamage() {
    const el = $('damage');
    if (!el) return;
    el.style.opacity = '0.82';
    this.damageTimer = 0.22;
  }

  updateHud({ health, ammo, reserve, reloading, rescued, totalHostages, aliveEnemies, obj, alertState, adsFactor, movingNorm }) {
    const hp = Math.max(0, Math.ceil(health));
    $('healthText').textContent = hp + '%';
    const bar = $('healthBar');
    bar.style.width = hp + '%';
    bar.style.background = hp < 30 ? 'var(--danger)' : hp < 60 ? 'var(--amber)' : 'var(--olive)';
    $('lowHealthPulse').style.opacity = hp < 35 ? String((35 - hp) / 35 * 0.65) : '0';

    $('ammo').textContent = ammo;
    $('reserve').textContent = reserve;
    $('ammoStatus').textContent = reloading ? 'RELOADING...' : ammo === 0 ? 'EMPTY [R]' : '5.56MM CARBINE';

    $('rescued').textContent = `${rescued} / ${totalHostages}`;
    $('threats').textContent = aliveEnemies;
    $('objectiveText').textContent = obj.primary;
    $('objectiveSub').textContent = obj.sub;

    const alertText = $('alertText');
    const alertBox = $('alertBox');
    alertText.textContent = alertState;
    alertText.className = 'alert-text ' + (alertState === 'COMBAT' ? 'combat' : alertState === 'SUSPICIOUS' ? 'suspicious' : '');
    alertBox.className = 'stat alert-stat ' + (alertState === 'COMBAT' ? 'combat' : '');

    // Crosshair dynamic spread & ADS fade
    const ch = $('crosshair');
    const spread = 26 + movingNorm * 14 - adsFactor * 10;
    ch.style.width = `${spread}px`;
    ch.style.height = `${spread}px`;
    ch.style.opacity = String(Math.max(0, 1 - adsFactor * 1.15));
    $('adsVignette').style.opacity = String(adsFactor * 0.9);
  }

  updateCompassAndMarkers(camera, playerYaw, hostages, enemies, allRescued) {
    // 1. Compass track
    const track = $('compassTrack');
    if (track) {
      const fovDeg = 100;
      const headingDeg = (((-playerYaw * 180) / Math.PI) % 360 + 360) % 360; // 0 = N (-Z)
      const angleDiff = (a, b) => {
        let d = a - b;
        while (d > 180) d -= 360;
        while (d < -180) d += 360;
        return d;
      };
      const bearingTo = (tx, tz) => {
        const dx = tx - camera.position.x;
        const dz = tz - camera.position.z;
        return ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
      };

      let html = '';
      const cardinals = [
        [0, 'N'], [45, 'NE'], [90, 'E'], [135, 'SE'],
        [180, 'S'], [225, 'SW'], [270, 'W'], [315, 'NW'],
      ];
      for (const [deg, label] of cardinals) {
        const d = angleDiff(deg, headingDeg);
        if (Math.abs(d) < fovDeg / 2 + 12) {
          const pct = 50 + (d / fovDeg) * 100;
          html += `<span class="c-mark" style="left:${pct.toFixed(1)}%">${label}</span>`;
        }
      }
      // Extraction pip
      const exD = angleDiff(bearingTo(EXTRACTION_ZONE.x, EXTRACTION_ZONE.z), headingDeg);
      if (Math.abs(exD) <= fovDeg / 2) {
        html += `<span class="c-pip extract" style="left:${(50 + (exD / fovDeg) * 100).toFixed(1)}%"></span>`;
      }
      // Hostage pips
      for (const h of hostages) {
        if (h.rescued) continue;
        const hd = angleDiff(bearingTo(h.model.position.x, h.model.position.z), headingDeg);
        if (Math.abs(hd) <= fovDeg / 2) {
          html += `<span class="c-pip hostage" style="left:${(50 + (hd / fovDeg) * 100).toFixed(1)}%"></span>`;
        }
      }
      // Alerted enemy pips
      for (const e of enemies) {
        if (!e.alive || e.state === 'PATROL' || e.state === 'IDLE') continue;
        const ed = angleDiff(bearingTo(e.model.position.x, e.model.position.z), headingDeg);
        if (Math.abs(ed) <= fovDeg / 2) {
          html += `<span class="c-pip enemy" style="left:${(50 + (ed / fovDeg) * 100).toFixed(1)}%"></span>`;
        }
      }
      track.innerHTML = html;
    }

    // 2. World-space projected objective markers
    const markers = $('markers');
    if (!markers) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    let mHtml = '';

    const project = (worldX, worldY, worldZ, cls, label) => {
      this.projVec.set(worldX, worldY, worldZ);
      const dist = this.projVec.distanceTo(camera.position);
      this.projVec.project(camera);
      if (this.projVec.z > 1) return; // Behind camera
      const sx = (this.projVec.x * 0.5 + 0.5) * w;
      const sy = (-this.projVec.y * 0.5 + 0.5) * h;
      if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) return;
      mHtml += `<div class="w-marker ${cls}" style="left:${sx.toFixed(0)}px;top:${sy.toFixed(0)}px"><span>${label} ${Math.round(dist)}m</span><div class="diamond"></div></div>`;
    };

    for (const hs of hostages) {
      if (!hs.rescued) {
        project(hs.model.position.x, hs.model.position.y + 2.35, hs.model.position.z, 'hostage', 'BROTHER');
      }
    }
    project(
      EXTRACTION_ZONE.x,
      1.8,
      EXTRACTION_ZONE.z,
      allRescued ? 'extract' : 'extract locked',
      allRescued ? 'EXTRACT' : 'LZ'
    );
    markers.innerHTML = mHtml;
  }

  tickTimers(dt) {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) $('toast').style.opacity = '0';
    }
    if (this.hitTimer > 0) {
      this.hitTimer -= dt;
      if (this.hitTimer <= 0) $('hitmarker').style.opacity = '0';
    }
    if (this.damageTimer > 0) {
      this.damageTimer -= dt;
      if (this.damageTimer <= 0) $('damage').style.opacity = '0';
    }
  }

  showResult(win, stats) {
    $('resultKicker').textContent = win ? 'MISSION COMPLETE' : 'MISSION FAILED';
    $('resultTitle').innerHTML = win ? 'BROTHERS<br><span>SAFE</span>' : 'SQUAD<br><span>LOST</span>';
    $('resultText').textContent = win
      ? 'Both squadmates extracted safely from the enemy outpost.'
      : 'You were neutralized before the extraction could be completed.';
    $('rKills').textContent = `${stats.kills} / ${stats.totalEnemies}`;
    $('rRescued').textContent = `${stats.rescued} / ${stats.totalHostages}`;
    $('rAccuracy').textContent = `${stats.accuracy}%`;
    $('rTime').textContent = stats.time;
    this.showScreen('RESULT');
  }
}
