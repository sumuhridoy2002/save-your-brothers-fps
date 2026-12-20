// Save Your Brothers — Detailed First-Person Assault Rifle, Ballistics & Effects
import * as THREE from 'three';
import { WEAPON_CONFIG } from './config.js';

export class WeaponSystem {
  constructor(scene, camera, textures, audio) {
    this.scene = scene;
    this.camera = camera;
    this.textures = textures;
    this.audio = audio;

    this.ammo = WEAPON_CONFIG.magSize;
    this.reserve = WEAPON_CONFIG.reserveStart;
    this.fireTimer = 0;
    this.reloading = false;
    this.reloadProgress = 0;
    this.isAds = false;
    this.adsFactor = 0;
    this.recoilZ = 0;
    this.recoilPitch = 0;
    this.flashTimer = 0;

    this.root = new THREE.Group();
    this.camera.add(this.root);

    this.hipPos = new THREE.Vector3(0.29, -0.265, -0.52);
    this.adsPos = new THREE.Vector3(0.0, -0.175, -0.37);
    this.root.position.copy(this.hipPos);

    this.tracers = [];
    this.casings = [];
    this.particles = [];
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = WEAPON_CONFIG.maxRange;

    this._buildRifle();
  }

  _buildRifle() {
    const gunMetal = new THREE.MeshStandardMaterial({ color: 0x1c2120, roughness: 0.34, metalness: 0.78 });
    const matteSteel = new THREE.MeshStandardMaterial({ color: 0x2a302e, roughness: 0.48, metalness: 0.65 });
    const polymer = new THREE.MeshStandardMaterial({ color: 0x2b322d, roughness: 0.78, metalness: 0.12 });
    const tanAccent = new THREE.MeshStandardMaterial({ color: 0x5c5340, roughness: 0.75, metalness: 0.08 });
    const opticGlass = new THREE.MeshBasicMaterial({ color: 0x4ca696, transparent: true, opacity: 0.22, side: THREE.DoubleSide });
    const redDotMat = new THREE.MeshBasicMaterial({ color: 0xff3b2f });

    const part = (geo, mat, pos, rot = null, parent = this.root) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(...pos);
      if (rot) m.rotation.set(...rot);
      parent.add(m);
      return m;
    };

    // Upper & Lower Receiver
    part(new THREE.BoxGeometry(0.072, 0.095, 0.34), gunMetal, [0, 0.0, -0.02]);
    part(new THREE.BoxGeometry(0.068, 0.045, 0.26), matteSteel, [0, -0.055, -0.04]);

    // Dust cover & ejection port detail
    part(new THREE.BoxGeometry(0.014, 0.032, 0.11), matteSteel, [0.037, 0.012, -0.03]);

    // Free-float M-LOK Handguard with picatinny top rail
    part(new THREE.BoxGeometry(0.068, 0.074, 0.32), gunMetal, [0, 0.008, -0.34]);
    part(new THREE.BoxGeometry(0.038, 0.016, 0.56), matteSteel, [0, 0.053, -0.22]);
    for (let i = 0; i < 10; i++) {
      part(new THREE.BoxGeometry(0.042, 0.009, 0.018), gunMetal, [0, 0.061, 0.02 - i * 0.052]);
    }
    // Side rail tactical laser/light module
    part(new THREE.BoxGeometry(0.034, 0.032, 0.11), polymer, [0.048, 0.01, -0.38]);
    part(new THREE.CylinderGeometry(0.011, 0.011, 0.04, 10), opticGlass, [0.048, 0.01, -0.44], [Math.PI / 2, 0, 0]);

    // Heavy Barrel + Muzzle Brake / Compensator
    part(new THREE.CylinderGeometry(0.013, 0.016, 0.38, 12), matteSteel, [0, 0.01, -0.62], [Math.PI / 2, 0, 0]);
    part(new THREE.CylinderGeometry(0.019, 0.018, 0.075, 12), gunMetal, [0, 0.01, -0.82], [Math.PI / 2, 0, 0]);
    // Front iron sight post
    part(new THREE.BoxGeometry(0.012, 0.045, 0.018), gunMetal, [0, 0.078, -0.47]);

