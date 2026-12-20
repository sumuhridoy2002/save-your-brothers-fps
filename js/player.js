// Save Your Brothers — Player FPS Movement, Gravity, Jump & Sliding Collision
import * as THREE from 'three';
import { PLAYER_CONFIG, getTerrainHeight } from './config.js';

/**
 * Shared sliding circle-vs-world collision resolver for Player, Enemies, and Hostages.
 */
export function resolveWorldCollisions(pos, radius, colliders, footY = 0) {
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (footY > c.maxY - 0.1) continue; // Allow jumping cleanly over low cover if above it

    if (c.type === 'box') {
      const closestX = Math.max(c.minX, Math.min(pos.x, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          pos.x += (dx / dist) * overlap;
          pos.z += (dz / dist) * overlap;
        } else {
          // Center inside box — push out nearest axis
          const dl = Math.abs(pos.x - c.minX);
          const dr = Math.abs(c.maxX - pos.x);
          const dt = Math.abs(pos.z - c.minZ);
          const db = Math.abs(c.maxZ - pos.z);
          const m = Math.min(dl, dr, dt, db);
          if (m === dl) pos.x = c.minX - radius;
          else if (m === dr) pos.x = c.maxX + radius;
          else if (m === dt) pos.z = c.minZ - radius;
          else pos.z = c.maxZ + radius;
        }
      }
    } else if (c.type === 'cyl') {
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const minDist = radius + c.r;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const overlap = minDist - dist;
        pos.x += (dx / dist) * overlap;
        pos.z += (dz / dist) * overlap;
      }
    }
  }
}

export class PlayerController {
  constructor(camera, audio, settings) {
    this.camera = camera;
    this.audio = audio;
    this.settings = settings;

    this.pos = new THREE.Vector3(PLAYER_CONFIG.spawn.x, 0, PLAYER_CONFIG.spawn.z);
    this.vel = new THREE.Vector3();
    this.yaw = PLAYER_CONFIG.spawnYaw; // 0 = facing North (-Z) toward extraction & outpost gate
    this.pitch = 0;
    this.health = PLAYER_CONFIG.maxHealth;
    this.grounded = true;
    this.sprinting = false;
    this.stepAccum = 0;
    this.camRecoilPitch = 0;
    this.camRecoilYaw = 0;
    this.bobPhase = 0;

    this.reset();
  }

  reset() {
    this.pos.set(PLAYER_CONFIG.spawn.x, getTerrainHeight(PLAYER_CONFIG.spawn.x, PLAYER_CONFIG.spawn.z), PLAYER_CONFIG.spawn.z);
    this.vel.set(0, 0, 0);
    this.yaw = PLAYER_CONFIG.spawnYaw;
    this.pitch = 0;
    this.health = PLAYER_CONFIG.maxHealth;
    this.grounded = true;
    this.sprinting = false;
    this.stepAccum = 0;
    this.camRecoilPitch = 0;
    this.camRecoilYaw = 0;
    this.applyCameraTransform(0, 0);
  }

  onMouseMove(dx, dy) {
    const sens = 0.0021 * this.settings.sensitivity;
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens * 0.92, -1.36, 1.36);
  }

  addRecoil(pitchKick, yawKick) {
    this.camRecoilPitch += pitchKick;
    this.camRecoilYaw += yawKick;
  }

  update(dt, keys, colliders, isAds) {
    // Camera-relative horizontal basis (standard Three.js: yaw=0 looks down -Z)
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const input = new THREE.Vector3();
    if (keys.KeyW || keys.ArrowUp) input.add(forward);
    if (keys.KeyS || keys.ArrowDown) input.sub(forward);
    if (keys.KeyD || keys.ArrowRight) input.add(right);
    if (keys.KeyA || keys.ArrowLeft) input.sub(right);
    const hasInput = input.lengthSq() > 0;
    if (hasInput) input.normalize();

    const wantsSprint = (keys.ShiftLeft || keys.ShiftRight) && (keys.KeyW || keys.ArrowUp) && !isAds;
    this.sprinting = wantsSprint && hasInput;

    const maxSpeed = isAds
      ? PLAYER_CONFIG.adsSpeed
      : this.sprinting
      ? PLAYER_CONFIG.sprintSpeed
      : PLAYER_CONFIG.walkSpeed;

    const targetVx = input.x * maxSpeed;
    const targetVz = input.z * maxSpeed;
    const rate = hasInput ? PLAYER_CONFIG.accel : PLAYER_CONFIG.decel;
    this.vel.x = THREE.MathUtils.lerp(this.vel.x, targetVx, Math.min(1, rate * dt));
    this.vel.z = THREE.MathUtils.lerp(this.vel.z, targetVz, Math.min(1, rate * dt));

    // Jump
    if (keys.Space && this.grounded) {
      this.vel.y = PLAYER_CONFIG.jumpVelocity;
      this.grounded = false;
      this.audio.playJump();
    }

    // Gravity
    this.vel.y -= PLAYER_CONFIG.gravity * dt;

    // Integrate horizontal & resolve sliding collision
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    resolveWorldCollisions(this.pos, PLAYER_CONFIG.radius, colliders, this.pos.y);

    // Clamp world perimeter
    this.pos.x = THREE.MathUtils.clamp(this.pos.x, -PLAYER_CONFIG.bounds, PLAYER_CONFIG.bounds);
    this.pos.z = THREE.MathUtils.clamp(this.pos.z, -PLAYER_CONFIG.bounds, PLAYER_CONFIG.bounds);

    // Vertical integration & terrain ground snap
    this.pos.y += this.vel.y * dt;
    const groundY = getTerrainHeight(this.pos.x, this.pos.z);
    if (this.pos.y <= groundY) {
      if (!this.grounded && this.vel.y < -5.5) this.audio.playLand();
      this.pos.y = groundY;
      this.vel.y = 0;
      this.grounded = true;
    }

    // Footstep cadence scaled to horizontal speed
    const hSpeed = Math.hypot(this.vel.x, this.vel.z);
    if (this.grounded && hSpeed > 0.8) {
      const cadence = this.sprinting ? 3.1 : 2.15;
      this.stepAccum += dt * cadence * (hSpeed / maxSpeed);
      if (this.stepAccum >= 1) {
        this.stepAccum -= 1;
        this.audio.playFootstep(this.sprinting);
      }
      this.bobPhase += dt * (this.sprinting ? 12.2 : 8.2);
    }

    // Smooth camera recoil recovery
    this.camRecoilPitch = THREE.MathUtils.lerp(this.camRecoilPitch, 0, Math.min(1, dt * 11));
    this.camRecoilYaw = THREE.MathUtils.lerp(this.camRecoilYaw, 0, Math.min(1, dt * 11));

    const movingNorm = Math.min(1, hSpeed / PLAYER_CONFIG.walkSpeed);
    this.applyCameraTransform(movingNorm, isAds ? 0.2 : 1.0);
    return movingNorm;
  }

  applyCameraTransform(movingNorm, bobScale) {
    const bobY = this.grounded ? Math.sin(this.bobPhase) * 0.032 * movingNorm * bobScale : 0;
    this.camera.position.set(this.pos.x, this.pos.y + PLAYER_CONFIG.eyeHeight + bobY, this.pos.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(
      THREE.MathUtils.clamp(this.pitch + this.camRecoilPitch, -1.38, 1.38),
      this.yaw + this.camRecoilYaw,
      0
    );
  }
}
