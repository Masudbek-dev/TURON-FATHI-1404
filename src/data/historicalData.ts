import rawWorld from './rawWorldData.json';
import rawFlags from './rawFlags.json';
import rawTables from './rawTables.json';
import { getPoliticalMapColor } from './politicalPalette';
import type {
  BiomeType,
  BuildingType,
  FormationType,
  HistoricalEvent,
  HistoricalStrengthNote,
  LegacyUnitKey,
  RawProvinceData,
  SeaZoneDef,
  TechDef,
  UnitClass,
  UnitDefinition,
} from '../types/game';

export const WORLD_WIDTH = (rawWorld as { W: number }).W;
export const WORLD_HEIGHT = (rawWorld as { H: number }).H;

export const RAW_REGIONS = (rawWorld as unknown as { regions: Record<string, RawProvinceData> }).regions;
export const RAW_BORDERS = (rawWorld as unknown as { borders: { d: string; kind?: string }[] }).borders || [];
export const EMBEDDED_FLAGS: Record<string, string> = rawFlags as Record<string, string>;

const tables = rawTables as unknown as {
  CORE: string;
  START_GOLD: number;
  BLOCK_MEN: number;
  WIN: number;
  FIXED_NAMES: Record<string, string>;
  NEUTRAL_NAMES: Record<string, string>;
  HISTORIC_COLORS: Record<string, string>;
  REGION_TERRAIN: Record<string, BiomeType>;
  SEA_ZONES: Record<string, { name: string; adj: string[]; ports: string[]; center?: [number, number]; pos?: [number, number] }>;
  TECH_TREE: Record<string, { name: string; cat: string; max: number; spCost: number; goldBoost: number; desc: string }>;
  SAVE_KEYS: { v71: string; v7: string; v4: string };
};

export const CORE_FACTION_ID = tables.CORE || 'timurid';
export const START_GOLD = tables.START_GOLD || 34;
export const WIN_PROVINCES = tables.WIN || 40;
export const GAME_VERSION = '10.2.0';
export const SAVE_SCHEMA_VERSION = 'v8' as const;
export const SAVE_KEYS = {
  v8: 'turon_fathi_1404_v8',
  v71: tables.SAVE_KEYS?.v71 || 'turon_fathi_1404_v7_1',
  v7: tables.SAVE_KEYS?.v7 || 'turon_fathi_1404_v7',
  v4: tables.SAVE_KEYS?.v4 || 'turon_fathi_1404_v4',
};

export const FIXED_NAMES = tables.FIXED_NAMES;
export const NEUTRAL_NAMES = tables.NEUTRAL_NAMES;
export const HISTORIC_COLORS = tables.HISTORIC_COLORS;

export const SEA_ZONES: Record<string, SeaZoneDef> = Object.fromEntries(
  Object.entries(tables.SEA_ZONES).map(([id, z]) => [
    id,
    {
      id,
      name: z.name,
      adj: [...(z.adj || [])],
      ports: [...(z.ports || [])],
      center: z.center || z.pos || [500, 250],
    },
  ])
);

const BRANCH_MAP: Record<string, string> = {
  military_org: 'Military Doctrine',
  cavalry_gear: 'Cavalry Warfare',
  piercing: 'Archery',
  composite_bow: 'Archery',
  armor: 'Military Doctrine',
  siege_eng: 'Siege Engineering',
  gunpowder: 'Siege Engineering',
  irrigation: 'Agriculture',
  granary: 'Logistics',
  roads: 'Trade',
  administration: 'Administration',
  mining: 'Administration',
  shipbuilding: 'Trade',
  navigation: 'Astronomy & Science',
};

export const RESEARCH_BRANCHES = [
  'Military Doctrine',
  'Cavalry Warfare',
  'Archery',
  'Siege Engineering',
  'Logistics',
  'Agriculture',
  'Trade',
  'Administration',
  'Medicine',
  'Astronomy & Science',
] as const;