    // Holographic Sight Frame + Glowing Red Dot Reticle
    part(new THREE.BoxGeometry(0.06, 0.016, 0.08), gunMetal, [0, 0.072, -0.02]);
    part(new THREE.BoxGeometry(0.008, 0.058, 0.068), gunMetal, [-0.028, 0.105, -0.02]);
    part(new THREE.BoxGeometry(0.008, 0.058, 0.068), gunMetal, [0.028, 0.105, -0.02]);
    part(new THREE.BoxGeometry(0.064, 0.008, 0.068), gunMetal, [0, 0.134, -0.02]);
    part(new THREE.PlaneGeometry(0.048, 0.048), opticGlass, [0, 0.105, -0.042]);
    part(new THREE.SphereGeometry(0.0032, 8, 8), redDotMat, [0, 0.105, -0.04]);

    // Angled Pistol Grip + Trigger Guard
    part(new THREE.BoxGeometry(0.042, 0.125, 0.062), polymer, [0, -0.115, 0.07], [0.28, 0, 0]);
    part(new THREE.BoxGeometry(0.014, 0.012, 0.075), gunMetal, [0, -0.095, -0.01]);

    // Vertical Foregrip
    part(new THREE.CylinderGeometry(0.017, 0.02, 0.1, 10), tanAccent, [0, -0.072, -0.34]);

