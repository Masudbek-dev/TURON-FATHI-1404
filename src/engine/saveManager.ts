import { GAME_VERSION, LEGACY_TO_V8_UNIT, SAVE_KEYS, SAVE_SCHEMA_VERSION, UNIT_DEFS } from '../data/historicalData';
import { getPoliticalMapColor } from '../data/politicalPalette';
import type {
  CampaignState,
  LegacyUnitKey,
  Regiment,
  SaveEnvelope,
  SettingsState,
  TacticalPlanSnapshot,
} from '../types/game';

export const TACTICAL_PLAN_KEYS = {
  v10: 'tf1404_tactical_plan_v10',
  v91: 'tf1404_tactical_plan_v91',
} as const;

export const DEFAULT_SETTINGS: SettingsState = {
  language: 'uz',
  graphicsQuality: 'high',
  shadowsEnabled: true,
  soundEnabled: true,
  soundVolume: 65,
  cameraSensitivity: 1.0,
  edgeScroll: false,
  autoPauseOnContact: true,
  turnIntervalMonths: 6,
  difficulty: 'normal',
  hudDensity: 'compact',
  showConfidenceBadges: true,
  highContrast: false,
};

export function validateTacticalPlanSnapshot(raw: unknown): TacticalPlanSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<TacticalPlanSnapshot>;
  if (!Array.isArray(candidate.entries)) return null;
  const entries = candidate.entries.filter(
    (e) =>
      e &&
      typeof e === 'object' &&
      typeof e.regimentId === 'string' &&
      Number.isFinite(e.x) &&
      Number.isFinite(e.z) &&
      Array.isArray(e.plannedPath)
  );
  return {
    savedAt: typeof candidate.savedAt === 'string' ? candidate.savedAt : new Date().toISOString(),
    isSiege: Boolean(candidate.isSiege),
    entries,
  };
}