export const TECH_TREE: (TechDef & { reqTech?: string })[] = [
  ...Object.entries(tables.TECH_TREE).map(([id, t]) => ({
    id,
    name: t.name,
    branch: BRANCH_MAP[id] || t.cat,
    max: t.max,
    spCost: t.spCost,
    goldBoost: t.goldBoost,
    desc: t.desc,
  })),
  {
    id: 'supply_depots',
    name: 'Manzil va ta’minot bekatlari',
    branch: 'Logistics',
    max: 3,
    spCost: 22,
    goldBoost: 6,
    reqTech: 'granary',
    desc: 'Reduces winter & campaign supply drain (-25%/lv) and improves army field supply (+10%/lv).',
  },
  {
    id: 'silk_road_charters',
    name: 'Ipak yo‘li savdo yorliqlari',
    branch: 'Trade',
    max: 3,
    spCost: 24,
    goldBoost: 12,
    reqTech: 'roads',
    desc: 'Boosts connected caravan & trade-pact income (+22%/lv) and lowers diplomatic trade friction.',
  },
  {
    id: 'medicine',
    name: 'Tibbiyot va dala shifoxonalari',
    branch: 'Medicine',
    max: 3,
    spCost: 24,
    goldBoost: 8,
    reqTech: 'granary',
    desc: 'Reduces winter & siege attrition by 25%/lv and boosts army replenishment speed.',
  },
  {
    id: 'astronomy',
    name: 'Astronomiya va rasadxona ilmi',
    branch: 'Astronomy & Science',
    max: 3,
    spCost: 30,
    goldBoost: 14,
    reqTech: 'navigation',
    desc: 'Accelerates all research SP generation (+22%/lv) and improves army campaign logistics & trade.',
  },
];

export const RULER_PROFILES: Record<string, { title: string; ruler: string }> = {
  timurid: { title: 'Amir', ruler: 'Amir Temur (Ko‘ragon)' },
  ottoman: { title: 'Sulton', ruler: 'Sulaymon / Mehmed (Taxt talashuvi)' },
  golden: { title: 'Xon', ruler: 'Shodibek Xon / Edigu' },
  white: { title: 'Xon', ruler: 'O‘q O‘rda xonlari' },
  khanate: { title: 'Xon', ruler: 'Shimoliy Xonlik' },
  chagatai: { title: 'Xon', ruler: 'Shamsijahon Xon' },
  ming: { title: 'Imperator', ruler: 'Yongle (Zhu Di)' },
  mamluk: { title: 'Sulton', ruler: 'Nosir Faraj ibn Barquq' },
  delhi: { title: 'Sulton', ruler: 'Mahmudshoh Tug‘luq' },
  hre: { title: 'Imperator', ruler: 'Rupert (Pfals)' },
  england: { title: 'Podshoh', ruler: 'Genrix IV' },
  france: { title: 'Podshoh', ruler: 'Karl VI' },
  castile: { title: 'Podshoh', ruler: 'Enrike III' },
  aragon: { title: 'Podshoh', ruler: 'Martin I' },
  portugal: { title: 'Podshoh', ruler: 'Juan I' },
  poland: { title: 'Podshoh', ruler: 'Vladislav II Yagello' },
  hungary: { title: 'Podshoh', ruler: 'Sigizmund' },
  venice: { title: 'Doj', ruler: 'Mishele Steno' },
  moscow: { title: 'Knyaz', ruler: 'Vasiliy I' },
  byzantium: { title: 'Imperator', ruler: 'Manuil II Paleolog' },
  papal: { title: 'Papa', ruler: 'Innocent VII' },
  aydin: { title: 'Bey', ruler: 'Junayd Bey' },
  joseon: { title: 'Podshoh', ruler: 'Taejong' },
  ashikaga: { title: 'Syogun', ruler: 'Ashikaga Yoshimitsu' },
  ethiopia: { title: 'Imperator', ruler: 'Dovud I' },
  mali: { title: 'Mansa', ruler: 'Mag‘an III' },
  vijayanagara: { title: 'Imperator', ruler: 'Bukka II' },
};

