// Save Your Brothers — Captive Teammates / Hostages (Rescue + Dynamic Squad Follow)
import * as THREE from 'three';
import { HOSTAGE_SPAWNS, EXTRACTION_ZONE, getTerrainHeight } from './config.js';
import { createProceduralSoldier, updateProceduralAnimation, setGLTFAnim } from './characters.js';
import { resolveWorldCollisions } from './player.js';

export class HostageManager {
  constructor(scene, audio) {
    this.scene = scene;
    this.audio = audio;
    this.hostages = [];
    this.spawnAll();
  }

  spawnAll() {
    this.clear();
    HOSTAGE_SPAWNS.forEach((def, idx) => {
      const model = createProceduralSoldier(true);
      const y = getTerrainHeight(def.x, def.z);
      model.position.set(def.x, y, def.z);
      model.rotation.y = def.rotY;
      this.scene.add(model);

      // Soft friendly ground ring under unrescued hostage for visual readability
      const ringGeo = new THREE.RingGeometry(0.65, 0.82, 24);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x4ec6eb,
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(def.x, y + 0.04, def.z);
      this.scene.add(ring);

      this.hostages.push({
        id: def.id,
        name: def.name,
        slotIndex: idx,
        model,
        ring,
        rescued: false,
      });
    });
  }

  clear() {
    for (const h of this.hostages) {
      this.scene.remove(h.model);
      if (h.ring) {
        this.scene.remove(h.ring);
        h.ring.geometry.dispose();
        h.ring.material.dispose();
      }
    }
    this.hostages.length = 0;
  }

  findInteractable(playerPos, maxDist = 3.6) {
    for (const h of this.hostages) {
      if (h.rescued) continue;
      if (h.model.position.distanceTo(playerPos) <= maxDist) return h;
    }
    return null;
  }

  rescue(hostage) {
    if (!hostage || hostage.rescued) return false;
    hostage.rescued = true;
    if (hostage.ring) {
      this.scene.remove(hostage.ring);
      hostage.ring.geometry.dispose();
      hostage.ring.material.dispose();
      hostage.ring = null;
    }
    this.audio.playRescue();
    return true;
  }

  update(dt, time, playerPos, playerYaw, colliders) {
    const rightX = Math.cos(playerYaw);
    const rightZ = -Math.sin(playerYaw);
    const backX = Math.sin(playerYaw);
    const backZ = Math.cos(playerYaw);

    for (const h of this.hostages) {
      let anim = 'scared';

      if (!h.rescued) {
        if (h.ring) {
          h.ring.material.opacity = 0.28 + 0.25 * Math.sin(time * 4 + h.slotIndex);
        }
      } else {
        // Dynamic squad formation following behind the player!
        const sideOffset = h.slotIndex === 0 ? -1.45 : 1.45;
        const backOffset = 2.1 + h.slotIndex * 0.55;
        const targetX = playerPos.x + backX * backOffset + rightX * sideOffset;
        const targetZ = playerPos.z + backZ * backOffset + rightZ * sideOffset;

        const p = h.model.position;
        const dx = targetX - p.x;
        const dz = targetZ - p.z;
        const dist = Math.hypot(dx, dz);

        if (dist > 0.65) {
          const speed = dist > 5.0 ? 6.2 : dist > 2.2 ? 4.4 : 2.8;
          p.x += (dx / dist) * speed * dt;
          p.z += (dz / dist) * speed * dt;
          resolveWorldCollisions(p, 0.38, colliders, p.y);
          p.y = getTerrainHeight(p.x, p.z);

          const yaw = Math.atan2(dx, dz);
          let diff = yaw - h.model.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          h.model.rotation.y += diff * Math.min(1, dt * 8);
          anim = dist > 4.2 ? 'run' : 'follow';
        } else {
          // Face same direction as player when halted beside them
          const yaw = playerYaw + Math.PI;
          let diff = yaw - h.model.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          h.model.rotation.y += diff * Math.min(1, dt * 5);
          anim = 'idle';
        }
      }

      if (h.model.userData.isProcedural) updateProceduralAnimation(h.model, anim, dt);
      else setGLTFAnim(h, anim, dt);
    }
  }

  getRescuedCount() {
    return this.hostages.reduce((s, h) => s + (h.rescued ? 1 : 0), 0);
  }

  allRescued() {
    return this.hostages.length > 0 && this.hostages.every((h) => h.rescued);
  }

  areAllAtExtraction() {
    return (
      this.allRescued() &&
      this.hostages.every(
        (h) => Math.hypot(h.model.position.x - EXTRACTION_ZONE.x, h.model.position.z - EXTRACTION_ZONE.z) < EXTRACTION_ZONE.radius + 5.5
      )
    );
  }
}
