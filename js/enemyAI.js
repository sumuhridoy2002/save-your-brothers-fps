// Save Your Brothers — 10-State Tactical Enemy AI FSM
import * as THREE from 'three';
import { ENEMY_SPAWNS, COVER_POINTS, getTerrainHeight } from './config.js';
import { createProceduralSoldier, updateProceduralAnimation, setGLTFAnim } from './characters.js';
import { resolveWorldCollisions } from './player.js';

export const AIState = {
  IDLE: 'IDLE',
  PATROL: 'PATROL',
  SUSPICIOUS: 'SUSPICIOUS',
  DETECT: 'DETECT',
  CHASE: 'CHASE',
  TAKE_COVER: 'TAKE_COVER',
  AIM: 'AIM',
  ATTACK: 'ATTACK',
  SEARCH: 'SEARCH',
  DEAD: 'DEAD',
};

export class EnemyManager {
  constructor(scene, audio) {
    this.scene = scene;
    this.audio = audio;
    this.enemies = [];
    this.tracers = [];
    this.raycaster = new THREE.Raycaster();
    this.spawnAll();
  }

  spawnAll() {
    this.clear();
    for (const def of ENEMY_SPAWNS) {
      const model = createProceduralSoldier(false);
      const y = getTerrainHeight(def.x, def.z);
      model.position.set(def.x, y, def.z);
      this.scene.add(model);

      this.enemies.push({
        id: def.id,
        model,
        alive: true,
        hp: 100,
        maxHp: 100,
        state: AIState.PATROL,
        stateTimer: 0,
        patrolPoints: def.patrol.map((p) => new THREE.Vector3(p.x, getTerrainHeight(p.x, p.z), p.z)),
        patrolIndex: 0,
        lastKnownPos: new THREE.Vector3(def.x, y, def.z),
        coverTarget: null,
        fireCooldown: 0.9 + Math.random() * 1.1,
        burstRemaining: 0,
        hitFlashTimer: 0,
        alertedSoundPlayed: false,
      });
    }
  }

  clear() {
    for (const e of this.enemies) this.scene.remove(e.model);
    for (const t of this.tracers) {
      this.scene.remove(t.mesh);
      t.mesh.geometry.dispose();
      t.mesh.material.dispose();
    }
    this.enemies.length = 0;
    this.tracers.length = 0;
  }

  // Notify nearby guards when the player fires a weapon
  onGunshotHeard(origin, radius = 34) {
    for (const e of this.enemies) {
      if (!e.alive || e.state === AIState.ATTACK || e.state === AIState.AIM || e.state === AIState.CHASE) continue;
      const dist = e.model.position.distanceTo(origin);
      if (dist <= radius) {
        e.lastKnownPos.copy(origin);
        e.state = AIState.SUSPICIOUS;
        e.stateTimer = 2.0;
      }
    }
  }

  damageEnemy(enemy, amount, playerPos, playerYaw) {
    if (!enemy.alive) return false;
    enemy.hp -= amount;
    enemy.hitFlashTimer = 0.12;
    enemy.lastKnownPos.copy(playerPos);

    if (enemy.hp <= 0) {
      enemy.alive = false;
      enemy.hp = 0;
      enemy.state = AIState.DEAD;
      this.audio.playEnemyDeath(enemy.model.position, playerPos, playerYaw);
      return true;
    }

    // Immediate tactical reaction: seek cover if wounded, otherwise return fire
    if (enemy.hp < 50 && enemy.state !== AIState.TAKE_COVER && Math.random() < 0.65) {
      enemy.coverTarget = this._findBestCover(enemy.model.position, playerPos);
      enemy.state = enemy.coverTarget ? AIState.TAKE_COVER : AIState.AIM;
      enemy.stateTimer = 0;
    } else if (enemy.state === AIState.IDLE || enemy.state === AIState.PATROL || enemy.state === AIState.SUSPICIOUS) {
      enemy.state = AIState.DETECT;
      enemy.stateTimer = 0.35;
    }
    return false;
  }

  _findBestCover(enemyPos, playerPos) {
    let best = null;
    let bestScore = Infinity;
    for (const cp of COVER_POINTS) {
      const dEnemy = Math.hypot(cp.x - enemyPos.x, cp.z - enemyPos.z);
      const dPlayer = Math.hypot(cp.x - playerPos.x, cp.z - playerPos.z);
      if (dEnemy < 1.2 || dEnemy > 14 || dPlayer < 6) continue;
      const score = dEnemy - Math.min(dPlayer, 18) * 0.25;
      if (score < bestScore) {
        bestScore = score;
        best = new THREE.Vector3(cp.x, getTerrainHeight(cp.x, cp.z), cp.z);
      }
    }
    return best;
  }

