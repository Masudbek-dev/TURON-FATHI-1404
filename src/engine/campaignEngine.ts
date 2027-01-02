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
import { EMPIRE_CAPITALS, getInternalProvincesForRegion } from '../data/internalProvinces';
import type {
  Army,
  BattleReport,
  BattleState,
  BuildingType,
  CampaignLogEntry,
  CampaignObjective,
  CampaignState,
  DiplomaticStatus,
  EconomyBreakdown,
  FactionState,
  Fleet,
  GovernorProfile,
  IntelligenceEntry,
  NavalCombatReport,
  PeaceTermType,
  ProvinceState,
  Regiment,
  Season,
  SettingsState,
  ShipClass,
  UnitClass,
} from '../types/game';

export const GOVERNOR_TRAITS: Record<
  GovernorProfile['traitId'],
  { stewardship: number; foodBonus: number; military: number; loyaltyBonus: number }
> = {
  treasurer: { stewardship: 3, foodBonus: 0, military: 0, loyaltyBonus: 1 },
  marshal: { stewardship: 0, foodBonus: 0, military: 3, loyaltyBonus: 0 },
  agronomist: { stewardship: 1, foodBonus: 3, military: 0, loyaltyBonus: 1 },
  sage: { stewardship: 1, foodBonus: 1, military: 0, loyaltyBonus: 3 },
  corrupt: { stewardship: -2, foodBonus: -1, military: 0, loyaltyBonus: -2 },
  harsh: { stewardship: 2, foodBonus: 0, military: 2, loyaltyBonus: -3 },
};

export function pushCampaignLog(
  state: CampaignState,
  category: CampaignLogEntry['category'],
  text: string
): void {
  if (!state.eventLog) state.eventLog = [];
  state.eventLog.unshift({
    turn: state.turn,
    year: state.year,
    season: state.season,
    category,
    text,
  });
  if (state.eventLog.length > 36) state.eventLog.pop();
}