export function getProvinceBiome(id: string): BiomeType {
  if (tables.REGION_TERRAIN && tables.REGION_TERRAIN[id]) {
    return tables.REGION_TERRAIN[id];
  }
  const r = RAW_REGIONS[id];
  if (!r) return 'plains';
  const y = r.pos[1];
  if (y < 140) return 'forest';
  if (y > 320) return 'desert';
  return 'steppe';
}

export function getBiomeElevation(biome: BiomeType): number {
  switch (biome) {
    case 'mountain': return 3.6;
    case 'highland': return 2.3;
    case 'forest': return 1.1;
    case 'steppe': return 0.9;
    case 'desert': return 0.85;
    case 'plains': return 0.75;
    case 'river': return 0.6;
    case 'coastal': return 0.55;
  }
}

export function getProvincePorts(provinceId: string): string[] {
  const seas: string[] = [];
  for (const z of Object.values(SEA_ZONES)) {
    if (z.ports.includes(provinceId)) {
      seas.push(z.id);
    }
  }
  return seas;
}

export const BUILDING_DEFS: Record<
  BuildingType,
  { goldCost: number; maxLevel: number; goldIncome: number; foodIncome: number; wallBonus: number; recruitBonus: number }
> = {
  castle: { goldCost: 24, maxLevel: 4, goldIncome: 0, foodIncome: 0, wallBonus: 180, recruitBonus: 0 },
  barracks: { goldCost: 18, maxLevel: 3, goldIncome: 0, foodIncome: 0, wallBonus: 0, recruitBonus: 1 },
  stables: { goldCost: 22, maxLevel: 3, goldIncome: 0, foodIncome: 0, wallBonus: 0, recruitBonus: 1 },
  market: { goldCost: 16, maxLevel: 3, goldIncome: 6, foodIncome: 0, wallBonus: 0, recruitBonus: 0 },
  granary: { goldCost: 14, maxLevel: 3, goldIncome: 0, foodIncome: 8, wallBonus: 0, recruitBonus: 0 },
  harbor: { goldCost: 20, maxLevel: 3, goldIncome: 4, foodIncome: 3, wallBonus: 0, recruitBonus: 0 },
  watchtower: { goldCost: 12, maxLevel: 2, goldIncome: 0, foodIncome: 0, wallBonus: 60, recruitBonus: 0 },
  workshop: { goldCost: 28, maxLevel: 3, goldIncome: 0, foodIncome: 0, wallBonus: 0, recruitBonus: 1 },
};

