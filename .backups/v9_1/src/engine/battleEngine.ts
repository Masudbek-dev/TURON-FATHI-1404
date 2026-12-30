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
  TacticalPlanSnapshot,
  UnitClass,
} from '../types/game';
import { nextId } from './campaignEngine';

export const BATTLE_HALF_W = 46;
export const BATTLE_HALF_D = 32;
const WALL_Z = -9.5;

export function getBattleElevationAt(x: number, z: number, biome: BattleState['biome']): number {
  if (biome === 'mountain' || biome === 'highland') {
    return Math.sin(x * 0.08) * 1.4 + Math.cos(z * 0.09) * 1.1 + (z < -12 ? 1.8 : 0);
  }
  if (biome === 'river') {
    return Math.abs(x) < 5.5 ? -0.45 : 0.4;
  }
  return Math.sin(x * 0.05) * 0.35 + Math.cos(z * 0.07) * 0.25;
}

function getFactionDoctrine(factionId: string): 'steppe' | 'feudal' | 'imperial' {
  if (['timurid', 'golden', 'white', 'chagatai', 'khanate'].includes(factionId)) return 'steppe';
  if (['france', 'england', 'hre', 'poland', 'hungary', 'castile', 'aragon', 'portugal', 'teutonic'].includes(factionId)) return 'feudal';
  return 'imperial';
}

function pushBattleEvent(battle: BattleState, text: string) {
  if (!battle.eventsLog) battle.eventsLog = [];
  battle.eventsLog.unshift(text);
  if (battle.eventsLog.length > 6) battle.eventsLog.pop();
}

export function createBattleFromCampaign(
  state: CampaignState,
  attackerArmyId: string,
  targetProvinceId: string,
  autoPause = true,
  isSkirmish = false,
  difficulty: 'easy' | 'normal' | 'hard' = 'normal'
): BattleState | null {
  const attArmy = state.armies[attackerArmyId] || Object.values(state.armies).find((a) => a.owner === state.playerFactionId);
  const prov = state.provinces[targetProvinceId];
  if (!attArmy || !prov) return null;

  const defArmy = isSkirmish
    ? null
    : Object.values(state.armies).find(
        (a) => a.provinceId === targetProvinceId && a.owner === prov.owner
      ) || null;

  const isSiege = prov.fortLevel >= 2 && prov.wallHp > 0;
  const attackerSupply = Math.max(25, Math.min(100, attArmy.supply));
  const defenderSupply = Math.max(25, Math.min(100, (defArmy?.supply ?? 90) - prov.siegeTurns * 8));
  const supplyMoraleMod = (sup: number) => Math.round((sup - 75) * 0.22);

  const units: BattleUnit[] = [];

  // Place attackers along south ridge (all selected initially for immediate command responsiveness)
  const attRegs = attArmy.regiments;
  attRegs.forEach((reg, idx) => {
    const row = Math.floor(idx / 5);
    const col = idx % 5;
    const colsInRow = Math.min(5, attRegs.length - row * 5);
    const x = (col - (colsInRow - 1) / 2) * 10.5;
    const z = (isSiege ? 19 : 15) + row * 6.5;
    const isRanged = UNIT_DEFS[reg.type].range > 0;
    units.push({
      id: nextId('bu'),
      regimentId: reg.id,
      side: 'attacker',
      owner: attArmy.owner,
      type: reg.type,
      x,
      z,
      targetX: x,
      targetZ: isSiege ? (reg.type === 'battering_ram' ? -6.5 : 8) : -4,
      facing: Math.PI,
      count: reg.count,
      maxCount: reg.maxCount,
      morale: Math.max(30, Math.min(100, reg.morale + Math.round(attArmy.commander.moraleAura * 0.4) + supplyMoraleMod(attackerSupply))),
      fatigue: reg.fatigue,
      cohesion: 92,
      experience: reg.experience,
      equipment: reg.equipment,
      formation: attArmy.formation,
      order: reg.type === 'battering_ram' ? 'siege_gate' : isRanged ? 'volley' : 'hold',
      targetUnitId: null,
      attackCooldown: 0,
      routing: false,
      selected: true,
      elevation: getBattleElevationAt(x, z, prov.biome),
      flankedTimer: 0,
      charging: false,
      tolgamaPhase: 'idle',
      tolgamaTimer: 0,
      orderFeedbackTimer: 0,
      onWall: false,
      inForest: prov.biome === 'forest' && Math.abs(x) > 14,
      inRiver: prov.biome === 'river' && Math.abs(x) < 5.5,
    });
  });

  // Place defenders along north side (ranged units perched ON castle walls during siege!)
  const defInitial: { id: string; type: UnitClass; count: number }[] = [];
  const defFaction = isSkirmish ? 'golden' : prov.owner;
  if (defArmy && defArmy.regiments.length > 0) {
    defArmy.regiments.forEach((reg, idx) => {
      const row = Math.floor(idx / 5);
      const col = idx % 5;
      const colsInRow = Math.min(5, defArmy.regiments.length - row * 5);
      const onWall = isSiege && UNIT_DEFS[reg.type].range > 0 && UNIT_DEFS[reg.type].category === 'ranged';
      const x = onWall ? (idx % 2 === 0 ? -15 : 15) : (col - (colsInRow - 1) / 2) * 10.5;
      const z = onWall ? WALL_Z : (isSiege ? -14.5 : -13) - row * 6.5;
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
        facing: 0,
        count: reg.count,
        maxCount: reg.maxCount,
        morale: Math.max(30, Math.min(100, reg.morale + (isSiege ? 10 : 0) + supplyMoraleMod(defenderSupply))),
        fatigue: 0,
        cohesion: 90,
        experience: reg.experience,
        equipment: reg.equipment,
        formation: isSiege ? 'shield_wall' : 'line',
        order: onWall ? 'volley' : 'hold',
        targetUnitId: null,
        attackCooldown: 0,
        routing: false,
        selected: false,
        elevation: onWall ? 4.4 : getBattleElevationAt(x, z, prov.biome),
        flankedTimer: 0,
        charging: false,
        tolgamaPhase: 'idle',
        tolgamaTimer: 0,
        onWall,
        inForest: prov.biome === 'forest' && Math.abs(x) > 14,
        inRiver: prov.biome === 'river' && Math.abs(x) < 5.5,
      });
      defInitial.push({ id: reg.id, type: reg.type, count: reg.count });
    });
  } else {
    const garrCount = Math.max(2, Math.min(4, Math.ceil(prov.garrisonStrength / 240)));
    const defComposition: UnitClass[] = isSkirmish
      ? ['spearmen', 'shield_infantry', 'swordsmen', 'archers', 'light_cavalry']
      : Array.from({ length: garrCount }, (_, i) => (i === garrCount - 1 ? 'archers' : 'garrison'));
    const totalDef = isSkirmish ? Math.max(900, prov.garrisonStrength) : prov.garrisonStrength;
    const perUnit = Math.max(100, Math.round(totalDef / defComposition.length));
    defComposition.forEach((type, i) => {
      const onWall = isSiege && UNIT_DEFS[type].range > 0 && UNIT_DEFS[type].category === 'ranged';
      const x = onWall ? -16 : (i - (defComposition.length - 1) / 2) * 10.5;
      const z = onWall ? WALL_Z : isSiege ? -14.5 : -13;
      const regId = `garr_${prov.id}_${i}`;
      units.push({
        id: nextId('bu'),
        regimentId: regId,
        side: 'defender',
        owner: defFaction,
        type,
        x,
        z,
        targetX: x,
        targetZ: z,
        facing: 0,
        count: perUnit,
        maxCount: perUnit,
        morale: Math.max(30, Math.min(100, (isSiege ? 84 : 76) + supplyMoraleMod(defenderSupply))),
        fatigue: 0,
        cohesion: 88,
        experience: 16,
        equipment: 1,
        formation: isSiege ? 'shield_wall' : 'line',
        order: onWall ? 'volley' : 'hold',
        targetUnitId: null,
        attackCooldown: 0,
        routing: false,
        selected: false,
        elevation: onWall ? 4.4 : getBattleElevationAt(x, z, prov.biome),
        flankedTimer: 0,
        charging: false,
        tolgamaPhase: 'idle',
        tolgamaTimer: 0,
        onWall,
        inForest: prov.biome === 'forest' && Math.abs(x) > 14,
        inRiver: prov.biome === 'river' && Math.abs(x) < 5.5,
      });
      defInitial.push({ id: regId, type, count: perUnit });
    });
  }

  const initialAtt = units.filter((u) => u.side === 'attacker').reduce((s, u) => s + u.count, 0);
  const initialDef = units.filter((u) => u.side === 'defender').reduce((s, u) => s + u.count, 0);

  return {
    id: nextId('bat'),
    provinceId: prov.id,
    provinceName: prov.name,
    biome: prov.biome,
    isSiege,
    isSkirmish,
    attackerFaction: attArmy.owner,
    defenderFaction: defFaction,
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
    aiDifficulty: difficulty,
    aiDoctrine: getFactionDoctrine(defFaction),
    aiDecisionTimer: 0.4,
    assaultPhase: isSiege ? 'bombardment' : 'field',
    attackerSupply,
    defenderSupply,
    eventsLog: [isSiege ? `Qamal boshlandi: ${prov.name}` : `Jang boshlandi: ${prov.name}`],
    gateBreachedNotified: false,
  };
}

