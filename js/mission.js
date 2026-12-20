// Save Your Brothers — Mission Logic & Stats Tracker
import { EXTRACTION_ZONE, ENEMY_SPAWNS, HOSTAGE_SPAWNS } from './config.js';

export class MissionTracker {
  constructor() {
    this.reset();
  }

  reset() {
    this.kills = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.headshots = 0;
    this.rescued = 0;
    this.totalEnemies = ENEMY_SPAWNS.length;
    this.totalHostages = HOSTAGE_SPAWNS.length;
    this.elapsed = 0;
    this.status = 'MENU'; // MENU | PLAYING | PAUSED | VICTORY | DEFEAT
  }

  getObjectiveText(allHostagesRescued, aliveEnemies) {
    if (allHostagesRescued) {
      return {
        primary: 'Escort your brothers to extraction',
        sub: aliveEnemies > 0 ? `${aliveEnemies} hostile(s) still active — stay sharp` : 'Follow green flare to the helipad',
      };
    }
    if (aliveEnemies === 0) {
      return {
        primary: 'Rescue both captured teammates',
        sub: 'Approach a brother and press E',
      };
    }
    return {
      primary: 'Clear the outpost & rescue your brothers',
      sub: `${aliveEnemies} threat(s) remaining · ${this.totalHostages - this.rescued} captive(s) to rescue`,
    };
  }

  canExtract(playerPos, allHostagesRescued) {
    if (!allHostagesRescued) return false;
    const dist = Math.hypot(playerPos.x - EXTRACTION_ZONE.x, playerPos.z - EXTRACTION_ZONE.z);
    return dist <= EXTRACTION_ZONE.radius;
  }

  getAccuracy() {
    if (this.shotsFired === 0) return 0;
    return Math.round((this.shotsHit / this.shotsFired) * 100);
  }

  getFormattedTime() {
    const s = Math.floor(this.elapsed);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }
}