export const UNIT_DEFS: Record<UnitClass, UnitDefinition> = {
  swordsmen: {
    id: 'swordsmen', legacyKey: 'pawn', category: 'infantry',
    recruitGold: 7, upkeepGold: 1, foodUpkeep: 2, headcount: 240,
    attack: 12, defense: 11, armor: 8, speed: 3.1, range: 0, chargeBonus: 4, siegeBonus: 2, moraleBase: 76, antiCavalry: 1.0,
    icon: 'sword',
  },
  spearmen: {
    id: 'spearmen', legacyKey: 'spear', category: 'infantry',
    recruitGold: 8, upkeepGold: 1, foodUpkeep: 2, headcount: 260,
    attack: 10, defense: 15, armor: 9, speed: 2.9, range: 0, chargeBonus: 2, siegeBonus: 1, moraleBase: 80, antiCavalry: 1.75,
    icon: 'spear',
  },
  shield_infantry: {
    id: 'shield_infantry', legacyKey: 'spear', category: 'infantry',
    recruitGold: 11, upkeepGold: 2, foodUpkeep: 2, headcount: 240,
    attack: 11, defense: 19, armor: 14, speed: 2.6, range: 0, chargeBonus: 2, siegeBonus: 2, moraleBase: 86, antiCavalry: 1.5,
    reqBuilding: 'barracks', icon: 'shield',
  },
  archers: {
    id: 'archers', legacyKey: 'archer', category: 'ranged',
    recruitGold: 10, upkeepGold: 1, foodUpkeep: 2, headcount: 200,
    attack: 13, defense: 6, armor: 4, speed: 3.2, range: 26, chargeBonus: 0, siegeBonus: 1, moraleBase: 70, antiCavalry: 0.9,
    icon: 'bow',
  },
  crossbowmen: {
    id: 'crossbowmen', legacyKey: 'archer', category: 'ranged',
    recruitGold: 14, upkeepGold: 2, foodUpkeep: 2, headcount: 180,
    attack: 18, defense: 8, armor: 7, speed: 2.7, range: 24, chargeBonus: 0, siegeBonus: 2, moraleBase: 74, antiCavalry: 1.1,
    reqTech: 'piercing', icon: 'crossbow',
  },
  horse_archers: {
    id: 'horse_archers', legacyKey: 'light_horse', category: 'cavalry',
    recruitGold: 16, upkeepGold: 2, foodUpkeep: 3, headcount: 160,
    attack: 16, defense: 9, armor: 7, speed: 6.2, range: 22, chargeBonus: 5, siegeBonus: 0, moraleBase: 84, antiCavalry: 1.0,
    icon: 'horse_bow',
  },
  light_cavalry: {
    id: 'light_cavalry', legacyKey: 'light_horse', category: 'cavalry',
    recruitGold: 14, upkeepGold: 2, foodUpkeep: 3, headcount: 170,
    attack: 15, defense: 10, armor: 8, speed: 6.4, range: 0, chargeBonus: 11, siegeBonus: 0, moraleBase: 80, antiCavalry: 0.85,
    icon: 'horse',
  },
  heavy_cavalry: {
    id: 'heavy_cavalry', legacyKey: 'horse', category: 'cavalry',
    recruitGold: 20, upkeepGold: 3, foodUpkeep: 4, headcount: 140,
    attack: 22, defense: 16, armor: 16, speed: 5.0, range: 0, chargeBonus: 18, siegeBonus: 1, moraleBase: 88, antiCavalry: 0.85,
    reqBuilding: 'stables', icon: 'knight',
  },
  armored_cavalry: {
    id: 'armored_cavalry', legacyKey: 'horse', category: 'cavalry',
    recruitGold: 26, upkeepGold: 4, foodUpkeep: 4, headcount: 120,
    attack: 27, defense: 21, armor: 22, speed: 4.5, range: 0, chargeBonus: 21, siegeBonus: 2, moraleBase: 92, antiCavalry: 0.9,
    reqTech: 'cavalry_gear', icon: 'cataphract',
  },
  war_elephant: {
    id: 'war_elephant', legacyKey: 'elephant', category: 'elephant',
    recruitGold: 38, upkeepGold: 5, foodUpkeep: 6, headcount: 24,
    attack: 36, defense: 24, armor: 20, speed: 3.1, range: 0, chargeBonus: 26, siegeBonus: 18, moraleBase: 95, antiCavalry: 1.4,
    icon: 'elephant',
  },
  battering_ram: {
    id: 'battering_ram', legacyKey: 'siege', category: 'siege',
    recruitGold: 18, upkeepGold: 2, foodUpkeep: 1, headcount: 40,
    attack: 6, defense: 18, armor: 18, speed: 1.8, range: 0, chargeBonus: 0, siegeBonus: 42, moraleBase: 80, antiCavalry: 0.6,
    icon: 'ram',
  },
  trebuchet: {
    id: 'trebuchet', legacyKey: 'siege', category: 'siege',
    recruitGold: 30, upkeepGold: 3, foodUpkeep: 2, headcount: 50,
    attack: 26, defense: 4, armor: 4, speed: 1.4, range: 46, chargeBonus: 0, siegeBonus: 48, moraleBase: 72, antiCavalry: 0.5,
    reqTech: 'siege_eng', icon: 'trebuchet',
  },
  catapult: {
    id: 'catapult', legacyKey: 'siege', category: 'siege',
    recruitGold: 22, upkeepGold: 2, foodUpkeep: 2, headcount: 45,
    attack: 20, defense: 5, armor: 5, speed: 1.9, range: 36, chargeBonus: 0, siegeBonus: 32, moraleBase: 72, antiCavalry: 0.6,
    icon: 'catapult',
  },
  garrison: {
    id: 'garrison', legacyKey: 'spear', category: 'infantry',
    recruitGold: 5, upkeepGold: 0, foodUpkeep: 1, headcount: 200,
    attack: 9, defense: 14, armor: 7, speed: 2.3, range: 0, chargeBonus: 1, siegeBonus: 0, moraleBase: 78, antiCavalry: 1.25,
    icon: 'tower',
  },
};

