import { FORMATION_MODS, UNIT_DEFS } from '../data/historicalData';
import type {
  BattleOrderType,
  BattleParticle,
  BattleReport,
  BattleState,
  BattleUnit,
  CampaignState,
  FormationType,
  Projectile,
  UnitClass,
} from '../types/game';
import { nextId } from './campaignEngine';

export const BATTLE_HALF_W = 46;
export const BATTLE_HALF_D = 32;

function getBattleElevationAt(x: number, z: number, biome: BattleState['biome']): number {
  if (biome === 'mountain' || biome === 'highland') {
    return Math.sin(x * 0.08) * 1.4 + Math.cos(z * 0.09) * 1.1 + (z < -12 ? 1.8 : 0);
  }
  if (biome === 'river') {
    return Math.abs(x) < 6 ? -0.45 : 0.4;
  }
  return Math.sin(x * 0.05) * 0.35 + Math.cos(z * 0.07) * 0.25;
}

export function createBattleFromCampaign(
  state: CampaignState,
  attackerArmyId: string,
  targetProvinceId: string,
  autoPause = true
): BattleState | null {
  const attArmy = state.armies[attackerArmyId];
  const prov = state.provinces[targetProvinceId];
  if (!attArmy || !prov) return null;

  const defArmy = Object.values(state.armies).find(
    (a) => a.provinceId === targetProvinceId && a.owner === prov.owner
  ) || null;

  const isSiege = prov.fortLevel >= 2 && prov.wallHp > 0;
  const units: BattleUnit[] = [];

  // Place attackers along south ridge (positive Z facing north toward -Z)
  const attRegs = attArmy.regiments;
  attRegs.forEach((reg, idx) => {
    const row = Math.floor(idx / 5);
    const col = idx % 5;
    const colsInRow = Math.min(5, attRegs.length - row * 5);
    const x = (col - (colsInRow - 1) / 2) * 10.5;
    const z = (isSiege ? 20 : 15) + row * 6.5;
    units.push({
      id: nextId('bu'),
      regimentId: reg.id,
      side: 'attacker',
      owner: attArmy.owner,
      type: reg.type,
      x,
      z,
      targetX: x,
      targetZ: isSiege ? 8 : -2,
      facing: Math.PI, // facing -Z
      count: reg.count,
      maxCount: reg.maxCount,
      morale: Math.min(100, reg.morale + Math.round(attArmy.commander.moraleAura * 0.4)),
      fatigue: reg.fatigue,
      cohesion: 92,
      experience: reg.experience,
      equipment: reg.equipment,
      formation: attArmy.formation,
      order: reg.type === 'battering_ram' ? 'siege_gate' : UNIT_DEFS[reg.type].range > 0 ? 'volley' : 'hold',
      targetUnitId: null,
      attackCooldown: 0,
      routing: false,
      selected: idx === 0,
      elevation: getBattleElevationAt(x, z, prov.biome),
      flankedTimer: 0,
      charging: false,
    });
  });

  // Place defenders along north side (negative Z facing south toward +Z)
  const defInitial: { id: string; type: UnitClass; count: number }[] = [];
  if (defArmy && defArmy.regiments.length > 0) {
    defArmy.regiments.forEach((reg, idx) => {
      const row = Math.floor(idx / 5);
      const col = idx % 5;
      const colsInRow = Math.min(5, defArmy.regiments.length - row * 5);
      const x = (col - (colsInRow - 1) / 2) * 10.5;
      const z = (isSiege ? -14 : -14) - row * 6.5;
      units.push({
        id: nextId('bu'),
        regimentId: reg.id,
        side: 'defender',
        owner: prov.owner,
        type: reg.type,
        x,
        z,
        targetX: x,
        targetZ: z,
        facing: 0, // facing +Z
        count: reg.count,
        maxCount: reg.maxCount,
        morale: Math.min(100, reg.morale + (isSiege ? 10 : 0)),
        fatigue: 0,
        cohesion: 90,
        experience: reg.experience,
        equipment: reg.equipment,
        formation: isSiege ? 'shield_wall' : 'line',
        order: 'hold',
        targetUnitId: null,
        attackCooldown: 0,
        routing: false,
        selected: false,
        elevation: getBattleElevationAt(x, z, prov.biome),
        flankedTimer: 0,
        charging: false,
      });
      defInitial.push({ id: reg.id, type: reg.type, count: reg.count });
    });
  } else {
    // Spawn garrison regiments from province garrisonStrength
    const garrUnits = Math.max(1, Math.min(4, Math.ceil(prov.garrisonStrength / 240)));
    const perUnit = Math.max(90, Math.round(prov.garrisonStrength / garrUnits));
    for (let i = 0; i < garrUnits; i++) {
      const type: UnitClass = i === garrUnits - 1 && garrUnits > 1 ? 'archers' : 'garrison';
      const x = (i - (garrUnits - 1) / 2) * 11;
      const z = isSiege ? -15 : -13;
      const regId = `garr_${prov.id}_${i}`;
      units.push({
        id: nextId('bu'),
        regimentId: regId,
        side: 'defender',
        owner: prov.owner,
        type,
        x,
        z,
        targetX: x,
        targetZ: z,
        facing: 0,
        count: perUnit,
        maxCount: perUnit,
        morale: isSiege ? 84 : 74,
        fatigue: 0,
        cohesion: 88,
        experience: 14,
        equipment: 1,
        formation: 'shield_wall',
        order: 'hold',
        targetUnitId: null,
        attackCooldown: 0,
        routing: false,
        selected: false,
        elevation: getBattleElevationAt(x, z, prov.biome),
        flankedTimer: 0,
        charging: false,
      });
      defInitial.push({ id: regId, type, count: perUnit });
    }
  }

  const initialAtt = units.filter((u) => u.side === 'attacker').reduce((s, u) => s + u.count, 0);
  const initialDef = units.filter((u) => u.side === 'defender').reduce((s, u) => s + u.count, 0);

  return {
    id: nextId('bat'),
    provinceId: prov.id,
    provinceName: prov.name,
    biome: prov.biome,
    isSiege,
    attackerFaction: attArmy.owner,
    defenderFaction: prov.owner,
    attackerArmyId: attArmy.id,
    defenderArmyId: defArmy?.id || null,
    attackerCommander: attArmy.commander,
    defenderCommander: defArmy?.commander || {
      id: `cmd_garr_${prov.id}`,
      name: `${prov.name} hokimi`,
      title: 'Bek',
      attackBonus: 4,
      defenseBonus: 12,
      moraleAura: 8,
      logistics: 8,
      loyalty: 80,
      traits: [],
    },
    fortLevel: prov.fortLevel,
    wallHp: prov.wallHp,
    maxWallHp: prov.maxWallHp,
    gateHp: prov.gateHp,
    maxGateHp: prov.maxGateHp,
    paused: autoPause,
    speed: 1,
    elapsed: 0,
    units,
    projectiles: [],
    particles: [],
    logKeys: [],
    finished: false,
    winner: null,
    initialAttackerMen: initialAtt,
    initialDefenderMen: initialDef,
    attackerInitialRegiments: attRegs.map((r) => ({ id: r.id, type: r.type, count: r.count })),
    defenderInitialRegiments: defInitial,
  };
}

