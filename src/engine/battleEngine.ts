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

export const BATTLE_HALF_W = 130;
export const BATTLE_HALF_D = 88;
export const WALL_Z = -26;

export function getBattleElevationAt(x: number, z: number, biome: BattleState['biome']): number {
  if (biome === 'mountain' || biome === 'highland') {
    return Math.sin(x * 0.032) * 2.4 + Math.cos(z * 0.036) * 2.0 + (z < -30 ? 3.2 : 0);
  }
  if (biome === 'river') {
    return Math.abs(x) < 11 ? -0.65 : 0.55;
  }
  if (biome === 'desert') {
    return Math.sin(x * 0.025 + z * 0.018) * 1.1 + Math.cos(z * 0.04) * 0.6;
  }
  return Math.sin(x * 0.022) * 0.65 + Math.cos(z * 0.028) * 0.45;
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

  const attTech = state.factions[attArmy.owner]?.techLevels || {};
  const defTech = state.factions[prov.owner]?.techLevels || {};
  const isSiege = !isSkirmish && prov.fortLevel >= 3 && prov.wallHp > 0;
  const attackerSupply = Math.max(25, Math.min(100, attArmy.supply + (attTech.supply_depots || 0) * 8));
  const defenderSupply = Math.max(25, Math.min(100, (defArmy?.supply ?? 90) - prov.siegeTurns * 8 + (defTech.supply_depots || 0) * 8));
  const supplyMoraleMod = (sup: number) => Math.round((sup - 75) * 0.22);
  const techBonusFor = (tech: Record<string, number>, regType: UnitClass) => {
    const cat = UNIT_DEFS[regType].category;
    const eqBoost =
      (cat === 'cavalry' ? tech.cavalry_gear || 0 : 0) +
      (cat === 'ranged' ? Math.max(tech.piercing || 0, tech.composite_bow || 0) : 0) +
      (cat === 'infantry' ? tech.armor || 0 : 0);
    return {
      morale: (tech.military_org || 0) * 4,
      cohesion: (tech.military_org || 0) * 4,
      eqBoost: Math.min(2, eqBoost),
    };
  };

  const units: BattleUnit[] = [];

  // Place attackers along south ridge in wide historical multi-rank lines
  const attRegs = attArmy.regiments;
  attRegs.forEach((reg, idx) => {
    const row = Math.floor(idx / 5);
    const col = idx % 5;
    const colsInRow = Math.min(5, attRegs.length - row * 5);
    const x = (col - (colsInRow - 1) / 2) * 26;
    const z = (isSiege ? 42 : 34) + row * 16;
    const isRanged = UNIT_DEFS[reg.type].range > 0;
    const tb = techBonusFor(attTech, reg.type);
    units.push({
      id: nextId('bu'),
      regimentId: reg.id,
      side: 'attacker',
      owner: attArmy.owner,
      type: reg.type,
      x,
      z,
      targetX: x,
      targetZ: isSiege ? (reg.type === 'battering_ram' ? WALL_Z + 5 : 16) : -8,
      facing: Math.PI,
      count: reg.count,
      maxCount: reg.maxCount,
      morale: Math.max(30, Math.min(100, reg.morale + Math.round(attArmy.commander.moraleAura * 0.4) + supplyMoraleMod(attackerSupply) + tb.morale)),
      fatigue: reg.fatigue,
      cohesion: Math.min(100, 92 + tb.cohesion),
      experience: reg.experience,
      equipment: Math.min(3, reg.equipment + tb.eqBoost),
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
      inForest: prov.biome === 'forest' && Math.abs(x) > 36,
      inRiver: prov.biome === 'river' && Math.abs(x) < 11,
      width: 1,
      depth: 1,
      facingOffset: 0,
      isReserve: false,
      assignedTargetId: null,
    });
  });

  // Place defenders along north side (ranged units perched ON castle walls during major sieges)
  const defInitial: { id: string; type: UnitClass; count: number }[] = [];
  const defFaction = isSkirmish ? 'golden' : prov.owner;
  if (defArmy && defArmy.regiments.length > 0) {
    defArmy.regiments.forEach((reg, idx) => {
      const row = Math.floor(idx / 5);
      const col = idx % 5;
      const colsInRow = Math.min(5, defArmy.regiments.length - row * 5);
      const onWall = isSiege && UNIT_DEFS[reg.type].range > 0 && UNIT_DEFS[reg.type].category === 'ranged';
      const x = onWall ? (idx % 2 === 0 ? -38 : 38) : (col - (colsInRow - 1) / 2) * 26;
      const z = onWall ? WALL_Z : (isSiege ? -38 : -32) - row * 16;
      const dtb = techBonusFor(defTech, reg.type);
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
        morale: Math.max(30, Math.min(100, reg.morale + (isSiege ? 10 : 0) + supplyMoraleMod(defenderSupply) + dtb.morale)),
        fatigue: 0,
        cohesion: Math.min(100, 90 + dtb.cohesion),
        experience: reg.experience,
        equipment: Math.min(3, reg.equipment + dtb.eqBoost),
        formation: isSiege ? 'shield_wall' : 'line',
        order: onWall ? 'volley' : 'hold',
        targetUnitId: null,
        attackCooldown: 0,
        routing: false,
        selected: false,
        elevation: onWall ? 5.6 : getBattleElevationAt(x, z, prov.biome),
        flankedTimer: 0,
        charging: false,
        tolgamaPhase: 'idle',
        tolgamaTimer: 0,
        onWall,
        inForest: prov.biome === 'forest' && Math.abs(x) > 36,
        inRiver: prov.biome === 'river' && Math.abs(x) < 11,
        width: 1,
        depth: 1,
        facingOffset: 0,
        isReserve: false,
        assignedTargetId: null,
      });
      defInitial.push({ id: reg.id, type: reg.type, count: reg.count });
    });
  } else {
    const garrCount = Math.max(3, Math.min(5, Math.ceil(prov.garrisonStrength / 220)));
    const defComposition: UnitClass[] = isSkirmish
      ? ['spearmen', 'shield_infantry', 'swordsmen', 'archers', 'light_cavalry', 'horse_archers']
      : Array.from({ length: garrCount }, (_, i) => (i === garrCount - 1 ? 'archers' : 'garrison'));
    const totalDef = isSkirmish ? Math.max(1200, prov.garrisonStrength) : prov.garrisonStrength;
    const perUnit = Math.max(100, Math.round(totalDef / defComposition.length));
    defComposition.forEach((type, i) => {
      const onWall = isSiege && UNIT_DEFS[type].range > 0 && UNIT_DEFS[type].category === 'ranged';
      const x = onWall ? -38 : (i - (defComposition.length - 1) / 2) * 24;
      const z = onWall ? WALL_Z : isSiege ? -38 : -32;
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
        elevation: onWall ? 5.6 : getBattleElevationAt(x, z, prov.biome),
        flankedTimer: 0,
        charging: false,
        tolgamaPhase: 'idle',
        tolgamaTimer: 0,
        onWall,
        inForest: prov.biome === 'forest' && Math.abs(x) > 36,
        inRiver: prov.biome === 'river' && Math.abs(x) < 11,
        width: 1,
        depth: 1,
        facingOffset: 0,
        isReserve: false,
        assignedTargetId: null,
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
  if (enemies.length === 0) return { x: 0, z: side === 'attacker' ? -30 : 30 };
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
      u.targetX = (i - (selected.length - 1) / 2) * 8.5;
      u.targetZ = WALL_Z + (def.range > 0 ? Math.min(34, def.range * 1.4) : 6.0);
      u.targetUnitId = null;
      return;
    }

    if (order === 'volley') {
      const nearest = findNearestEnemy(battle, u);
      if (nearest) {
        u.targetUnitId = nearest.id;
        u.facing = Math.atan2(nearest.x - u.x, nearest.z - u.z);
        const effRange = def.range > 0 ? def.range * 1.85 : 0;
        const dist = Math.hypot(nearest.x - u.x, nearest.z - u.z);
        if (effRange > 0 && dist > effRange * 0.92) {
          const ratio = (dist - effRange * 0.8) / Math.max(1, dist);
          u.targetX = u.x + (nearest.x - u.x) * ratio;
          u.targetZ = u.z + (nearest.z - u.z) * ratio;
        } else if (effRange === 0) {
          u.targetX = u.x + (nearest.x - u.x) * 0.35;
          u.targetZ = u.z + (nearest.z - u.z) * 0.35;
        } else {
          u.targetX = u.x;
          u.targetZ = u.z;
        }
      }
      return;
    }

    if (order === 'flank') {
      const sideSign = u.x < 0 ? -1 : u.x > 0 ? 1 : i % 2 === 0 ? -1 : 1;
      const goalX = typeof targetX === 'number' ? targetX : Math.max(-BATTLE_HALF_W + 14, Math.min(BATTLE_HALF_W - 14, sideSign * 78));
      const goalZ = typeof targetZ === 'number' ? targetZ : wallIntact ? 12 : Math.max(-BATTLE_HALF_D + 14, enemyCenter.z - 8);
      u.targetX = goalX + (i - (selected.length - 1) / 2) * 8;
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
        u.assignedTargetId = chosen.id;
        if (wallIntact && def.range === 0) {
          u.targetX = (i - (selected.length - 1) / 2) * 7.5;
          u.targetZ = WALL_Z + 5.5;
        } else {
          u.targetX = typeof targetX === 'number' ? targetX : chosen.x;
          u.targetZ = typeof targetZ === 'number' ? targetZ : chosen.z;
        }
      }
      return;
    }

    if (typeof targetX === 'number' && typeof targetZ === 'number') {
      const offset = (i - (selected.length - 1) / 2) * 14;
      u.targetX = Math.max(-BATTLE_HALF_W + 8, Math.min(BATTLE_HALF_W - 8, targetX + offset));
      u.targetZ = Math.max(-BATTLE_HALF_D + 8, Math.min(BATTLE_HALF_D - 8, targetZ));
    } else {
      const dx = enemyCenter.x - u.x;
      const dz = enemyCenter.z - u.z;
      const dist = Math.hypot(dx, dz) || 1;
      const step = Math.min(26, dist);
      u.targetX = Math.max(-BATTLE_HALF_W + 8, Math.min(BATTLE_HALF_W - 8, u.x + (dx / dist) * step));
      u.targetZ = Math.max(-BATTLE_HALF_D + 8, Math.min(BATTLE_HALF_D - 8, u.z + (dz / dist) * step));
      if (wallIntact && u.targetZ < WALL_Z + 5.5) {
        u.targetZ = WALL_Z + 5.5;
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
  const cz = Math.max(-10, selected.reduce((s, u) => s + u.z, 0) / Math.max(1, selected.length));

  selected.forEach((u, idx) => {
    u.formation = formation;
    u.orderFeedbackTimer = 0.8;
    const spreadIdx = idx - (selected.length - 1) / 2;

    switch (formation) {
      case 'barangor':
        u.targetX = Math.min(BATTLE_HALF_W - 14, 46 + idx * 14);
        u.targetZ = Math.max(8, cz - 8);
        break;
      case 'juvangor':
        u.targetX = Math.max(-BATTLE_HALF_W + 14, -46 - idx * 14);
        u.targetZ = Math.max(8, cz - 8);
        break;
      case 'qalb':
        u.targetX = spreadIdx * 18;
        u.targetZ = Math.max(14, cz + 6);
        break;
      case 'hirovul':
        u.targetX = spreadIdx * 17;
        u.targetZ = Math.max(battle.isSiege && battle.gateHp > 0 ? WALL_Z + 12 : center.z + 24, cz - 18);
        break;
      case 'wedge':
        u.targetX = cx + spreadIdx * 15;
        u.targetZ = cz + Math.abs(spreadIdx) * 10;
        break;
      case 'square':
        u.targetX = cx + (idx % 2 === 0 ? -18 : 18);
        u.targetZ = cz + (idx < selected.length / 2 ? -12 : 12);
        break;
      case 'shield_wall':
        u.targetX = spreadIdx * 15;
        u.targetZ = cz;
        break;
      case 'loose':
        u.targetX = Math.max(-BATTLE_HALF_W + 12, Math.min(BATTLE_HALF_W - 12, spreadIdx * 28));
        u.targetZ = cz + (idx % 2 === 0 ? 4 : -6);
        break;
      case 'tolgama':
        u.tolgamaPhase = 'engage';
        u.tolgamaTimer = 0;
        u.order = 'flank';
        u.targetX = (idx % 2 === 0 ? -1 : 1) * (48 + Math.floor(idx / 2) * 16);
        u.targetZ = battle.isSiege && battle.gateHp > 0 ? 8 : center.z + 24;
        break;
      default:
        u.tolgamaPhase = 'idle';
        u.targetX = spreadIdx * 22;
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
  const clampedX = Math.max(-BATTLE_HALF_W + 8, Math.min(BATTLE_HALF_W - 8, x));
  const minZ = battle.isSiege && battle.gateHp > 0 ? WALL_Z + 12 : 4;
  const clampedZ = Math.max(minZ, Math.min(BATTLE_HALF_D - 8, z));
  u.x = clampedX;
  u.z = clampedZ;
  u.targetX = clampedX;
  u.targetZ = clampedZ;
  u.elevation = getBattleElevationAt(clampedX, clampedZ, battle.biome);
  return true;
}

// === V10 WHOLE-ARMY TACTICAL COMMAND API ===

export function setSelectedFormationGeometry(battle: BattleState, width: number, depth: number): number {
  const w = Math.max(0.6, Math.min(1.8, width));
  const d = Math.max(0.6, Math.min(1.8, depth));
  let count = 0;
  for (const u of battle.units) {
    if (u.side === 'attacker' && u.selected && u.count > 0) {
      u.width = w;
      u.depth = d;
      u.orderFeedbackTimer = 0.6;
      count++;
    }
  }
  return count;
}

export function setSelectedFacing(battle: BattleState, facingRad: number): number {
  let count = 0;
  for (const u of battle.units) {
    if (u.side === 'attacker' && u.selected && u.count > 0) {
      u.facing = facingRad;
      u.facingOffset = facingRad - Math.PI;
      u.orderFeedbackTimer = 0.5;
      count++;
    }
  }
  return count;
}

export function toggleSelectedReserve(battle: BattleState): boolean {
  const sel = battle.units.filter((u) => u.side === 'attacker' && u.selected && u.count > 0);
  if (sel.length === 0) return false;
  const anyReserve = sel.some((u) => u.isReserve);
  const nextVal = !anyReserve;
  for (const u of sel) {
    u.isReserve = nextVal;
    if (nextVal) {
      u.role = 'reserve';
      u.order = 'hold';
      u.plannedPath = [];
      u.targetX = u.x;
      u.targetZ = Math.min(BATTLE_HALF_D - 14, Math.max(54, u.z));
    } else if (u.role === 'reserve') {
      u.role = 'center';
    }
  }
  pushBattleEvent(battle, nextVal ? 'Bo‘linmalar zaxiraga o‘tkazildi.' : 'Zaxira jangga kiritildi!');
  return nextVal;
}

export function assignTargetToSelected(battle: BattleState, targetUnitId: string): number {
  const target = battle.units.find((u) => u.id === targetUnitId && u.side === 'defender' && u.count > 0);
  if (!target) return 0;
  let count = 0;
  for (const u of battle.units) {
    if (u.side === 'attacker' && u.selected && u.count > 0 && !u.routing) {
      u.assignedTargetId = target.id;
      u.targetUnitId = target.id;
      u.isReserve = false;
      u.order = UNIT_DEFS[u.type].range > 0 ? 'volley' : 'attack';
      if (UNIT_DEFS[u.type].range === 0) {
        u.targetX = target.x;
        u.targetZ = target.z;
      }
      u.orderFeedbackTimer = 0.8;
      count++;
    }
  }
  return count;
}

/** Spread selected formations evenly across a player-drawn deployment line. */
export function deployFormationLine(
  battle: BattleState,
  x1: number,
  z1: number,
  x2: number,
  z2: number
): number {
  let sel = battle.units.filter((u) => u.side === 'attacker' && u.selected && u.count > 0);
  if (sel.length === 0) {
    sel = battle.units.filter((u) => u.side === 'attacker' && u.count > 0);
    sel.forEach((u) => { u.selected = true; });
  }
  if (sel.length === 0) return 0;
  const minZ = battle.isSiege && battle.gateHp > 0 ? WALL_Z + 12 : 4;
  const lineAngle = Math.atan2(x2 - x1, z2 - z1);
  // Facing perpendicular toward the north/enemy side
  const facing = lineAngle + Math.PI / 2;
  sel.forEach((u, idx) => {
    const t = sel.length === 1 ? 0.5 : idx / (sel.length - 1);
    const px = Math.max(-BATTLE_HALF_W + 8, Math.min(BATTLE_HALF_W - 8, x1 + (x2 - x1) * t));
    const pz = Math.max(minZ, Math.min(BATTLE_HALF_D - 8, z1 + (z2 - z1) * t));
    u.x = px;
    u.z = pz;
    u.targetX = px;
    u.targetZ = pz;
    u.facing = facing;
    u.elevation = getBattleElevationAt(px, pz, battle.biome);
    u.plannedPath = [];
    u.order = 'hold';
    u.orderFeedbackTimer = 0.7;
  });
  pushBattleEvent(battle, `${sel.length} bo‘linma saf chizig‘iga joylashtirildi.`);
  return sel.length;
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
  const cleaned = path.slice(0, 14).map((p) => ({
    x: Math.max(-BATTLE_HALF_W + 6, Math.min(BATTLE_HALF_W - 6, p.x)),
    z: Math.max(-BATTLE_HALF_D + 6, Math.min(BATTLE_HALF_D - 6, p.z)),
  }));
  u.plannedPath = cleaned;
  u.plannedOrder = order;
  u.order = order;
  u.isReserve = false;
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
    u.isReserve = false;
    u.tolgamaPhase = 'idle';
    u.targetX = u.x;
    u.targetZ = u.z;
    u.order = UNIT_DEFS[u.type].range > 0 ? 'volley' : 'hold';
  }
}

/**
 * V10 Authentic 4-Stage To‘lg‘ama Tactical Maneuver across the wide 260×176 battlefield:
 * 1. Center pinning force (Qalb) holds enemy attention with shield wall & archer volleys.
 * 2. Left & right cavalry wings (Juvang‘or / Barang‘or) sweep around outer flanks.
 * 3. Feigned retreat pulls defenders out of cohesive formation.
 * 4. Rear encirclement closes the pocket while reserves commit to seal victory.
 */
export function applyTolgamaManeuver(battle: BattleState): void {
  const playerUnits = battle.units.filter((u) => u.side === 'attacker' && u.count > 0 && !u.routing);
  if (playerUnits.length === 0) return;

  const enemyCenter = getEnemyCentroid(battle, 'attacker');
  const wallIntact = battle.isSiege && battle.wallHp > 0 && battle.gateHp > 0;
  const cav = playerUnits.filter((u) => UNIT_DEFS[u.type].category === 'cavalry');
  const nonCav = playerUnits.filter((u) => UNIT_DEFS[u.type].category !== 'cavalry');

  const wingPool = cav.length >= 2 ? cav : playerUnits.slice(-Math.min(2, playerUnits.length));
  const remaining = cav.length >= 2 ? nonCav : playerUnits.slice(0, Math.max(0, playerUnits.length - wingPool.length));
  const reservePool = remaining.length >= 4 ? remaining.slice(-1) : [];
  const centerPool = remaining.slice(0, remaining.length - reservePool.length);

  // Stage 1: Center pin & missile screen (Qalb)
  centerPool.forEach((u, idx) => {
    const spread = (idx - (centerPool.length - 1) / 2) * 19;
    const isRanged = UNIT_DEFS[u.type].range > 0;
    u.formation = isRanged ? 'loose' : 'shield_wall';
    u.role = 'center';
    u.isReserve = false;
    u.tolgamaPhase = 'idle';
    const engageZ = wallIntact ? WALL_Z + (isRanged ? 38 : 12) : Math.max(0, enemyCenter.z + (isRanged ? 34 : 16));
    u.plannedPath = [
      { x: spread, z: engageZ + 12 },
      { x: spread, z: engageZ },
    ];
    u.plannedOrder = isRanged ? 'volley' : 'hold';
    u.order = u.plannedOrder;
    u.targetX = u.plannedPath[0].x;
    u.targetZ = u.plannedPath[0].z;
  });

  // Held reserve ready to exploit the breakthrough
  reservePool.forEach((u, idx) => {
    u.formation = 'square';
    u.role = 'reserve';
    u.isReserve = true;
    u.tolgamaPhase = 'idle';
    u.plannedPath = [];
    u.plannedOrder = 'hold';
    u.order = 'hold';
    u.targetX = idx * 18;
    u.targetZ = Math.min(BATTLE_HALF_D - 16, 60);
  });

  // Stage 2–4: Wide sweeping left (Juvang‘or) & right (Barang‘or) cavalry encirclement wings
  wingPool.forEach((u, idx) => {
    const sideSign = idx % 2 === 0 ? -1 : 1;
    const laneOffset = Math.floor(idx / 2) * 14;
    const wideX = Math.max(-BATTLE_HALF_W + 12, Math.min(BATTLE_HALF_W - 12, sideSign * (76 + laneOffset)));
    const rearZ = wallIntact ? WALL_Z + 10 : Math.max(-BATTLE_HALF_D + 14, enemyCenter.z - 22);
    u.formation = 'tolgama';
    u.role = sideSign < 0 ? 'left_flank' : 'right_flank';
    u.isReserve = false;
    u.tolgamaPhase = 'engage';
    u.tolgamaTimer = 0;
    u.tolgamaOriginX = u.x;
    u.tolgamaOriginZ = u.z;
    u.plannedPath = [
      { x: sideSign * 42, z: Math.max(8, enemyCenter.z + 24) },
      { x: wideX, z: wallIntact ? 16 : enemyCenter.z + 4 },
      { x: sideSign * 36, z: rearZ },
      { x: enemyCenter.x, z: wallIntact ? WALL_Z + 6 : enemyCenter.z },
    ];
    u.plannedOrder = 'flank';
    u.order = 'flank';
    u.targetX = u.plannedPath[0].x;
    u.targetZ = u.plannedPath[0].z;
  });

  pushBattleEvent(battle, 'To‘lg‘ama (4 bosqich): markaz, keng qanotlar, soxta chekinish va zaxira!');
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
  const attLeftWing = aliveAtt.some((u) => u.x < defAvgX - 34);
  const attRightWing = aliveAtt.some((u) => u.x > defAvgX + 34);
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
        u.targetZ = Math.max(-BATTLE_HALF_D + 14, u.z - 6);
        u.order = 'volley';
      } else if (UNIT_DEFS[u.type].category === 'cavalry') {
        const threat = aliveAtt.find((a) => Math.abs(a.x - defAvgX) > 34);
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
        u.targetX = defAvgX + (u.x >= defAvgX ? 11 : -11);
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
        if (diff !== 'easy' && dist < 24 && !wallIntact) {
          u.targetX = Math.max(-BATTLE_HALF_W + 12, Math.min(BATTLE_HALF_W - 12, u.x + (u.x >= 0 ? 12 : -12)));
          u.targetZ = Math.max(-BATTLE_HALF_D + 12, u.z - 20);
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
        if (doctrine === 'steppe' && diff !== 'easy' && d > 42) {
          u.order = 'flank';
          u.formation = 'loose';
          u.targetX = Math.max(-BATTLE_HALF_W + 14, Math.min(BATTLE_HALF_W - 14, target.x + flankSide * 38));
          u.targetZ = target.z;
        } else {
          u.order = doctrine === 'feudal' || d < 42 ? 'charge' : 'flank';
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
      u.targetX = (u.x > 0 ? 1 : -1) * Math.min(18, Math.abs(u.x) * 0.6);
      u.targetZ = WALL_Z - 10;
    } else if (diff === 'hard' && attCavCount >= 2 && def.antiCavalry >= 1.4) {
      u.formation = 'square';
      u.order = 'hold';
      const protect = defRanged[0];
      u.targetX = protect ? protect.x : 0;
      u.targetZ = protect ? protect.z + 14 : -26;
    } else {
      const target = findNearestEnemy(battle, u);
      if (target) {
        const d = Math.hypot(target.x - u.x, target.z - u.z);
        if (d < 56 || battle.assaultPhase === 'assault') {
          u.order = 'attack';
          u.formation = def.antiCavalry > 1.2 ? 'shield_wall' : 'line';
          u.targetUnitId = target.id;
          u.targetX = target.x;
          u.targetZ = target.z;
        } else if (defRanged[0]) {
          u.order = 'hold';
          u.targetX = defRanged[0].x + (u.x < 0 ? -14 : 14);
          u.targetZ = defRanged[0].z + 18;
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

    // Terrain checks scaled to 260×176 battlefield
    u.inForest = battle.biome === 'forest' && Math.abs(u.x) > 36;
    u.inRiver = battle.biome === 'river' && Math.abs(u.x) < 11;

    // Nearby ally morale aura (+recovery when unbroken friends stand close!)
    const allies = u.side === 'attacker' ? aliveAtt : aliveDef;
    const nearbyAllies = allies.filter((a) => a.id !== u.id && Math.hypot(a.x - u.x, a.z - u.z) < 28).length;

    if (u.morale <= 12 && !u.routing) {
      u.routing = true;
      u.order = 'retreat';
      u.targetZ = u.side === 'attacker' ? BATTLE_HALF_D + 12 : -BATTLE_HALF_D - 12;
      pushBattleEvent(battle, `${u.side === 'attacker' ? 'Qo‘shin' : 'Dushman'} chekina boshladi!`);
    }

    if (u.routing) {
      const dirZ = u.side === 'attacker' ? 1 : -1;
      u.z += dirZ * def.speed * 1.9 * dt;
      u.facing = dirZ > 0 ? 0 : Math.PI;
      if (Math.abs(u.z) > BATTLE_HALF_D + 10) u.count = 0;
      continue;
    }

    const enemies = u.side === 'attacker' ? aliveDef : aliveAtt;
    if (enemies.length === 0) continue;

    // Reserves remain stationed calmly until player commits them
    if (u.side === 'attacker' && u.isReserve && (!u.plannedPath || u.plannedPath.length === 0)) {
      u.fatigue = Math.max(0, u.fatigue - 2.2 * dt);
      u.cohesion = Math.min(100, u.cohesion + 3.5 * dt);
      continue;
    }

    // Pick target enemy
    let targetEnemy: BattleUnit | null =
      (u.assignedTargetId ? enemies.find((e) => e.id === u.assignedTargetId) : null) ||
      (u.targetUnitId ? enemies.find((e) => e.id === u.targetUnitId) : null) ||
      null;
    if (!targetEnemy) targetEnemy = findNearestEnemy(battle, u);

    // Player-drawn waypoint path execution (never overridden by AI while waypoints remain)
    if (u.side === 'attacker' && u.plannedPath && u.plannedPath.length > 0) {
      const wp = u.plannedPath[0];
      u.targetX = wp.x;
      u.targetZ = wp.z;
      if (Math.hypot(wp.x - u.x, wp.z - u.z) < 6.0) {
        u.plannedPath.shift();
        if (u.plannedPath.length === 0 && u.formation === 'tolgama' && u.tolgamaPhase !== 'encircle') {
          u.tolgamaPhase = 'encircle';
          u.charging = true;
          pushBattleEvent(battle, 'To‘lg‘ama: qamal halqasi yopildi!');
        }
      }
    }

    // 4-stage To‘lg‘ama feigned retreat & encirclement state machine
    if (u.formation === 'tolgama' && u.side === 'attacker' && targetEnemy && (!u.plannedPath || u.plannedPath.length === 0)) {
      u.tolgamaTimer = (u.tolgamaTimer || 0) + dt;
      if (u.tolgamaPhase === 'engage' && (u.tolgamaTimer > 3.2 || Math.hypot(targetEnemy.x - u.x, targetEnemy.z - u.z) < 28)) {
        u.tolgamaPhase = 'feign_retreat';
        u.tolgamaTimer = 0;
        u.targetX = Math.max(-BATTLE_HALF_W + 12, Math.min(BATTLE_HALF_W - 12, u.x * 1.25));
        u.targetZ = Math.min(BATTLE_HALF_D - 12, u.z + 32);
        pushBattleEvent(battle, 'To‘lg‘ama: soxta chekinish!');
      } else if (u.tolgamaPhase === 'feign_retreat' && u.tolgamaTimer > 3.4) {
        u.tolgamaPhase = 'encircle';
        u.tolgamaTimer = 0;
        const flankSide = u.x < 0 ? -1 : 1;
        u.targetX = Math.max(-BATTLE_HALF_W + 12, Math.min(BATTLE_HALF_W - 12, targetEnemy.x + flankSide * 48));
        u.targetZ = wallIntact ? WALL_Z + 6 : Math.max(-BATTLE_HALF_D + 12, targetEnemy.z - 16);
        u.charging = true;
        pushBattleEvent(battle, 'To‘lg‘ama: qanotlardan o‘rab olish!');
      } else if (u.tolgamaPhase === 'encircle') {
        const flankSide = u.x < 0 ? -1 : 1;
        u.targetX = wallIntact ? flankSide * 10 : targetEnemy.x;
        u.targetZ = wallIntact ? WALL_Z + 5 : targetEnemy.z;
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
        u.targetZ = WALL_Z + 6;
      } else {
        u.targetX = targetEnemy.x;
        u.targetZ = targetEnemy.z;
      }
    }

    // Siege wall / gate attack
    if (
      u.side === 'attacker' &&
      wallIntact &&
      (u.order === 'siege_gate' || u.order === 'attack' || u.order === 'charge' || def.category === 'siege' || (def.siegeBonus >= 12 && u.z < WALL_Z + 28))
    ) {
      const distGate = Math.hypot(u.x, u.z - WALL_Z);
      const effectiveRange = def.range > 0 ? def.range * 1.85 : 9.5;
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
            spawnParticles(battle, 'debris', 0, 3.0, WALL_Z, 6);
            events.siegeHit = true;
          }
        }
        continue;
      } else if (def.range === 0 && (u.order === 'siege_gate' || u.order === 'attack' || u.order === 'charge')) {
        u.targetX = 0;
        u.targetZ = WALL_Z + 6;
      }
    }

    // Ranged firing logic (scaled cleanly for the 260×176 battlefield)
    if (targetEnemy && def.range > 0 && u.order !== 'retreat') {
      const d = Math.hypot(targetEnemy.x - u.x, targetEnemy.z - u.z);
      const effRange = def.range * 1.85 + (u.onWall ? 16 : 0);
      if (d <= effRange) {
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

    // Melee engagement (scaled footprint for full multi-rank formations)
    if (targetEnemy && u.order !== 'retreat' && !u.onWall) {
      const d = Math.hypot(targetEnemy.x - u.x, targetEnemy.z - u.z);
      const reach = 7.5 + ((u.width ?? 1) + (targetEnemy.width ?? 1)) * 1.2;
      if (d <= reach && (!wallIntact || Math.sign(u.z - WALL_Z) === Math.sign(targetEnemy.z - WALL_Z))) {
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

          spawnParticles(battle, 'spark', (u.x + targetEnemy.x) * 0.5, 1.8, (u.z + targetEnemy.z) * 0.5, 3);
          events.meleeClash = true;
        }
        continue;
      }
    }

    // Movement toward targetX, targetZ (scaled cleanly for the 260×176 battlefield)
    if (u.onWall) continue;
    const dx = u.targetX - u.x;
    const dz = u.targetZ - u.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 1.1) {
      const terrainSpeed = u.inRiver ? 0.58 : u.inForest ? 0.82 : (battle.biome === 'plains' || battle.biome === 'steppe') && def.category === 'cavalry' ? 1.14 : 1.0;
      const moveSpeed = def.speed * 1.9 * form.speed * terrainSpeed * supplyFactor * (u.charging ? 1.38 : 1.0) * (u.fatigue > 65 ? 0.72 : 1 - u.fatigue * 0.0025);
      const step = Math.min(dist, moveSpeed * dt);
      const nx = u.x + (dx / dist) * step;
      let nz = u.z + (dz / dist) * step;

      if (wallIntact && Math.sign(u.z - WALL_Z) !== Math.sign(nz - WALL_Z)) {
        nz = u.z;
      }
      u.x = Math.max(-BATTLE_HALF_W + 6, Math.min(BATTLE_HALF_W - 6, nx));
      u.z = Math.max(-BATTLE_HALF_D + 6, Math.min(BATTLE_HALF_D - 6, nz));
      u.facing = Math.atan2(dx, dz);
      u.elevation = getBattleElevationAt(u.x, u.z, battle.biome);
      u.fatigue = Math.min(100, u.fatigue + (def.category === 'cavalry' ? 0.45 : 0.28) * dt);
      u.cohesion = Math.max(45, u.cohesion - (u.charging ? 2.0 : 0.4) * dt);

      if (def.category === 'cavalry' && Math.random() < 0.16) {
        spawnParticles(battle, 'dust', u.x, 0.35, u.z, 1);
      }
    } else if (u.order === 'retreat') {
      u.routing = true;
    } else {
      const nearFriendlyCamp =
        (u.side === 'attacker' && u.z > 54 && Math.abs(u.x) < 42) ||
        (u.side === 'defender' && u.z < -54 && Math.abs(u.x) < 42);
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
    speed: kind === 'boulder' ? Math.max(0.45, 32 / Math.max(12, dist)) : Math.max(0.75, 58 / Math.max(12, dist)),
    peakY: kind === 'boulder' ? 18 : 9.5,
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
  const won = !battle.isSkirmish && battle.winner === 'attacker';
  const warScoreDelta = won
    ? (battle.isSiege ? (battle.wallHp <= 0 || battle.gateHp <= 0 ? 32 : 24) : 18)
    : !battle.isSkirmish ? -12 : 0;
  return {
    provinceId: battle.provinceId,
    provinceName: battle.provinceName,
    winner: battle.winner || 'defender',
    attackerFaction: battle.attackerFaction,
    defenderFaction: battle.defenderFaction,
    attackerLost: Math.max(0, battle.initialAttackerMen - attAlive),
    defenderLost: Math.max(0, battle.initialDefenderMen - defAlive),
    // V10.1: Winning a battle OCCUPies the province/frontier — never annexes an entire empire!
    capturedProvince: won,
    occupiedOnly: won,
    warScoreDelta,
    lootGold: won ? 12 + battle.fortLevel * 5 : 0,
    wallBreached: battle.isSiege && (battle.wallHp <= 0 || battle.gateHp <= 0),
    durationSec: Math.round(battle.elapsed),
  };
}
