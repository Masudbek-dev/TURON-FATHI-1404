export type Locale = 'uz' | 'en';

export type ZoomLevel = 1 | 2 | 3 | 4;

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

export type BiomeType =
  | 'plains'
  | 'steppe'
  | 'highland'
  | 'mountain'
  | 'forest'
  | 'desert'
  | 'river'
  | 'coastal';

export type ConfidenceTier =
  | 'DOCUMENTED FACT'
  | 'SCHOLARLY ESTIMATE'
  | 'UNCERTAIN'
  | 'GAMEPLAY ABSTRACTION';

export type UnitClass =
  | 'swordsmen'
  | 'spearmen'
  | 'shield_infantry'
  | 'archers'
  | 'crossbowmen'
  | 'horse_archers'
  | 'light_cavalry'
  | 'heavy_cavalry'
  | 'armored_cavalry'
  | 'war_elephant'
  | 'battering_ram'
  | 'trebuchet'
  | 'catapult'
  | 'garrison';

export type LegacyUnitKey =
  | 'pawn'
  | 'spear'
  | 'archer'
  | 'light_horse'
  | 'horse'
  | 'elephant'
  | 'siege';

export type FormationType =
  | 'line'
  | 'wedge'
  | 'square'
  | 'shield_wall'
  | 'loose'
  | 'tolgama'
  | 'barangor'
  | 'juvangor'
  | 'qalb'
  | 'hirovul'
  | 'ambush'
  | 'cavalry_reserve'
  | 'archery_line'
  | 'encirclement';

export type BattleOrderType =
  | 'move'
  | 'attack'
  | 'flank'
  | 'charge'
  | 'volley'
  | 'hold'
  | 'siege_gate'
  | 'retreat';

export type BuildingType =
  | 'castle'
  | 'barracks'
  | 'stables'
  | 'market'
  | 'granary'
  | 'harbor'
  | 'watchtower'
  | 'workshop';

export type ShipClass = 'galley' | 'warship' | 'transport';

export type DiplomaticStatus = 'war' | 'peace' | 'alliance' | 'vassal' | 'overlord' | 'truce';

export type RelationType = DiplomaticStatus;

export type PeaceTermType =
  | 'white_peace'
  | 'reparations'
  | 'tributary'
  | 'cede_occupied'
  | 'partial_annex'
  | 'full_annex'
  | 'release_vassals';

export interface RawProvinceData {
  name: string;
  type: 'player' | 'empire' | 'puppet' | 'neutral';
  overlord?: string | null;
  flag?: string | null;
  color: string;
  adj: string[];
  d: string;
  pos: [number, number];
  caps?: [number, number][];
  bb: [number, number, number, number];
  tactic?: string;
}

export interface SeaZoneDef {
  id: string;
  name: string;
  adj: string[];
  ports: string[];
  center: [number, number];
}

export interface UnitDefinition {
  id: UnitClass;
  legacyKey: LegacyUnitKey;
  category: 'infantry' | 'ranged' | 'cavalry' | 'elephant' | 'siege';
  recruitGold: number;
  upkeepGold: number;
  foodUpkeep: number;
  headcount: number; // Historical combatants per regiment (abstraction)
  attack: number;
  defense: number;
  armor: number;
  speed: number;
  range: number; // 0 for melee
  chargeBonus: number;
  siegeBonus: number;
  moraleBase: number;
  antiCavalry: number;
  reqTech?: string;
  reqBuilding?: BuildingType;
  icon: string;
}

export interface Regiment {
  id: string;
  type: UnitClass;
  count: number;
  maxCount: number;
  morale: number; // 0-100
  fatigue: number; // 0-100
  experience: number; // 0-100
  equipment: number; // 1-3
}

export interface Commander {
  id: string;
  name: string;
  title: string;
  attackBonus: number;
  defenseBonus: number;
  moraleAura: number;
  logistics: number;
  loyalty: number; // 0-100
  traits: string[];
}

export interface Army {
  id: string;
  owner: string;
  provinceId: string;
  name: string;
  commander: Commander;
  regiments: Regiment[];
  movementLeft: number;
  maxMovement: number;
  supply: number; // 0-100
  formation: FormationType;
  hasMoved: boolean;
  embarkedFleetId?: string | null;
}

