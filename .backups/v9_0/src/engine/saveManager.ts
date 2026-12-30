import { LEGACY_TO_V8_UNIT, SAVE_KEYS, UNIT_DEFS } from '../data/historicalData';
import { getPoliticalMapColor } from '../data/politicalPalette';
import type { CampaignState, LegacyUnitKey, Regiment, SaveEnvelope, SettingsState } from '../types/game';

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

export function saveGame(campaign: CampaignState, settings: SettingsState): boolean {
  try {
    const envelope: SaveEnvelope = {
      schemaVersion: 'v8',
      savedAt: new Date().toISOString(),
      campaign,
      settings,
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
): { campaign: CampaignState; settings: SettingsState; migratedFrom: string | null } | null {
  try {
    const rawV8 = localStorage.getItem(SAVE_KEYS.v8);
    if (rawV8) {
      const parsed = JSON.parse(rawV8) as SaveEnvelope;
      if (parsed && parsed.schemaVersion === 'v8' && parsed.campaign && parsed.campaign.provinces) {
        // Harmonize loaded save colors onto the restrained V9.0 political palette
        for (const fac of Object.values(parsed.campaign.factions || {})) {
          fac.color = getPoliticalMapColor(fac.id, fac.isNeutral);
        }
        return {
          campaign: parsed.campaign,
          settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
          migratedFrom: parsed.campaign.migratedFrom || null,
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

export function exportSaveJson(campaign: CampaignState, settings: SettingsState): void {
  const envelope: SaveEnvelope = {
    schemaVersion: 'v8',
    savedAt: new Date().toISOString(),
    campaign,
    settings,
  };
  const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `turon_fathi_1404_v8_turn${campaign.turn}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importSaveJson(file: File): Promise<SaveEnvelope | null> {
  try {
    const text = await file.text();
    const parsed = JSON.parse(text) as SaveEnvelope;
    if (parsed && parsed.schemaVersion === 'v8' && parsed.campaign && parsed.campaign.provinces) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}
