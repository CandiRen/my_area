const canvas = document.getElementById("arena");
const ctx = canvas.getContext("2d");

const statusText = document.getElementById("status-text");
const resetBtn = document.getElementById("reset-btn");
const pauseBtn = document.getElementById("pause-btn");

const ARENA = {
  width: canvas.width,
  height: canvas.height,
  wallRestitution: 0.98,
};

const TEAM_CONFIG = [
  { id: "red", label: "Crimson Forge", color: "#ef4444" },
  { id: "blue", label: "Azure Core", color: "#38bdf8" },
];

const MATCH_SETTINGS = {
  unitsPerTeam: 1,
};

const UNIT_SETTINGS = {
  baseSpeed: 160,
  radius: 16,
  maxHp: 100,
  collisionDamage: 12,
  friction: 0.999,
};

const TERRITORY_SETTINGS = {
  columns: 32,
  rows: 24,
  captureTime: 2.5,
  contestDecay: 1.4,
};

const SPEED_SETTINGS = {
  accelRate: 0.08,
  maxMultiplier: 2.4,
  minSpeedFactor: 0.8,
  tangentRetention: 0.92,
};

const speedController = {
  multiplier: 1,
  minSpeed() {
    return (
      UNIT_SETTINGS.baseSpeed *
      this.multiplier *
      SPEED_SETTINGS.minSpeedFactor
    );
  },
  targetSpeed() {
    return UNIT_SETTINGS.baseSpeed * this.multiplier;
  },
};

const CORE_SETTINGS = {
  radius: 14,
  blastRadius: 140,
  damage: 48,
  ttl: 12,
  spawnDelayRange: [7, 12],
  respawnDelayRange: [9, 14],
};

const rng = {
  rand(min, max) {
    return Math.random() * (max - min) + min;
  },
  randVec(speed) {
    const angle = Math.random() * Math.PI * 2;
    return {
      x: Math.cos(angle) * speed,
      y: Math.sin(angle) * speed,
    };
  },
};