function getEnemyCentroid(battle: BattleState, side: 'attacker' | 'defender'): { x: number; z: number } {
  const enemies = battle.units.filter((u) => u.side !== side && u.count > 0 && !u.routing);
  if (enemies.length === 0) return { x: 0, z: side === 'attacker' ? -12 : 12 };
  const x = enemies.reduce((s, u) => s + u.x, 0) / enemies.length;
  const z = enemies.reduce((s, u) => s + u.z, 0) / enemies.length;
  return { x, z };
}

function findNearestEnemy(battle: BattleState, u: BattleUnit): BattleUnit | null {
  let best: BattleUnit | null = null;
  let bestDist = Infinity;
  for (const e of battle.units) {
    if (e.side === u.side || e.count <= 0 || e.routing) continue;
    const d = Math.hypot(e.x - u.x, e.z - u.z);
    if (d < bestDist) {
      bestDist = d;
      best = e;
    }
  }
  return best;
}

export function issueOrderToSelected(
  battle: BattleState,
  order: BattleOrderType,
  targetX?: number,
  targetZ?: number,
  targetUnitId?: string | null
): number {
  let selected = battle.units.filter((u) => u.side === 'attacker' && u.selected && !u.routing && u.count > 0);
  if (selected.length === 0) {
    selected = battle.units.filter((u) => u.side === 'attacker' && !u.routing && u.count > 0);
    selected.forEach((u) => { u.selected = true; });
  }

  const enemyCenter = getEnemyCentroid(battle, 'attacker');
  const wallIntact = battle.isSiege && battle.wallHp > 0 && battle.gateHp > 0;

  selected.forEach((u, i) => {
    const def = UNIT_DEFS[u.type];
    u.order = order;
    u.orderFeedbackTimer = 1.0;
    u.charging = order === 'charge';

    if (order === 'hold') {
      u.targetX = u.x;
      u.targetZ = u.z;
      u.targetUnitId = null;
      u.tolgamaPhase = 'idle';
      const nearest = findNearestEnemy(battle, u);
      if (nearest) u.facing = Math.atan2(nearest.x - u.x, nearest.z - u.z);
      return;
    }

    if (order === 'retreat') {
      u.targetX = u.x;
      u.targetZ = BATTLE_HALF_D - 1;
      u.targetUnitId = null;
      u.tolgamaPhase = 'idle';
      u.facing = 0;
      return;
    }

    if (order === 'siege_gate') {
      u.targetX = (i - (selected.length - 1) / 2) * 3.0;
      u.targetZ = WALL_Z + (def.range > 0 ? Math.min(18, def.range - 4) : 2.8);
      u.targetUnitId = null;
      return;
    }

    if (order === 'volley') {
      const nearest = findNearestEnemy(battle, u);
      if (nearest) {
        u.targetUnitId = nearest.id;
        u.facing = Math.atan2(nearest.x - u.x, nearest.z - u.z);
        const dist = Math.hypot(nearest.x - u.x, nearest.z - u.z);
        if (def.range > 0 && dist > def.range * 0.92) {
          const ratio = (dist - def.range * 0.8) / Math.max(1, dist);
          u.targetX = u.x + (nearest.x - u.x) * ratio;
          u.targetZ = u.z + (nearest.z - u.z) * ratio;
        } else if (def.range === 0) {
          u.targetX = u.x + (nearest.x - u.x) * 0.3;
          u.targetZ = u.z + (nearest.z - u.z) * 0.3;
        } else {
          u.targetX = u.x;
          u.targetZ = u.z;
        }
      }
      return;
    }

    if (order === 'flank') {
      const sideSign = u.x < 0 ? -1 : u.x > 0 ? 1 : i % 2 === 0 ? -1 : 1;
      const goalX = typeof targetX === 'number' ? targetX : Math.max(-BATTLE_HALF_W + 6, Math.min(BATTLE_HALF_W - 6, sideSign * 28));
      const goalZ = typeof targetZ === 'number' ? targetZ : wallIntact ? 4 : Math.max(-BATTLE_HALF_D + 5, enemyCenter.z - 2);
      u.targetX = goalX + (i - (selected.length - 1) / 2) * 2.2;
      u.targetZ = goalZ;
      u.targetUnitId = targetUnitId || findNearestEnemy(battle, u)?.id || null;
      return;
    }

    if (order === 'attack' || order === 'charge') {
      const chosen =
        (targetUnitId ? battle.units.find((e) => e.id === targetUnitId && e.count > 0) : null) ||
        findNearestEnemy(battle, u);
      if (chosen) {
        u.targetUnitId = chosen.id;
        if (wallIntact && def.range === 0) {
          u.targetX = (i - (selected.length - 1) / 2) * 2.5;
          u.targetZ = WALL_Z + 2.8;
        } else {
          u.targetX = typeof targetX === 'number' ? targetX : chosen.x;
          u.targetZ = typeof targetZ === 'number' ? targetZ : chosen.z;
        }
      }
      return;
    }

    if (typeof targetX === 'number' && typeof targetZ === 'number') {
      const offset = (i - (selected.length - 1) / 2) * 4.8;
      u.targetX = Math.max(-BATTLE_HALF_W + 3, Math.min(BATTLE_HALF_W - 3, targetX + offset));
      u.targetZ = Math.max(-BATTLE_HALF_D + 3, Math.min(BATTLE_HALF_D - 3, targetZ));
    } else {
      const dx = enemyCenter.x - u.x;
      const dz = enemyCenter.z - u.z;
      const dist = Math.hypot(dx, dz) || 1;
      const step = Math.min(11, dist);
      u.targetX = Math.max(-BATTLE_HALF_W + 3, Math.min(BATTLE_HALF_W - 3, u.x + (dx / dist) * step));
      u.targetZ = Math.max(-BATTLE_HALF_D + 3, Math.min(BATTLE_HALF_D - 3, u.z + (dz / dist) * step));
      if (wallIntact && u.targetZ < WALL_Z + 2.5) {
        u.targetZ = WALL_Z + 2.5;
      }
    }
    if (targetUnitId !== undefined) u.targetUnitId = targetUnitId;
  });

  return selected.length;
}

