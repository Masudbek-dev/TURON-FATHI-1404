import {
  BUILDING_DEFS,
  CORE_FACTION_ID,
  FIXED_NAMES,
  getBiomeElevation,
  getProvinceBiome,
  getProvincePorts,
  INITIAL_FACTION_COLOR,
  NEUTRAL_NAMES,
  RAW_REGIONS,
  RULER_PROFILES,
  SEA_ZONES,
  START_GOLD,
  TECH_TREE,
  UNIT_DEFS,
  WIN_PROVINCES,
  createInitialEvents,
} from '../data/historicalData';
import { EMPIRE_CAPITALS } from '../data/internalProvinces';
import type {
  Army,
  BattleReport,
  BattleState,
  BuildingType,
  CampaignState,
  DiplomaticStatus,
  EconomyBreakdown,
  FactionState,
  Fleet,
  NavalCombatReport,
  ProvinceState,
  Regiment,
  Season,
  SettingsState,
  ShipClass,
  UnitClass,
} from '../types/game';

let idCounter = 1;
export function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${idCounter}_${Math.random().toString(36).slice(2, 6)}`;
}

export function getEconomyBreakdown(state: CampaignState, factionId: string): EconomyBreakdown {
  const faction = state.factions[factionId];
  if (!faction) {
    return { grossTax: 0, tradeBonus: 0, foodProduced: 0, foodConsumed: 0, armyUpkeep: 0, netGold: 0, netFood: 0, connectedTradeRoutes: 0 };
  }
  const irrBonus = 1 + (faction.techLevels.irrigation || 0) * 0.14;
  const admBonus = 1 + (faction.techLevels.administration || 0) * 0.12;
  const roadBonus = faction.techLevels.roads || 0;

  let grossTax = 0;
  let tradeBonus = 0;
  let foodProduced = 0;
  let connectedTradeRoutes = 0;

  for (const p of Object.values(state.provinces)) {
    if (p.owner !== factionId) continue;
    const taxMult = p.taxLevel === 'high' ? 1.35 : p.taxLevel === 'low' ? 0.75 : 1.0;
    const prospMult = 0.75 + Math.min(100, p.prosperity ?? 65) / 200; // 0.75..1.25
    const govTaxMult = p.governorFocus === 'tax' ? 1.18 : 1.0;
    const govFoodMult = p.governorFocus === 'food' ? 1.2 : 1.0;
    const bGold = (p.buildings.market || 0) * 6 + (p.buildings.harbor || 0) * 4;
    const bFood = (p.buildings.granary || 0) * 8 + (p.buildings.harbor || 0) * 3;
    grossTax += (p.goldYield + bGold) * taxMult * admBonus * prospMult * govTaxMult;
    foodProduced += (p.foodYield + bFood) * irrBonus * govFoodMult;

    // Trade route bonus from adjacent friendly/allied/vassal/trade-pact provinces
    for (const adjId of p.adj) {
      const nb = state.provinces[adjId];
      if (!nb) continue;
      const rel = faction.relations[nb.owner];
      if (nb.owner === factionId || rel?.status === 'alliance' || rel?.status === 'vassal' || rel?.tradePact) {
        connectedTradeRoutes += 1;
        tradeBonus += 0.6 + (p.buildings.market || 0) * 0.4 + roadBonus * 0.35 + (rel?.tradePact ? 0.55 : 0);
      }
    }
  }

  let armyUpkeep = 0;
  let foodConsumed = 0;
  for (const a of Object.values(state.armies)) {
    if (a.owner !== factionId) continue;
    for (const r of a.regiments) {
      const def = UNIT_DEFS[r.type];
      armyUpkeep += def.upkeepGold;
      foodConsumed += def.foodUpkeep;
    }
  }

  const gTax = Math.round(grossTax);
  const tBon = Math.round(tradeBonus);
  const fProd = Math.round(foodProduced);
  return {
    grossTax: gTax,
    tradeBonus: tBon,
    foodProduced: fProd,
    foodConsumed,
    armyUpkeep,
    netGold: gTax + tBon - armyUpkeep,
    netFood: fProd - foodConsumed,
    connectedTradeRoutes: Math.floor(connectedTradeRoutes / 2),
  };
}

export function getSeasonForMonth(month: number): Season {
  if (month >= 3 && month <= 5) return 'spring';
  if (month >= 6 && month <= 8) return 'summer';
  if (month >= 9 && month <= 11) return 'autumn';
  return 'winter';
}

function makeRegiment(type: UnitClass, experience = 12, equipment = 1): Regiment {
  const def = UNIT_DEFS[type];
  return {
    id: nextId('reg'),
    type,
    count: def.headcount,
    maxCount: def.headcount,
    morale: def.moraleBase,
    fatigue: 0,
    experience,
    equipment,
  };
}

export function getArmyManpower(army: Army): number {
  return army.regiments.reduce((sum, r) => sum + Math.max(0, Math.round(r.count)), 0);
}

export function getFactionProvinceCount(state: CampaignState, factionId: string): number {
  let n = 0;
  for (const p of Object.values(state.provinces)) {
    if (p.owner === factionId) n += 1;
  }
  return n;
}

export function getFactionTotalManpower(state: CampaignState, factionId: string): number {
  let total = 0;
  for (const a of Object.values(state.armies)) {
    if (a.owner === factionId) total += getArmyManpower(a);
  }
  for (const p of Object.values(state.provinces)) {
    if (p.owner === factionId) total += p.garrisonStrength;
  }
  return total;
}

export function createInitialCampaign(): CampaignState {
  const provinces: Record<string, ProvinceState> = {};
  const factions: Record<string, FactionState> = {};
  const armies: Record<string, Army> = {};
  const fleets: Record<string, Fleet> = {};

  for (const [id, raw] of Object.entries(RAW_REGIONS)) {
    const biome = getProvinceBiome(id);
    const elevation = getBiomeElevation(biome);
    const portSeas = getProvincePorts(id);
    const isPlayer = id === CORE_FACTION_ID;
    const isNeutral = raw.type === 'neutral';
    const displayName = FIXED_NAMES[id] || NEUTRAL_NAMES[id] || raw.name || id;
    const fortLevel = isPlayer ? 3 : isNeutral ? 1 : raw.type === 'puppet' ? 2 : 2;
    const maxWallHp = fortLevel * 220;
    const maxGateHp = fortLevel * 140;

    const profile = RULER_PROFILES[id];
    const capCity = EMPIRE_CAPITALS[id]?.name || displayName;
    provinces[id] = {
      id,
      owner: id,
      overlord: raw.overlord || null,
      name: displayName,
      capitalCity: capCity,
      prosperity: isPlayer ? 78 : isNeutral ? 52 : 64,
      governorName: profile?.ruler || (isPlayer ? 'Amir Shah Malik' : null),
      governorFocus: isPlayer ? 'tax' : 'order',
      occupationTurns: 0,
      initialColor: INITIAL_FACTION_COLOR(id),
      flagKey: raw.flag || null,
      adj: [...(raw.adj || [])],
      pos: [raw.pos[0], raw.pos[1]],
      bb: [...raw.bb] as [number, number, number, number],
      biome,
      elevation,
      population: isPlayer ? 480 : isNeutral ? 110 : raw.type === 'puppet' ? 190 : 280,
      taxLevel: 'normal',
      foodYield: biome === 'river' || biome === 'plains' ? 14 : biome === 'desert' ? 6 : 9,
      goldYield: isPlayer ? 18 : isNeutral ? 5 : id === 'ming' || id === 'mamluk' || id === 'venice' ? 16 : 9,
      loyalty: isPlayer ? 88 : 76,
      fortLevel,
      wallHp: maxWallHp,
      maxWallHp,
      gateHp: maxGateHp,
      maxGateHp,
      buildings: {
        castle: fortLevel,
        ...(isPlayer ? { barracks: 1, stables: 1, market: 1, granary: 1, workshop: 1 } : {}),
        ...(portSeas.length > 0 ? { harbor: 1 } : {}),
      },
      garrisonStrength: isPlayer ? 900 : isNeutral ? 260 : 480,
      tactic: raw.tactic || 'standard',
      hasPort: portSeas.length > 0,
      portSeas,
      siegedBy: null,
      siegeTurns: 0,
      isCapital: true,
    };

    const techLevels: Record<string, number> = {};
    for (const t of TECH_TREE) techLevels[t.id] = 0;
    if (id === 'timurid') {
      techLevels.military_org = 1;
      techLevels.cavalry_gear = 1;
      techLevels.composite_bow = 1;
      techLevels.siege_eng = 1;
    } else if (id === 'ming') {
      techLevels.gunpowder = 1;
      techLevels.irrigation = 1;
    } else if (id === 'ottoman') {
      techLevels.military_org = 1;
    }

    factions[id] = {
      id,
      name: displayName,
      capitalProvinceId: id,
      capitalCity: capCity,
      warExhaustion: 0,
      rulerTitle: profile?.title || (isNeutral ? 'Hokim' : 'Amir'),
      rulerName: profile?.ruler || displayName,
      color: INITIAL_FACTION_COLOR(id),
      flagKey: raw.flag || null,
      gold: isPlayer ? START_GOLD + 26 : id === 'ming' ? 58 : id === 'mamluk' ? 42 : isNeutral ? 14 : 28,
      food: isPlayer ? 95 : id === 'ming' ? 120 : 60,
      sciencePoints: isPlayer ? 28 : 10,
      manpower: isPlayer ? 12000 : id === 'ming' ? 14000 : 4500,
      prestige: isPlayer ? 82 : 40,
      stability: isPlayer ? 86 : 74,
      reputation: isPlayer ? 80 : isNeutral ? 50 : 65,
      isPlayer,
      isNeutral,
      eliminated: false,
      overlord: raw.overlord || null,
      techLevels,
      activeTechId: isPlayer ? 'roads' : null,
      techProgress: 0,
      relations: {},
    };
  }

  // Initialize diplomatic relations (historical 1404 posture)
  for (const a of Object.values(factions)) {
    for (const b of Object.values(factions)) {
      if (a.id === b.id) continue;
      let status: DiplomaticStatus = 'peace';
      let score = 0;
      if (a.overlord === b.id) {
        status = 'overlord';
        score = 65;
      } else if (b.overlord === a.id) {
        status = 'vassal';
        score = 65;
      } else if ((a.id === 'timurid' && b.id === 'ottoman') || (a.id === 'ottoman' && b.id === 'timurid')) {
        status = 'truce';
        score = -40;
      } else if ((a.id === 'timurid' && b.id === 'ming') || (a.id === 'ming' && b.id === 'timurid')) {
        status = 'war';
        score = -65;
      } else if ((a.id === 'timurid' && b.id === 'golden') || (a.id === 'golden' && b.id === 'timurid')) {
        status = 'peace';
        score = -25;
      } else if ((a.id === 'england' && b.id === 'france') || (a.id === 'france' && b.id === 'england')) {
        status = 'war';
        score = -55;
      }
      a.relations[b.id] = { status, score, truceUntilTurn: status === 'truce' ? 4 : 0 };
    }
  }

  // Spawn Timurid main army (anchored to Samarkand)
  armies.army_timurid_main = {
    id: 'army_timurid_main',
    owner: 'timurid',
    provinceId: 'timurid',
    name: 'Ulus Chag‘atoy asosiy lashkari',
    commander: {
      id: 'cmd_timur',
      name: 'Amir Temur',
      title: 'Amir',
      attackBonus: 22,
      defenseBonus: 16,
      moraleAura: 18,
      logistics: 20,
      loyalty: 100,
      traits: ['To‘lg‘ama ustasi', 'Qamal bilimdoni'],
    },
    regiments: [
      makeRegiment('heavy_cavalry', 55, 2),
      makeRegiment('horse_archers', 60, 2),
      makeRegiment('horse_archers', 52, 2),
      makeRegiment('armored_cavalry', 48, 2),
      makeRegiment('spearmen', 40, 2),
      makeRegiment('shield_infantry', 42, 2),
      makeRegiment('archers', 45, 2),
      makeRegiment('war_elephant', 50, 2),
      makeRegiment('trebuchet', 42, 2),
      makeRegiment('battering_ram', 35, 1),
    ],
    movementLeft: 3,
    maxMovement: 3,
    supply: 96,
    formation: 'qalb',
    hasMoved: false,
    embarkedFleetId: null,
  };

  // Spawn representative starting armies for major empires and neighbors
  const initialArmiesSpec: { id: string; regs: UnitClass[]; name: string; title: string }[] = [
    { id: 'ming', regs: ['spearmen', 'crossbowmen', 'crossbowmen', 'heavy_cavalry', 'swordsmen', 'catapult'], name: 'Yongle ekspeditsiya qo‘shini', title: 'Imperator' },
    { id: 'ottoman', regs: ['swordsmen', 'spearmen', 'archers', 'light_cavalry', 'heavy_cavalry'], name: 'Rumeliya va Anadolu qo‘shini', title: 'Sulton' },
    { id: 'mamluk', regs: ['heavy_cavalry', 'heavy_cavalry', 'horse_archers', 'spearmen', 'archers'], name: 'Mamluk chavandozlari', title: 'Sulton' },
    { id: 'golden', regs: ['horse_archers', 'horse_archers', 'light_cavalry', 'spearmen'], name: 'Oltin O‘rda qo‘shini', title: 'Xon' },
    { id: 'chagatai', regs: ['horse_archers', 'light_cavalry', 'spearmen', 'archers'], name: 'Chig‘atoy xonligi', title: 'Xon' },
    { id: 'khanate', regs: ['horse_archers', 'light_cavalry', 'spearmen'], name: 'Shimoliy xonlik', title: 'Xon' },
    { id: 'delhi', regs: ['war_elephant', 'spearmen', 'archers', 'heavy_cavalry'], name: 'Dehli sultonligi', title: 'Sulton' },
    { id: 'hre', regs: ['shield_infantry', 'crossbowmen', 'heavy_cavalry', 'spearmen'], name: 'Imperiya qo‘shini', title: 'Imperator' },
    { id: 'france', regs: ['heavy_cavalry', 'spearmen', 'crossbowmen', 'swordsmen'], name: 'Fransiya qirollik qo‘shini', title: 'Podshoh' },
    { id: 'england', regs: ['archers', 'archers', 'heavy_cavalry', 'swordsmen'], name: 'Angliya uzun kamonchilari', title: 'Podshoh' },
    { id: 'poland', regs: ['heavy_cavalry', 'light_cavalry', 'spearmen', 'crossbowmen'], name: 'Polsha-Litva lashkari', title: 'Podshoh' },
    { id: 'moscow', regs: ['spearmen', 'swordsmen', 'horse_archers', 'archers'], name: 'Moskva drujinasi', title: 'Knyaz' },
    { id: 'georgia', regs: ['heavy_cavalry', 'spearmen', 'archers'], name: 'Gruziya vassal lashkari', title: 'Podshoh' },
    { id: 'white', regs: ['horse_archers', 'light_cavalry', 'spearmen'], name: 'O‘q O‘rda qo‘shini', title: 'Xon' },
  ];

  for (const spec of initialArmiesSpec) {
    if (!provinces[spec.id]) continue;
    const aid = `army_${spec.id}_1`;
    armies[aid] = {
      id: aid,
      owner: spec.id,
      provinceId: spec.id,
      name: spec.name,
      commander: {
        id: `cmd_${spec.id}`,
        name: RULER_PROFILES[spec.id]?.ruler || factions[spec.id]?.name || spec.id,
        title: spec.title,
        attackBonus: 10,
        defenseBonus: 10,
        moraleAura: 10,
        logistics: 12,
        loyalty: 85,
        traits: [],
      },
      regiments: spec.regs.map((r) => makeRegiment(r, 22, 1)),
      movementLeft: 2,
      maxMovement: 2,
      supply: 90,
      formation: 'line',
      hasMoved: false,
      embarkedFleetId: null,
    };
  }

  // Starting fleets with STRICT dockSea theater isolation (V7.1 critical fix preserved!)
  fleets.fleet_timurid_caspian = {
    id: 'fleet_timurid_caspian',
    owner: 'timurid',
    name: 'Kaspiy eskadriyasi',
    seaZoneId: 'caspian',
    dockPortId: 'timurid',
    dockSea: 'caspian', // LANDLOCKED — CANNOT EXIT TO PERSIAN GULF
    ships: { galley: 3, warship: 1, transport: 2 },
    morale: 84,
    blockadingProvinceId: null,
    embarkedArmyId: null,
    movementLeft: 2,
  };

  fleets.fleet_timurid_gulf = {
    id: 'fleet_timurid_gulf',
    owner: 'timurid',
    name: 'Fors ko‘rfazi floti',
    seaZoneId: 'red_gulf',
    dockPortId: 'timurid',
    dockSea: 'red_gulf', // SEPARATE THEATER FROM CASPIAN
    ships: { galley: 2, warship: 2, transport: 1 },
    morale: 82,
    blockadingProvinceId: null,
    embarkedArmyId: null,
    movementLeft: 2,
  };

  fleets.fleet_ottoman_black = {
    id: 'fleet_ottoman_black',
    owner: 'ottoman',
    name: 'Qora dengiz floti',
    seaZoneId: 'black_sea',
    dockPortId: 'ottoman',
    dockSea: 'black_sea',
    ships: { galley: 3, warship: 1, transport: 1 },
    morale: 78,
    blockadingProvinceId: null,
    embarkedArmyId: null,
    movementLeft: 2,
  };

  fleets.fleet_venice_med = {
    id: 'fleet_venice_med',
    owner: 'venice',
    name: 'Venetsiya savdo-jang floti',
    seaZoneId: 'med_east',
    dockPortId: 'venice',
    dockSea: 'med_east',
    ships: { galley: 4, warship: 3, transport: 2 },
    morale: 90,
    blockadingProvinceId: null,
    embarkedArmyId: null,
    movementLeft: 2,
  };

  fleets.fleet_ming_east = {
    id: 'fleet_ming_east',
    owner: 'ming',
    name: 'Xitoy xazina floti',
    seaZoneId: 'east_china',
    dockPortId: 'ming',
    dockSea: 'east_china',
    ships: { galley: 3, warship: 4, transport: 3 },
    morale: 88,
    blockadingProvinceId: null,
    embarkedArmyId: null,
    movementLeft: 2,
  };

  return {
    schemaVersion: 'v8',
    turn: 1,
    year: 1404,
    month: 3,
    season: 'spring',
    playerFactionId: CORE_FACTION_ID,
    selectedProvinceId: 'timurid',
    selectedArmyId: 'army_timurid_main',
    selectedFleetId: null,
    plannedRoute: [],
    provinces,
    factions,
    armies,
    fleets,
    events: createInitialEvents(),
    activeEventId: null,
    lastNavalReport: null,
    lastBattleReport: null,
    gameResult: 'playing',
    notifications: [],
    migratedFrom: null,
  };
}

/** Multi-hop BFS route planner across adjacent land provinces. */
export function planLandRoute(state: CampaignState, fromId: string, toId: string): string[] {
  if (fromId === toId || !state.provinces[fromId] || !state.provinces[toId]) return [];
  const visited = new Set<string>([fromId]);
  const queue: string[][] = [[fromId]];
  while (queue.length > 0) {
    const path = queue.shift()!;
    const cur = path[path.length - 1];
    if (cur === toId) return path.slice(1);
    const prov = state.provinces[cur];
    if (!prov) continue;
    for (const next of prov.adj) {
      if (!visited.has(next) && state.provinces[next]) {
        visited.add(next);
        queue.push([...path, next]);
      }
    }
  }
  return [];
}

/** STRICT V7.1 fix: validates fleet sea-to-sea and port-to-sea transitions using dockSea! */
export function getAllowedFleetSeas(fleet: Fleet): string[] {
  // If docked in a port, fleet may ONLY leave into its original dockSea theater!
  if (fleet.dockPortId && fleet.dockSea) {
    const z = SEA_ZONES[fleet.dockSea];
    return z ? [z.id, ...z.adj] : [fleet.dockSea];
  }
  const cur = SEA_ZONES[fleet.seaZoneId];
  return cur ? [...cur.adj] : [];
}

export function sailFleet(
  state: CampaignState,
  fleetId: string,
  targetSeaId: string
): { ok: boolean; reason?: string; report?: NavalCombatReport } {
  const fleet = state.fleets[fleetId];
  if (!fleet) return { ok: false, reason: 'Fleet not found' };
  if (fleet.movementLeft <= 0) return { ok: false, reason: 'messages.noMovement' };

  const currentSea = fleet.dockPortId && fleet.dockSea ? fleet.dockSea : fleet.seaZoneId;
  if (currentSea === 'caspian' && targetSeaId !== 'caspian') {
    return { ok: false, reason: 'messages.invalidSeaMove' };
  }
  const seaObj = SEA_ZONES[currentSea];
  if (!seaObj) return { ok: false, reason: 'messages.invalidSeaMove' };

  // Direct dock exit only allowed into dockSea or its valid adjacent sea zones
  const valid =
    targetSeaId === currentSea ||
    (seaObj.adj || []).includes(targetSeaId);

  if (!valid) {
    return { ok: false, reason: 'messages.invalidSeaMove' };
  }

  fleet.seaZoneId = targetSeaId;
  fleet.dockPortId = null;
  fleet.dockSea = targetSeaId;
  fleet.blockadingProvinceId = null;
  fleet.movementLeft -= 1;

  // Check for hostile fleet in target sea zone
  const enemyFleet = Object.values(state.fleets).find(
    (f) => f.id !== fleet.id && f.owner !== fleet.owner && f.seaZoneId === targetSeaId && !f.dockPortId
  );

  if (enemyFleet) {
    const rel = state.factions[fleet.owner]?.relations[enemyFleet.owner]?.status;
    if (rel === 'war') {
      const report = resolveNavalCombat(state, fleet, enemyFleet);
      state.lastNavalReport = report;
      return { ok: true, report };
    }
  }

  return { ok: true };
}

export function dockFleet(state: CampaignState, fleetId: string, portProvinceId: string): boolean {
  const fleet = state.fleets[fleetId];
  const prov = state.provinces[portProvinceId];
  if (!fleet || !prov || !prov.hasPort) return false;
  const sea = SEA_ZONES[fleet.seaZoneId];
  if (!sea || !sea.ports.includes(portProvinceId)) return false;

  fleet.dockPortId = portProvinceId;
  // Critical V7.1 fix: lock dockSea to the exact sea zone from which it entered!
  fleet.dockSea = fleet.seaZoneId;
  fleet.blockadingProvinceId = null;
  return true;
}

export function buildShip(state: CampaignState, fleetId: string, shipClass: ShipClass): boolean {
  const fleet = state.fleets[fleetId];
  if (!fleet) return false;
  const faction = state.factions[fleet.owner];
  if (!faction) return false;
  const costs: Record<ShipClass, number> = { galley: 10, warship: 20, transport: 12 };
  const cost = costs[shipClass];
  if (faction.gold < cost) return false;
  faction.gold -= cost;
  fleet.ships[shipClass] = (fleet.ships[shipClass] || 0) + 1;
  return true;
}

export function embarkArmy(
  state: CampaignState,
  fleetId: string,
  armyId: string
): { ok: boolean; reason?: string } {
  const fleet = state.fleets[fleetId];
  const army = state.armies[armyId];
  if (!fleet || !army || fleet.owner !== army.owner) return { ok: false, reason: 'Invalid fleet or army' };
  if (fleet.embarkedArmyId) return { ok: false, reason: 'Fleet already carrying an army' };
  if ((fleet.ships.transport || 0) <= 0) return { ok: false, reason: 'No transport ships available' };

  const activeSea = fleet.dockPortId && fleet.dockSea ? fleet.dockSea : fleet.seaZoneId;
  const sea = SEA_ZONES[activeSea];
  if (!sea || !sea.ports.includes(army.provinceId)) {
    return { ok: false, reason: 'Army must be in a port connected to this sea theater' };
  }

  fleet.embarkedArmyId = army.id;
  army.embarkedFleetId = fleet.id;
  return { ok: true };
}

export function disembarkArmy(
  state: CampaignState,
  fleetId: string,
  targetProvinceId: string
): { ok: boolean; battleTriggered?: boolean; reason?: string } {
  const fleet = state.fleets[fleetId];
  if (!fleet || !fleet.embarkedArmyId) return { ok: false, reason: 'No embarked army' };
  const army = state.armies[fleet.embarkedArmyId];
  const prov = state.provinces[targetProvinceId];
  if (!army || !prov) return { ok: false, reason: 'Target province not found' };

  const activeSea = fleet.dockPortId && fleet.dockSea ? fleet.dockSea : fleet.seaZoneId;
  const sea = SEA_ZONES[activeSea];
  // Strict dockSea enforcement: cannot disembark into a port outside the fleet's actual sea theater!
  if (!sea || !sea.ports.includes(targetProvinceId)) {
    return { ok: false, reason: 'messages.invalidSeaMove' };
  }

  fleet.embarkedArmyId = null;
  army.embarkedFleetId = null;
  army.provinceId = targetProvinceId;
  army.movementLeft = Math.max(0, army.movementLeft - 1);

  if (prov.owner !== army.owner) {
    setDiplomacy(state, army.owner, prov.owner, 'war');
    return { ok: true, battleTriggered: true };
  }
  return { ok: true, battleTriggered: false };
}

export function resolveNavalCombat(state: CampaignState, att: Fleet, def: Fleet): NavalCombatReport {
  const power = (f: Fleet) => {
    const tech = state.factions[f.owner]?.techLevels.shipbuilding || 0;
    const base = f.ships.galley * 8 + f.ships.warship * 18 + f.ships.transport * 2;
    return base * (1 + tech * 0.14) * (0.75 + f.morale / 400);
  };
  const ap = power(att);
  const dp = power(def);
  const attackerWon = ap >= dp;

  const lossRatioAtt = attackerWon ? Math.min(0.4, (dp / Math.max(1, ap)) * 0.35) : Math.min(0.75, 0.45 + Math.random() * 0.2);
  const lossRatioDef = attackerWon ? Math.min(0.75, 0.45 + Math.random() * 0.2) : Math.min(0.4, (ap / Math.max(1, dp)) * 0.35);

  const applyLoss = (f: Fleet, ratio: number): Record<ShipClass, number> => {
    const losses: Record<ShipClass, number> = { galley: 0, warship: 0, transport: 0 };
    (['galley', 'warship', 'transport'] as ShipClass[]).forEach((k) => {
      const l = Math.min(f.ships[k], Math.round(f.ships[k] * ratio));
      losses[k] = l;
      f.ships[k] = Math.max(0, f.ships[k] - l);
    });
    return losses;
  };

  const aLoss = applyLoss(att, lossRatioAtt);
  const dLoss = applyLoss(def, lossRatioDef);
  att.morale = Math.max(10, Math.min(100, att.morale + (attackerWon ? 10 : -22)));
  def.morale = Math.max(10, Math.min(100, def.morale + (attackerWon ? -22 : 10)));

  return {
    seaZoneId: att.seaZoneId,
    seaZoneName: SEA_ZONES[att.seaZoneId]?.name || att.seaZoneId,
    attackerFaction: state.factions[att.owner]?.name || att.owner,
    defenderFaction: state.factions[def.owner]?.name || def.owner,
    winner: attackerWon ? 'attacker' : 'defender',
    attackerLosses: aLoss,
    defenderLosses: dLoss,
    moraleImpact: attackerWon ? 10 : -22,
    summary: attackerWon ? `${att.name} g‘alaba qozondi` : `${def.name} ustun keldi`,
  };
}

export function constructBuilding(state: CampaignState, provinceId: string, building: BuildingType): boolean {
  const prov = state.provinces[provinceId];
  if (!prov) return false;
  const faction = state.factions[prov.owner];
  const def = BUILDING_DEFS[building];
  if (!faction || !def) return false;
  const curLvl = prov.buildings[building] || 0;
  if (curLvl >= def.maxLevel) return false;
  if (building === 'harbor' && !prov.hasPort) return false;
  const cost = def.goldCost + curLvl * 8;
  if (faction.gold < cost) return false;

  faction.gold -= cost;
  prov.buildings[building] = curLvl + 1;
  if (building === 'castle' || building === 'watchtower') {
    prov.fortLevel = Math.min(4, (prov.buildings.castle || 1));
    prov.maxWallHp += def.wallBonus;
    prov.wallHp = Math.min(prov.maxWallHp, prov.wallHp + def.wallBonus);
    prov.maxGateHp += Math.round(def.wallBonus * 0.6);
    prov.gateHp = Math.min(prov.maxGateHp, prov.gateHp + Math.round(def.wallBonus * 0.6));
  }
  return true;
}

export function recruitRegiment(state: CampaignState, armyId: string, unitType: UnitClass): { ok: boolean; reason?: string } {
  const army = state.armies[armyId];
  if (!army) return { ok: false };
  const faction = state.factions[army.owner];
  const prov = state.provinces[army.provinceId];
  const def = UNIT_DEFS[unitType];
  if (!faction || !prov || !def) return { ok: false };
  if (prov.owner !== army.owner) return { ok: false };
  if (faction.gold < def.recruitGold) return { ok: false, reason: 'messages.noGold' };
  if (def.reqTech && (faction.techLevels[def.reqTech] || 0) < 1) return { ok: false };
  if (army.regiments.length >= 18) return { ok: false };

  faction.gold -= def.recruitGold;
  const equip = Math.min(3, 1 + Math.floor((faction.techLevels.armor || 0) / 2));
  army.regiments.push(makeRegiment(unitType, 12 + (faction.techLevels.military_org || 0) * 6, equip));
  return { ok: true };
}

export function moveArmyOneStep(
  state: CampaignState,
  armyId: string,
  targetProvinceId: string
): { moved: boolean; battleTriggered: boolean; defenderProvinceId?: string; reason?: string } {
  const army = state.armies[armyId];
  const target = state.provinces[targetProvinceId];
  const origin = army ? state.provinces[army.provinceId] : null;
  if (!army || !target || !origin) return { moved: false, battleTriggered: false };
  if (!origin.adj.includes(targetProvinceId)) return { moved: false, battleTriggered: false };

  const moveCost = target.biome === 'mountain' ? 2 : 1;
  if (army.movementLeft < moveCost && army.movementLeft <= 0) {
    return { moved: false, battleTriggered: false, reason: 'messages.noMovement' };
  }

  // Friendly movement
  if (target.owner === army.owner || state.factions[army.owner]?.relations[target.owner]?.status === 'vassal') {
    army.provinceId = targetProvinceId;
    army.movementLeft = Math.max(0, army.movementLeft - moveCost);
    army.hasMoved = true;
    return { moved: true, battleTriggered: false };
  }

  // Hostile movement -> declare war if not yet at war, trigger Level 4 tactical battle!
  const rel = state.factions[army.owner]?.relations[target.owner];
  if (rel && rel.status !== 'war') {
    setDiplomacy(state, army.owner, target.owner, 'war');
  }
  army.movementLeft = Math.max(0, army.movementLeft - moveCost);
  army.hasMoved = true;
  return { moved: true, battleTriggered: true, defenderProvinceId: targetProvinceId };
}

export function setDiplomacy(
  state: CampaignState,
  factionA: string,
  factionB: string,
  status: DiplomaticStatus
): void {
  const a = state.factions[factionA];
  const b = state.factions[factionB];
  if (!a || !b) return;
  const prevStatus = a.relations[factionB]?.status;
  const scoreDelta =
    status === 'war' ? -60 : status === 'alliance' ? 50 : status === 'vassal' ? 45 : status === 'peace' ? 15 : 0;
  const score = Math.max(-100, Math.min(100, (a.relations[factionB]?.score || 0) + scoreDelta));
  a.relations[factionB] = { status, score, truceUntilTurn: status === 'truce' ? state.turn + 4 : 0 };
  b.relations[factionA] = {
    status: status === 'vassal' ? 'overlord' : status === 'overlord' ? 'vassal' : status,
    score,
    truceUntilTurn: status === 'truce' ? state.turn + 4 : 0,
  };
  if (status === 'war' && prevStatus !== 'war') {
    const repPenalty = prevStatus === 'truce' || prevStatus === 'alliance' ? 14 : 6;
    a.reputation = Math.max(0, (a.reputation ?? 65) - repPenalty);
  } else if (status === 'peace' && prevStatus === 'war') {
    a.reputation = Math.min(100, (a.reputation ?? 65) + 4);
  } else if (status === 'alliance' && prevStatus !== 'alliance') {
    a.reputation = Math.min(100, (a.reputation ?? 65) + 5);
  }
  if (status === 'vassal') {
    b.overlord = factionA;
    for (const p of Object.values(state.provinces)) {
      if (p.owner === factionB) p.overlord = factionA;
    }
  } else if (status === 'war' && b.overlord === factionA) {
    b.overlord = null;
    for (const p of Object.values(state.provinces)) {
      if (p.owner === factionB && p.overlord === factionA) p.overlord = null;
    }
  }
}

export function releaseVassal(state: CampaignState, overlordId: string, vassalId: string): boolean {
  const overlord = state.factions[overlordId];
  const vassal = state.factions[vassalId];
  if (!overlord || !vassal || vassal.overlord !== overlordId) return false;
  vassal.overlord = null;
  for (const p of Object.values(state.provinces)) {
    if (p.owner === vassalId && p.overlord === overlordId) p.overlord = null;
  }
  setDiplomacy(state, overlordId, vassalId, 'peace');
  overlord.reputation = Math.min(100, (overlord.reputation ?? 65) + 8);
  if (overlord.relations[vassalId]) {
    overlord.relations[vassalId].score = Math.min(100, overlord.relations[vassalId].score + 20);
  }
  if (vassal.relations[overlordId]) {
    vassal.relations[overlordId].score = Math.min(100, vassal.relations[overlordId].score + 20);
  }
  return true;
}

export function sendDiplomaticGift(state: CampaignState, fromId: string, toId: string, gold = 15): boolean {
  const a = state.factions[fromId];
  const b = state.factions[toId];
  if (!a || !b || a.gold < gold) return false;
  a.gold -= gold;
  b.gold += gold;
  a.reputation = Math.min(100, (a.reputation ?? 65) + 3);
  if (a.relations[toId]) a.relations[toId].score = Math.min(100, a.relations[toId].score + 24);
  if (b.relations[fromId]) b.relations[fromId].score = Math.min(100, b.relations[fromId].score + 24);
  return true;
}

// === V10 STATE MANAGEMENT & EXPANDED DIPLOMACY ===

export function assignGovernor(
  state: CampaignState,
  provinceId: string,
  name: string,
  focus: 'tax' | 'food' | 'defense' | 'order'
): boolean {
  const prov = state.provinces[provinceId];
  if (!prov) return false;
  prov.governorName = name.trim() || 'Hokim';
  prov.governorFocus = focus;
  prov.loyalty = Math.min(100, prov.loyalty + 2);
  return true;
}

export function proposeTradePact(state: CampaignState, fromId: string, toId: string): boolean {
  const a = state.factions[fromId];
  const b = state.factions[toId];
  if (!a || !b || !a.relations[toId] || a.relations[toId].status === 'war') return false;
  if (a.relations[toId].score < -15 && !b.isNeutral) return false;
  a.relations[toId].tradePact = true;
  if (b.relations[fromId]) b.relations[fromId].tradePact = true;
  a.relations[toId].score = Math.min(100, a.relations[toId].score + 12);
  if (b.relations[fromId]) b.relations[fromId].score = Math.min(100, b.relations[fromId].score + 12);
  return true;
}

export function signNonAggression(state: CampaignState, fromId: string, toId: string): boolean {
  const a = state.factions[fromId];
  const b = state.factions[toId];
  if (!a || !b || !a.relations[toId] || a.relations[toId].status === 'war') return false;
  if (a.relations[toId].score < -25) return false;
  const until = state.turn + 6;
  a.relations[toId].nonAggressionUntilTurn = until;
  if (b.relations[fromId]) b.relations[fromId].nonAggressionUntilTurn = until;
  a.reputation = Math.min(100, (a.reputation ?? 65) + 2);
  return true;
}

export function demandTributary(state: CampaignState, fromId: string, toId: string): { accepted: boolean } {
  const a = state.factions[fromId];
  const b = state.factions[toId];
  if (!a || !b || !a.relations[toId]) return { accepted: false };
  const myPow = Math.max(1, getFactionTotalManpower(state, fromId));
  const theirPow = Math.max(1, getFactionTotalManpower(state, toId));
  if (myPow >= theirPow * 1.65) {
    a.relations[toId].tributary = true;
    a.relations[toId].status = 'truce';
    a.relations[toId].truceUntilTurn = state.turn + 6;
    if (b.relations[fromId]) {
      b.relations[fromId].status = 'truce';
      b.relations[fromId].truceUntilTurn = state.turn + 6;
    }
    a.gold += 14;
    b.gold = Math.max(0, b.gold - 14);
    a.prestige += 6;
    return { accepted: true };
  }
  a.relations[toId].score = Math.max(-100, a.relations[toId].score - 18);
  return { accepted: false };
}

export function offerPeaceTreaty(state: CampaignState, fromId: string, toId: string): { accepted: boolean } {
  const a = state.factions[fromId];
  const b = state.factions[toId];
  if (!a || !b || a.relations[toId]?.status !== 'war') return { accepted: false };
  const theirEx = b.warExhaustion ?? 0;
  const myPow = Math.max(1, getFactionTotalManpower(state, fromId));
  const theirPow = Math.max(1, getFactionTotalManpower(state, toId));
  const accepted = theirEx >= 18 || myPow >= theirPow * 0.9 || a.gold >= 18;
  if (accepted) {
    setDiplomacy(state, fromId, toId, 'truce');
    a.warExhaustion = Math.max(0, (a.warExhaustion ?? 0) - 10);
    b.warExhaustion = Math.max(0, (b.warExhaustion ?? 0) - 10);
    return { accepted: true };
  }
  return { accepted: false };
}

export function startResearch(state: CampaignState, factionId: string, techId: string): boolean {
  const f = state.factions[factionId];
  const t = TECH_TREE.find((x) => x.id === techId);
  if (!f || !t) return false;
  if ((f.techLevels[techId] || 0) >= t.max) return false;
  if (t.reqTech && (f.techLevels[t.reqTech] || 0) < 1) return false;
  f.activeTechId = techId;
  return true;
}

export function resolveEventOption(state: CampaignState, eventId: string, optionId: string): void {
  const ev = state.events.find((e) => e.id === eventId);
  if (!ev) return;
  const opt = ev.options.find((o) => o.id === optionId);
  if (!opt) return;
  const player = state.factions[state.playerFactionId];
  if (player) {
    if (opt.goldDelta) player.gold = Math.max(0, player.gold + opt.goldDelta);
    if (opt.foodDelta) player.food = Math.max(0, player.food + opt.foodDelta);
    if (opt.stabilityDelta) player.stability = Math.max(10, Math.min(100, player.stability + opt.stabilityDelta));
    if (opt.prestigeDelta) player.prestige = Math.max(0, player.prestige + opt.prestigeDelta);
    if (opt.spawnReinforcements) {
      const main = Object.values(state.armies).find((a) => a.owner === player.id);
      if (main) {
        main.regiments.push(makeRegiment('horse_archers', 40, 2));
        main.regiments.push(makeRegiment('heavy_cavalry', 38, 2));
      }
    }
    if (opt.releaseVassals) {
      for (const f of Object.values(state.factions)) {
        if (f.overlord === player.id) {
          f.overlord = null;
          setDiplomacy(state, player.id, f.id, 'peace');
        }
      }
    }
  }
  ev.fired = true;
  state.activeEventId = null;
}

export function applyBattleReport(state: CampaignState, battle: BattleState, report: BattleReport): void {
  const attArmy = state.armies[battle.attackerArmyId];
  const defArmy = battle.defenderArmyId ? state.armies[battle.defenderArmyId] : null;
  const prov = state.provinces[battle.provinceId];

  if (attArmy) {
    const aliveMap = new Map<string, { count: number; morale: number; fatigue: number }>();
    for (const u of battle.units) {
      if (u.side === 'attacker') {
        aliveMap.set(u.regimentId, { count: Math.round(u.count), morale: u.morale, fatigue: u.fatigue });
      }
    }
    attArmy.regiments = attArmy.regiments
      .map((r) => {
        const res = aliveMap.get(r.id);
        if (!res || res.count <= 0) return null;
        return {
          ...r,
          count: res.count,
          morale: Math.max(25, Math.round(res.morale)),
          fatigue: Math.round(res.fatigue * 0.4),
          experience: Math.min(100, r.experience + (report.winner === 'attacker' ? 14 : 6)),
        };
      })
      .filter((r): r is Regiment => r !== null);

    if (attArmy.regiments.length === 0) {
      delete state.armies[attArmy.id];
    } else if (report.capturedProvince) {
      attArmy.provinceId = battle.provinceId;
    }
  }

  if (defArmy) {
    const aliveMap = new Map<string, { count: number; morale: number }>();
    for (const u of battle.units) {
      if (u.side === 'defender') {
        aliveMap.set(u.regimentId, { count: Math.round(u.count), morale: u.morale });
      }
    }
    defArmy.regiments = defArmy.regiments
      .map((r) => {
        const res = aliveMap.get(r.id);
        if (!res || res.count <= 0) return null;
        return {
          ...r,
          count: res.count,
          morale: Math.max(20, Math.round(res.morale)),
          experience: Math.min(100, r.experience + (report.winner === 'defender' ? 12 : 4)),
        };
      })
      .filter((r): r is Regiment => r !== null);
    if (defArmy.regiments.length === 0) {
      delete state.armies[defArmy.id];
    } else if (report.capturedProvince) {
      // Retreat surviving defenders to an adjacent friendly province if available
      const escape = prov?.adj.find((nid) => state.provinces[nid]?.owner === defArmy.owner);
      if (escape) defArmy.provinceId = escape;
      else delete state.armies[defArmy.id];
    }
  }

  if (prov) {
    prov.wallHp = Math.max(0, Math.round(battle.wallHp));
    prov.gateHp = Math.max(0, Math.round(battle.gateHp));
    if (report.capturedProvince) {
      const oldOwner = prov.owner;
      prov.owner = battle.attackerFaction;
      prov.garrisonStrength = 260;
      prov.loyalty = 58;
      prov.siegedBy = null;
      prov.siegeTurns = 0;
      const attFac = state.factions[battle.attackerFaction];
      if (attFac) {
        attFac.gold += report.lootGold;
        attFac.prestige += 8;
      }
      if (getFactionProvinceCount(state, oldOwner) === 0 && state.factions[oldOwner]) {
        state.factions[oldOwner].eliminated = true;
      }
    } else {
      prov.garrisonStrength = Math.max(80, Math.round(prov.garrisonStrength * 0.72));
    }
  }

  state.lastBattleReport = report;
  checkVictoryConditions(state);
}

export function checkVictoryConditions(state: CampaignState): void {
  const playerCount = getFactionProvinceCount(state, state.playerFactionId);
  if (playerCount === 0) {
    state.gameResult = 'defeat';
  } else if (playerCount >= WIN_PROVINCES) {
    state.gameResult = 'victory';
  }
}

export function advanceCampaignTurn(state: CampaignState, settings: SettingsState): void {
  state.turn += 1;
  state.month += settings.turnIntervalMonths;
  while (state.month > 12) {
    state.month -= 12;
    state.year += 1;
  }
  state.season = getSeasonForMonth(state.month);

  // 1. Economic, prosperity, medicine, astronomy, rebellion & research cycle (1:1 parity with getEconomyBreakdown!)
  for (const faction of Object.values(state.factions)) {
    if (faction.eliminated) continue;
    const econ = getEconomyBreakdown(state, faction.id);
    const goldNet = econ.netGold;
    const foodNet = econ.netFood;
    const medLvl = faction.techLevels.medicine || 0;
    const astroLvl = faction.techLevels.astronomy || 0;
    let sciGain = 5 + astroLvl * 4;

    const atWarWithAny = Object.values(faction.relations).some((r) => r.status === 'war');
    faction.warExhaustion = Math.max(
      0,
      Math.min(100, (faction.warExhaustion ?? 0) + (atWarWithAny ? 3 : -4))
    );

    // Collect tributary gold from forced tributaries
    for (const [otherId, rel] of Object.entries(faction.relations)) {
      if (rel.tributary && state.factions[otherId] && !state.factions[otherId].eliminated) {
        const trib = Math.min(4, state.factions[otherId].gold);
        state.factions[otherId].gold -= trib;
        faction.gold += trib;
      }
    }

    for (const p of Object.values(state.provinces)) {
      if (p.owner !== faction.id) continue;
      sciGain += 1;

      const hostileAdjacent = p.adj.some((nid) => {
        const nb = state.provinces[nid];
        return nb && nb.owner !== faction.id && faction.relations[nb.owner]?.status === 'war' && Object.values(state.armies).some((a) => a.provinceId === nid && a.owner === nb.owner);
      });
      const seaBlockaded = Object.values(state.fleets).some(
        (fl) => fl.blockadingProvinceId === p.id && fl.owner !== faction.id && faction.relations[fl.owner]?.status === 'war'
      );

      if (p.siegedBy || (seaBlockaded && p.hasPort)) {
        p.siegeTurns = Math.min(12, (p.siegeTurns || 0) + 1);
        const siegeLoss = Math.max(18, (seaBlockaded ? 48 : 32) - medLvl * 6);
        p.garrisonStrength = Math.max(40, p.garrisonStrength - siegeLoss);
        p.wallHp = Math.max(0, p.wallHp - 18);
        p.loyalty = Math.max(10, p.loyalty - 2);
        p.prosperity = Math.max(15, (p.prosperity ?? 65) - 4);
      } else {
        if (p.siegeTurns > 0 && !hostileAdjacent) p.siegeTurns = Math.max(0, p.siegeTurns - 1);
        const defBonus = p.governorFocus === 'defense' ? 16 : 0;
        if (p.wallHp < p.maxWallHp) p.wallHp = Math.min(p.maxWallHp, p.wallHp + 30 + defBonus);
        if (p.gateHp < p.maxGateHp) p.gateHp = Math.min(p.maxGateHp, p.gateHp + 24 + Math.round(defBonus * 0.6));
        if (p.garrisonStrength < 480 + p.fortLevel * 140) p.garrisonStrength += 40 + defBonus;
        p.prosperity = Math.min(100, (p.prosperity ?? 65) + (p.taxLevel === 'low' ? 3 : p.taxLevel === 'high' ? -1 : 1));
        if (p.prosperity > 65 && faction.food > 20) {
          p.population += Math.max(1, Math.round(p.population * (0.01 + medLvl * 0.004)));
        }
      }

      if (p.governorFocus === 'order') p.loyalty = Math.min(100, p.loyalty + 2);
      if (p.taxLevel === 'high') p.loyalty = Math.max(12, p.loyalty - 3);
      else if (p.taxLevel === 'low') p.loyalty = Math.min(100, p.loyalty + 3);

      // Rebellion risk if loyalty collapses under war exhaustion / taxation
      if (p.loyalty < 30 && !p.isCapital && (faction.warExhaustion ?? 0) > 20) {
        p.garrisonStrength = Math.max(60, Math.round(p.garrisonStrength * 0.8));
        p.prosperity = Math.max(20, (p.prosperity ?? 65) - 6);
        faction.stability = Math.max(10, faction.stability - 2);
      }
    }

    // Army upkeep, replenishment (Medicine bonus), & winter/desert attrition
    for (const a of Object.values(state.armies)) {
      if (a.owner !== faction.id) continue;
      for (const r of a.regiments) {
        const p = state.provinces[a.provinceId];
        if (p && p.owner === faction.id && r.count < r.maxCount) {
          const repRate = 0.08 + medLvl * 0.035;
          r.count = Math.min(r.maxCount, r.count + Math.round(r.maxCount * repRate));
        }
        r.fatigue = Math.max(0, r.fatigue - 25);
        r.morale = Math.min(100, r.morale + 10);
      }
      a.movementLeft = a.maxMovement + ((faction.techLevels.roads || 0) >= 1 ? 1 : 0);
      a.hasMoved = false;

      const p = state.provinces[a.provinceId];
      const harshWinter = state.season === 'winter' && (p?.biome === 'steppe' || p?.biome === 'mountain' || p?.biome === 'highland');
      if (harshWinter || faction.food <= 0) {
        a.supply = Math.max(20, a.supply - Math.max(4, 12 - astroLvl * 2));
        const retention = Math.min(0.99, 0.94 + medLvl * 0.02);
        for (const r of a.regiments) {
          r.count = Math.max(10, Math.round(r.count * retention));
        }
      } else {
        a.supply = Math.min(100, a.supply + 15 + astroLvl * 4);
      }
    }

    // Fleet refresh
    for (const fl of Object.values(state.fleets)) {
      if (fl.owner !== faction.id) continue;
      fl.movementLeft = 2 + (faction.techLevels.navigation || 0);
      fl.morale = Math.min(100, fl.morale + 8);
    }

    faction.gold = Math.max(0, Math.round(faction.gold + goldNet));
    faction.food = Math.max(0, Math.round(faction.food + foodNet));
    faction.sciencePoints += sciGain;

    // Advance active research
    if (faction.activeTechId) {
      const tech = TECH_TREE.find((t) => t.id === faction.activeTechId);
      const curLvl = faction.techLevels[faction.activeTechId] || 0;
      if (tech && curLvl < tech.max) {
        faction.techProgress += sciGain;
        const needed = tech.spCost * (curLvl + 1);
        if (faction.techProgress >= needed) {
          faction.techProgress -= needed;
          faction.techLevels[tech.id] = curLvl + 1;
          if (faction.techLevels[tech.id] >= tech.max) {
            faction.activeTechId = null;
          }
          if (faction.isPlayer) {
            state.notifications.push(`messages.researchDone`);
          }
        }
      }
    }
  }

  // 2. Anti-snowball, Doctrine-aware AI turn (builds economy, researches tech, defends capital, seeks peace when losing)
  const aiDiffBonus = settings.difficulty === 'hard' ? 1.25 : settings.difficulty === 'easy' ? 0.75 : 1.0;
  for (const faction of Object.values(state.factions)) {
    if (faction.isPlayer || faction.isNeutral || faction.eliminated) continue;
    const myProvs = Object.values(state.provinces).filter((p) => p.owner === faction.id);
    if (myProvs.length === 0) continue;

    const isSteppe = ['golden', 'white', 'chagatai', 'khanate'].includes(faction.id);
    const isFeudal = ['france', 'england', 'hre', 'poland', 'hungary', 'castile'].includes(faction.id);

    // Choose a valid research tech if idle
    if (!faction.activeTechId) {
      const avail = TECH_TREE.filter((t) => (faction.techLevels[t.id] || 0) < t.max && (!t.reqTech || (faction.techLevels[t.reqTech] || 0) >= 1));
      if (avail.length > 0) {
        faction.activeTechId = avail[Math.floor(Math.random() * Math.min(4, avail.length))].id;
      }
    }

    // Economic & capital infrastructure priority
    if (faction.gold >= 26 && Math.random() < 0.45 * aiDiffBonus) {
      const cap = myProvs.find((p) => p.isCapital) || myProvs[0];
      const preferred: BuildingType = isSteppe
        ? (cap.buildings.stables ? 'granary' : 'stables')
        : isFeudal
          ? (cap.buildings.castle ? 'barracks' : 'castle')
          : (cap.buildings.market ? 'granary' : 'market');
      constructBuilding(state, cap.id, preferred);
    }

    // Recruit troops & defend capital against threats
    const myArmies = Object.values(state.armies).filter((a) => a.owner === faction.id);
    if (myArmies.length > 0 && faction.gold >= 16 && myArmies[0].regiments.length < 12) {
      const choice: UnitClass = isSteppe
        ? (Math.random() < 0.7 ? 'horse_archers' : 'light_cavalry')
        : isFeudal
          ? (Math.random() < 0.5 ? 'heavy_cavalry' : 'shield_infantry')
          : (Math.random() < 0.45 ? 'crossbowmen' : 'spearmen');
      recruitRegiment(state, myArmies[0].id, choice);
    }

    // Anti-snowball diplomacy: seek truce if losing badly with high war exhaustion
    if ((faction.warExhaustion ?? 0) >= 35) {
      for (const [enemyId, rel] of Object.entries(faction.relations)) {
        if (rel.status === 'war' && enemyId !== state.playerFactionId) {
          const myPow = getFactionTotalManpower(state, faction.id);
          const ePow = getFactionTotalManpower(state, enemyId);
          if (myPow < ePow * 0.7) {
            setDiplomacy(state, faction.id, enemyId, 'truce');
          }
        }
      }
    }

    // Opportunistic trade pact with peaceful neighbor
    if (Math.random() < 0.08) {
      const neighbor = myProvs[0].adj
        .map((id) => state.provinces[id]?.owner)
        .find((oid) => oid && oid !== faction.id && faction.relations[oid]?.status === 'peace' && !faction.relations[oid]?.tradePact);
      if (neighbor) proposeTradePact(state, faction.id, neighbor);
    }
  }

  // 3. Fire 1405 Otrar Timurid Succession Crisis event
  for (const ev of state.events) {
    if (!ev.fired && (state.year >= ev.year || state.turn >= ev.turnMin)) {
      state.activeEventId = ev.id;
      break;
    }
  }

  state.plannedRoute = [];
  checkVictoryConditions(state);
}