export interface Fleet {
  id: string;
  owner: string;
  name: string;
  seaZoneId: string;
  dockPortId: string | null;
  /** V7.1 critical fix: remembers sea zone from which fleet entered port to prevent teleportation. */
  dockSea: string | null;
  ships: Record<ShipClass, number>;
  morale: number;
  blockadingProvinceId: string | null;
  embarkedArmyId: string | null;
  movementLeft: number;
}

export interface ProvinceState {
  id: string;
  owner: string;
  overlord: string | null;
  name: string;
  initialColor: string;
  flagKey: string | null;
  adj: string[];
  pos: [number, number];
  bb: [number, number, number, number];
  biome: BiomeType;
  elevation: number;
  population: number;
  taxLevel: 'low' | 'normal' | 'high';
  foodYield: number;
  goldYield: number;
  loyalty: number; // 0-100
  fortLevel: number; // 1-4
  wallHp: number;
  maxWallHp: number;
  gateHp: number;
  maxGateHp: number;
  buildings: Partial<Record<BuildingType, number>>;
  garrisonStrength: number;
  tactic: string;
  hasPort: boolean;
  portSeas: string[];
  siegedBy: string | null;
  siegeTurns: number;
  isCapital: boolean;
  // V10 Grand Strategy & Capital accuracy fields (optional for save compatibility)
  capitalCity?: string;
  prosperity?: number; // 0-100 regional economic vitality
  governorName?: string | null;
  governorFocus?: 'tax' | 'food' | 'defense' | 'order' | 'economy' | 'military' | null;
  occupationTurns?: number; // Resistance timer on newly conquered/occupied provinces
  // V10.1 Independent occupation & control (separates battle win from annexation!)
  occupiedBy?: string | null;
  occupiedInternalIds?: string[]; // Individual sub-provinces occupied inside major empires
  controlRatio?: number; // 0-100% controlled by occupier
  capitalControlled?: boolean;
  // V10.2 Administration, Governor Traits & Occupation Resistance
  governor?: GovernorProfile | null;
  rebellionRisk?: number; // 0-100%
  occupationResistance?: number; // 0-100%
}

export interface GovernorProfile {
  name: string;
  focus: 'tax' | 'food' | 'defense' | 'order';
  traitId: 'treasurer' | 'marshal' | 'agronomist' | 'sage' | 'corrupt' | 'harsh';
  stewardship: number; // -2..+4 tax/trade modifier
  foodBonus: number;   // -1..+4 harvest modifier
  military: number;    // 0..+4 defense/garrison modifier
  loyaltyBonus: number; // -3..+4 unrest modifier
}

export interface CampaignLogEntry {
  turn: number;
  year: number;
  season: Season;
  category: 'war' | 'peace' | 'diplomacy' | 'economy' | 'research' | 'unrest' | 'military';
  text: string;
}

export interface IntelligenceEntry {
  factionId: string;
  name: string;
  rulerName: string;
  capitalCity: string;
  provinces: number;
  estimatedManpower: number;
  treasuryTier: 'wealthy' | 'stable' | 'strained';
  techCount: number;
  warExhaustion: number;
  relationStatus: DiplomaticStatus;
  relationScore: number;
  warScore: number;
  occupiedByThem: number;
  isCoalitionMember: boolean;
  threatLevel: 'high' | 'medium' | 'low';
}

export interface CampaignObjective {
  id: string;
  titleKey: string;
  current: number;
  target: number;
  completed: boolean;
}

export interface FactionState {
  id: string;
  name: string;
  rulerTitle: string;
  rulerName: string;
  color: string;
  flagKey: string | null;
  gold: number;
  food: number;
  sciencePoints: number;
  manpower: number;
  prestige: number;
  stability: number; // 0-100
  reputation?: number; // 0-100 diplomatic trustworthiness
  isPlayer: boolean;
  isNeutral: boolean;
  eliminated: boolean;
  overlord: string | null;
  techLevels: Record<string, number>;
  activeTechId: string | null;
  techProgress: number;
  relations: Record<string, {
    status: DiplomaticStatus;
    score: number;
    truceUntilTurn: number;
    tradePact?: boolean;
    nonAggressionUntilTurn?: number;
    tributary?: boolean;
    warScore?: number;
    militaryAccess?: boolean;
    dynasticTie?: boolean;
    ultimatumSentTurn?: number;
  }>;
  // V10 Grand Strategy state management fields (optional for save compatibility)
  warExhaustion?: number; // 0-100
  capitalProvinceId?: string;
  capitalCity?: string;
  coalitionAgainst?: string | null;
}