export function issueOrderToSelected(
  battle: BattleState,
  order: BattleOrderType,
  targetX?: number,
  targetZ?: number,
  targetUnitId?: string | null
): void {
  const selected = battle.units.filter((u) => u.side === 'attacker' && u.selected && !u.routing && u.count > 0);
  selected.forEach((u, i) => {
    u.order = order;
    u.charging = order === 'charge';
    if (order === 'retreat') {
      u.targetX = u.x;
      u.targetZ = BATTLE_HALF_D + 2;
      u.targetUnitId = null;
      return;
    }
    if (order === 'siege_gate') {
      u.targetX = 0;
      u.targetZ = -7.5;
      u.targetUnitId = null;
      return;
    }
    if (typeof targetX === 'number' && typeof targetZ === 'number') {
      const offset = (i - (selected.length - 1) / 2) * 5.2;
      const flankBias = order === 'flank' ? (u.x < 0 ? -12 : 12) : 0;
      u.targetX = Math.max(-BATTLE_HALF_W + 3, Math.min(BATTLE_HALF_W - 3, targetX + offset + flankBias));
      u.targetZ = Math.max(-BATTLE_HALF_D + 3, Math.min(BATTLE_HALF_D - 3, targetZ));
    }
    if (targetUnitId !== undefined) {
      u.targetUnitId = targetUnitId;
    }
  });
}

