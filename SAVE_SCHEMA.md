# Save Schema & Version Documentation (Turon Fathi: 1404 — V10.2)

## Version Alignment

| Surface | Value | Notes |
|---|---|---|
| Application release (`GAME_VERSION`) | `10.2.0` | Matches HTML `<title>` (`Turon Fathi: 1404 — V10.2 (The Timurid Era)`) and localized strings. |
| Save envelope schema (`SAVE_SCHEMA_VERSION`) | `'v8'` | Retained for full backward compatibility with all existing V8–V10.2 saves in `localStorage` and exported JSON files. |
| Metadata `name` (`metadata.json`) | `Turon Fathi: 1404 V7` | Preserved intentionally so external app identity is not renamed; `description` updated to document V10.2. |

## `SaveEnvelope` Structure

```ts
export interface SaveEnvelope {
  schemaVersion: 'v8';
  gameVersion?: string;                 // Added in Phase 0 ('10.2.0')
  savedAt: string;                      // ISO-8601 timestamp
  campaign: CampaignState;              // 80 provinces, factions, armies, fleets, events, logs
  settings: SettingsState;              // UI, audio, difficulty, graphics, language preferences
  tacticalPlan?: TacticalPlanSnapshot | null; // Added in Phase 0 (optional for backward compatibility)
}
```

## Storage Keys & Non-Destructive Migration Chain

| Key | Purpose | Mutated by migration? |
|---|---|---|
| `turon_fathi_1404_v8` | Primary `SaveEnvelope` storage (`schemaVersion: 'v8'`) | Active read/write |
| `turon_fathi_1404_v8_settings` | Standalone settings persistence | Active read/write |
| `tf1404_tactical_plan_v10` | Legacy/mirror tactical planner snapshot (now also embedded in `SaveEnvelope.tacticalPlan`) | Mirrored, never deleted |
| `tf1404_tactical_plan_v91` | Legacy V9.1 tactical planner snapshot | Read-only fallback |
| `turon_fathi_1404_v7_1` | Legacy V7.1 save (preserves `dockSea` theater locks) | **Never modified/deleted** |
| `turon_fathi_1404_v7` | Legacy V7 save | **Never modified/deleted** |
| `turon_fathi_1404_v4` | Legacy V4 save | **Never modified/deleted** |

## Recovery Guarantees

1. `loadEnvelopeOrMigrate` checks `v8` first, then migrates `v7.1` → `v7` → `v4` without touching any legacy key.
2. `validateAndRepairCampaign` clamps/repairs `turn`, `year`, `month`, `gold`, `food`, `sciencePoints`, `stability`, `reputation`, `warExhaustion`, `loyalty`, `prosperity`, `rebellionRisk`, `occupationResistance`, `techLevels`, `relations`, and `buildings`.
3. `tacticalPlan` inside `SaveEnvelope` is optional and validated by `validateTacticalPlanSnapshot`. Loading an older envelope without `tacticalPlan` seamlessly falls back to `tf1404_tactical_plan_v10` or `tf1404_tactical_plan_v91`.
4. Saving a campaign automatically preserves the current `tacticalPlan` in the envelope even when saved from the campaign map.