  _hasLineOfSight(enemyPos, playerPos, occluders) {
    const start = new THREE.Vector3(enemyPos.x, enemyPos.y + 1.5, enemyPos.z);
    const end = new THREE.Vector3(playerPos.x, playerPos.y + 1.45, playerPos.z);
    const dir = end.clone().sub(start);
    const dist = dir.length();
    if (dist < 0.01) return true;
    dir.normalize();
    this.raycaster.set(start, dir);
    this.raycaster.near = 0.25;
    this.raycaster.far = dist - 0.25;
    const hits = this.raycaster.intersectObjects(occluders, true);
    return hits.length === 0;
  }

  _moveToward(enemy, target, speed, dt, colliders) {
    const p = enemy.model.position;
    const dx = target.x - p.x;
    const dz = target.z - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.25) return 0;

    const dirX = dx / dist;
    const dirZ = dz / dist;
    p.x += dirX * speed * dt;
    p.z += dirZ * speed * dt;
    resolveWorldCollisions(p, 0.42, colliders, p.y);
    p.y = getTerrainHeight(p.x, p.z);

    // Smoothly rotate facing direction toward movement vector (models face +Z)
    const desiredYaw = Math.atan2(dirX, dirZ);
    let diff = desiredYaw - enemy.model.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    enemy.model.rotation.y += diff * Math.min(1, dt * 8);
    return dist;
  }

  _faceTarget(enemy, targetPos, dt) {
    const p = enemy.model.position;
    const desiredYaw = Math.atan2(targetPos.x - p.x, targetPos.z - p.z);
    let diff = desiredYaw - enemy.model.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    enemy.model.rotation.y += diff * Math.min(1, dt * 10);
  }

  _spawnEnemyTracer(enemyPos, targetPos) {
    const start = new THREE.Vector3(enemyPos.x, enemyPos.y + 1.38, enemyPos.z);
    const end = targetPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.7, 1.3 + (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.7));
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({ color: 0xffa04a, transparent: true, opacity: 0.75 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ mesh: line, life: 0.08 });
  }

  update(dt, playerPos, playerYaw, colliders, occluders, onPlayerDamaged) {
    let highestAlert = 'CLEAR'; // CLEAR | SUSPICIOUS | COMBAT

    for (const e of this.enemies) {
      let anim = 'idle';

      if (!e.alive) {
        if (e.model.userData.isProcedural) updateProceduralAnimation(e.model, 'dead', dt);
        else setGLTFAnim(e, 'dead', dt);
        continue;
      }

      const p = e.model.position;
      const dist = Math.hypot(playerPos.x - p.x, playerPos.z - p.z);
      const canSee = dist < 34 && this._hasLineOfSight(p, playerPos, occluders);

      // Update vision cone check when unaware
      let inFov = false;
      if (canSee) {
        const toPx = (playerPos.x - p.x) / Math.max(0.01, dist);
        const toPz = (playerPos.z - p.z) / Math.max(0.01, dist);
        const fwdX = Math.sin(e.model.rotation.y);
        const fwdZ = Math.cos(e.model.rotation.y);
        const dot = fwdX * toPx + fwdZ * toPz;
        inFov = dot > 0.25 || dist < 9; // Peripheral close detection
      }

      e.stateTimer += dt;
      if (e.fireCooldown > 0) e.fireCooldown -= dt;

      switch (e.state) {
        case AIState.IDLE:
          anim = 'idle';
          if (inFov) {
            e.lastKnownPos.copy(playerPos);
            e.state = AIState.DETECT;
            e.stateTimer = 0;
          } else if (e.stateTimer > 2.2) {
            e.state = AIState.PATROL;
            e.stateTimer = 0;
          }
          break;

        case AIState.PATROL: {
          const wp = e.patrolPoints[e.patrolIndex];
          const remain = this._moveToward(e, wp, 1.85, dt, colliders);
          anim = 'patrol';
          if (remain < 0.45) {
            e.patrolIndex = (e.patrolIndex + 1) % e.patrolPoints.length;
            e.state = AIState.IDLE;
            e.stateTimer = 0;
          }
          if (inFov) {
            e.lastKnownPos.copy(playerPos);
            e.state = AIState.DETECT;
            e.stateTimer = 0;
          }
          break;
        }

        case AIState.SUSPICIOUS:
          if (highestAlert === 'CLEAR') highestAlert = 'SUSPICIOUS';
          this._faceTarget(e, e.lastKnownPos, dt);
          anim = 'aim';
          if (canSee) {
            e.lastKnownPos.copy(playerPos);
            e.state = AIState.DETECT;
            e.stateTimer = 0;
          } else if (e.stateTimer > 1.8) {
            e.state = AIState.SEARCH;
            e.stateTimer = 0;
          }
          break;

        case AIState.DETECT:
          highestAlert = 'COMBAT';
          if (!e.alertedSoundPlayed) {
            this.audio.playAlert(p, playerPos, playerYaw);
            e.alertedSoundPlayed = true;
          }
          this._faceTarget(e, playerPos, dt);
          anim = 'aim';
          if (e.stateTimer > 0.35) {
            e.lastKnownPos.copy(playerPos);
            e.state = canSee ? AIState.AIM : AIState.CHASE;
            e.stateTimer = 0;
          }
          break;

        case AIState.CHASE: {
          highestAlert = 'COMBAT';
          if (canSee) {
            e.lastKnownPos.copy(playerPos);
            if (dist < 22) {
              e.state = AIState.AIM;
              e.stateTimer = 0;
              break;
            }
          }
          const rem = this._moveToward(e, e.lastKnownPos, 3.8, dt, colliders);
          anim = 'run';
          if (rem < 0.8 && !canSee) {
            e.state = AIState.SEARCH;
            e.stateTimer = 0;
          }
          break;
        }

        case AIState.TAKE_COVER:
          highestAlert = 'COMBAT';
          if (!e.coverTarget) {
            e.state = AIState.AIM;
            break;
          }
          anim = 'run';
          if (this._moveToward(e, e.coverTarget, 4.1, dt, colliders) < 0.6 || e.stateTimer > 3.5) {
            e.coverTarget = null;
            e.state = AIState.AIM;
            e.stateTimer = 0;
          }
          break;

        case AIState.AIM:
          highestAlert = 'COMBAT';
          if (!canSee) {
            e.state = AIState.CHASE;
            e.stateTimer = 0;
            break;
          }
          e.lastKnownPos.copy(playerPos);
          this._faceTarget(e, playerPos, dt);
          anim = 'aim';
          if (e.fireCooldown <= 0 && e.stateTimer > 0.28) {
            e.burstRemaining = 2 + Math.floor(Math.random() * 2);
            e.state = AIState.ATTACK;
            e.stateTimer = 0;
          }
          break;

        case AIState.ATTACK:
          highestAlert = 'COMBAT';
          if (!canSee) {
            e.state = AIState.SEARCH;
            e.stateTimer = 0;
            break;
          }
          e.lastKnownPos.copy(playerPos);
          this._faceTarget(e, playerPos, dt);
          anim = 'shoot';
          if (e.fireCooldown <= 0 && e.burstRemaining > 0) {
            e.burstRemaining--;
            e.fireCooldown = 0.22;
            this.audio.playEnemyShot(p, playerPos, playerYaw);
            this._spawnEnemyTracer(p, playerPos);

            // Accuracy scales realistically with distance
            const hitChance = Math.max(0.14, 0.42 - dist * 0.0085);
            if (Math.random() < hitChance) {
              const dmg = 6 + Math.random() * 5;
              onPlayerDamaged?.(dmg);
            }
          }
          if (e.burstRemaining <= 0) {
            e.fireCooldown = 1.15 + Math.random() * 1.1;
            e.state = dist > 18 ? AIState.CHASE : AIState.AIM;
            e.stateTimer = 0;
          }
          break;

        case AIState.SEARCH:
          if (highestAlert === 'CLEAR') highestAlert = 'SUSPICIOUS';
          anim = 'walk';
          if (canSee) {
            e.lastKnownPos.copy(playerPos);
            e.state = AIState.AIM;
            e.stateTimer = 0;
          } else {
            const rem = this._moveToward(e, e.lastKnownPos, 2.2, dt, colliders);
            if (rem < 1.2 || e.stateTimer > 5.0) {
              e.alertedSoundPlayed = false;
              e.state = AIState.PATROL;
              e.stateTimer = 0;
            }
          }
          break;
      }

      if (e.model.userData.isProcedural) updateProceduralAnimation(e.model, anim, dt);
      else setGLTFAnim(e, anim, dt);
    }

    // Update enemy tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        t.mesh.geometry.dispose();
        t.mesh.material.dispose();
        this.tracers.splice(i, 1);
      } else {
        t.mesh.material.opacity = t.life / 0.08;
      }
    }

    return highestAlert;
  }

  getAliveCount() {
    return this.enemies.reduce((sum, e) => sum + (e.alive ? 1 : 0), 0);
  }
}