export const RECRUITABLE_UNITS: UnitClass[] = [
  'swordsmen',
  'spearmen',
  'shield_infantry',
  'archers',
  'crossbowmen',
  'horse_archers',
  'light_cavalry',
  'heavy_cavalry',
  'armored_cavalry',
  'war_elephant',
  'battering_ram',
  'catapult',
  'trebuchet',
];

export const LEGACY_TO_V8_UNIT: Record<LegacyUnitKey, UnitClass> = {
  pawn: 'swordsmen',
  spear: 'spearmen',
  archer: 'archers',
  light_horse: 'horse_archers',
  horse: 'heavy_cavalry',
  elephant: 'war_elephant',
  siege: 'catapult',
};

export const FORMATION_MODS: Record<FormationType, { atk: number; def: number; speed: number; charge: number; morale: number; rangedDef: number }> = {
  line: { atk: 1.0, def: 1.0, speed: 1.0, charge: 1.0, morale: 1.0, rangedDef: 1.0 },
  wedge: { atk: 1.15, def: 0.86, speed: 1.08, charge: 1.4, morale: 1.05, rangedDef: 0.9 },
  square: { atk: 0.85, def: 1.32, speed: 0.65, charge: 0.5, morale: 1.15, rangedDef: 0.85 },
  shield_wall: { atk: 0.9, def: 1.28, speed: 0.72, charge: 0.6, morale: 1.12, rangedDef: 1.35 },
  loose: { atk: 0.95, def: 0.88, speed: 1.12, charge: 0.85, morale: 0.95, rangedDef: 1.3 },
  tolgama: { atk: 1.18, def: 0.92, speed: 1.2, charge: 1.25, morale: 1.1, rangedDef: 1.15 },
  barangor: { atk: 1.12, def: 0.96, speed: 1.06, charge: 1.2, morale: 1.04, rangedDef: 1.0 },
  juvangor: { atk: 1.12, def: 0.96, speed: 1.06, charge: 1.2, morale: 1.04, rangedDef: 1.0 },
  qalb: { atk: 1.02, def: 1.18, speed: 0.9, charge: 1.0, morale: 1.18, rangedDef: 1.12 },
  hirovul: { atk: 1.16, def: 0.9, speed: 1.15, charge: 1.32, morale: 1.08, rangedDef: 0.95 },
  ambush: { atk: 1.24, def: 1.08, speed: 1.04, charge: 1.38, morale: 1.12, rangedDef: 1.22 },
  cavalry_reserve: { atk: 0.96, def: 1.06, speed: 1.24, charge: 1.28, morale: 1.14, rangedDef: 1.0 },
  archery_line: { atk: 1.08, def: 0.94, speed: 0.88, charge: 0.72, morale: 1.04, rangedDef: 1.28 },
  encirclement: { atk: 1.22, def: 0.9, speed: 1.18, charge: 1.3, morale: 1.12, rangedDef: 1.05 },
};