export function setSelectedFormation(battle: BattleState, formation: FormationType): void {
  for (const u of battle.units) {
    if (u.side === 'attacker' && u.selected && u.count > 0) {
      u.formation = formation;
    }
  }
}

export function selectBattleUnits(battle: BattleState, ids: string[]): void {
  const set = new Set(ids);
  for (const u of battle.units) {
    u.selected = u.side === 'attacker' && set.has(u.id);
  }
}

export function selectAllPlayerUnits(battle: BattleState): void {
  for (const u of battle.units) {
    u.selected = u.side === 'attacker' && u.count > 0 && !u.routing;
  }
}

export interface BattleTickEvents {
  firedVolley: boolean;
  meleeClash: boolean;
  siegeHit: boolean;
}

export function stepBattle(battle: BattleState, rawDt: number): BattleTickEvents {
  const events: BattleTickEvents = { firedVolley: false, meleeClash: false, siegeHit: false };
  if (battle.paused || battle.finished) return events;

  const dt = Math.min(0.08, rawDt) * battle.speed;
  battle.elapsed += dt;

  const aliveAtt = battle.units.filter((u) => u.side === 'attacker' && u.count > 0 && !u.routing);
  const aliveDef = battle.units.filter((u) => u.side === 'defender' && u.count > 0 && !u.routing);

  const wallIntact = battle.isSiege && battle.wallHp > 0 && battle.gateHp > 0;
  const wallZ = -9.5;

  // Update units
  for (const u of battle.units) {
    if (u.count <= 0) continue;
    const def = UNIT_DEFS[u.type];
    const form = FORMATION_MODS[u.formation];
    u.attackCooldown = Math.max(0, u.attackCooldown - dt);
    u.flankedTimer = Math.max(0, u.flankedTimer - dt);

    if (u.morale <= 12 && !u.routing) {
      u.routing = true;
      u.order = 'retreat';
      u.targetZ = u.side === 'attacker' ? BATTLE_HALF_D + 6 : -BATTLE_HALF_D - 6;
    }

    if (u.routing) {
      const dirZ = u.side === 'attacker' ? 1 : -1;
      u.z += dirZ * def.speed * 1.15 * dt;
      if (Math.abs(u.z) > BATTLE_HALF_D + 4) u.count = 0;
      continue;
    }

    const enemies = u.side === 'attacker' ? aliveDef : aliveAtt;
    if (enemies.length === 0) continue;

    // Simple AI order assignment for defenders (and idle attackers if targeting)
    let targetEnemy: BattleUnit | null =
      u.targetUnitId ? enemies.find((e) => e.id === u.targetUnitId) || null : null;

    if (!targetEnemy) {
      let bestDist = Infinity;
      for (const e of enemies) {
        const d = Math.hypot(e.x - u.x, e.z - u.z);
        if (d < bestDist) {
          bestDist = d;
          targetEnemy = e;
        }
      }
    }

    if (u.side === 'defender') {
      // Tactical defensive AI: archers volley, cavalry flank if walls down, infantry hold near wall/line
      if (def.range > 0) {
        u.order = 'volley';
      } else if (!wallIntact && def.category === 'cavalry' && targetEnemy) {
        u.order = 'flank';
        u.targetX = targetEnemy.x + (u.x < 0 ? -5 : 5);
        u.targetZ = targetEnemy.z;
      } else if (!wallIntact && targetEnemy && Math.hypot(targetEnemy.x - u.x, targetEnemy.z - u.z) < 20) {
        u.order = 'attack';
        u.targetX = targetEnemy.x;
        u.targetZ = targetEnemy.z;
      } else {
        u.order = 'hold';
      }
    } else if ((u.order === 'attack' || u.order === 'charge' || u.order === 'flank') && targetEnemy) {
      const flankOff = u.order === 'flank' ? (u.x < 0 ? -6 : 6) : 0;
      u.targetX = targetEnemy.x + flankOff;
      u.targetZ = targetEnemy.z;
    }

    // Siege wall / gate attack for siege engines or attackers facing intact wall
    if (
      u.side === 'attacker' &&
      wallIntact &&
      (u.order === 'siege_gate' || def.category === 'siege' || (def.siegeBonus >= 12 && u.z < wallZ + 12))
    ) {
      const distGate = Math.hypot(u.x, u.z - wallZ);
      const effectiveRange = def.range > 0 ? def.range : 4.2;
      if (distGate <= effectiveRange) {
        if (u.attackCooldown <= 0) {
          u.attackCooldown = def.category === 'siege' ? 2.4 : 1.4;
          const dmg = (def.siegeBonus + 8) * (0.7 + u.experience / 200);
          if (def.range > 0) {
            spawnProjectile(battle, u, 0, wallZ, null, 'boulder', dmg, true);
            events.siegeHit = true;
          } else {
            battle.gateHp = Math.max(0, battle.gateHp - dmg);
            battle.wallHp = Math.max(0, battle.wallHp - dmg * 0.35);
            spawnParticles(battle, 'debris', 0, 2.2, wallZ, 6);
            events.siegeHit = true;
          }
        }
        continue;
      } else {
        u.targetX = 0;
        u.targetZ = wallZ + 3;
      }
    }

    // Ranged firing logic
    if (targetEnemy && def.range > 0 && u.order !== 'retreat') {
      const d = Math.hypot(targetEnemy.x - u.x, targetEnemy.z - u.z);
      if (d <= def.range) {
        u.facing = Math.atan2(targetEnemy.x - u.x, targetEnemy.z - u.z);
        if (u.attackCooldown <= 0) {
          u.attackCooldown = u.type === 'trebuchet' ? 3.0 : u.type === 'catapult' ? 2.4 : 1.35;
          const countFactor = Math.max(0.25, u.count / u.maxCount);
          const dmg =
            def.attack *
            form.atk *
            countFactor *
            (1 + (u.elevation - targetEnemy.elevation) * 0.08) *
            (0.95 + u.experience / 220);
          const pKind: Projectile['kind'] =
            u.type === 'trebuchet' || u.type === 'catapult'
              ? 'boulder'
              : u.type === 'crossbowmen'
                ? 'bolt'
                : 'arrow';
          spawnProjectile(battle, u, targetEnemy.x, targetEnemy.z, targetEnemy.id, pKind, dmg, false);
          events.firedVolley = true;
          u.fatigue = Math.min(100, u.fatigue + 1.2);
        }
        if (u.order === 'volley' || u.order === 'hold') continue;
      }
    }

    // Melee engagement
    if (targetEnemy && u.order !== 'retreat') {
      const d = Math.hypot(targetEnemy.x - u.x, targetEnemy.z - u.z);
      if (d <= 3.6 && (!wallIntact || Math.sign(u.z - wallZ) === Math.sign(targetEnemy.z - wallZ))) {
        u.facing = Math.atan2(targetEnemy.x - u.x, targetEnemy.z - u.z);
        if (u.attackCooldown <= 0) {
          u.attackCooldown = 0.85;
          const eDef = UNIT_DEFS[targetEnemy.type];
          const eForm = FORMATION_MODS[targetEnemy.formation];
          const fatiguePen = 1 - u.fatigue * 0.003;
          const elevBonus = 1 + (u.elevation - targetEnemy.elevation) * 0.1;
          const chargeMult = u.charging ? 1 + def.chargeBonus * 0.04 : 1.0;
          const antiCav = eDef.category === 'cavalry' ? def.antiCavalry : 1.0;

          // Flanking / rear detection
          const angleToAtt = Math.atan2(u.x - targetEnemy.x, u.z - targetEnemy.z);
          const diff = Math.abs(Math.atan2(Math.sin(angleToAtt - targetEnemy.facing), Math.cos(angleToAtt - targetEnemy.facing)));
          const isFlank = diff > 1.35;
          const isRear = diff > 2.25;
          const flankMult = isRear ? 1.55 : isFlank ? 1.28 : 1.0;
          if (isFlank) targetEnemy.flankedTimer = 1.5;

          const countFactor = Math.max(0.25, u.count / u.maxCount);
          const rawAtk = def.attack * form.atk * chargeMult * antiCav * elevBonus * fatiguePen * flankMult * countFactor;
          const mit = Math.max(0.35, 1 - (eDef.defense * eForm.def + eDef.armor * 0.5) / 85);
          const casualties = Math.max(1, Math.round(rawAtk * mit * (def.category === 'elephant' ? 0.55 : 0.72) * 2.1));

          targetEnemy.count = Math.max(0, targetEnemy.count - casualties);
          targetEnemy.morale = Math.max(
            0,
            targetEnemy.morale - (isRear ? 8 : isFlank ? 4.5 : 1.8) - (u.type === 'war_elephant' ? 3.5 : 0)
          );
          targetEnemy.cohesion = Math.max(20, targetEnemy.cohesion - (isFlank ? 4 : 1.4));
          u.fatigue = Math.min(100, u.fatigue + 2.4);
          u.charging = false;

          spawnParticles(battle, 'spark', (u.x + targetEnemy.x) * 0.5, 1.4, (u.z + targetEnemy.z) * 0.5, 3);
          events.meleeClash = true;
        }
        continue;
      }
    }

    // Movement toward targetX, targetZ
    const dx = u.targetX - u.x;
    const dz = u.targetZ - u.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.6) {
      const moveSpeed = def.speed * form.speed * (u.charging ? 1.35 : 1.0) * (1 - u.fatigue * 0.0025);
      const step = Math.min(dist, moveSpeed * dt);
      let nx = u.x + (dx / dist) * step;
      let nz = u.z + (dz / dist) * step;

      // Prevent crossing intact fortress wall except at gate if breached
      if (wallIntact && Math.sign(u.z - wallZ) !== Math.sign(nz - wallZ)) {
        nz = u.z;
      }
      u.x = Math.max(-BATTLE_HALF_W + 2, Math.min(BATTLE_HALF_W - 2, nx));
      u.z = Math.max(-BATTLE_HALF_D + 2, Math.min(BATTLE_HALF_D - 2, nz));
      u.facing = Math.atan2(dx, dz);
      u.elevation = getBattleElevationAt(u.x, u.z, battle.biome);
      u.fatigue = Math.min(100, u.fatigue + (def.category === 'cavalry' ? 0.55 : 0.35) * dt);

      if (def.category === 'cavalry' && Math.random() < 0.08) {
        spawnParticles(battle, 'dust', u.x, 0.3, u.z, 1);
      }
    } else if (u.order === 'retreat') {
      u.routing = true;
    } else {
      u.fatigue = Math.max(0, u.fatigue - 0.8 * dt);
    }
  }

  // Update projectiles
  for (let i = battle.projectiles.length - 1; i >= 0; i--) {
    const p = battle.projectiles[i];
    p.progress += p.speed * dt;
    if (p.progress >= 1) {
      if (p.targetsWall) {
        battle.wallHp = Math.max(0, battle.wallHp - p.damage);
        battle.gateHp = Math.max(0, battle.gateHp - p.damage * 0.7);
        spawnParticles(battle, 'debris', p.targetX, 2.2, p.targetZ, 8);
        events.siegeHit = true;
      } else if (p.targetUnitId) {
        const target = battle.units.find((u) => u.id === p.targetUnitId && u.count > 0);
        if (target) {
          const eForm = FORMATION_MODS[target.formation];
          const mit = 1 / Math.max(0.8, eForm.rangedDef);
          const loss = Math.max(1, Math.round(p.damage * mit * (p.kind === 'boulder' ? 0.9 : 0.65)));
          target.count = Math.max(0, target.count - loss);
          target.morale = Math.max(0, target.morale - (p.kind === 'boulder' ? 4.5 : 1.4));
          spawnParticles(battle, p.kind === 'boulder' ? 'debris' : 'dust', target.x, 1.2, target.z, p.kind === 'boulder' ? 6 : 2);
        }
      }
      battle.projectiles.splice(i, 1);
    } else {
      const t = p.progress;
      p.x = p.startX + (p.targetX - p.startX) * t;
      p.z = p.startZ + (p.targetZ - p.startZ) * t;
      p.y = 1.6 + Math.sin(Math.PI * t) * p.peakY;
    }
  }

  // Update particles
  for (let i = battle.particles.length - 1; i >= 0; i--) {
    const pt = battle.particles[i];
    pt.life += dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.z += pt.vz * dt;
    pt.vy -= 4.5 * dt;
    if (pt.life >= pt.maxLife) {
      battle.particles.splice(i, 1);
    }
  }

  // Check victory / defeat
  const remAtt = battle.units.filter((u) => u.side === 'attacker' && u.count > 0 && !u.routing).length;
  const remDef = battle.units.filter((u) => u.side === 'defender' && u.count > 0 && !u.routing).length;
  if (remDef === 0) {
    battle.finished = true;
    battle.winner = 'attacker';
  } else if (remAtt === 0) {
    battle.finished = true;
    battle.winner = 'defender';
  }

  return events;
}