export function setSelectedFormation(battle: BattleState, formation: FormationType): void {
  let selected = battle.units.filter((u) => u.side === 'attacker' && u.selected && u.count > 0);
  if (selected.length === 0) {
    selected = battle.units.filter((u) => u.side === 'attacker' && u.count > 0);
    selected.forEach((u) => { u.selected = true; });
  }

  const center = getEnemyCentroid(battle, 'attacker');
  const cx = selected.reduce((s, u) => s + u.x, 0) / Math.max(1, selected.length);
  const cz = Math.max(-4, selected.reduce((s, u) => s + u.z, 0) / Math.max(1, selected.length));

  selected.forEach((u, idx) => {
    u.formation = formation;
    u.orderFeedbackTimer = 0.8;
    const spreadIdx = idx - (selected.length - 1) / 2;

    switch (formation) {
      case 'barangor':
        u.targetX = Math.min(BATTLE_HALF_W - 5, 16 + idx * 3.8);
        u.targetZ = Math.max(4, cz - 3);
        break;
      case 'juvangor':
        u.targetX = Math.max(-BATTLE_HALF_W + 5, -16 - idx * 3.8);
        u.targetZ = Math.max(4, cz - 3);
        break;
      case 'qalb':
        u.targetX = spreadIdx * 6.2;
        u.targetZ = Math.max(8, cz + 2);
        break;
      case 'hirovul':
        u.targetX = spreadIdx * 5.8;
        u.targetZ = Math.max(battle.isSiege && battle.gateHp > 0 ? -4 : center.z + 9, cz - 7);
        break;
      case 'wedge':
        u.targetX = cx + spreadIdx * 5.5;
        u.targetZ = cz + Math.abs(spreadIdx) * 3.8;
        break;
      case 'square':
        u.targetX = cx + (idx % 2 === 0 ? -7 : 7);
        u.targetZ = cz + (idx < selected.length / 2 ? -5 : 5);
        break;
      case 'shield_wall':
        u.targetX = spreadIdx * 5.2;
        u.targetZ = cz;
        break;
      case 'loose':
        u.targetX = Math.max(-BATTLE_HALF_W + 4, Math.min(BATTLE_HALF_W - 4, spreadIdx * 12.5));
        u.targetZ = cz + (idx % 2 === 0 ? 1 : -2);
        break;
      case 'tolgama':
        u.tolgamaPhase = 'engage';
        u.tolgamaTimer = 0;
        u.order = 'flank';
        u.targetX = (idx % 2 === 0 ? -1 : 1) * (14 + Math.floor(idx / 2) * 5);
        u.targetZ = battle.isSiege && battle.gateHp > 0 ? 2 : center.z + 10;
        break;
      default:
        u.tolgamaPhase = 'idle';
        u.targetX = spreadIdx * 8.5;
        u.targetZ = cz;
        break;
    }
  });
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

// === V9.1 PLAYER-DIRECTED 2D TACTICAL PLANNER API ===

export function setUnitDeployment(battle: BattleState, unitId: string, x: number, z: number): boolean {
  const u = battle.units.find((x0) => x0.id === unitId && x0.side === 'attacker' && x0.count > 0);
  if (!u) return false;
  const clampedX = Math.max(-BATTLE_HALF_W + 3, Math.min(BATTLE_HALF_W - 3, x));
  const minZ = battle.isSiege && battle.gateHp > 0 ? WALL_Z + 5 : 2;
  const clampedZ = Math.max(minZ, Math.min(BATTLE_HALF_D - 3, z));
  u.x = clampedX;
  u.z = clampedZ;
  u.targetX = clampedX;
  u.targetZ = clampedZ;
  u.elevation = getBattleElevationAt(clampedX, clampedZ, battle.biome);
  return true;
}

export function assignUnitPlannedPath(
  battle: BattleState,
  unitId: string,
  path: { x: number; z: number }[],
  order: BattleOrderType = 'move',
  role?: BattleUnit['role']
): boolean {
  const u = battle.units.find((x0) => x0.id === unitId && x0.side === 'attacker' && x0.count > 0);
  if (!u) return false;
  const cleaned = path.slice(0, 12).map((p) => ({
    x: Math.max(-BATTLE_HALF_W + 2, Math.min(BATTLE_HALF_W - 2, p.x)),
    z: Math.max(-BATTLE_HALF_D + 2, Math.min(BATTLE_HALF_D - 2, p.z)),
  }));
  u.plannedPath = cleaned;
  u.plannedOrder = order;
  u.order = order;
  if (role) u.role = role;
  if (cleaned.length > 0) {
    u.targetX = cleaned[0].x;
    u.targetZ = cleaned[0].z;
    u.facing = Math.atan2(cleaned[0].x - u.x, cleaned[0].z - u.z);
  }
  return true;
}

export function clearAllPlannedPaths(battle: BattleState): void {
  for (const u of battle.units) {
    if (u.side !== 'attacker') continue;
    u.plannedPath = [];
    u.plannedOrder = undefined;
    u.role = undefined;
    u.tolgamaPhase = 'idle';
    u.targetX = u.x;
    u.targetZ = u.z;
    u.order = UNIT_DEFS[u.type].range > 0 ? 'volley' : 'hold';
  }
}

/**
 * V9.1 Real To‘lg‘ama Tactical Maneuver:
 * 1. Pins the enemy center with infantry/elephants (Qalb).
 * 2. Sends left & right cavalry wings (Juvang‘or / Barang‘or) on wide outer flanking arcs.
 * 3. Triggers an authentic feigned retreat when wings draw contact.
 * 4. Closes the encirclement trap behind/flanks of the enemy formation.
 * All paths remain editable on the 2D tactical planner!
 */
export function applyTolgamaManeuver(battle: BattleState): void {
  const playerUnits = battle.units.filter((u) => u.side === 'attacker' && u.count > 0 && !u.routing);
  if (playerUnits.length === 0) return;

  const enemyCenter = getEnemyCentroid(battle, 'attacker');
  const wallIntact = battle.isSiege && battle.wallHp > 0 && battle.gateHp > 0;
  const cav = playerUnits.filter((u) => UNIT_DEFS[u.type].category === 'cavalry');
  const nonCav = playerUnits.filter((u) => UNIT_DEFS[u.type].category !== 'cavalry');

  // If no cavalry, split outer units to act as flanking wings
  const wingPool = cav.length >= 2 ? cav : playerUnits.slice(-Math.min(2, playerUnits.length));
  const centerPool = cav.length >= 2 ? nonCav : playerUnits.slice(0, Math.max(0, playerUnits.length - wingPool.length));

  // Center pin & archery screen (Qalb)
  centerPool.forEach((u, idx) => {
    const spread = (idx - (centerPool.length - 1) / 2) * 6.5;
    const isRanged = UNIT_DEFS[u.type].range > 0;
    u.formation = isRanged ? 'loose' : 'shield_wall';
    u.role = isRanged ? 'reserve' : 'center';
    u.tolgamaPhase = 'idle';
    const engageZ = wallIntact ? WALL_Z + (isRanged ? 18 : 4.5) : Math.max(0, enemyCenter.z + (isRanged ? 15 : 6.5));
    u.plannedPath = [
      { x: spread, z: engageZ + 4 },
      { x: spread, z: engageZ },
    ];
    u.plannedOrder = isRanged ? 'volley' : 'hold';
    u.order = u.plannedOrder;
    u.targetX = u.plannedPath[0].x;
    u.targetZ = u.plannedPath[0].z;
  });

  // Left (Juvang‘or) & Right (Barang‘or) cavalry encirclement wings
  wingPool.forEach((u, idx) => {
    const sideSign = idx % 2 === 0 ? -1 : 1;
    const laneOffset = Math.floor(idx / 2) * 5;
    const wideX = Math.max(-BATTLE_HALF_W + 4, Math.min(BATTLE_HALF_W - 4, sideSign * (24 + laneOffset)));
    const rearZ = wallIntact ? WALL_Z + 4 : Math.max(-BATTLE_HALF_D + 5, enemyCenter.z - 8);
    u.formation = 'tolgama';
    u.role = sideSign < 0 ? 'left_flank' : 'right_flank';
    u.tolgamaPhase = 'engage';
    u.tolgamaTimer = 0;
    u.tolgamaOriginX = u.x;
    u.tolgamaOriginZ = u.z;
    // Draw authentic sweeping arc: forward probe -> outer flank swing -> rear closure!
    u.plannedPath = [
      { x: sideSign * 14, z: Math.max(2, enemyCenter.z + 10) },
      { x: wideX, z: wallIntact ? 6 : enemyCenter.z + 1 },
      { x: sideSign * 12, z: rearZ },
      { x: enemyCenter.x, z: wallIntact ? WALL_Z + 3 : enemyCenter.z },
    ];
    u.plannedOrder = 'flank';
    u.order = 'flank';
    u.targetX = u.plannedPath[0].x;
    u.targetZ = u.plannedPath[0].z;
  });

  pushBattleEvent(battle, 'To‘lg‘ama rejasi chizildi: markaz + ikki qanot!');
}

export function buildTacticalPlanSnapshot(battle: BattleState): TacticalPlanSnapshot {
  return {
    savedAt: new Date().toISOString(),
    isSiege: battle.isSiege,
    entries: battle.units
      .filter((u) => u.side === 'attacker' && u.count > 0)
      .map((u) => ({
        regimentId: u.regimentId,
        x: u.x,
        z: u.z,
        plannedPath: (u.plannedPath || []).map((p) => ({ x: p.x, z: p.z })),
        plannedOrder: u.plannedOrder || u.order,
        role: u.role,
        formation: u.formation,
      })),
  };
}

export function applyTacticalPlanSnapshot(battle: BattleState, snap: TacticalPlanSnapshot): number {
  let applied = 0;
  for (const entry of snap.entries) {
    const u = battle.units.find((x0) => x0.side === 'attacker' && x0.regimentId === entry.regimentId);
    if (!u) continue;
    setUnitDeployment(battle, u.id, entry.x, entry.z);
    u.formation = entry.formation;
    assignUnitPlannedPath(battle, u.id, entry.plannedPath, entry.plannedOrder, entry.role);
    applied++;
  }
  return applied;
}

/**
 * V8.1 Intelligent Battlefield AI — difficulty-scaled reaction cadence,
 * faction doctrines (steppe / feudal / imperial), archer screening,
 * cavalry flanking, gate defense, adaptive anti-cavalry formations, and pursuit/retreat.
 */
function runDefensiveAI(battle: BattleState, aliveAtt: BattleUnit[], aliveDef: BattleUnit[], wallIntact: boolean) {
  if (aliveAtt.length === 0 || aliveDef.length === 0) return;

  const diff = battle.aiDifficulty || 'normal';
  const doctrine = battle.aiDoctrine || 'imperial';

  const attCavCount = aliveAtt.filter((u) => UNIT_DEFS[u.type].category === 'cavalry').length;
  const attAvgX = aliveAtt.reduce((s, u) => s + u.x, 0) / aliveAtt.length;
  const defAvgX = aliveDef.reduce((s, u) => s + u.x, 0) / aliveDef.length;
  const attLeftWing = aliveAtt.some((u) => u.x < defAvgX - 16);
  const attRightWing = aliveAtt.some((u) => u.x > defAvgX + 16);
  const encircled = attLeftWing && attRightWing && !wallIntact;
  battle.encirclementDetected = encircled;
  const defRanged = aliveDef.filter((u) => UNIT_DEFS[u.type].range > 0);
  const attRanged = aliveAtt.filter((u) => UNIT_DEFS[u.type].range > 0);
  const attRouting = battle.units.filter((u) => u.side === 'attacker' && u.routing && u.count > 0);

  if (encircled && diff !== 'easy') {
    // AI counters To‘lg‘ama encirclement by contracting into tight anti-flank defensive block!
    for (const u of aliveDef) {
      if (u.onWall) continue;
      if (UNIT_DEFS[u.type].range > 0) {
        u.targetX = defAvgX;
        u.targetZ = Math.max(-BATTLE_HALF_D + 5, u.z - 2);
        u.order = 'volley';
      } else if (UNIT_DEFS[u.type].category === 'cavalry') {
        const threat = aliveAtt.find((a) => Math.abs(a.x - defAvgX) > 16);
        if (threat) {
          u.order = 'charge';
          u.charging = true;
          u.targetUnitId = threat.id;
          u.targetX = threat.x;
          u.targetZ = threat.z;
        }
      } else {
        u.formation = 'square';
        u.order = 'hold';
        u.targetX = defAvgX + (u.x >= defAvgX ? 4 : -4);
        u.targetZ = u.z;
      }
    }
    return;
  }

  for (const u of aliveDef) {
    const def = UNIT_DEFS[u.type];
    const hpRatio = u.count / Math.max(1, u.maxCount);

    // Tactical self-preservation on critically low strength/morale (Hard/Normal AI)
    if (diff !== 'easy' && (hpRatio < 0.22 || u.morale < 22) && !u.onWall) {
      u.order = 'retreat';
      u.targetX = u.x;
      u.targetZ = -BATTLE_HALF_D + 3;
      continue;
    }

    // Wall-mounted archers rain volleys from height advantage unless gate falls and melee swarms
    if (u.onWall) {
      u.order = 'volley';
      u.targetUnitId = (attRanged[0] || aliveAtt[0])?.id || null;
      if (!wallIntact && Math.random() < 0.15) {
        u.onWall = false;
        u.elevation = getBattleElevationAt(u.x, -16, battle.biome);
        u.targetZ = -18;
      }
      continue;
    }

    // Ranged AI: target closest threat, keep screen buffer
    if (def.range > 0) {
      const nearest = findNearestEnemy(battle, u);
      u.order = 'volley';
      if (nearest) {
        u.targetUnitId = nearest.id;
        const dist = Math.hypot(nearest.x - u.x, nearest.z - u.z);
        // Steppe/Hard ranged units kite backward when melee closes in!
        if (diff !== 'easy' && dist < 11 && !wallIntact) {
          u.targetX = Math.max(-BATTLE_HALF_W + 4, Math.min(BATTLE_HALF_W - 4, u.x + (u.x >= 0 ? 4 : -4)));
          u.targetZ = Math.max(-BATTLE_HALF_D + 4, u.z - 8);
        } else {
          u.targetX = u.x;
          u.targetZ = u.z;
        }
      }
      continue;
    }

    // Cavalry AI: flank exposed enemy wings or target player archers when wall is open / field battle
    if (def.category === 'cavalry' && !wallIntact) {
      const target = (diff === 'hard' && attRanged[0]) || (attRouting[0] && doctrine === 'steppe' ? attRouting[0] : findNearestEnemy(battle, u));
      if (target) {
        const flankSide = u.x >= attAvgX ? 1 : -1;
        const d = Math.hypot(target.x - u.x, target.z - u.z);
        if (doctrine === 'steppe' && diff !== 'easy' && d > 18) {
          u.order = 'flank';
          u.formation = 'loose';
          u.targetX = Math.max(-BATTLE_HALF_W + 5, Math.min(BATTLE_HALF_W - 5, target.x + flankSide * 16));
          u.targetZ = target.z;
        } else {
          u.order = doctrine === 'feudal' || d < 18 ? 'charge' : 'flank';
          u.charging = u.order === 'charge';
          u.formation = u.order === 'charge' ? 'wedge' : 'line';
          u.targetUnitId = target.id;
          u.targetX = target.x;
          u.targetZ = target.z;
        }
      }
      continue;
    }

    // Infantry AI: protect gate during siege, screen archers, counter heavy cavalry with square/shield_wall!
    if (wallIntact) {
      u.order = 'hold';
      u.formation = 'shield_wall';
      // Plug the area right behind the castle gate
      u.targetX = (u.x > 0 ? 1 : -1) * Math.min(8, Math.abs(u.x) * 0.6);
      u.targetZ = WALL_Z - 4.5;
    } else if (diff === 'hard' && attCavCount >= 2 && def.antiCavalry >= 1.4) {
      u.formation = 'square';
      u.order = 'hold';
      const protect = defRanged[0];
      u.targetX = protect ? protect.x : 0;
      u.targetZ = protect ? protect.z + 6 : -10;
    } else {
      const target = findNearestEnemy(battle, u);
      if (target) {
        const d = Math.hypot(target.x - u.x, target.z - u.z);
        if (d < 22 || battle.assaultPhase === 'assault') {
          u.order = 'attack';
          u.formation = def.antiCavalry > 1.2 ? 'shield_wall' : 'line';
          u.targetUnitId = target.id;
          u.targetX = target.x;
          u.targetZ = target.z;
        } else if (defRanged[0]) {
          // Form screen directly ahead of friendly archers
          u.order = 'hold';
          u.targetX = defRanged[0].x + (u.x < 0 ? -5 : 5);
          u.targetZ = defRanged[0].z + 7;
        }
      }
    }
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

  // Siege assault phase transitions & gate breach morale shock
  if (battle.isSiege && !wallIntact && !battle.gateBreachedNotified) {
    battle.gateBreachedNotified = true;
    battle.assaultPhase = 'assault';
    pushBattleEvent(battle, 'Darvoza yorildi! Hujum boshlandi!');
    for (const d of aliveDef) {
      d.morale = Math.max(15, d.morale - 14);
    }
  } else if (battle.isSiege && wallIntact && battle.gateHp < battle.maxGateHp * 0.5) {
    battle.assaultPhase = 'gate_breach';
  }

  // Run reaction-paced intelligent Battle AI
  const aiCadence = battle.aiDifficulty === 'hard' ? 0.55 : battle.aiDifficulty === 'easy' ? 2.4 : 1.2;
  battle.aiDecisionTimer = (battle.aiDecisionTimer ?? 0) - dt;
  if (battle.aiDecisionTimer <= 0) {
    battle.aiDecisionTimer = aiCadence;
    runDefensiveAI(battle, aliveAtt, aliveDef, wallIntact);
  }

  // Update units
  for (const u of battle.units) {
    if (u.count <= 0) continue;
    const def = UNIT_DEFS[u.type];
    const form = FORMATION_MODS[u.formation];
    const sideSupply = u.side === 'attacker' ? (battle.attackerSupply ?? 90) : (battle.defenderSupply ?? 90);
    const supplyFactor = 0.78 + (sideSupply / 100) * 0.25;

    u.attackCooldown = Math.max(0, u.attackCooldown - dt);
    u.flankedTimer = Math.max(0, u.flankedTimer - dt);
    u.orderFeedbackTimer = Math.max(0, (u.orderFeedbackTimer || 0) - dt);

    // Terrain checks
    u.inForest = battle.biome === 'forest' && Math.abs(u.x) > 14;
    u.inRiver = battle.biome === 'river' && Math.abs(u.x) < 5.5;

    // Nearby ally morale aura (+recovery when unbroken friends stand close!)
    const allies = u.side === 'attacker' ? aliveAtt : aliveDef;
    const nearbyAllies = allies.filter((a) => a.id !== u.id && Math.hypot(a.x - u.x, a.z - u.z) < 14).length;

    if (u.morale <= 12 && !u.routing) {
      u.routing = true;
      u.order = 'retreat';
      u.targetZ = u.side === 'attacker' ? BATTLE_HALF_D + 6 : -BATTLE_HALF_D - 6;
      pushBattleEvent(battle, `${u.side === 'attacker' ? 'Qo‘shin' : 'Dushman'} chekina boshladi!`);
    }

    if (u.routing) {
      const dirZ = u.side === 'attacker' ? 1 : -1;
      u.z += dirZ * def.speed * 1.15 * dt;
      u.facing = dirZ > 0 ? 0 : Math.PI;
      if (Math.abs(u.z) > BATTLE_HALF_D + 4) u.count = 0;
      continue;
    }

    const enemies = u.side === 'attacker' ? aliveDef : aliveAtt;
    if (enemies.length === 0) continue;

    // Pick target enemy
    let targetEnemy: BattleUnit | null =
      u.targetUnitId ? enemies.find((e) => e.id === u.targetUnitId) || null : null;
    if (!targetEnemy) targetEnemy = findNearestEnemy(battle, u);

    // V9.1 Player-drawn waypoint path execution (NEVER overridden by AI while waypoints remain!)
    if (u.side === 'attacker' && u.plannedPath && u.plannedPath.length > 0) {
      const wp = u.plannedPath[0];
      u.targetX = wp.x;
      u.targetZ = wp.z;
      if (Math.hypot(wp.x - u.x, wp.z - u.z) < 2.6) {
        u.plannedPath.shift();
        if (u.plannedPath.length === 0 && u.formation === 'tolgama' && u.tolgamaPhase !== 'encircle') {
          u.tolgamaPhase = 'encircle';
          u.charging = true;
          pushBattleEvent(battle, 'To‘lg‘ama: qamal halqasi yopildi!');
        }
      }
    }

    // 3-phase To‘lg‘ama feigned retreat & encirclement state machine
    if (u.formation === 'tolgama' && u.side === 'attacker' && targetEnemy && (!u.plannedPath || u.plannedPath.length === 0)) {
      u.tolgamaTimer = (u.tolgamaTimer || 0) + dt;
      if (u.tolgamaPhase === 'engage' && (u.tolgamaTimer > 3.2 || Math.hypot(targetEnemy.x - u.x, targetEnemy.z - u.z) < 12)) {
        u.tolgamaPhase = 'feign_retreat';
        u.tolgamaTimer = 0;
        u.targetX = Math.max(-BATTLE_HALF_W + 4, Math.min(BATTLE_HALF_W - 4, u.x * 1.25));
        u.targetZ = Math.min(BATTLE_HALF_D - 4, u.z + 14);
        pushBattleEvent(battle, 'To‘lg‘ama: soxta chekinish!');
      } else if (u.tolgamaPhase === 'feign_retreat' && u.tolgamaTimer > 3.4) {
        u.tolgamaPhase = 'encircle';
        u.tolgamaTimer = 0;
        const flankSide = u.x < 0 ? -1 : 1;
        u.targetX = Math.max(-BATTLE_HALF_W + 4, Math.min(BATTLE_HALF_W - 4, targetEnemy.x + flankSide * 20));
        u.targetZ = wallIntact ? WALL_Z + 2.8 : Math.max(-BATTLE_HALF_D + 5, targetEnemy.z - 5);
        u.charging = true;
        pushBattleEvent(battle, 'To‘lg‘ama: qanotlardan o‘rab olish!');
      } else if (u.tolgamaPhase === 'encircle') {
        const flankSide = u.x < 0 ? -1 : 1;
        u.targetX = wallIntact ? flankSide * 4 : targetEnemy.x;
        u.targetZ = wallIntact ? WALL_Z + 2.5 : targetEnemy.z;
      }
    }

    // Attacker chase update when ordered to attack/charge (only when no custom waypoints remain)
    if (
      u.side === 'attacker' &&
      (!u.plannedPath || u.plannedPath.length === 0) &&
      u.tolgamaPhase === 'idle' &&
      (u.order === 'attack' || u.order === 'charge') &&
      targetEnemy
    ) {
      if (wallIntact && def.range === 0) {
        u.targetX = 0;
        u.targetZ = WALL_Z + 2.8;
      } else {
        u.targetX = targetEnemy.x;
        u.targetZ = targetEnemy.z;
      }
    }

    // Siege wall / gate attack: attackers actively breach the gate instead of stalling!
    if (
      u.side === 'attacker' &&
      wallIntact &&
      (u.order === 'siege_gate' || u.order === 'attack' || u.order === 'charge' || def.category === 'siege' || (def.siegeBonus >= 12 && u.z < WALL_Z + 12))
    ) {
      const distGate = Math.hypot(u.x, u.z - WALL_Z);
      const effectiveRange = def.range > 0 ? def.range : 5.2;
      if (distGate <= effectiveRange) {
        u.facing = Math.atan2(-u.x, WALL_Z - u.z);
        if (u.attackCooldown <= 0) {
          u.attackCooldown = def.category === 'siege' ? 2.1 : 1.15;
          const dmg = (def.siegeBonus + 10) * supplyFactor * (0.75 + u.experience / 200);
          if (def.range > 0) {
            spawnProjectile(battle, u, 0, WALL_Z, null, def.category === 'siege' ? 'boulder' : 'arrow', dmg, true);
            events.siegeHit = true;
          } else {
            battle.gateHp = Math.max(0, battle.gateHp - dmg);
            battle.wallHp = Math.max(0, battle.wallHp - dmg * 0.4);
            spawnParticles(battle, 'debris', 0, 2.2, WALL_Z, 6);
            events.siegeHit = true;
          }
        }
        continue;
      } else if (def.range === 0 && (u.order === 'siege_gate' || u.order === 'attack' || u.order === 'charge')) {
        u.targetX = 0;
        u.targetZ = WALL_Z + 2.8;
      }
    }

    // Ranged firing logic (with terrain elevation & forest cover!)
    if (targetEnemy && def.range > 0 && u.order !== 'retreat') {
      const d = Math.hypot(targetEnemy.x - u.x, targetEnemy.z - u.z);
      if (d <= def.range + (u.onWall ? 8 : 0)) {
        u.facing = Math.atan2(targetEnemy.x - u.x, targetEnemy.z - u.z);
        if (u.attackCooldown <= 0) {
          u.attackCooldown = u.type === 'trebuchet' ? 2.6 : u.type === 'catapult' ? 2.1 : 1.25;
          const countFactor = Math.max(0.25, u.count / u.maxCount);
          const forestCover = targetEnemy.inForest ? 0.72 : 1.0;
          const dmg =
            def.attack *
            form.atk *
            supplyFactor *
            countFactor *
            forestCover *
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
          u.fatigue = Math.min(100, u.fatigue + 1.0);
        }
        if (u.order === 'volley' || u.order === 'hold') {
          u.cohesion = Math.min(100, u.cohesion + 1.5 * dt);
          continue;
        }
      }
    }

    // Melee engagement (with fatigue exhaustion, river crossing penalty, flanking & cohesion!)
    if (targetEnemy && u.order !== 'retreat' && !u.onWall) {
      const d = Math.hypot(targetEnemy.x - u.x, targetEnemy.z - u.z);
      if (d <= 4.0 && (!wallIntact || Math.sign(u.z - WALL_Z) === Math.sign(targetEnemy.z - WALL_Z))) {
        u.facing = Math.atan2(targetEnemy.x - u.x, targetEnemy.z - u.z);
        if (u.attackCooldown <= 0) {
          u.attackCooldown = 0.85;
          const eDef = UNIT_DEFS[targetEnemy.type];
          const eForm = FORMATION_MODS[targetEnemy.formation];
          const fatiguePen = u.fatigue > 65 ? 0.68 : 1 - u.fatigue * 0.003;
          const elevBonus = 1 + (u.elevation - targetEnemy.elevation) * 0.1;
          const plainsCav = (battle.biome === 'plains' || battle.biome === 'steppe') && def.category === 'cavalry' ? 1.15 : 1.0;
          const riverPen = targetEnemy.inRiver ? 1.25 : 1.0;
          const chargeMult = u.charging ? 1 + def.chargeBonus * 0.04 : 1.0;
          const antiCav = eDef.category === 'cavalry' ? def.antiCavalry : 1.0;
          const cohBonus = 0.82 + (u.cohesion / 100) * 0.22;

          const angleToAtt = Math.atan2(u.x - targetEnemy.x, u.z - targetEnemy.z);
          const diff = Math.abs(Math.atan2(Math.sin(angleToAtt - targetEnemy.facing), Math.cos(angleToAtt - targetEnemy.facing)));
          const isFlank = diff > 1.35 || u.tolgamaPhase === 'encircle';
          const isRear = diff > 2.25;
          const flankMult = isRear ? 1.55 : isFlank ? 1.3 : 1.0;
          if (isFlank) targetEnemy.flankedTimer = 1.5;

          const countFactor = Math.max(0.25, u.count / u.maxCount);
          const rawAtk = def.attack * form.atk * supplyFactor * cohBonus * plainsCav * riverPen * chargeMult * antiCav * elevBonus * fatiguePen * flankMult * countFactor;
          const mit = Math.max(0.35, 1 - (eDef.defense * eForm.def + eDef.armor * 0.5) / 85);
          const casualties = Math.max(1, Math.round(rawAtk * mit * (def.category === 'elephant' ? 0.55 : 0.72) * 2.1));

          targetEnemy.count = Math.max(0, targetEnemy.count - casualties);
          targetEnemy.morale = Math.max(
            0,
            targetEnemy.morale - (isRear ? 8 : isFlank ? 4.5 : 1.7) - (u.type === 'war_elephant' ? 3.5 : 0)
          );
          targetEnemy.cohesion = Math.max(20, targetEnemy.cohesion - (isFlank ? 5 : 1.6));
          u.fatigue = Math.min(100, u.fatigue + 2.2);
          u.charging = false;

          spawnParticles(battle, 'spark', (u.x + targetEnemy.x) * 0.5, 1.4, (u.z + targetEnemy.z) * 0.5, 3);
          events.meleeClash = true;
        }
        continue;
      }
    }

    // Movement toward targetX, targetZ (wall defenders stay fixed on wall!)
    if (u.onWall) continue;
    const dx = u.targetX - u.x;
    const dz = u.targetZ - u.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.5) {
      const terrainSpeed = u.inRiver ? 0.58 : u.inForest ? 0.82 : (battle.biome === 'plains' || battle.biome === 'steppe') && def.category === 'cavalry' ? 1.14 : 1.0;
      const moveSpeed = def.speed * form.speed * terrainSpeed * supplyFactor * (u.charging ? 1.38 : 1.0) * (u.fatigue > 65 ? 0.72 : 1 - u.fatigue * 0.0025);
      const step = Math.min(dist, moveSpeed * dt);
      const nx = u.x + (dx / dist) * step;
      let nz = u.z + (dz / dist) * step;

      if (wallIntact && Math.sign(u.z - WALL_Z) !== Math.sign(nz - WALL_Z)) {
        nz = u.z;
      }
      u.x = Math.max(-BATTLE_HALF_W + 2, Math.min(BATTLE_HALF_W - 2, nx));
      u.z = Math.max(-BATTLE_HALF_D + 2, Math.min(BATTLE_HALF_D - 2, nz));
      u.facing = Math.atan2(dx, dz);
      u.elevation = getBattleElevationAt(u.x, u.z, battle.biome);
      u.fatigue = Math.min(100, u.fatigue + (def.category === 'cavalry' ? 0.52 : 0.32) * dt);
      u.cohesion = Math.max(45, u.cohesion - (u.charging ? 2.0 : 0.4) * dt);

      if (def.category === 'cavalry' && Math.random() < 0.16) {
        spawnParticles(battle, 'dust', u.x, 0.3, u.z, 1);
      }
    } else if (u.order === 'retreat') {
      u.routing = true;
    } else {
      // Resting/holding steadily recovers stamina, morale (with ally & camp supply aura!), and cohesion
      const nearFriendlyCamp =
        (u.side === 'attacker' && u.z > 20 && Math.abs(u.x) < 18) ||
        (u.side === 'defender' && u.z < -20 && Math.abs(u.x) < 18);
      const campBonus = nearFriendlyCamp ? 1.8 : 1.0;
      u.fatigue = Math.max(0, u.fatigue - (1.8 + (sideSupply / 100) * 1.2) * campBonus * dt);
      u.cohesion = Math.min(100, u.cohesion + 4.0 * campBonus * dt);
      if ((nearbyAllies > 0 || nearFriendlyCamp) && u.morale < 94) {
        u.morale = Math.min(96, u.morale + (0.55 * nearbyAllies + (nearFriendlyCamp ? 0.65 : 0)) * dt);
      }
    }
  }

  // Update projectiles
  for (let i = battle.projectiles.length - 1; i >= 0; i--) {
    const p = battle.projectiles[i];
    p.progress += p.speed * dt;
    if (p.progress >= 1) {
      if (p.targetsWall) {
        battle.wallHp = Math.max(0, battle.wallHp - p.damage);
        battle.gateHp = Math.max(0, battle.gateHp - p.damage * 0.75);
        spawnParticles(battle, 'debris', p.targetX, 2.2, p.targetZ, 8);
        events.siegeHit = true;
      } else if (p.targetUnitId) {
        const target = battle.units.find((u) => u.id === p.targetUnitId && u.count > 0);
        if (target) {
          const eForm = FORMATION_MODS[target.formation];
          const mit = 1 / Math.max(0.8, eForm.rangedDef * (target.onWall ? 1.35 : 1.0));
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
    y: shooter.onWall ? 5.2 : 1.8,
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
  const captured = !battle.isSkirmish && battle.winner === 'attacker';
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