let idCounter = 1;
export function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${idCounter}_${Math.random().toString(36).slice(2, 6)}`;
}

export function getEconomyBreakdown(state: CampaignState, factionId: string): EconomyBreakdown {
  const faction = state.factions[factionId];
  if (!faction) {
    return {
      grossTax: 0,
      tradeBonus: 0,
      foodProduced: 0,
      foodConsumed: 0,
      armyUpkeep: 0,
      netGold: 0,
      netFood: 0,
      connectedTradeRoutes: 0,
      occupationLossGold: 0,
      seasonModLabel: '0%',
      warExhaustionPenalty: 0,
    };
  }
  const irrBonus = 1 + (faction.techLevels.irrigation || 0) * 0.14;
  const admBonus = 1 + (faction.techLevels.administration || 0) * 0.12;
  const roadBonus = faction.techLevels.roads || 0;
  const charterMult = 1 + (faction.techLevels.silk_road_charters || 0) * 0.22;
  const seasonFoodMult =
    state.season === 'summer' ? 1.12 : state.season === 'autumn' ? 1.08 : state.season === 'winter' ? 0.82 : 1.0;
  const seasonTradeMult =
    state.season === 'autumn' ? 1.1 : state.season === 'spring' ? 1.05 : state.season === 'winter' ? 0.9 : 1.0;
  const seasonModLabel =
    state.season === 'summer' ? '+12% food' : state.season === 'autumn' ? '+10% trade' : state.season === 'winter' ? '-18% food' : '+5% trade';

  let grossTax = 0;
  let tradeBonus = 0;
  let foodProduced = 0;
  let connectedTradeRoutes = 0;
  let occupationLossGold = 0;

  for (const p of Object.values(state.provinces)) {
    if (p.owner !== factionId) continue;
    const taxMult = p.taxLevel === 'high' ? 1.35 : p.taxLevel === 'low' ? 0.75 : 1.0;
    const prospMult = 0.75 + Math.min(100, p.prosperity ?? 65) / 200; // 0.75..1.25
    const gov = p.governor;
    const govTaxMult = (p.governorFocus === 'tax' ? 1.18 : 1.0) * (1 + (gov?.stewardship ?? 0) * 0.04);
    const govFoodMult = (p.governorFocus === 'food' ? 1.2 : 1.0) * (1 + (gov?.foodBonus ?? 0) * 0.05);
    const occupiedMult = p.occupiedBy && p.occupiedBy !== factionId ? 0.45 : 1.0;
    const bGold = (p.buildings.market || 0) * 6 + (p.buildings.harbor || 0) * 4;
    const bFood = (p.buildings.granary || 0) * 8 + (p.buildings.harbor || 0) * 3;
    const fullTax = (p.goldYield + bGold) * taxMult * admBonus * prospMult * govTaxMult;
    grossTax += fullTax * occupiedMult;
    if (occupiedMult < 1) {
      occupationLossGold += fullTax * (1 - occupiedMult);
    }
    foodProduced += (p.foodYield + bFood) * irrBonus * govFoodMult * seasonFoodMult * occupiedMult;

    // Trade route bonus from adjacent friendly/allied/vassal/trade-pact/military-access provinces
    for (const adjId of p.adj) {
      const nb = state.provinces[adjId];
      if (!nb) continue;
      const rel = faction.relations[nb.owner];
      if (
        nb.owner === factionId ||
        rel?.status === 'alliance' ||
        rel?.status === 'vassal' ||
        rel?.tradePact ||
        rel?.militaryAccess
      ) {
        connectedTradeRoutes += 1;
        tradeBonus +=
          (0.6 + (p.buildings.market || 0) * 0.4 + roadBonus * 0.35 + (rel?.tradePact ? 0.55 : 0)) *
          charterMult *
          seasonTradeMult *
          occupiedMult;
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

  const warExhaustionPenalty = Math.round(grossTax * Math.min(0.28, (faction.warExhaustion ?? 0) * 0.004));
  const gTax = Math.round(grossTax);
  const tBon = Math.round(tradeBonus);
  const fProd = Math.round(foodProduced);
  return {
    grossTax: gTax,
    tradeBonus: tBon,
    foodProduced: fProd,
    foodConsumed,
    armyUpkeep,
    netGold: gTax + tBon - armyUpkeep - warExhaustionPenalty,
    netFood: fProd - foodConsumed,
    connectedTradeRoutes: Math.floor(connectedTradeRoutes / 2),
    occupationLossGold: Math.round(occupationLossGold),
    seasonModLabel,
    warExhaustionPenalty,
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

/** Formats stored occupation control ratio as a safe 0–100 integer percentage (handles legacy 0<r<1 floats). */
export function formatControlRatioPercent(ratio?: number | null): number {
  if (ratio === undefined || ratio === null || !Number.isFinite(ratio)) return 35;
  if (ratio > 0 && ratio < 1) return Math.round(ratio * 100);
  return Math.max(0, Math.min(100, Math.round(ratio)));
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
      governor: isPlayer
        ? {
            name: 'Amir Shah Malik',
            focus: 'tax',
            traitId: 'treasurer',
            ...GOVERNOR_TRAITS.treasurer,
          }
        : null,
      rebellionRisk: 0,
      occupationResistance: 0,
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
    } else if (id === 'ming') {
      techLevels.gunpowder = 1;
      techLevels.irrigation = 1;
      techLevels.military_org = 1;
    } else if (id === 'ottoman') {
      techLevels.military_org = 1;
      techLevels.armor = 1;
    } else if (id === 'mamluk') {
      techLevels.cavalry_gear = 1;
      techLevels.military_org = 1;
    } else if (id === 'golden' || id === 'chagatai') {
      techLevels.cavalry_gear = 1;
    } else if (id === 'hre' || id === 'france' || id === 'england') {
      techLevels.armor = 1;
    }

    factions[id] = {
      id,
      name: displayName,
      capitalProvinceId: id,
      capitalCity: capCity,
      warExhaustion: 0,
      coalitionAgainst: null,
      rulerTitle: profile?.title || (isNeutral ? 'Hokim' : 'Amir'),
      rulerName: profile?.ruler || displayName,
      color: INITIAL_FACTION_COLOR(id),
      flagKey: raw.flag || null,
      gold: isPlayer ? START_GOLD + 12 : id === 'ming' ? 68 : id === 'mamluk' ? 52 : id === 'ottoman' ? 46 : id === 'venice' ? 64 : id === 'golden' ? 38 : isNeutral ? 16 : 34,
      food: isPlayer ? 82 : id === 'ming' ? 130 : id === 'mamluk' ? 90 : 70,
      sciencePoints: isPlayer ? 22 : id === 'ming' ? 24 : 14,
      manpower: isPlayer ? 10500 : id === 'ming' ? 16000 : id === 'ottoman' ? 9000 : id === 'mamluk' ? 8800 : id === 'golden' ? 7600 : id === 'delhi' ? 8200 : 5800,
      prestige: isPlayer ? 74 : id === 'ming' ? 72 : 48,
      stability: isPlayer ? 78 : id === 'ming' ? 82 : 76,
      reputation: isPlayer ? 74 : isNeutral ? 50 : 68,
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

  // Spawn Timurid main army (V10.1 balanced: formidable yet beatable!)
  armies.army_timurid_main = {
    id: 'army_timurid_main',
    owner: 'timurid',
    provinceId: 'timurid',
    name: 'Ulus Chag‘atoy asosiy lashkari',
    commander: {
      id: 'cmd_timur',
      name: 'Amir Temur',
      title: 'Amir',
      attackBonus: 14,
      defenseBonus: 11,
      moraleAura: 12,
      logistics: 14,
      loyalty: 95,
      traits: ['To‘lg‘ama ustasi'],
    },
    regiments: [
      makeRegiment('heavy_cavalry', 38, 2),
      makeRegiment('horse_archers', 40, 1),
      makeRegiment('horse_archers', 36, 1),
      makeRegiment('spearmen', 32, 1),
      makeRegiment('shield_infantry', 32, 1),
      makeRegiment('archers', 34, 1),
      makeRegiment('war_elephant', 30, 1),
      makeRegiment('trebuchet', 28, 1),
    ],
    movementLeft: 3,
    maxMovement: 3,
    supply: 92,
    formation: 'qalb',
    hasMoved: false,
    embarkedFleetId: null,
  };

  // V10.1 Historically formidable rival empires capable of challenging and defeating Timur!
  const initialArmiesSpec: { id: string; regs: UnitClass[]; name: string; title: string; exp: number; equip: number; atk: number; def: number }[] = [
    { id: 'ming', regs: ['spearmen', 'crossbowmen', 'crossbowmen', 'heavy_cavalry', 'swordsmen', 'shield_infantry', 'horse_archers', 'catapult'], name: 'Yongle ekspeditsiya qo‘shini', title: 'Imperator', exp: 36, equip: 2, atk: 13, def: 13 },
    { id: 'ottoman', regs: ['swordsmen', 'spearmen', 'shield_infantry', 'archers', 'light_cavalry', 'heavy_cavalry', 'crossbowmen'], name: 'Rumeliya va Anadolu qo‘shini', title: 'Sulton', exp: 34, equip: 2, atk: 12, def: 12 },
    { id: 'mamluk', regs: ['heavy_cavalry', 'heavy_cavalry', 'horse_archers', 'horse_archers', 'spearmen', 'archers', 'shield_infantry'], name: 'Mamluk chavandozlari', title: 'Sulton', exp: 35, equip: 2, atk: 13, def: 12 },
    { id: 'golden', regs: ['horse_archers', 'horse_archers', 'horse_archers', 'light_cavalry', 'heavy_cavalry', 'spearmen'], name: 'Oltin O‘rda qo‘shini', title: 'Xon', exp: 32, equip: 1, atk: 12, def: 10 },
    { id: 'chagatai', regs: ['horse_archers', 'horse_archers', 'light_cavalry', 'heavy_cavalry', 'spearmen', 'archers'], name: 'Chig‘atoy xonligi', title: 'Xon', exp: 30, equip: 1, atk: 11, def: 10 },
    { id: 'khanate', regs: ['horse_archers', 'light_cavalry', 'spearmen', 'archers'], name: 'Shimoliy xonlik', title: 'Xon', exp: 28, equip: 1, atk: 10, def: 9 },
    { id: 'delhi', regs: ['war_elephant', 'spearmen', 'archers', 'heavy_cavalry', 'swordsmen', 'light_cavalry'], name: 'Dehli sultonligi', title: 'Sulton', exp: 31, equip: 1, atk: 11, def: 11 },
    { id: 'hre', regs: ['shield_infantry', 'crossbowmen', 'heavy_cavalry', 'spearmen', 'swordsmen', 'catapult'], name: 'Imperiya qo‘shini', title: 'Imperator', exp: 32, equip: 2, atk: 11, def: 12 },
    { id: 'france', regs: ['heavy_cavalry', 'heavy_cavalry', 'spearmen', 'crossbowmen', 'swordsmen', 'shield_infantry'], name: 'Fransiya qirollik qo‘shini', title: 'Podshoh', exp: 33, equip: 2, atk: 12, def: 11 },
    { id: 'england', regs: ['archers', 'archers', 'archers', 'heavy_cavalry', 'swordsmen', 'spearmen'], name: 'Angliya uzun kamonchilari', title: 'Podshoh', exp: 34, equip: 2, atk: 12, def: 11 },
    { id: 'poland', regs: ['heavy_cavalry', 'light_cavalry', 'horse_archers', 'spearmen', 'crossbowmen', 'shield_infantry'], name: 'Polsha-Litva lashkari', title: 'Podshoh', exp: 32, equip: 1, atk: 11, def: 11 },
    { id: 'moscow', regs: ['spearmen', 'swordsmen', 'horse_archers', 'archers', 'heavy_cavalry', 'shield_infantry'], name: 'Moskva drujinasi', title: 'Knyaz', exp: 30, equip: 1, atk: 10, def: 12 },
    { id: 'georgia', regs: ['heavy_cavalry', 'spearmen', 'archers', 'shield_infantry'], name: 'Gruziya vassal lashkari', title: 'Podshoh', exp: 29, equip: 1, atk: 10, def: 11 },
    { id: 'white', regs: ['horse_archers', 'horse_archers', 'light_cavalry', 'spearmen'], name: 'O‘q O‘rda qo‘shini', title: 'Xon', exp: 29, equip: 1, atk: 10, def: 9 },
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
        attackBonus: spec.atk,
        defenseBonus: spec.def,
        moraleAura: 11,
        logistics: 12,
        loyalty: 88,
        traits: [],
      },
      regiments: spec.regs.map((r) => makeRegiment(r, spec.exp, spec.equip)),
      movementLeft: 2,
      maxMovement: 2,
      supply: 92,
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

export function getBlockadableProvinces(state: CampaignState, fleetId: string): string[] {
  const fleet = state.fleets[fleetId];
  if (!fleet) return [];
  if ((fleet.ships.galley || 0) + (fleet.ships.warship || 0) <= 0) return [];
  const activeSea = fleet.dockPortId && fleet.dockSea ? fleet.dockSea : fleet.seaZoneId;
  const sea = SEA_ZONES[activeSea];
  if (!sea) return [];
  const faction = state.factions[fleet.owner];
  if (!faction) return [];
  return sea.ports.filter((pid) => {
    const prov = state.provinces[pid];
    if (!prov || !prov.hasPort || prov.owner === fleet.owner) return false;
    return faction.relations[prov.owner]?.status === 'war';
  });
}

export function setFleetBlockade(
  state: CampaignState,
  fleetId: string,
  targetProvinceId: string | null
): { ok: boolean; reason?: string } {
  const fleet = state.fleets[fleetId];
  if (!fleet) return { ok: false, reason: 'messages.blockadeInvalid' };
  if (targetProvinceId === null) {
    if (fleet.blockadingProvinceId) {
      const prev = state.provinces[fleet.blockadingProvinceId];
      pushCampaignLog(state, 'military', `${fleet.name} lifted blockade of ${prev?.name || fleet.blockadingProvinceId}`);
    }
    fleet.blockadingProvinceId = null;
    return { ok: true };
  }
  const prov = state.provinces[targetProvinceId];
  if (!prov || !prov.hasPort || prov.owner === fleet.owner) {
    return { ok: false, reason: 'messages.blockadeInvalid' };
  }
  if ((fleet.ships.galley || 0) + (fleet.ships.warship || 0) <= 0) {
    return { ok: false, reason: 'messages.blockadeInvalid' };
  }
  const activeSea = fleet.dockPortId && fleet.dockSea ? fleet.dockSea : fleet.seaZoneId;
  const sea = SEA_ZONES[activeSea];
  if (!sea || !sea.ports.includes(targetProvinceId)) {
    return { ok: false, reason: 'messages.invalidSeaMove' };
  }
  const rel = state.factions[fleet.owner]?.relations[prov.owner]?.status;
  if (rel !== 'war') {
    return { ok: false, reason: 'messages.blockadeInvalid' };
  }

  fleet.seaZoneId = activeSea;
  fleet.dockSea = activeSea;
  fleet.dockPortId = null;
  fleet.blockadingProvinceId = targetProvinceId;
  pushCampaignLog(state, 'war', `${fleet.name} blockaded ${prov.name}`);
  return { ok: true };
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

export interface RecruitCheck {
  ok: boolean;
  reason?: string;
  requiredBuilding?: BuildingType;
  requiredTech?: string;
  effectiveCost: number;
  experienceBonus: number;
  moraleBonus: number;
  recruitBonusLevel: number;
}

export function getRecruitRequirements(
  state: CampaignState,
  armyId: string,
  unitType: UnitClass
): RecruitCheck {
  const def = UNIT_DEFS[unitType];
  if (!def) {
    return { ok: false, effectiveCost: 0, experienceBonus: 0, moraleBonus: 0, recruitBonusLevel: 0 };
  }
  const army = state.armies[armyId];
  const faction = army ? state.factions[army.owner] : null;
  const prov = army ? state.provinces[army.provinceId] : null;
  if (!army || !faction || !prov || prov.owner !== army.owner) {
    return { ok: false, effectiveCost: def.recruitGold, experienceBonus: 0, moraleBonus: 0, recruitBonusLevel: 0 };
  }

  // Apply building recruitBonus from matching military infrastructure
  const bonusBuilding: BuildingType | null =
    def.category === 'cavalry'
      ? 'stables'
      : def.category === 'siege'
        ? 'workshop'
        : def.category === 'infantry' || def.category === 'ranged'
          ? 'barracks'
          : null;
  const bonusLvl = bonusBuilding ? (prov.buildings[bonusBuilding] || 0) : 0;
  const recruitBonusPerLvl = bonusBuilding ? (BUILDING_DEFS[bonusBuilding]?.recruitBonus || 0) : 0;
  const recruitBonusLevel = bonusLvl * recruitBonusPerLvl;
  const goldDiscount = Math.min(Math.floor(def.recruitGold * 0.25), recruitBonusLevel);
  const effectiveCost = Math.max(4, def.recruitGold - goldDiscount);
  const experienceBonus = recruitBonusLevel * 8;
  const moraleBonus = recruitBonusLevel * 2;

  if (def.reqBuilding && (prov.buildings[def.reqBuilding] || 0) < 1) {
    return {
      ok: false,
      reason: 'messages.reqBuilding',
      requiredBuilding: def.reqBuilding,
      effectiveCost,
      experienceBonus,
      moraleBonus,
      recruitBonusLevel,
    };
  }
  if (def.reqTech && (faction.techLevels[def.reqTech] || 0) < 1) {
    return {
      ok: false,
      reason: 'messages.reqTech',
      requiredTech: def.reqTech,
      effectiveCost,
      experienceBonus,
      moraleBonus,
      recruitBonusLevel,
    };
  }
  if (army.regiments.length >= 18) {
    return {
      ok: false,
      reason: 'messages.armyFull',
      effectiveCost,
      experienceBonus,
      moraleBonus,
      recruitBonusLevel,
    };
  }
  if (faction.gold < effectiveCost) {
    return {
      ok: false,
      reason: 'messages.noGold',
      effectiveCost,
      experienceBonus,
      moraleBonus,
      recruitBonusLevel,
    };
  }
  return { ok: true, effectiveCost, experienceBonus, moraleBonus, recruitBonusLevel };
}

export function recruitRegiment(
  state: CampaignState,
  armyId: string,
  unitType: UnitClass
): RecruitCheck {
  const check = getRecruitRequirements(state, armyId, unitType);
  if (!check.ok) return check;
  const army = state.armies[armyId];
  const faction = state.factions[army.owner];
  faction.gold -= check.effectiveCost;
  const equip = Math.min(3, 1 + Math.floor((faction.techLevels.armor || 0) / 2));
  const reg = makeRegiment(
    unitType,
    Math.min(100, 12 + (faction.techLevels.military_org || 0) * 6 + check.experienceBonus),
    equip
  );
  reg.morale = Math.min(100, reg.morale + check.moraleBonus);
  army.regiments.push(reg);
  return check;
}

export function initiateLandSiege(
  state: CampaignState,
  armyId: string,
  targetProvinceId: string
): { ok: boolean; reason?: string } {
  const army = state.armies[armyId];
  const target = state.provinces[targetProvinceId];
  const origin = army ? state.provinces[army.provinceId] : null;
  if (!army || !target || !origin) return { ok: false, reason: 'messages.siegeInvalid' };
  if (target.owner === army.owner) return { ok: false, reason: 'messages.siegeInvalid' };
  if (army.provinceId !== targetProvinceId && !origin.adj.includes(targetProvinceId)) {
    return { ok: false, reason: 'messages.siegeInvalid' };
  }
  if (army.movementLeft <= 0) {
    return { ok: false, reason: 'messages.noMovement' };
  }

  const rel = state.factions[army.owner]?.relations[target.owner];
  if (rel && rel.status !== 'war') {
    setDiplomacy(state, army.owner, target.owner, 'war');
  }

  target.siegedBy = army.owner;
  target.siegeTurns = Math.max(0, target.siegeTurns || 0);
  army.movementLeft = Math.max(0, army.movementLeft - 1);
  army.hasMoved = true;
  pushCampaignLog(state, 'war', `${army.name} laid siege to ${target.name}`);
  return { ok: true };
}

export function liftLandSiege(state: CampaignState, provinceId: string): boolean {
  const target = state.provinces[provinceId];
  if (!target || !target.siegedBy) return false;
  pushCampaignLog(state, 'military', `Siege of ${target.name} was lifted`);
  target.siegedBy = null;
  target.siegeTurns = 0;
  return true;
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
  focus: 'tax' | 'food' | 'defense' | 'order',
  traitId?: GovernorProfile['traitId']
): boolean {
  const prov = state.provinces[provinceId];
  if (!prov) return false;
  const resolvedTrait: GovernorProfile['traitId'] =
    traitId ||
    (focus === 'tax'
      ? 'treasurer'
      : focus === 'food'
        ? 'agronomist'
        : focus === 'defense'
          ? 'marshal'
          : 'sage');
  prov.governorName = name.trim() || 'Hokim';
  prov.governorFocus = focus;
  prov.governor = {
    name: prov.governorName,
    focus,
    traitId: resolvedTrait,
    ...GOVERNOR_TRAITS[resolvedTrait],
  };
  prov.loyalty = Math.max(0, Math.min(100, prov.loyalty + 2 + Math.max(0, prov.governor.loyaltyBonus)));
  pushCampaignLog(state, 'economy', `${prov.name}: ${prov.governorName} (${resolvedTrait})`);
  return true;
}

export function proposeMilitaryAccess(state: CampaignState, fromId: string, toId: string): boolean {
  const a = state.factions[fromId];
  const b = state.factions[toId];
  if (!a || !b || !a.relations[toId] || a.relations[toId].status === 'war') return false;
  if (a.relations[toId].score < -10 && !b.isNeutral) return false;
  a.relations[toId].militaryAccess = true;
  if (b.relations[fromId]) b.relations[fromId].militaryAccess = true;
  a.relations[toId].score = Math.min(100, a.relations[toId].score + 10);
  if (b.relations[fromId]) b.relations[fromId].score = Math.min(100, b.relations[fromId].score + 10);
  pushCampaignLog(state, 'diplomacy', `Military access signed with ${b.name}`);
  return true;
}

export function proposeDynasticTie(state: CampaignState, fromId: string, toId: string): boolean {
  const a = state.factions[fromId];
  const b = state.factions[toId];
  if (!a || !b || !a.relations[toId] || a.relations[toId].status === 'war') return false;
  if (a.gold < 20 || a.relations[toId].score < 5) return false;
  a.gold -= 20;
  a.relations[toId].dynasticTie = true;
  if (b.relations[fromId]) b.relations[fromId].dynasticTie = true;
  a.relations[toId].score = Math.min(100, a.relations[toId].score + 30);
  if (b.relations[fromId]) b.relations[fromId].score = Math.min(100, b.relations[fromId].score + 30);
  a.stability = Math.min(100, a.stability + 4);
  a.reputation = Math.min(100, (a.reputation ?? 68) + 4);
  pushCampaignLog(state, 'diplomacy', `Dynastic marriage & bond forged with ${b.name}`);
  return true;
}

export function sendUltimatum(
  state: CampaignState,
  fromId: string,
  toId: string
): { accepted: boolean; reason?: string } {
  const a = state.factions[fromId];
  const b = state.factions[toId];
  if (!a || !b || !a.relations[toId]) return { accepted: false, reason: 'Invalid target' };
  if ((a.relations[toId].ultimatumSentTurn ?? -10) + 4 > state.turn) {
    return { accepted: false, reason: 'Ultimatum cooldown (4 turns)' };
  }
  a.relations[toId].ultimatumSentTurn = state.turn;
  const myPow = Math.max(1, getFactionTotalManpower(state, fromId));
  const theirPow = Math.max(1, getFactionTotalManpower(state, toId));
  if (myPow >= theirPow * 1.55) {
    const tribute = Math.min(b.gold, 18);
    b.gold -= tribute;
    a.gold += tribute;
    if (a.relations[toId].status === 'war') {
      adjustWarScore(state, fromId, toId, 16);
    } else {
      a.relations[toId].tributary = true;
    }
    a.prestige += 5;
    a.reputation = Math.max(0, (a.reputation ?? 68) - 4);
    pushCampaignLog(state, 'diplomacy', `${b.name} yielded to ultimatum (+${tribute}g)`);
    return { accepted: true };
  }
  a.relations[toId].score = Math.max(-100, a.relations[toId].score - 22);
  a.reputation = Math.max(0, (a.reputation ?? 68) - 5);
  pushCampaignLog(state, 'diplomacy', `${b.name} rejected ultimatum!`);
  return { accepted: false, reason: 'Enemy refused ultimatum' };
}

export function getIntelligenceReport(state: CampaignState): IntelligenceEntry[] {
  const playerId = state.playerFactionId;
  const player = state.factions[playerId];
  const playerPow = Math.max(1, getFactionTotalManpower(state, playerId));
  const majorIds = ['ming', 'ottoman', 'mamluk', 'golden', 'chagatai', 'delhi', 'france', 'england', 'hre', 'moscow', 'poland', 'venice'];

  return Object.values(state.factions)
    .filter((f) => f.id !== playerId && !f.eliminated && !f.isNeutral && (majorIds.includes(f.id) || player?.relations[f.id]?.status === 'war'))
    .map((f) => {
      const mp = getFactionTotalManpower(state, f.id);
      const rel = player?.relations[f.id];
      const occupiedByThem = Object.values(state.provinces).filter((p) => p.occupiedBy === f.id && p.owner !== f.id).length;
      const techCount = Object.values(f.techLevels || {}).reduce((s, v) => s + (v || 0), 0);
      const threatLevel: IntelligenceEntry['threatLevel'] =
        rel?.status === 'war' || f.coalitionAgainst === playerId || mp >= playerPow * 0.95
          ? 'high'
          : mp >= playerPow * 0.55 || (rel?.score ?? 0) < -15
            ? 'medium'
            : 'low';
      const treasuryTier: IntelligenceEntry['treasuryTier'] =
        f.gold >= 60 ? 'wealthy' : f.gold >= 28 ? 'stable' : 'strained';
      return {
        factionId: f.id,
        name: f.name,
        rulerName: f.rulerName,
        capitalCity: f.capitalCity || state.provinces[f.id]?.capitalCity || f.name,
        provinces: getFactionProvinceCount(state, f.id),
        estimatedManpower: mp,
        treasuryTier,
        techCount,
        warExhaustion: f.warExhaustion ?? 0,
        relationStatus: rel?.status || 'peace',
        relationScore: rel?.score ?? 0,
        warScore: rel?.warScore ?? 0,
        occupiedByThem,
        isCoalitionMember: f.coalitionAgainst === playerId,
        threatLevel,
      };
    })
    .sort((a, b) => b.estimatedManpower - a.estimatedManpower)
    .slice(0, 14);
}

export function getCampaignObjectives(state: CampaignState): CampaignObjective[] {
  const player = state.factions[state.playerFactionId];
  const econ = getEconomyBreakdown(state, state.playerFactionId);
  const provCount = getFactionProvinceCount(state, state.playerFactionId);
  const samarkand = state.provinces[state.playerFactionId];
  const techSum = Object.values(player?.techLevels || {}).reduce((s, v) => s + (v || 0), 0);
  const activeBonds = Object.values(player?.relations || {}).filter(
    (r) => r.status === 'alliance' || r.tradePact || r.dynasticTie
  ).length;
  return [
    {
      id: 'hegemony',
      titleKey: 'objectives.hegemony',
      current: provCount,
      target: WIN_PROVINCES,
      completed: provCount >= WIN_PROVINCES,
    },
    {
      id: 'samarkand',
      titleKey: 'objectives.samarkand',
      current: Math.round(samarkand?.prosperity ?? 60),
      target: 95,
      completed: (samarkand?.prosperity ?? 0) >= 95,
    },
    {
      id: 'trade',
      titleKey: 'objectives.trade',
      current: econ.connectedTradeRoutes,
      target: 6,
      completed: econ.connectedTradeRoutes >= 6,
    },
    {
      id: 'science',
      titleKey: 'objectives.science',
      current: techSum,
      target: 10,
      completed: techSum >= 10,
    },
    {
      id: 'diplomacy',
      titleKey: 'objectives.diplomacy',
      current: activeBonds,
      target: 4,
      completed: activeBonds >= 4,
    },
  ];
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

export function getWarScore(state: CampaignState, factionA: string, factionB: string): number {
  return state.factions[factionA]?.relations[factionB]?.warScore ?? 0;
}

export function adjustWarScore(state: CampaignState, winnerId: string, loserId: string, delta: number): void {
  const a = state.factions[winnerId]?.relations[loserId];
  const b = state.factions[loserId]?.relations[winnerId];
  const cur = a?.warScore ?? 0;
  const next = Math.max(-100, Math.min(100, cur + delta));
  if (a) a.warScore = next;
  if (b) b.warScore = -next;
}

/**
 * V10.1 Structured Peace Negotiation: separates battle victories from annexation.
 * Full annexation is strictly blocked unless warScore >= 80 AND capital/full control achieved.
 */
export function negotiatePeaceTreaty(
  state: CampaignState,
  fromId: string,
  toId: string,
  term: PeaceTermType
): { accepted: boolean; reason?: string } {
  const a = state.factions[fromId];
  const b = state.factions[toId];
  if (!a || !b || a.relations[toId]?.status !== 'war') {
    return { accepted: false, reason: 'Not at war' };
  }
  const ws = a.relations[toId]?.warScore ?? 0;
  const theirEx = b.warExhaustion ?? 0;
  const occupiedByMe = Object.values(state.provinces).filter(
    (p) => p.owner === toId && p.occupiedBy === fromId
  );

  let accepted = false;
  if (term === 'white_peace') {
    accepted = ws >= -15 || theirEx >= 25 || (a.warExhaustion ?? 0) >= 35;
  } else if (term === 'reparations') {
    accepted = ws >= 15 || (theirEx >= 30 && ws >= 5);
  } else if (term === 'tributary') {
    accepted = ws >= 35 || (ws >= 25 && theirEx >= 30);
  } else if (term === 'release_vassals') {
    accepted = ws >= 40;
  } else if (term === 'cede_occupied' || term === 'partial_annex') {
    accepted = occupiedByMe.length > 0 && ws >= 45;
  } else if (term === 'full_annex') {
    const capControlled = occupiedByMe.some((p) => p.capitalControlled || (p.controlRatio ?? 0) >= 100);
    accepted = occupiedByMe.length > 0 && ws >= 80 && capControlled;
    if (!accepted) {
      return { accepted: false, reason: 'Requires war score 80+ and capital control' };
    }
  }

  if (!accepted) {
    return { accepted: false, reason: 'Insufficient war score' };
  }

  if (term === 'reparations') {
    const rep = Math.min(b.gold, Math.max(12, Math.round(b.gold * 0.45)));
    b.gold -= rep;
    a.gold += rep;
  } else if (term === 'tributary') {
    a.relations[toId].tributary = true;
    a.prestige += 8;
  } else if (term === 'release_vassals') {
    for (const f of Object.values(state.factions)) {
      if (f.overlord === toId) {
        f.overlord = null;
        setDiplomacy(state, toId, f.id, 'peace');
      }
    }
  } else if (term === 'cede_occupied' || term === 'partial_annex') {
    // Only cede occupied border / frontier control (single sub-province step for major empires)
    for (const p of occupiedByMe) {
      const subCount = getInternalProvincesForRegion(p.id).length;
      if (subCount >= 2 && (p.occupiedInternalIds?.length ?? 0) < subCount && term === 'partial_annex') {
        // War reparations + concession without erasing the sovereign empire
        const rep = Math.min(b.gold, 22);
        b.gold -= rep;
        a.gold += rep;
        a.prestige += 10;
      } else {
        p.owner = fromId;
        p.occupiedBy = null;
        p.occupiedInternalIds = [];
        p.controlRatio = 0;
        p.capitalControlled = false;
        p.loyalty = 42;
      }
    }
  } else if (term === 'full_annex') {
    for (const p of occupiedByMe) {
      p.owner = fromId;
      p.occupiedBy = null;
      p.occupiedInternalIds = [];
      p.controlRatio = 0;
      p.capitalControlled = false;
      p.loyalty = 35;
    }
    if (getFactionProvinceCount(state, toId) === 0) {
      b.eliminated = true;
    }
  }

  // Clear residual occupations, sieges & naval blockades on peace
  for (const p of Object.values(state.provinces)) {
    if (p.owner === toId && p.occupiedBy === fromId) {
      p.occupiedBy = null;
      p.occupiedInternalIds = [];
      p.controlRatio = 0;
      p.capitalControlled = false;
    } else if (p.owner === fromId && p.occupiedBy === toId) {
      p.occupiedBy = null;
      p.occupiedInternalIds = [];
      p.controlRatio = 0;
      p.capitalControlled = false;
    }
    if ((p.owner === toId && p.siegedBy === fromId) || (p.owner === fromId && p.siegedBy === toId)) {
      p.siegedBy = null;
      p.siegeTurns = 0;
    }
  }
  for (const fl of Object.values(state.fleets)) {
    if (!fl.blockadingProvinceId) continue;
    const bp = state.provinces[fl.blockadingProvinceId];
    if (bp && ((bp.owner === toId && fl.owner === fromId) || (bp.owner === fromId && fl.owner === toId))) {
      fl.blockadingProvinceId = null;
    }
  }

  setDiplomacy(state, fromId, toId, 'truce');
  if (a.relations[toId]) a.relations[toId].warScore = 0;
  if (b.relations[fromId]) b.relations[fromId].warScore = 0;
  a.warExhaustion = Math.max(0, (a.warExhaustion ?? 0) - 12);
  b.warExhaustion = Math.max(0, (b.warExhaustion ?? 0) - 12);
  return { accepted: true };
}

export function offerPeaceTreaty(state: CampaignState, fromId: string, toId: string): { accepted: boolean } {
  return negotiatePeaceTreaty(state, fromId, toId, 'white_peace');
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
    } else if (report.winner === 'attacker') {
      // V10.1: Enemy army survives and retreats to friendly territory (or regroups in unoccupied interior!)
      const escape = prov?.adj.find((nid) => state.provinces[nid]?.owner === defArmy.owner);
      if (escape) defArmy.provinceId = escape;
    }
  }

  if (prov) {
    prov.wallHp = Math.max(0, Math.round(battle.wallHp));
    prov.gateHp = Math.max(0, Math.round(battle.gateHp));
    const wsDelta = report.warScoreDelta ?? (report.winner === 'attacker' ? 18 : -12);
    adjustWarScore(state, battle.attackerFaction, battle.defenderFaction, wsDelta);

    if (report.winner === 'attacker') {
      // V10.1 CRITICAL FIX: Winning ONE battle NEVER transfers prov.owner or eliminates a sovereign empire!
      // Instead, it establishes/expands OCCUPATION and increases war score. Annexation requires a Peace Treaty!
      const internalDefs = getInternalProvincesForRegion(prov.id);
      if (prov.occupiedBy && prov.occupiedBy !== battle.attackerFaction) {
        prov.occupiedInternalIds = [];
      }
      prov.occupiedBy = battle.attackerFaction;
      prov.occupationTurns = (prov.occupationTurns ?? 0) + 1;

      if (internalDefs.length >= 2) {
        const occupiedSet = new Set(prov.occupiedInternalIds || []);
        const nextUnoccupied = internalDefs.find((d) => !occupiedSet.has(d.id) && !d.isCapital)
          || internalDefs.find((d) => !occupiedSet.has(d.id));
        if (nextUnoccupied) {
          occupiedSet.add(nextUnoccupied.id);
          report.occupiedInternalName = nextUnoccupied.name;
          if (nextUnoccupied.isCapital) prov.capitalControlled = true;
        }
        prov.occupiedInternalIds = Array.from(occupiedSet);
        prov.controlRatio = Math.min(100, Math.round((occupiedSet.size / internalDefs.length) * 100));
      } else {
        prov.controlRatio = Math.min(100, (prov.controlRatio ?? 0) + (battle.isSiege ? 55 : 40));
        if (prov.controlRatio >= 85) prov.capitalControlled = true;
      }

      prov.garrisonStrength = Math.max(120, Math.round(prov.garrisonStrength * 0.65));
      prov.loyalty = Math.max(18, prov.loyalty - 8);
      prov.siegedBy = null;
      prov.siegeTurns = 0;

      const attFac = state.factions[battle.attackerFaction];
      if (attFac) {
        attFac.gold += report.lootGold;
        attFac.prestige += 5;
      }
      const defFac = state.factions[battle.defenderFaction];
      if (defFac) {
        defFac.warExhaustion = Math.min(100, (defFac.warExhaustion ?? 0) + 7);
      }
    } else {
      // Defender held the ground — liberate any partial occupation if defender wins!
      if (prov.occupiedBy === battle.attackerFaction) {
        prov.occupiedBy = null;
        prov.occupiedInternalIds = [];
        prov.controlRatio = 0;
        prov.capitalControlled = false;
      }
      prov.garrisonStrength = Math.max(100, Math.round(prov.garrisonStrength * 0.85));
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
      if (p.siegedBy) {
        const stillAtWar = faction.relations[p.siegedBy]?.status === 'war';
        const besiegerPresent = Object.values(state.armies).some(
          (a) => a.owner === p.siegedBy && (a.provinceId === p.id || p.adj.includes(a.provinceId))
        );
        if (!stillAtWar || !besiegerPresent) {
          p.siegedBy = null;
        }
      }

      const seaBlockaded = Object.values(state.fleets).some((fl) => {
        if (fl.blockadingProvinceId !== p.id) return false;
        const activeSea = fl.dockPortId && fl.dockSea ? fl.dockSea : fl.seaZoneId;
        const valid =
          fl.owner !== faction.id &&
          !fl.dockPortId &&
          faction.relations[fl.owner]?.status === 'war' &&
          (fl.ships.galley || 0) + (fl.ships.warship || 0) > 0 &&
          Boolean(SEA_ZONES[activeSea]?.ports.includes(p.id));
        if (!valid) fl.blockadingProvinceId = null;
        return valid;
      });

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
      if (p.governor?.loyaltyBonus) p.loyalty = Math.max(8, Math.min(100, p.loyalty + p.governor.loyaltyBonus));
      if (p.taxLevel === 'high') p.loyalty = Math.max(12, p.loyalty - 3);
      else if (p.taxLevel === 'low') p.loyalty = Math.min(100, p.loyalty + 3);

      // V10.2 Occupation Resistance & Rebellion Risk
      const occ = p.occupiedBy && p.occupiedBy !== faction.id ? p.occupiedBy : null;
      if (occ) {
        p.occupationResistance = Math.min(100, (p.occupationResistance ?? 12) + 8);
        if (p.occupationResistance >= 45 && Math.random() < 0.35) {
          p.controlRatio = Math.max(0, (p.controlRatio ?? 40) - 18);
          p.occupationResistance = Math.max(15, p.occupationResistance - 25);
          adjustWarScore(state, faction.id, occ, 6);
          if (p.controlRatio <= 0) {
            p.occupiedBy = null;
            p.occupiedInternalIds = [];
            p.capitalControlled = false;
            pushCampaignLog(state, 'unrest', `${p.name} rose up and liberated itself!`);
          } else {
            pushCampaignLog(state, 'unrest', `Partisans disrupted occupation in ${p.name}`);
          }
        }
      } else {
        p.occupationResistance = Math.max(0, (p.occupationResistance ?? 0) - 10);
      }

      const risk = Math.max(
        0,
        Math.min(
          100,
          Math.round((100 - p.loyalty) * 0.75 + (faction.warExhaustion ?? 0) * 0.4 + (occ ? 18 : 0) - (p.governorFocus === 'order' ? 12 : 0))
        )
      );
      p.rebellionRisk = risk;

      // Rebellion risk if loyalty collapses under war exhaustion / taxation
      if (p.loyalty < 30 && !p.isCapital && (faction.warExhaustion ?? 0) > 20) {
        p.garrisonStrength = Math.max(60, Math.round(p.garrisonStrength * 0.8));
        p.prosperity = Math.max(20, (p.prosperity ?? 65) - 6);
        faction.stability = Math.max(10, faction.stability - 2);
        pushCampaignLog(state, 'unrest', `Unrest struck ${p.name}`);
      }
    }

    // Army upkeep, replenishment (Medicine bonus), & winter/desert attrition (Logistics: supply_depots)
    const depotLvl = faction.techLevels.supply_depots || 0;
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
      const occupiedPenalty = p?.occupiedBy && p.occupiedBy !== faction.id ? 6 : 0;
      if (harshWinter || faction.food <= 0 || occupiedPenalty > 0) {
        const drain = Math.max(3, 12 + occupiedPenalty - astroLvl * 2 - depotLvl * 3);
        a.supply = Math.max(15, a.supply - drain);
        const retention = Math.min(0.99, 0.94 + medLvl * 0.02 + depotLvl * 0.01);
        for (const r of a.regiments) {
          r.count = Math.max(10, Math.round(r.count * retention));
        }
      } else {
        a.supply = Math.min(100, a.supply + 15 + astroLvl * 4 + depotLvl * 6);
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
      const preferredChoice: UnitClass = isSteppe
        ? (Math.random() < 0.7 ? 'horse_archers' : 'light_cavalry')
        : isFeudal
          ? (Math.random() < 0.5 ? 'heavy_cavalry' : 'shield_infantry')
          : (Math.random() < 0.45 ? 'crossbowmen' : 'spearmen');
      const recRes = recruitRegiment(state, myArmies[0].id, preferredChoice);
      if (!recRes.ok && (recRes.reason === 'messages.reqBuilding' || recRes.reason === 'messages.reqTech')) {
        const fallback: UnitClass = isSteppe ? 'horse_archers' : 'spearmen';
        recruitRegiment(state, myArmies[0].id, fallback);
      }
    }

    // V10.1 Active AI: counterattack to liberate occupied homeland, form anti-player coalitions, and press weak borders
    if (myArmies.length > 0) {
      const myPow = getFactionTotalManpower(state, faction.id);
      // 1. Liberate own occupied province if army is healthy
      const occupiedHome = myProvs.find((p) => p.occupiedBy && p.occupiedBy !== faction.id);
      if (occupiedHome && myPow > 1200 && Math.random() < 0.42 * aiDiffBonus) {
        const occFac = occupiedHome.occupiedBy!;
        const enemyPow = getFactionTotalManpower(state, occFac);
        if (myPow >= enemyPow * 0.45) {
          occupiedHome.controlRatio = Math.max(0, (occupiedHome.controlRatio ?? 40) - 22);
          adjustWarScore(state, faction.id, occFac, 10);
          if (occupiedHome.occupiedInternalIds && occupiedHome.occupiedInternalIds.length > 0 && occupiedHome.controlRatio < 50) {
            occupiedHome.occupiedInternalIds.pop();
          }
          if (occupiedHome.controlRatio <= 0) {
            occupiedHome.occupiedBy = null;
            occupiedHome.occupiedInternalIds = [];
            occupiedHome.capitalControlled = false;
          }
        }
      }

      // 2. Anti-hegemony defensive coalition if Timurid/player occupies rivals or wages multiple wars
      const playerOccupiedCount = Object.values(state.provinces).filter(
        (p) => p.owner !== state.playerFactionId && p.occupiedBy === state.playerFactionId
      ).length;
      if (
        playerOccupiedCount >= 2 &&
        ['ming', 'ottoman', 'mamluk', 'golden', 'chagatai', 'delhi'].includes(faction.id) &&
        faction.relations[state.playerFactionId]?.status !== 'war' &&
        (faction.relations[state.playerFactionId]?.score ?? 0) < 0 &&
        Math.random() < 0.14 * aiDiffBonus
      ) {
        faction.coalitionAgainst = state.playerFactionId;
        setDiplomacy(state, faction.id, state.playerFactionId, 'war');
        pushCampaignLog(state, 'war', `${faction.name} joined a defensive coalition against you!`);
      }

      // 3. Frontier raiding/pressure on weak war opponents
      if (Math.random() < 0.18 * aiDiffBonus) {
        const warTarget = Object.entries(faction.relations).find(([oid, rel]) => rel.status === 'war' && state.provinces[oid] && !state.factions[oid]?.eliminated)?.[0];
        if (warTarget && myPow > 1500) {
          const targetProv = state.provinces[warTarget];
          if (targetProv && !targetProv.occupiedBy) {
            targetProv.garrisonStrength = Math.max(80, targetProv.garrisonStrength - Math.round(65 * aiDiffBonus));
            adjustWarScore(state, faction.id, warTarget, 6);
          }
        }
      }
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