function spawnProjectile(
  battle: BattleState,
  shooter: BattleUnit,
  tx: number,
  tz: number,
  targetUnitId: string | null,
  kind: Projectile['kind'],
  damage: number,
  targetsWall: boolean
): void {
  if (battle.projectiles.length > 90) return;
  const dist = Math.hypot(tx - shooter.x, tz - shooter.z);
  battle.projectiles.push({
    id: nextId('pr'),
    kind,
    side: shooter.side,
    x: shooter.x,
    y: 1.8,
    z: shooter.z,
    startX: shooter.x,
    startZ: shooter.z,
    targetX: tx + (Math.random() - 0.5) * 2.2,
    targetZ: tz + (Math.random() - 0.5) * 2.2,
    progress: 0,
    speed: kind === 'boulder' ? Math.max(0.55, 18 / Math.max(8, dist)) : Math.max(0.9, 34 / Math.max(8, dist)),
    peakY: kind === 'boulder' ? 11 : 5.5,
    damage,
    targetUnitId,
    targetsWall,
  });
}

function spawnParticles(battle: BattleState, kind: BattleParticle['kind'], x: number, y: number, z: number, count: number): void {
  if (battle.particles.length > 140) return;
  for (let i = 0; i < count; i++) {
    battle.particles.push({
      id: nextId('pt'),
      kind,
      x: x + (Math.random() - 0.5) * 1.4,
      y,
      z: z + (Math.random() - 0.5) * 1.4,
      vx: (Math.random() - 0.5) * 4.5,
      vy: 1.5 + Math.random() * 3.5,
      vz: (Math.random() - 0.5) * 4.5,
      life: 0,
      maxLife: 0.45 + Math.random() * 0.45,
    });
  }
}