function hexToRgba(hex, alpha) {
  const sanitized = hex.replace("#", "");
  const bigint = parseInt(sanitized, 16);
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

class Unit {
  constructor(team, position, velocity) {
    this.team = team;
    this.pos = position;
    this.vel = velocity;
    this.radius = UNIT_SETTINGS.radius;
    this.maxHp = UNIT_SETTINGS.maxHp;
    this.hp = this.maxHp;
    this.alive = true;
    this.lastHitAt = 0;
    this.prevPos = { x: position.x, y: position.y };
  }

  update(dt) {
    if (!this.alive) return;
    this.prevPos.x = this.pos.x;
    this.prevPos.y = this.pos.y;
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;

    this.vel.x *= UNIT_SETTINGS.friction;
    this.vel.y *= UNIT_SETTINGS.friction;
    this.ensureMinSpeed();

    let bounced = false;
    if (this.pos.x - this.radius < 0) {
      this.pos.x = this.radius;
      this.vel.x = Math.abs(this.vel.x) * ARENA.wallRestitution;
      this.vel.y *= SPEED_SETTINGS.tangentRetention;
      bounced = true;
    } else if (this.pos.x + this.radius > ARENA.width) {
      this.pos.x = ARENA.width - this.radius;
      this.vel.x = -Math.abs(this.vel.x) * ARENA.wallRestitution;
      this.vel.y *= SPEED_SETTINGS.tangentRetention;
      bounced = true;
    }
    if (this.pos.y - this.radius < 0) {
      this.pos.y = this.radius;
      this.vel.y = Math.abs(this.vel.y) * ARENA.wallRestitution;
      this.vel.x *= SPEED_SETTINGS.tangentRetention;
      bounced = true;
    } else if (this.pos.y + this.radius > ARENA.height) {
      this.pos.y = ARENA.height - this.radius;
      this.vel.y = -Math.abs(this.vel.y) * ARENA.wallRestitution;
      this.vel.x *= SPEED_SETTINGS.tangentRetention;
      bounced = true;
    }
    if (bounced) {
      this.ensureMinSpeed();
      this.lastHitAt = performance.now();
    }
  }

  applyDamage(amount) {
    if (!this.alive) return;
    this.hp -= amount;
    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
    }
    this.lastHitAt = performance.now();
  }

  draw() {
    if (!this.alive) return;
    ctx.save();
    ctx.shadowBlur = 12;
    ctx.shadowColor = this.team.color;
    ctx.fillStyle = this.team.color;
    ctx.beginPath();
    ctx.arc(this.pos.x, this.pos.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.closePath();
    ctx.restore();

    const hpRatio = this.hp / this.maxHp;
    const barWidth = this.radius * 1.6;
    const barHeight = 4;
    const barX = this.pos.x - barWidth / 2;
    const barY = this.pos.y - this.radius - 10;

    ctx.fillStyle = "rgba(15,23,42,0.8)";
    ctx.fillRect(barX, barY, barWidth, barHeight);
    ctx.fillStyle = "#22c55e";
    ctx.fillRect(barX, barY, barWidth * hpRatio, barHeight);
  }

  ensureMinSpeed() {
    const minSpeed = speedController.minSpeed();
    const speed = Math.hypot(this.vel.x, this.vel.y);
    if (speed >= minSpeed) return;
    if (speed < 1e-4) {
      const dir = rng.randVec(minSpeed);
      this.vel.x = dir.x;
      this.vel.y = dir.y;
      return;
    }
    const scale = minSpeed / speed;
    this.vel.x *= scale;
    this.vel.y *= scale;
  }
}

class Team {
  constructor(config) {
    this.id = config.id;
    this.label = config.label;
    this.color = config.color;
    this.units = [];
  }

  spawnUnits(count) {
    for (let i = 0; i < count; i += 1) {
      const pos = {
        x: rng.rand(ARENA.width * 0.25, ARENA.width * 0.75),
        y: rng.rand(ARENA.height * 0.25, ARENA.height * 0.75),
      };
      const vel = rng.randVec(UNIT_SETTINGS.baseSpeed);
      const unit = new Unit(this, pos, vel);
      this.units.push(unit);
    }
  }

  livingUnits() {
    return this.units.filter((u) => u.alive);
  }
}

class TerritoryCell {
  constructor(col, row, width, height) {
    this.col = col;
    this.row = row;
    this.bounds = {
      x: col * width,
      y: row * height,
      width,
      height,
    };
    this.ownerId = null;
    this.contestedBy = null;
    this.captureProgress = 0;
  }

  containsPoint(pos) {
    const { x, y, width, height } = this.bounds;
    return pos.x >= x && pos.x < x + width && pos.y >= y && pos.y < y + height;
  }
}

class SpecialCore {
  constructor(position) {
    this.pos = position;
    this.radius = CORE_SETTINGS.radius;
    this.ttl = CORE_SETTINGS.ttl;
  }

  update(dt) {
    this.ttl -= dt;
  }

  isExpired() {
    return this.ttl <= 0;
  }

  draw() {
    ctx.save();
    const pulse = Math.sin((performance.now() / 250) % Math.PI) * 0.15;
    const gradient = ctx.createRadialGradient(
      this.pos.x,
      this.pos.y,
      this.radius * 0.1,
      this.pos.x,
      this.pos.y,
      this.radius * (1.8 + pulse)
    );
    gradient.addColorStop(0, "rgba(248, 250, 252, 0.9)");
    gradient.addColorStop(0.4, "rgba(59, 130, 246, 0.8)");
    gradient.addColorStop(1, "rgba(14, 165, 233, 0.0)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(this.pos.x, this.pos.y, this.radius * 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.closePath();
    ctx.restore();

    ctx.save();
    ctx.fillStyle = "#e0f2fe";
    ctx.beginPath();
    ctx.arc(this.pos.x, this.pos.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.closePath();
    ctx.restore();
  }
}

class Explosion {
  constructor(position, maxRadius) {
    this.pos = { ...position };
    this.maxRadius = maxRadius;
    this.life = 0;
    this.duration = 0.4;
  }

  update(dt) {
    this.life += dt;
  }

  finished() {
    return this.life >= this.duration;
  }

  draw() {
    const t = Math.min(this.life / this.duration, 1);
    const radius = this.maxRadius * (0.6 + 0.4 * t);
    ctx.save();
    ctx.strokeStyle = `rgba(248, 250, 252, ${1 - t})`;
    ctx.lineWidth = 4 * (1 - t);
    ctx.beginPath();
    ctx.arc(this.pos.x, this.pos.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.closePath();
    ctx.restore();
  }
}

class Game {
  constructor() {
    this.teams = TEAM_CONFIG.map((cfg) => new Team(cfg));
    this.units = [];
    this.cells = [];
    this.activeCore = null;
    this.coreSpawnTimer = 0;
    this.explosions = [];
    this.running = true;
    this.lastFrameTime = 0;
    this.statusMode = "running";
    this.matchWinner = null;
    this.lastHudSnapshot = "";
    this.elapsedTime = 0;
  }

  init() {
    this.teams.forEach((team, idx) => {
      team.units = [];
      team.spawnUnits(MATCH_SETTINGS.unitsPerTeam);
      // Nudging spawn positions toward faction halves helps early territory fights.
      team.units.forEach((unit) => {
        const facing = idx === 0 ? 0.3 : 0.7;
        unit.pos.x = rng.rand(
          ARENA.width * (facing - 0.18),
          ARENA.width * (facing + 0.18)
        );
      });
    });
    this.units = this.teams.flatMap((team) => team.units);
    this.setupTerritories();
    this.activeCore = null;
    this.explosions = [];
    this.coreSpawnTimer = this.rollCoreSpawnDelay(false);
    this.lastFrameTime = performance.now();
    this.running = true;
    this.statusMode = "running";
    this.matchWinner = null;
    this.lastHudSnapshot = "";
    this.elapsedTime = 0;
    speedController.multiplier = 1;
    this.updateHud();
    pauseBtn.textContent = "Pause";
  }

  rollCoreSpawnDelay(isRespawn) {
    const [min, max] = isRespawn
      ? CORE_SETTINGS.respawnDelayRange
      : CORE_SETTINGS.spawnDelayRange;
    return rng.rand(min, max);
  }

  setupTerritories() {
    this.cells = [];
    const cellWidth = ARENA.width / TERRITORY_SETTINGS.columns;
    const cellHeight = ARENA.height / TERRITORY_SETTINGS.rows;
    for (let row = 0; row < TERRITORY_SETTINGS.rows; row += 1) {
      for (let col = 0; col < TERRITORY_SETTINGS.columns; col += 1) {
        const cell = new TerritoryCell(col, row, cellWidth, cellHeight);
        const halfway = TERRITORY_SETTINGS.columns / 2;
        if (col < halfway) {
          cell.ownerId = this.teams[0].id;
        } else {
          cell.ownerId = this.teams[1].id;
        }
        this.cells.push(cell);
      }
    }
  }

  togglePause() {
    if (this.statusMode === "victory") return;
    this.running = !this.running;
    this.statusMode = this.running ? "running" : "paused";
    this.pushMessage(this.running ? "Battle resumed." : "Paused.");
    pauseBtn.textContent = this.running ? "Pause" : "Resume";
    if (this.running) {
      this.lastFrameTime = performance.now();
      requestAnimationFrame(this.loop.bind(this));
    }
  }

  reset() {
    this.init();
  }

  spawnCore() {
    const margin = 60;
    let placed = false;
    for (let attempt = 0; attempt < 25; attempt += 1) {
      const candidate = {
        x: rng.rand(margin, ARENA.width - margin),
        y: rng.rand(margin, ARENA.height - margin),
      };
      const hasNearbyUnit = this.units.some((unit) => {
        if (!unit.alive) return false;
        const dx = unit.pos.x - candidate.x;
        const dy = unit.pos.y - candidate.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        return dist < unit.radius + CORE_SETTINGS.radius + 24;
      });
      if (!hasNearbyUnit) {
        this.activeCore = new SpecialCore(candidate);
        placed = true;
        this.pushMessage("Special core detected!");
        break;
      }
    }
    if (!placed) {
      this.coreSpawnTimer = 2;
    }
  }

  update(dt) {
    this.elapsedTime += dt;
    this.refreshSpeedMultiplier();
    this.units.forEach((unit) => unit.update(dt));
    this.resolveUnitCollisions();
    this.resolveTerritoryBarriers();
    this.updateTerritories(dt);
    this.updateCore(dt);
    this.updateExplosions(dt);
    this.checkVictory();
    this.updateHud();
  }

  resolveUnitCollisions() {
    for (let i = 0; i < this.units.length; i += 1) {
      const a = this.units[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < this.units.length; j += 1) {
        const b = this.units[j];
        if (!b.alive) continue;
        const dx = b.pos.x - a.pos.x;
        const dy = b.pos.y - a.pos.y;
        const distSq = dx * dx + dy * dy;
        const minDist = a.radius + b.radius;
        if (distSq <= minDist * minDist) {
          const dist = Math.sqrt(distSq) || 1;
          const overlap = minDist - dist;
          const normalX = dx / dist;
          const normalY = dy / dist;
          const pushX = normalX * overlap * 0.5;
          const pushY = normalY * overlap * 0.5;
          a.pos.x -= pushX;
          a.pos.y -= pushY;
          b.pos.x += pushX;
          b.pos.y += pushY;

          const relVelX = b.vel.x - a.vel.x;
          const relVelY = b.vel.y - a.vel.y;
          const relSpeed = relVelX * normalX + relVelY * normalY;
          if (relSpeed < 0) {
            const impulse = -relSpeed;
            a.vel.x -= normalX * impulse;
            a.vel.y -= normalY * impulse;
            b.vel.x += normalX * impulse;
            b.vel.y += normalY * impulse;
          }

          if (a.team !== b.team) {
            a.applyDamage(UNIT_SETTINGS.collisionDamage);
            b.applyDamage(UNIT_SETTINGS.collisionDamage);
          }
        }
      }
    }
  }

  resolveTerritoryBarriers() {
    for (const unit of this.units) {
      if (!unit.alive) continue;
      let attempts = 0;
      let cell = this.cellAtPosition(unit.pos);
      while (
        cell &&
        cell.ownerId &&
        cell.ownerId !== unit.team.id &&
        attempts < 4
      ) {
        this.handleTerritoryBarrierImpact(unit, cell);
        attempts += 1;
        cell = this.cellAtPosition(unit.pos);
      }
    }
  }

  handleTerritoryBarrierImpact(unit, cell) {
    const bounds = cell.bounds;
    const epsilon = 0.1;
    const restitution = ARENA.wallRestitution;
    const left = bounds.x;
    const right = bounds.x + bounds.width;
    const top = bounds.y;
    const bottom = bounds.y + bounds.height;
    const distLeft = unit.pos.x - left;
    const distRight = right - unit.pos.x;
    const distTop = unit.pos.y - top;
    const distBottom = bottom - unit.pos.y;
    const minDist = Math.min(distLeft, distRight, distTop, distBottom);

    let normalX = 0;
    let normalY = 0;

    if (minDist === distLeft) {
      unit.pos.x = Math.max(unit.radius, left - unit.radius - epsilon);
      normalX = -1;
    } else if (minDist === distRight) {
      unit.pos.x = Math.min(
        ARENA.width - unit.radius,
        right + unit.radius + epsilon
      );
      normalX = 1;
    } else if (minDist === distTop) {
      unit.pos.y = Math.max(unit.radius, top - unit.radius - epsilon);
      normalY = -1;
    } else {
      unit.pos.y = Math.min(
        ARENA.height - unit.radius,
        bottom + unit.radius + epsilon
      );
      normalY = 1;
    }

    const incoming = unit.vel.x * normalX + unit.vel.y * normalY;
    const tangentX = unit.vel.x - incoming * normalX;
    const tangentY = unit.vel.y - incoming * normalY;
    const tangentRetention = SPEED_SETTINGS.tangentRetention;

    if (incoming < 0) {
      const bounceSpeed = -incoming * restitution;
      unit.vel.x = bounceSpeed * normalX + tangentX * tangentRetention;
      unit.vel.y = bounceSpeed * normalY + tangentY * tangentRetention;
    } else {
      unit.vel.x = incoming * normalX + tangentX * tangentRetention;
      unit.vel.y = incoming * normalY + tangentY * tangentRetention;
    }

    unit.ensureMinSpeed();
    this.captureCellByImpact(cell, unit.team);
    unit.lastHitAt = performance.now();
    unit.prevPos.x = unit.pos.x;
    unit.prevPos.y = unit.pos.y;
  }

  captureCellByImpact(cell, team) {
    if (cell.ownerId === team.id) return;
    cell.ownerId = team.id;
    cell.contestedBy = null;
    cell.captureProgress = 0;
  }

  refreshSpeedMultiplier() {
    const { accelRate, maxMultiplier } = SPEED_SETTINGS;
    if (accelRate <= 0) {
      speedController.multiplier = maxMultiplier;
      return;
    }
    const factor = 1 - Math.exp(-accelRate * this.elapsedTime);
    const boosted = 1 + (maxMultiplier - 1) * factor;
    speedController.multiplier = Math.min(maxMultiplier, boosted);
  }

  updateTerritories(dt) {
    this.cells.forEach((cell) => {
      const occupants = this.units.filter(
        (unit) => unit.alive && cell.containsPoint(unit.pos)
      );
      const teamsInside = [...new Set(occupants.map((unit) => unit.team.id))];
      if (teamsInside.length === 0) {
        if (cell.contestedBy && cell.captureProgress > 0) {
          cell.captureProgress = Math.max(
            0,
            cell.captureProgress - dt * TERRITORY_SETTINGS.contestDecay
          );
        }
        return;
      }

      if (teamsInside.length > 1) {
        cell.contestedBy = null;
        cell.captureProgress = Math.max(
          0,
          cell.captureProgress - dt * TERRITORY_SETTINGS.contestDecay
        );
        return;
      }

      const contender = teamsInside[0];
      if (contender === cell.ownerId) {
        cell.contestedBy = null;
        cell.captureProgress = Math.max(
          0,
          cell.captureProgress - dt * TERRITORY_SETTINGS.contestDecay
        );
        return;
      }

      if (cell.contestedBy !== contender) {
        cell.contestedBy = contender;
        cell.captureProgress = 0;
      }
      cell.captureProgress += dt;
      if (cell.captureProgress >= TERRITORY_SETTINGS.captureTime) {
        cell.ownerId = contender;
        cell.contestedBy = null;
        cell.captureProgress = 0;
        this.pushMessage(`${this.teamById(contender).label} seized territory!`);
      }
    });
  }

  updateCore(dt) {
    if (this.activeCore) {
      this.activeCore.update(dt);
      if (this.activeCore.isExpired()) {
        this.activeCore = null;
        this.coreSpawnTimer = this.rollCoreSpawnDelay(true);
      } else {
        this.checkCorePickup();
      }
      return;
    }

    this.coreSpawnTimer -= dt;
    if (this.coreSpawnTimer <= 0) {
      this.spawnCore();
      if (!this.activeCore) {
        this.coreSpawnTimer = 2;
      }
    }
  }

  checkCorePickup() {
    if (!this.activeCore) return;
    for (const unit of this.units) {
      if (!unit.alive) continue;
      const dx = unit.pos.x - this.activeCore.pos.x;
      const dy = unit.pos.y - this.activeCore.pos.y;
      const distSq = dx * dx + dy * dy;
      const threshold = unit.radius + this.activeCore.radius;
      if (distSq <= threshold * threshold) {
        this.triggerBlast(unit);
        this.activeCore = null;
        this.coreSpawnTimer = this.rollCoreSpawnDelay(true);
        break;
      }
    }
  }

  triggerBlast(sourceUnit) {
    const blast = new Explosion(sourceUnit.pos, CORE_SETTINGS.blastRadius);
    this.explosions.push(blast);
    this.pushMessage(`${sourceUnit.team.label} detonated a core!`);
    this.units.forEach((unit) => {
      if (!unit.alive) return;
      if (unit.team === sourceUnit.team) return;
      const dx = unit.pos.x - sourceUnit.pos.x;
      const dy = unit.pos.y - sourceUnit.pos.y;
      const distSq = dx * dx + dy * dy;
      if (distSq <= CORE_SETTINGS.blastRadius * CORE_SETTINGS.blastRadius) {
        const dist = Math.sqrt(distSq) || 1;
        const falloff = 0.35 + 0.65 * (1 - dist / CORE_SETTINGS.blastRadius);
        unit.applyDamage(CORE_SETTINGS.damage * falloff);
        const knockback = 220;
        unit.vel.x += (dx / dist) * knockback;
        unit.vel.y += (dy / dist) * knockback;
      }
    });
  }

  updateExplosions(dt) {
    this.explosions.forEach((fx) => fx.update(dt));
    this.explosions = this.explosions.filter((fx) => !fx.finished());
  }

  checkVictory() {
    const aliveTeams = this.teams.filter((team) => team.livingUnits().length > 0);
    if (aliveTeams.length === 1) {
      this.declareWinner(aliveTeams[0], "Eliminated opposing units");
      return;
    }
    for (const team of this.teams) {
      const ownsAll = this.cells.every((cell) => cell.ownerId === team.id);
      if (ownsAll) {
        this.declareWinner(team, "Captured entire arena");
        return;
      }
    }
  }

  declareWinner(team, cause) {
    this.running = false;
    this.statusMode = "victory";
    this.matchWinner = team;
    statusText.textContent = `${team.label} wins! (${cause})`;
    pauseBtn.textContent = "Pause";
    this.lastHudSnapshot = "";
  }

  updateHud() {
    const territoryCounts = new Map();
    this.teams.forEach((team) => territoryCounts.set(team.id, 0));
    this.cells.forEach((cell) => {
      if (cell.ownerId) {
        territoryCounts.set(cell.ownerId, territoryCounts.get(cell.ownerId) + 1);
      }
    });
    const teamLines = this.teams.map((team) => {
      const cells = territoryCounts.get(team.id);
      const units = team.livingUnits().length;
      return `${team.label}: ${cells} cells · ${units} units`;
    });

    let suffix = "";
    if (this.statusMode === "victory" && this.matchWinner) {
      suffix = ` Winner: ${this.matchWinner.label}`;
    } else if (this.activeCore) {
      suffix = " Core active!";
    } else {
      suffix = ` Core in ${Math.max(0, this.coreSpawnTimer).toFixed(1)}s`;
    }

    const snapshot = `${teamLines.join(" | ")} |${suffix}`;
    if (snapshot !== this.lastHudSnapshot && this.statusMode !== "victory") {
      statusText.textContent = snapshot;
      this.lastHudSnapshot = snapshot;
    }
  }

  drawArena() {
    ctx.clearRect(0, 0, ARENA.width, ARENA.height);
    ctx.fillStyle = "rgba(15,23,42,0.68)";
    ctx.fillRect(0, 0, ARENA.width, ARENA.height);

    this.cells.forEach((cell) => {
      if (cell.ownerId) {
        const owner = this.teamById(cell.ownerId);
        ctx.fillStyle = hexToRgba(owner.color, 0.18);
        ctx.fillRect(
          cell.bounds.x,
          cell.bounds.y,
          cell.bounds.width,
          cell.bounds.height
        );
      }
      if (cell.contestedBy) {
        const contender = this.teamById(cell.contestedBy);
        const ratio = Math.min(
          cell.captureProgress / TERRITORY_SETTINGS.captureTime,
          1
        );
        ctx.fillStyle = hexToRgba(contender.color, 0.28);
        ctx.fillRect(
          cell.bounds.x,
          cell.bounds.y,
          cell.bounds.width * ratio,
          cell.bounds.height
        );
      }
    });

    ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= ARENA.width; x += ARENA.width / TERRITORY_SETTINGS.columns) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, ARENA.height);
      ctx.stroke();
    }
    for (let y = 0; y <= ARENA.height; y += ARENA.height / TERRITORY_SETTINGS.rows) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(ARENA.width, y);
      ctx.stroke();
    }
  }

  draw() {
    this.drawArena();
    if (this.activeCore) {
      this.activeCore.draw();
    }
    this.explosions.forEach((fx) => fx.draw());
    this.units.forEach((unit) => unit.draw());
  }

  loop(currentTime) {
    if (!this.running && this.statusMode !== "victory") return;
    const dt = (currentTime - this.lastFrameTime) / 1000;
    this.lastFrameTime = currentTime;
    if (this.running) {
      this.update(dt);
      this.draw();
    } else if (this.statusMode === "victory") {
      this.draw();
      this.updateHud();
    }
    requestAnimationFrame(this.loop.bind(this));
  }

  teamById(id) {
    return this.teams.find((team) => team.id === id);
  }

  cellAtPosition(pos) {
    if (!pos) return null;
    const colWidth = ARENA.width / TERRITORY_SETTINGS.columns;
    const rowHeight = ARENA.height / TERRITORY_SETTINGS.rows;
    let col = Math.floor(pos.x / colWidth);
    let row = Math.floor(pos.y / rowHeight);
    if (pos.x < 0) col = -1;
    if (pos.y < 0) row = -1;
    if (
      col < 0 ||
      col >= TERRITORY_SETTINGS.columns ||
      row < 0 ||
      row >= TERRITORY_SETTINGS.rows
    ) {
      return null;
    }
    const index = row * TERRITORY_SETTINGS.columns + col;
    return this.cells[index] || null;
  }

  pushMessage(message) {
    statusText.textContent = message;
    this.lastHudSnapshot = "";
  }
}

const game = new Game();
game.init();
requestAnimationFrame(game.loop.bind(game));

resetBtn.addEventListener("click", () => {
  game.reset();
});

pauseBtn.addEventListener("click", () => game.togglePause());

document.addEventListener("keydown", (ev) => {
  if (ev.code === "Space") {
    ev.preventDefault();
    game.togglePause();
  } else if (ev.code === "KeyR") {
    game.reset();
  }
});