export function readLegacyTacticalPlan(): TacticalPlanSnapshot | null {
  try {
    const raw =
      localStorage.getItem(TACTICAL_PLAN_KEYS.v10) ||
      localStorage.getItem(TACTICAL_PLAN_KEYS.v91);
    if (!raw) return null;
    return validateTacticalPlanSnapshot(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeLegacyTacticalPlan(snapshot: TacticalPlanSnapshot | null): void {
  try {
    if (!snapshot) return;
    localStorage.setItem(TACTICAL_PLAN_KEYS.v10, JSON.stringify(snapshot));
  } catch {
    // ignore quota errors
  }
}

export function saveGame(
  campaign: CampaignState,
  settings: SettingsState,
  tacticalPlan?: TacticalPlanSnapshot | null
): boolean {
  try {
    const resolvedPlan =
      tacticalPlan !== undefined ? tacticalPlan : readLegacyTacticalPlan();
    const envelope: SaveEnvelope = {
      schemaVersion: SAVE_SCHEMA_VERSION,
      gameVersion: GAME_VERSION,
      savedAt: new Date().toISOString(),
      campaign,
      settings,
      tacticalPlan: resolvedPlan ?? null,
    };
    localStorage.setItem(SAVE_KEYS.v8, JSON.stringify(envelope));
    return true;
  } catch {
    return false;
  }
}

export function saveSettingsOnly(settings: SettingsState): void {
  try {
    localStorage.setItem('turon_fathi_1404_v8_settings', JSON.stringify(settings));
  } catch {
    // ignore quota errors
  }
}

export function loadSettingsOnly(): SettingsState {
  try {
    const raw = localStorage.getItem('turon_fathi_1404_v8_settings');
    if (raw) {
      return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<SettingsState>) };
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_SETTINGS };
}

export function detectSavedVersion(): 'v8' | 'v7.1' | 'v7' | 'v4' | null {
  try {
    if (localStorage.getItem(SAVE_KEYS.v8)) return 'v8';
    if (localStorage.getItem(SAVE_KEYS.v71)) return 'v7.1';
    if (localStorage.getItem(SAVE_KEYS.v7)) return 'v7';
    if (localStorage.getItem(SAVE_KEYS.v4)) return 'v4';
  } catch {
    return null;
  }
  return null;
}

export function loadEnvelopeOrMigrate(
  baseFactory: () => CampaignState
): {
  campaign: CampaignState;
  settings: SettingsState;
  migratedFrom: string | null;
  tacticalPlan: TacticalPlanSnapshot | null;
} | null {
  try {
    const rawV8 = localStorage.getItem(SAVE_KEYS.v8);
    if (rawV8) {
      const parsed = JSON.parse(rawV8) as SaveEnvelope;
      if (parsed && parsed.schemaVersion === SAVE_SCHEMA_VERSION && parsed.campaign && parsed.campaign.provinces) {
        const repaired = validateAndRepairCampaign(parsed.campaign, baseFactory);
        const tacticalPlan =
          validateTacticalPlanSnapshot(parsed.tacticalPlan) ?? readLegacyTacticalPlan();
        return {
          campaign: repaired,
          settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
          migratedFrom: repaired.migratedFrom || null,
          tacticalPlan,
        };
      }
    }

    // Non-destructive migration chain: v7.1 -> v7 -> v4 (original legacy keys are NEVER modified or deleted)
    const candidates: { key: string; label: string }[] = [
      { key: SAVE_KEYS.v71, label: 'v7.1' },
      { key: SAVE_KEYS.v7, label: 'v7' },
      { key: SAVE_KEYS.v4, label: 'v4' },
    ];

    for (const c of candidates) {
      const raw = localStorage.getItem(c.key);
      if (!raw) continue;
      const legacy = JSON.parse(raw) as Record<string, unknown>;
      const migrated = migrateLegacySave(legacy, c.label, baseFactory);
      return {
        campaign: migrated,
        settings: loadSettingsOnly(),
        migratedFrom: c.label,
        tacticalPlan: readLegacyTacticalPlan(),
      };
    }
  } catch {
    return null;
  }
  return null;
}

function migrateLegacySave(
  legacy: Record<string, unknown>,
  sourceLabel: string,
  baseFactory: () => CampaignState
): CampaignState {
  const fresh = baseFactory();
  fresh.migratedFrom = sourceLabel;

  if (typeof legacy.turn === 'number' && legacy.turn > 0) fresh.turn = legacy.turn;
  if (typeof legacy.year === 'number' && legacy.year >= 1404) fresh.year = legacy.year;
  if (typeof legacy.gold === 'number' && fresh.factions[fresh.playerFactionId]) {
    fresh.factions[fresh.playerFactionId].gold = legacy.gold;
  }
  if (typeof legacy.food === 'number' && fresh.factions[fresh.playerFactionId]) {
    fresh.factions[fresh.playerFactionId].food = legacy.food;
  }
  if (typeof legacy.sp === 'number' && fresh.factions[fresh.playerFactionId]) {
    fresh.factions[fresh.playerFactionId].sciencePoints = legacy.sp;
  }

  // Migrate province owners and armies safely
  const owners = (legacy.owner || legacy.owners) as Record<string, string> | undefined;
  if (owners && typeof owners === 'object') {
    for (const [provId, ownerId] of Object.entries(owners)) {
      if (fresh.provinces[provId] && typeof ownerId === 'string') {
        fresh.provinces[provId].owner = ownerId;
      }
    }
  }

  // Migrate tech levels if present
  const techs = legacy.techs as Record<string, number> | undefined;
  if (techs && fresh.factions[fresh.playerFactionId]) {
    for (const [tid, lvl] of Object.entries(techs)) {
      if (typeof lvl === 'number' && tid in fresh.factions[fresh.playerFactionId].techLevels) {
        fresh.factions[fresh.playerFactionId].techLevels[tid] = lvl;
      }
    }
  }

  // Migrate legacy unit counts into player main army if present
  const units = legacy.units as Record<string, number> | undefined;
  if (units && typeof units === 'object') {
    const mainArmy = Object.values(fresh.armies).find((a) => a.owner === fresh.playerFactionId);
    if (mainArmy) {
      const migratedRegs: Regiment[] = [];
      let idx = 0;
      for (const [key, qty] of Object.entries(units)) {
        const mapped = LEGACY_TO_V8_UNIT[key as LegacyUnitKey];
        if (mapped && typeof qty === 'number' && qty > 0) {
          const def = UNIT_DEFS[mapped];
          const count = Math.min(qty, 6);
          for (let i = 0; i < count; i++) {
            migratedRegs.push({
              id: `mig_${idx++}`,
              type: mapped,
              count: def.headcount,
              maxCount: def.headcount,
              morale: def.moraleBase,
              fatigue: 0,
              experience: 18,
              equipment: 1,
            });
          }
        }
      }
      if (migratedRegs.length > 0) {
        mainArmy.regiments = migratedRegs;
      }
    }
  }

  // Preserve V7.1 dockSea theater isolation when migrating fleets
  const fleets = legacy.fleets as Array<Record<string, unknown>> | undefined;
  if (Array.isArray(fleets)) {
    for (const lf of fleets) {
      const id = String(lf.id || `mig_fleet_${Math.random().toString(36).slice(2, 7)}`);
      const sea = String(lf.sea || lf.seaZoneId || 'caspian');
      const dockSea = lf.dockSea ? String(lf.dockSea) : sea;
      if (lf.owner && typeof lf.owner === 'string' && !fresh.fleets[id]) {
        fresh.fleets[id] = {
          id,
          owner: lf.owner,
          name: String(lf.name || `${lf.owner} Floti`),
          seaZoneId: sea,
          dockPortId: lf.port ? String(lf.port) : null,
          dockSea,
          ships: {
            galley: Number(lf.warships || lf.ships || 2),
            warship: Number(lf.heavy || 1),
            transport: Number(lf.transports || 1),
          },
          morale: 80,
          blockadingProvinceId: null,
          embarkedArmyId: null,
          movementLeft: 2,
        };
      }
    }
  }

  return fresh;
}

export function validateAndRepairCampaign(
  incoming: CampaignState,
  baseFactory: () => CampaignState
): CampaignState {
  const baseline = baseFactory();
  const c: CampaignState = {
    ...baseline,
    ...incoming,
    provinces: { ...baseline.provinces, ...(incoming.provinces || {}) },
    factions: { ...baseline.factions, ...(incoming.factions || {}) },
    armies: incoming.armies && typeof incoming.armies === 'object' ? incoming.armies : baseline.armies,
    fleets: incoming.fleets && typeof incoming.fleets === 'object' ? incoming.fleets : baseline.fleets,
    events: Array.isArray(incoming.events) && incoming.events.length > 0 ? incoming.events : baseline.events,
    eventLog: Array.isArray(incoming.eventLog) ? incoming.eventLog : [],
    notifications: Array.isArray(incoming.notifications) ? incoming.notifications : [],
  };

  if (!Number.isFinite(c.turn) || c.turn < 1) c.turn = 1;
  if (!Number.isFinite(c.year) || c.year < 1404) c.year = 1404;
  if (!Number.isFinite(c.month) || c.month < 1 || c.month > 12) c.month = 3;

  for (const [fid, fac] of Object.entries(c.factions)) {
    const baseFac = baseline.factions[fid];
    fac.color = getPoliticalMapColor(fac.id, fac.isNeutral);
    fac.gold = Number.isFinite(fac.gold) ? Math.max(0, fac.gold) : (baseFac?.gold ?? 20);
    fac.food = Number.isFinite(fac.food) ? Math.max(0, fac.food) : (baseFac?.food ?? 40);
    fac.sciencePoints = Number.isFinite(fac.sciencePoints) ? Math.max(0, fac.sciencePoints) : 0;
    fac.stability = Number.isFinite(fac.stability) ? Math.max(5, Math.min(100, fac.stability)) : 70;
    fac.reputation = Number.isFinite(fac.reputation) ? Math.max(0, Math.min(100, fac.reputation!)) : 68;
    fac.warExhaustion = Number.isFinite(fac.warExhaustion) ? Math.max(0, Math.min(100, fac.warExhaustion!)) : 0;
    fac.techLevels = { ...(baseFac?.techLevels || {}), ...(fac.techLevels || {}) };
    if (!fac.relations || typeof fac.relations !== 'object') fac.relations = baseFac?.relations || {};
  }

  for (const [pid, prov] of Object.entries(c.provinces)) {
    const baseProv = baseline.provinces[pid];
    if (!prov || typeof prov !== 'object') {
      c.provinces[pid] = baseProv;
      continue;
    }
    prov.loyalty = Number.isFinite(prov.loyalty) ? Math.max(0, Math.min(100, prov.loyalty)) : 70;
    prov.prosperity = Number.isFinite(prov.prosperity) ? Math.max(10, Math.min(100, prov.prosperity!)) : 60;
    prov.rebellionRisk = Number.isFinite(prov.rebellionRisk) ? Math.max(0, Math.min(100, prov.rebellionRisk!)) : 0;
    prov.occupationResistance = Number.isFinite(prov.occupationResistance) ? Math.max(0, Math.min(100, prov.occupationResistance!)) : 0;
    if (!prov.buildings || typeof prov.buildings !== 'object') prov.buildings = baseProv?.buildings || {};
  }

  return c;
}

export function exportSaveJson(
  campaign: CampaignState,
  settings: SettingsState,
  tacticalPlan?: TacticalPlanSnapshot | null
): void {
  const resolvedPlan =
    tacticalPlan !== undefined ? tacticalPlan : readLegacyTacticalPlan();
  const envelope: SaveEnvelope = {
    schemaVersion: SAVE_SCHEMA_VERSION,
    gameVersion: GAME_VERSION,
    savedAt: new Date().toISOString(),
    campaign,
    settings,
    tacticalPlan: resolvedPlan ?? null,
  };
  const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `turon_fathi_1404_v10_2_turn${campaign.turn}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importSaveJson(
  file: File,
  baseFactory?: () => CampaignState
): Promise<SaveEnvelope | null> {
  try {
    const text = await file.text();
    const parsed = JSON.parse(text) as SaveEnvelope;
    if (parsed && parsed.schemaVersion === SAVE_SCHEMA_VERSION && parsed.campaign && parsed.campaign.provinces) {
      if (baseFactory) {
        parsed.campaign = validateAndRepairCampaign(parsed.campaign, baseFactory);
      }
      parsed.tacticalPlan =
        validateTacticalPlanSnapshot(parsed.tacticalPlan) ?? readLegacyTacticalPlan();
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}