export function autoResolveBattle(battle: BattleState): BattleReport {
  let steps = 0;
  battle.paused = false;
  battle.speed = 3;
  while (!battle.finished && steps < 900) {
    // Advance attackers toward defenders automatically during quick resolve
    for (const u of battle.units) {
      if (u.side === 'attacker' && u.count > 0 && !u.routing && u.order === 'hold') {
        u.order = battle.isSiege && battle.gateHp > 0 ? 'siege_gate' : 'attack';
      }
    }
    stepBattle(battle, 0.08);
    steps += 1;
  }
  if (!battle.finished) {
    const aSum = battle.units.filter((u) => u.side === 'attacker').reduce((s, u) => s + u.count, 0);
    const dSum = battle.units.filter((u) => u.side === 'defender').reduce((s, u) => s + u.count, 0);
    battle.winner = aSum >= dSum ? 'attacker' : 'defender';
    battle.finished = true;
  }
  return buildBattleReport(battle);
}

export function buildBattleReport(battle: BattleState): BattleReport {
  const attAlive = battle.units.filter((u) => u.side === 'attacker').reduce((s, u) => s + Math.max(0, Math.round(u.count)), 0);
  const defAlive = battle.units.filter((u) => u.side === 'defender').reduce((s, u) => s + Math.max(0, Math.round(u.count)), 0);
  const captured = battle.winner === 'attacker';
  return {
    provinceId: battle.provinceId,
    provinceName: battle.provinceName,
    winner: battle.winner || 'defender',
    attackerFaction: battle.attackerFaction,
    defenderFaction: battle.defenderFaction,
    attackerLost: Math.max(0, battle.initialAttackerMen - attAlive),
    defenderLost: Math.max(0, battle.initialDefenderMen - defAlive),
    capturedProvince: captured,
    lootGold: captured ? 18 + battle.fortLevel * 8 : 0,
    wallBreached: battle.isSiege && (battle.wallHp <= 0 || battle.gateHp <= 0),
    durationSec: Math.round(battle.elapsed),
  };
}