export const HISTORICAL_STRENGTH_NOTES: HistoricalStrengthNote[] = [
  {
    factionId: 'timurid',
    factionName: 'Temuriylar imperiyasi (Timurid Empire)',
    year: '1402–1404',
    operationalRange: '100,000–150,000 (planned China campaign core); ~140,000 + 32 war elephants at Ankara',
    nominalNote: 'Medieval chronicles (e.g., Zafarnama) cite 800,000–1.6M including camp families and nomadic migrations.',
    confidence: 'SCHOLARLY ESTIMATE',
    source: 'Beatrice Forbes Manz, The Rise and Rule of Tamerlane (1989)',
  },
  {
    factionId: 'ming',
    factionName: 'Min sulolasi (Ming China)',
    year: '1402–1424',
    operationalRange: '100,000–250,000 active expeditionary field combatants',
    nominalNote: 'Registered hereditary weisuo military households totaled roughly 1.2M–2M on paper, not deployed simultaneously.',
    confidence: 'SCHOLARLY ESTIMATE',
    source: 'Cambridge History of China, Vol. 7 (Yongle reign)',
  },
  {
    factionId: 'ottoman',
    factionName: 'Usmoniylar imperiyasi (Interregnum)',
    year: '1402–1404',
    operationalRange: '5,000–15,000 per rival claimant prince; Ankara (1402) ~15,000–30,000 core (some counts up to ~85,000 incl. vassals)',
    nominalNote: 'Post-Ankara civil war among Bayezid I’s sons (Süleyman, İsa, Musa, Mehmed) severely fractured central command.',
    confidence: 'UNCERTAIN',
    source: 'Modern Ottoman historiography (wide range across chroniclers)',
  },
  {
    factionId: 'mamluk',
    factionName: 'Mamluklar sultonligi (Mamluk Sultanate)',
    year: '1400–1404',
    operationalRange: '5,000–15,000 elite heavy cavalry in a single expeditionary army',
    nominalNote: 'Nominal military framework held ~30,000–40,000 cavalry; disrupted by the 1400–1401 Syria campaign.',
    confidence: 'SCHOLARLY ESTIMATE',
    source: 'David Ayalon & Robert Irwin, Mamluk military studies',
  },
  {
    factionId: 'golden',
    factionName: 'Oltin O‘rda (Golden Horde)',
    year: '1404',
    operationalRange: '5,000–15,000 per regional khanate faction',
    nominalNote: 'Theoretical unified mobilization ~30,000–50,000 horse archers, constrained after Timur’s 1395 campaign.',
    confidence: 'SCHOLARLY ESTIMATE',
    source: 'Steppe khanate historiography (post-Tokhtamysh era)',
  },
  {
    factionId: 'otrar_1405',
    factionName: 'O‘tror voqeasi (Timur’s Death)',
    year: 'Feb 1405',
    operationalRange: 'Timur died during winter staging toward Ming China',
    nominalNote: 'Campaign winter logistics, cold casualties, and dynastic rivalry reshaped Central Asia in 1405.',
    confidence: 'DOCUMENTED FACT',
    source: 'Multiple contemporary Persian & Ming records',
  },
  {
    factionId: 'scale_model',
    factionName: 'Jang maydoni masshtabi (Battle Scale)',
    year: 'V8.0',
    operationalRange: '1 animated 3D soldier ≈ 20–50 historical combatants depending on unit type',
    nominalNote: 'Regiment headcounts abstract historical force ratios for readable tactical micro and smooth 3D rendering.',
    confidence: 'GAMEPLAY ABSTRACTION',
    source: 'Turon Fathi V8.0 simulation design',
  },
];

export function createInitialEvents(): HistoricalEvent[] {
  return [
    {
      id: 'succession_1405',
      year: 1405,
      turnMin: 3,
      titleKey: 'events.succession_1405_title',
      bodyKey: 'events.succession_1405_body',
      fired: false,
      options: [
        {
          id: 'unite',
          labelKey: 'events.succession_opt_unite',
          effectSummaryKey: 'events.succession_opt_unite_eff',
          goldDelta: -15,
          stabilityDelta: 18,
          prestigeDelta: 10,
        },
        {
          id: 'campaign',
          labelKey: 'events.succession_opt_campaign',
          effectSummaryKey: 'events.succession_opt_campaign_eff',
          stabilityDelta: -14,
          prestigeDelta: 25,
          spawnReinforcements: true,
        },
        {
          id: 'decentral',
          labelKey: 'events.succession_opt_decentral',
          effectSummaryKey: 'events.succession_opt_decentral_eff',
          goldDelta: 30,
          stabilityDelta: 6,
          releaseVassals: true,
        },
      ],
    },
  ];
}

export const INITIAL_FACTION_COLOR = (id: string): string => {
  const isNeutral = RAW_REGIONS[id]?.type === 'neutral';
  return getPoliticalMapColor(id, isNeutral);
};