    // Buffer Tube + Adjustable Buttstock
    part(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 10), gunMetal, [0, 0.008, 0.24], [Math.PI / 2, 0, 0]);
    part(new THREE.BoxGeometry(0.05, 0.115, 0.16), polymer, [0, -0.02, 0.31]);
    part(new THREE.BoxGeometry(0.054, 0.13, 0.025), tanAccent, [0, -0.02, 0.39]);

    // Detachable Curved Magazine (animated on reload!)
    this.magGroup = new THREE.Group();
    this.magRestPos = new THREE.Vector3(0, -0.12, -0.11);
    this.magGroup.position.copy(this.magRestPos);
    this.root.add(this.magGroup);
    part(new THREE.BoxGeometry(0.036, 0.175, 0.072), tanAccent, [0, 0, 0], [0.16, 0, 0], this.magGroup);

    // Muzzle Flash & Dynamic Light
    this.muzzleAnchor = new THREE.Object3D();
    this.muzzleAnchor.position.set(0, 0.01, -0.87);
    this.root.add(this.muzzleAnchor);

    this.flashMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.28, 0.28),
      new THREE.MeshBasicMaterial({
        map: this.textures.smokeMap,
        color: 0xffd178,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.flashMesh.position.set(0, 0.01, -0.89);
    this.root.add(this.flashMesh);

    this.flashLight = new THREE.PointLight(0xffaa44, 0, 8);
    this.flashLight.position.set(0, 0.02, -0.92);
    this.root.add(this.flashLight);

    // Ejection port anchor
    this.ejectAnchor = new THREE.Object3D();
    this.ejectAnchor.position.set(0.045, 0.02, -0.02);
    this.root.add(this.ejectAnchor);
  }

  reset() {
    this.ammo = WEAPON_CONFIG.magSize;
    this.reserve = WEAPON_CONFIG.reserveStart;
    this.fireTimer = 0;
    this.reloading = false;
    this.reloadProgress = 0;
    this.isAds = false;
    this.adsFactor = 0;
    this.recoilZ = 0;
    this.recoilPitch = 0;
    this.flashTimer = 0;
    this.magGroup.position.copy(this.magRestPos);
    this.magGroup.rotation.set(0, 0, 0);
    this._clearEffects();
  }

  _clearEffects() {
    for (const t of this.tracers) { this.scene.remove(t.mesh); t.mesh.geometry.dispose(); t.mesh.material.dispose(); }
    for (const c of this.casings) { this.scene.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh.material.dispose(); }
    for (const p of this.particles) { this.scene.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose(); }
    this.tracers.length = 0;
    this.casings.length = 0;
    this.particles.length = 0;
  }

  startReload(onToast) {
    if (this.reloading || this.ammo >= WEAPON_CONFIG.magSize || this.reserve <= 0) return false;
    this.reloading = true;
    this.reloadProgress = 0;
    this.audio.playReload();
    onToast?.('RELOADING');
    return true;
  }

  tryFire(enemies, occluders, callbacks = {}) {
    if (this.fireTimer > 0 || this.reloading) return false;
    if (this.ammo <= 0) {
      this.fireTimer = 0.28;
      this.audio.playDryFire();
      callbacks.onEmpty?.();
      return false;
    }

    this.fireTimer = WEAPON_CONFIG.fireRate;
    this.ammo--;
    this.recoilZ = this.isAds ? 0.042 : 0.068;
    this.recoilPitch = this.isAds ? 0.022 : 0.036;
    this.flashTimer = 0.055;
    this.flashMesh.rotation.z = Math.random() * Math.PI * 2;
    this.flashMesh.scale.setScalar(0.8 + Math.random() * 0.55);
    this.flashMesh.material.opacity = 0.95;
    this.flashLight.intensity = 4.2;

    this.audio.playPlayerShot();
    this._spawnCasing();
    callbacks.onShot?.();

    // Raycast from screen center with tiny spread when hipfiring
    const spread = this.isAds ? 0.002 : 0.011;
    const ndc = new THREE.Vector2((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread);
    this.raycaster.setFromCamera(ndc, this.camera);

    const aliveEnemies = enemies.filter((e) => e.alive);
    const enemyMeshes = aliveEnemies.map((e) => e.model);
    const hitList = [...enemyMeshes, ...occluders];
    const hits = this.raycaster.intersectObjects(hitList, true);

    const muzzleWorld = new THREE.Vector3();
    this.muzzleAnchor.getWorldPosition(muzzleWorld);
    let endPoint = new THREE.Vector3();
    this.raycaster.ray.at(85, endPoint);

    if (hits.length > 0) {
      const hit = hits[0];
      endPoint.copy(hit.point);

      // Check if we hit an enemy model (not blocked by a wall first)
      let enemyHit = null;
      let isHead = Boolean(hit.object.userData?.isHead);
      let cursor = hit.object;
      while (cursor) {
        const found = aliveEnemies.find((e) => e.model === cursor);
        if (found) {
          enemyHit = found;
          break;
        }
        if (cursor.userData?.isHead) isHead = true;
        cursor = cursor.parent;
      }

      if (enemyHit) {
        // Fallback height-based headshot check for GLTF models
        if (!isHead && hit.point.y - enemyHit.model.position.y > 1.48) isHead = true;
        const dmg = WEAPON_CONFIG.damage * (isHead ? WEAPON_CONFIG.headshotMult : 1);
        const killed = callbacks.onEnemyHit?.(enemyHit, dmg, isHead, hit.point);
        this.audio.playImpact(true, killed);
        this._spawnImpact(hit.point, hit.face?.normal, 0xd43f35, 7);
      } else {
        this.audio.playImpact(false, false);
        this._spawnImpact(hit.point, hit.face?.normal, 0xcbc0a5, 5);
      }
    }

    this._spawnTracer(muzzleWorld, endPoint, 0xffe49c);
    if (this.ammo === 0) callbacks.onEmpty?.();
    return true;
  }

  _spawnTracer(start, end, color = 0xffe49c) {
    const geo = new THREE.BufferGeometry().setFromPoints([start.clone(), end.clone()]);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ mesh: line, life: 0.055 });
  }

  _spawnCasing() {
    const geo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.028, 6);
    geo.rotateZ(Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: 0xc9a84a, roughness: 0.35, metalness: 0.85 });
    const mesh = new THREE.Mesh(geo, mat);
    const pos = new THREE.Vector3();
    this.ejectAnchor.getWorldPosition(pos);
    mesh.position.copy(pos);

    const right = new THREE.Vector3(1, 0.45, 0.1).applyQuaternion(this.camera.quaternion);
    const vel = right.multiplyScalar(2.4 + Math.random() * 1.1);
    vel.y += 1.4 + Math.random() * 0.6;
    this.scene.add(mesh);
    this.casings.push({ mesh, vel, life: 1.4 });
  }

  _spawnImpact(point, normal, color, count) {
    for (let i = 0; i < count; i++) {
      const geo = new THREE.BoxGeometry(0.045, 0.045, 0.045);
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(point);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 3.8,
        Math.random() * 3.2 + 0.6,
        (Math.random() - 0.5) * 3.8
      );
      if (normal) vel.addScaledVector(normal, 1.5);
      this.scene.add(mesh);
      this.particles.push({ mesh, vel, life: 0.25 + Math.random() * 0.2 });
    }
  }

  update(dt, time, movingAmount, sprinting, onReloadComplete) {
    if (this.fireTimer > 0) this.fireTimer -= dt;

    // Flash decay
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) {
        this.flashMesh.material.opacity = 0;
        this.flashLight.intensity = 0;
      }
    }

    // ADS interpolation
    const targetAds = this.isAds && !this.reloading && !sprinting ? 1 : 0;
    this.adsFactor = THREE.MathUtils.lerp(this.adsFactor, targetAds, Math.min(1, dt * 13));
    const targetFov = THREE.MathUtils.lerp(WEAPON_CONFIG.hipFov, WEAPON_CONFIG.adsFov, this.adsFactor);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    // Reload animation timeline (mag drops, returns, rifle tilts)
    let reloadTiltZ = 0, reloadTiltX = 0, reloadDropY = 0;
    if (this.reloading) {
      this.reloadProgress += dt / WEAPON_CONFIG.reloadTime;
      const p = this.reloadProgress;
      reloadTiltZ = Math.sin(Math.min(1, p) * Math.PI) * 0.36;
      reloadTiltX = Math.sin(Math.min(1, p) * Math.PI) * -0.18;
      reloadDropY = Math.sin(Math.min(1, p) * Math.PI) * -0.055;

      if (p < 0.45) {
        const t = p / 0.45;
        this.magGroup.position.y = this.magRestPos.y - t * 0.28;
        this.magGroup.rotation.x = t * 0.35;
      } else if (p < 0.78) {
        const t = (p - 0.45) / 0.33;
        this.magGroup.position.y = this.magRestPos.y - (1 - t) * 0.28;
        this.magGroup.rotation.x = (1 - t) * 0.35;
      } else {
        this.magGroup.position.copy(this.magRestPos);
        this.magGroup.rotation.set(0, 0, 0);
      }

      if (p >= 1) {
        const needed = WEAPON_CONFIG.magSize - this.ammo;
        const take = Math.min(needed, this.reserve);
        this.ammo += take;
        this.reserve -= take;
        this.reloading = false;
        this.reloadProgress = 0;
        this.magGroup.position.copy(this.magRestPos);
        this.magGroup.rotation.set(0, 0, 0);
        onReloadComplete?.();
      }
    }

    // Damped recoil recovery
    this.recoilZ = THREE.MathUtils.lerp(this.recoilZ, 0, Math.min(1, dt * 16));
    this.recoilPitch = THREE.MathUtils.lerp(this.recoilPitch, 0, Math.min(1, dt * 14));

    // Smooth sway & walk bob
    const swayMult = 1 - this.adsFactor * 0.78;
    const freq = sprinting ? 12.5 : 8.2;
    const bobX = Math.cos(time * freq * 0.5) * 0.011 * movingAmount * swayMult;
    const bobY = Math.sin(time * freq) * 0.012 * movingAmount * swayMult;
    const breathY = Math.sin(time * 1.9) * 0.0022 * swayMult;

    this.root.position.lerpVectors(this.hipPos, this.adsPos, this.adsFactor);
    this.root.position.x += bobX;
    this.root.position.y += bobY + breathY + reloadDropY;
    this.root.position.z += this.recoilZ;

    // Sprint cant angle
    const sprintCant = sprinting && !this.isAds && !this.reloading ? 0.28 : 0;
    this.root.rotation.x = THREE.MathUtils.lerp(this.root.rotation.x, this.recoilPitch + reloadTiltX - sprintCant * 0.45, Math.min(1, dt * 14));
    this.root.rotation.y = THREE.MathUtils.lerp(this.root.rotation.y, sprintCant * 0.85, Math.min(1, dt * 10));
    this.root.rotation.z = THREE.MathUtils.lerp(this.root.rotation.z, reloadTiltZ, Math.min(1, dt * 10));

    // Update tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        t.mesh.geometry.dispose();
        t.mesh.material.dispose();
        this.tracers.splice(i, 1);
      } else {
        t.mesh.material.opacity = t.life / 0.055;
      }
    }

    // Update shell casings
    for (let i = this.casings.length - 1; i >= 0; i--) {
      const c = this.casings[i];
      c.life -= dt;
      c.vel.y -= 14 * dt;
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.x += 12 * dt;
      c.mesh.rotation.z += 9 * dt;
      if (c.life <= 0) {
        this.scene.remove(c.mesh);
        c.mesh.geometry.dispose();
        c.mesh.material.dispose();
        this.casings.splice(i, 1);
      }
    }

    // Update impact particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vel.y -= 12 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.material.opacity = Math.max(0, p.life * 2.5);
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
      }
    }
  }
}