export interface TechDef {
  id: string;
  name: string;
  branch: string;
  max: number;
  spCost: number;
  goldBoost: number;
  desc: string;
}

export interface HistoricalEventOption {
  id: string;
  labelKey: string;
  effectSummaryKey: string;
  goldDelta?: number;
  foodDelta?: number;
  stabilityDelta?: number;
  prestigeDelta?: number;
  spawnRebelProvince?: string;
  grantBonusTech?: string;
  releaseVassals?: boolean;
  spawnReinforcements?: boolean;
}

export interface HistoricalEvent {
  id: string;
  year: number;
  turnMin: number;
  titleKey: string;
  bodyKey: string;
  fired: boolean;
  options: HistoricalEventOption[];
}

export interface BattleUnit {
  id: string;
  regimentId: string;
  side: 'attacker' | 'defender';
  owner: string;
  type: UnitClass;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  facing: number; // radians
  count: number;
  maxCount: number;
  morale: number;
  fatigue: number;
  cohesion: number;
  experience: number;
  equipment: number;
  formation: FormationType;
  order: BattleOrderType;
  targetUnitId: string | null;
  attackCooldown: number;
  routing: boolean;
  selected: boolean;
  elevation: number;
  flankedTimer: number;
  charging: boolean;
  tolgamaPhase?: 'idle' | 'engage' | 'feign_retreat' | 'encircle';
  tolgamaTimer?: number;
  orderFeedbackTimer?: number;
  onWall?: boolean;
  inForest?: boolean;
  inRiver?: boolean;
  // V9.1 Player-directed tactical planning & real To‘lg‘ama maneuver fields
  plannedPath?: { x: number; z: number }[];
  plannedOrder?: BattleOrderType;
  role?: 'center' | 'left_flank' | 'right_flank' | 'reserve' | 'encircle';
  tolgamaOriginX?: number;
  tolgamaOriginZ?: number;
  // V10 Whole-Army Tactical Command fields
  width?: number;          // Formation frontage multiplier (0.6–2.0)
  depth?: number;          // Formation rank depth multiplier (0.6–2.0)
  facingOffset?: number;   // Manual facing override (radians)
  isReserve?: boolean;     // Held back for decisive commitment
  assignedTargetId?: string | null; // Explicit target formation ID
}

export interface Projectile {
  id: string;
  kind: 'arrow' | 'bolt' | 'boulder';
  side: 'attacker' | 'defender';
  x: number;
  y: number;
  z: number;
  startX: number;
  startZ: number;
  targetX: number;
  targetZ: number;
  progress: number;
  speed: number;
  peakY: number;
  damage: number;
  targetUnitId: string | null;
  targetsWall: boolean;
}

export interface BattleParticle {
  id: string;
  kind: 'dust' | 'spark' | 'debris' | 'smoke';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export interface BattleState {
  id: string;
  provinceId: string;
  provinceName: string;
  biome: BiomeType;
  isSiege: boolean;
  isSkirmish?: boolean;
  attackerFaction: string;
  defenderFaction: string;
  attackerArmyId: string;
  defenderArmyId: string | null;
  attackerCommander: Commander;
  defenderCommander: Commander;
  fortLevel: number;
  wallHp: number;
  maxWallHp: number;
  gateHp: number;
  maxGateHp: number;
  paused: boolean;
  speed: 1 | 2 | 3;
  elapsed: number;
  units: BattleUnit[];
  projectiles: Projectile[];
  particles: BattleParticle[];
  logKeys: string[];
  finished: boolean;
  winner: 'attacker' | 'defender' | null;
  initialAttackerMen: number;
  initialDefenderMen: number;
  attackerInitialRegiments: { id: string; type: UnitClass; count: number }[];
  defenderInitialRegiments: { id: string; type: UnitClass; count: number }[];
  // V8.1 Tactical depth, AI doctrine & siege phase fields
  aiDifficulty?: 'easy' | 'normal' | 'hard';
  aiDoctrine?: 'steppe' | 'feudal' | 'imperial';
  aiDecisionTimer?: number;
  assaultPhase?: 'bombardment' | 'gate_breach' | 'assault' | 'field';
  attackerSupply?: number; // 0-100
  defenderSupply?: number; // 0-100
  eventsLog?: string[];
  gateBreachedNotified?: boolean;
  encirclementDetected?: boolean;
}

export interface TacticalUnitPlanEntry {
  regimentId: string;
  x: number;
  z: number;
  plannedPath: { x: number; z: number }[];
  plannedOrder: BattleOrderType;
  role?: BattleUnit['role'];
  formation: FormationType;
}

export interface TacticalPlanSnapshot {
  savedAt: string;
  isSiege: boolean;
  entries: TacticalUnitPlanEntry[];
}

export interface EconomyBreakdown {
  grossTax: number;
  tradeBonus: number;
  foodProduced: number;
  foodConsumed: number;
  armyUpkeep: number;
  netGold: number;
  netFood: number;
  connectedTradeRoutes: number;
  occupationLossGold?: number;
  seasonModLabel?: string;
  warExhaustionPenalty?: number;
}

export interface BattleReport {
  provinceId: string;
  provinceName: string;
  winner: 'attacker' | 'defender';
  attackerFaction: string;
  defenderFaction: string;
  attackerLost: number;
  defenderLost: number;
  capturedProvince: boolean;
  lootGold: number;
  wallBreached: boolean;
  durationSec: number;
  // V10.1 Occupation vs annexation clarity
  occupiedOnly?: boolean;
  occupiedInternalName?: string | null;
  warScoreDelta?: number;
}

export interface NavalCombatReport {
  seaZoneId: string;
  seaZoneName: string;
  attackerFaction: string;
  defenderFaction: string;
  winner: 'attacker' | 'defender';
  attackerLosses: Record<ShipClass, number>;
  defenderLosses: Record<ShipClass, number>;
  moraleImpact: number;
  summary: string;
}

export interface HistoricalStrengthNote {
  factionId: string;
  factionName: string;
  year: string;
  operationalRange: string;
  nominalNote: string;
  confidence: ConfidenceTier;
  source: string;
}

export interface SettingsState {
  language: Locale;
  graphicsQuality: 'low' | 'medium' | 'high';
  shadowsEnabled: boolean;
  soundEnabled: boolean;
  soundVolume: number; // 0-100
  cameraSensitivity: number; // 0.5-2
  edgeScroll: boolean;
  autoPauseOnContact: boolean;
  turnIntervalMonths: 3 | 6 | 12;
  difficulty: 'easy' | 'normal' | 'hard';
  hudDensity: 'compact' | 'standard';
  showConfidenceBadges: boolean;
  highContrast: boolean;
}

export interface CampaignState {
  schemaVersion: 'v8';
  turn: number;
  year: number;
  month: number; // 1-12
  season: Season;
  playerFactionId: string;
  selectedProvinceId: string | null;
  selectedArmyId: string | null;
  selectedFleetId: string | null;
  plannedRoute: string[];
  provinces: Record<string, ProvinceState>;
  factions: Record<string, FactionState>;
  armies: Record<string, Army>;
  fleets: Record<string, Fleet>;
  events: HistoricalEvent[];
  activeEventId: string | null;
  lastNavalReport: NavalCombatReport | null;
  lastBattleReport: BattleReport | null;
  gameResult: 'playing' | 'victory' | 'defeat';
  notifications: string[];
  migratedFrom: string | null;
  eventLog?: CampaignLogEntry[];
}

export interface SaveEnvelope {
  schemaVersion: 'v8';
  gameVersion?: string;
  savedAt: string;
  campaign: CampaignState;
  settings: SettingsState;
  tacticalPlan?: TacticalPlanSnapshot | null;
}
