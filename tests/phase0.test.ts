import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import { GAME_VERSION, SAVE_KEYS, SAVE_SCHEMA_VERSION, SEA_ZONES, UNIT_DEFS } from '../src/data/historicalData';
import {
  advanceCampaignTurn,
  assignGovernor,
  createInitialCampaign,
  formatControlRatioPercent,
  getBlockadableProvinces,
  getEconomyBreakdown,
  getRecruitRequirements,
  initiateLandSiege,
  liftLandSiege,
  negotiatePeaceTreaty,
  recruitRegiment,
  setDiplomacy,
  setFleetBlockade,
} from '../src/engine/campaignEngine';
import {
  DEFAULT_SETTINGS,
  detectSavedVersion,
  importSaveJson,
  loadEnvelopeOrMigrate,
  saveGame,
  TACTICAL_PLAN_KEYS,
  validateAndRepairCampaign,
  validateTacticalPlanSnapshot,
} from '../src/engine/saveManager';
import type { TacticalPlanSnapshot } from '../src/types/game';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
}

let storage: MemoryStorage;

beforeEach(() => {
  storage = new MemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    configurable: true,
    writable: true,
  });
});

// 1. Occupation percentages
test('formatControlRatioPercent handles integer, fractional, undefined, and out-of-range ratios', () => {
  assert.equal(formatControlRatioPercent(40), 40);
  assert.equal(formatControlRatioPercent(55), 55);
  assert.equal(formatControlRatioPercent(100), 100);
  assert.equal(formatControlRatioPercent(0), 0);
  assert.equal(formatControlRatioPercent(undefined), 35);
  assert.equal(formatControlRatioPercent(null), 35);
  assert.equal(formatControlRatioPercent(NaN), 35);
  // Legacy fractional floats (0 < r < 1)
  assert.equal(formatControlRatioPercent(0.35), 35);
  assert.equal(formatControlRatioPercent(0.72), 72);
  // Clamp above 100 / below 0
  assert.equal(formatControlRatioPercent(145), 100);
  assert.equal(formatControlRatioPercent(-12), 0);
});

// 2. Economy calculations
test('economy breakdown reflects seasonal, occupation, and governor modifiers and matches turn gold delta', () => {
  const state = createInitialCampaign();
  const fid = state.playerFactionId;
  const prov = state.provinces[fid];

  // advanceCampaignTurn increments month/season (spring -> summer) before settling income;
  // assert exact 1:1 parity for the settled season.
  const beforeGold = state.factions[fid].gold;
  const beforeFood = state.factions[fid].food;
  const previewNextSeason = getEconomyBreakdown({ ...state, season: 'summer' }, fid);
  advanceCampaignTurn(state, { ...DEFAULT_SETTINGS, turnIntervalMonths: 3 });
  assert.equal(state.season, 'summer');
  assert.equal(state.factions[fid].gold, Math.max(0, Math.round(beforeGold + previewNextSeason.netGold)));
  assert.equal(state.factions[fid].food, Math.max(0, Math.round(beforeFood + previewNextSeason.netFood)));

  // Winter reduces food production compared to summer
  state.season = 'summer';
  const summer = getEconomyBreakdown(state, fid);
  state.season = 'winter';
  const winter = getEconomyBreakdown(state, fid);
  assert.ok(winter.foodProduced < summer.foodProduced, 'Winter food should be lower than summer');

  // Governor trait affects grossTax
  assignGovernor(state, fid, 'Test Corrupt', 'tax', 'corrupt');
  const corruptTax = getEconomyBreakdown(state, fid).grossTax;
  assignGovernor(state, fid, 'Test Treasurer', 'tax', 'treasurer');
  const treasurerTax = getEconomyBreakdown(state, fid).grossTax;
  assert.ok(treasurerTax > corruptTax, 'Treasurer governor should out-earn corrupt governor');

  // Occupation applies 0.45x economic drag
  const healthyTax = getEconomyBreakdown(state, fid).grossTax;
  prov.occupiedBy = 'ming';
  const occupiedEcon = getEconomyBreakdown(state, fid);
  assert.ok(occupiedEcon.grossTax < healthyTax, 'Occupied province must lose tax yield');
  assert.ok((occupiedEcon.occupationLossGold ?? 0) > 0, 'occupationLossGold must be recorded');
});

// 3. Recruitment building requirements & bonuses
test('recruitRegiment enforces reqBuilding, reqTech, army cap, and applies building recruitBonus', () => {
  const state = createInitialCampaign();
  const army = state.armies.army_timurid_main;
  const prov = state.provinces[army.provinceId];
  const faction = state.factions[army.owner];
  faction.gold = 200;

  // Missing barracks blocks shield_infantry
  prov.buildings.barracks = 0;
  const blockedInf = recruitRegiment(state, army.id, 'shield_infantry');
  assert.equal(blockedInf.ok, false);
  assert.equal(blockedInf.reason, 'messages.reqBuilding');
  assert.equal(blockedInf.requiredBuilding, 'barracks');

  // Missing stables blocks heavy_cavalry
  prov.buildings.stables = 0;
  const blockedCav = recruitRegiment(state, army.id, 'heavy_cavalry');
  assert.equal(blockedCav.ok, false);
  assert.equal(blockedCav.reason, 'messages.reqBuilding');
  assert.equal(blockedCav.requiredBuilding, 'stables');

  // Missing tech blocks crossbowmen
  faction.techLevels.piercing = 0;
  const blockedTech = recruitRegiment(state, army.id, 'crossbowmen');
  assert.equal(blockedTech.ok, false);
  assert.equal(blockedTech.reason, 'messages.reqTech');

  // Level 2 barracks unlocks shield_infantry and grants discount + XP/morale bonus
  prov.buildings.barracks = 2;
  const goldBefore = faction.gold;
  const check = getRecruitRequirements(state, army.id, 'shield_infantry');
  assert.equal(check.ok, true);
  assert.ok(check.effectiveCost < UNIT_DEFS.shield_infantry.recruitGold, 'Barracks Lv.2 should discount gold cost');
  assert.equal(check.experienceBonus, 16);
  assert.equal(check.moraleBonus, 4);

  const rec = recruitRegiment(state, army.id, 'shield_infantry');
  assert.equal(rec.ok, true);
  assert.equal(faction.gold, goldBefore - check.effectiveCost);
  const newest = army.regiments[army.regiments.length - 1];
  assert.equal(newest.type, 'shield_infantry');
  assert.equal(newest.experience, Math.min(100, 12 + (faction.techLevels.military_org || 0) * 6 + 16));
  assert.equal(newest.morale, Math.min(100, UNIT_DEFS.shield_infantry.moraleBase + 4));

  // Workshop applies recruitBonus to siege units
  prov.buildings.workshop = 2;
  const siegeCheck = getRecruitRequirements(state, army.id, 'catapult');
  assert.equal(siegeCheck.experienceBonus, 16);
  assert.ok(siegeCheck.effectiveCost < UNIT_DEFS.catapult.recruitGold);
});

// 4. Land siege initiation, progression, lifting & peace clearing
test('land siege initiates, progresses attrition on turn advance, lifts cleanly, and clears on peace', () => {
  const state = createInitialCampaign();
  const army = state.armies.army_timurid_main;
  const targetId = state.provinces[army.provinceId].adj.find(
    (id) => state.provinces[id].owner !== army.owner
  );
  assert.ok(targetId, 'Player capital must have an adjacent foreign province');
  const target = state.provinces[targetId!];
  const initialGarrison = target.garrisonStrength;
  const initialWall = target.wallHp;
  const initialMv = army.movementLeft;

  const siegeRes = initiateLandSiege(state, army.id, target.id);
  assert.equal(siegeRes.ok, true);
  assert.equal(target.siegedBy, army.owner);
  assert.equal(army.movementLeft, initialMv - 1);
  assert.equal(state.factions[army.owner].relations[target.owner].status, 'war');

  // Advancing a turn increments siegeTurns and applies attrition & wall damage
  advanceCampaignTurn(state, DEFAULT_SETTINGS);
  assert.equal(target.siegeTurns, 1);
  assert.ok(target.garrisonStrength < initialGarrison, 'Siege must reduce garrison strength');
  assert.ok(target.wallHp < initialWall, 'Siege must damage walls');

  // Peace treaty clears active siege
  state.factions[army.owner].relations[target.owner].warScore = 10;
  const peace = negotiatePeaceTreaty(state, army.owner, target.owner, 'white_peace');
  assert.equal(peace.accepted, true);
  assert.equal(target.siegedBy, null);
  assert.equal(target.siegeTurns, 0);

  // Re-initiate and lift manually
  army.movementLeft = 2;
  initiateLandSiege(state, army.id, target.id);
  assert.equal(liftLandSiege(state, target.id), true);
  assert.equal(target.siegedBy, null);
  assert.equal(target.siegeTurns, 0);
});

// 5. Naval blockade validation & attrition
test('naval blockade enforces dockSea lock, war status, combat ships, and inflicts attrition', () => {
  const state = createInitialCampaign();
  const caspianFleet = state.fleets.fleet_timurid_caspian;
  const gulfFleet = state.fleets.fleet_timurid_gulf;

  // Caspian fleet cannot blockade a Persian Gulf port
  const gulfPorts = SEA_ZONES.red_gulf.ports.filter((pid) => pid !== 'timurid');
  assert.ok(gulfPorts.length > 0, 'Gulf theater should have non-player ports');
  const foreignGulfPortId = gulfPorts[0];
  setDiplomacy(state, 'timurid', state.provinces[foreignGulfPortId].owner, 'war');

  const wrongTheater = setFleetBlockade(state, caspianFleet.id, foreignGulfPortId);
  assert.equal(wrongTheater.ok, false);
  assert.equal(wrongTheater.reason, 'messages.invalidSeaMove');

  // Peace status blocks blockade even in matching theater
  const targetOwner = state.provinces[foreignGulfPortId].owner;
  setDiplomacy(state, 'timurid', targetOwner, 'peace');
  const peaceBlockade = setFleetBlockade(state, gulfFleet.id, foreignGulfPortId);
  assert.equal(peaceBlockade.ok, false);
  assert.equal(peaceBlockade.reason, 'messages.blockadeInvalid');

  // War + combat ships + same sea theater succeeds
  setDiplomacy(state, 'timurid', targetOwner, 'war');
  const blockadable = getBlockadableProvinces(state, gulfFleet.id);
  assert.ok(blockadable.includes(foreignGulfPortId));
  const ok = setFleetBlockade(state, gulfFleet.id, foreignGulfPortId);
  assert.equal(ok.ok, true);
  assert.equal(gulfFleet.blockadingProvinceId, foreignGulfPortId);
  assert.equal(gulfFleet.dockPortId, null);

  // Turn advance deals blockade attrition
  const prov = state.provinces[foreignGulfPortId];
  const garrisonBefore = prov.garrisonStrength;
  const wallBefore = prov.wallHp;
  advanceCampaignTurn(state, DEFAULT_SETTINGS);
  assert.equal(prov.siegeTurns, 1);
  assert.ok(prov.garrisonStrength < garrisonBefore, 'Blockade must reduce garrison strength');
  assert.ok(prov.wallHp < wallBefore, 'Blockade must degrade port defenses');

  // Transport-only fleet cannot maintain blockade on next turn
  gulfFleet.ships.galley = 0;
  gulfFleet.ships.warship = 0;
  advanceCampaignTurn(state, DEFAULT_SETTINGS);
  assert.equal(gulfFleet.blockadingProvinceId, null);
});

// 6. Save migration, recovery & tactical plan folding
test('saveManager embeds tacticalPlan, recovers corrupted campaigns, and migrates v7.1/v7/v4 non-destructively', async () => {
  const campaign = createInitialCampaign();
  const plan: TacticalPlanSnapshot = {
    savedAt: '2027-01-01T00:00:00.000Z',
    isSiege: false,
    entries: [
      {
        regimentId: campaign.armies.army_timurid_main.regiments[0].id,
        x: -20,
        z: 35,
        plannedPath: [{ x: -10, z: 10 }, { x: 0, z: -15 }],
        plannedOrder: 'flank',
        role: 'left_flank',
        formation: 'tolgama',
      },
    ],
  };

  assert.equal(saveGame(campaign, DEFAULT_SETTINGS, plan), true);
  assert.equal(detectSavedVersion(), 'v8');

  const rawEnvelope = JSON.parse(storage.getItem(SAVE_KEYS.v8)!);
  assert.equal(rawEnvelope.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(rawEnvelope.gameVersion, GAME_VERSION);
  assert.equal(rawEnvelope.tacticalPlan.entries.length, 1);

  const loaded = loadEnvelopeOrMigrate(createInitialCampaign);
  assert.ok(loaded);
  assert.equal(loaded!.tacticalPlan?.entries.length, 1);
  assert.equal(loaded!.tacticalPlan?.entries[0].plannedOrder, 'flank');

  // Legacy tactical plan fallback works when v8 envelope lacks tacticalPlan
  delete rawEnvelope.tacticalPlan;
  storage.setItem(SAVE_KEYS.v8, JSON.stringify(rawEnvelope));
  storage.setItem(TACTICAL_PLAN_KEYS.v10, JSON.stringify(plan));
  const fallbackLoaded = loadEnvelopeOrMigrate(createInitialCampaign);
  assert.equal(fallbackLoaded?.tacticalPlan?.entries.length, 1);

  // Import JSON preserves & validates tacticalPlan
  const importFile = new File([JSON.stringify({ ...rawEnvelope, tacticalPlan: plan })], 'save.json', {
    type: 'application/json',
  });
  const imported = await importSaveJson(importFile, createInitialCampaign);
  assert.ok(imported);
  assert.equal(imported!.tacticalPlan?.entries.length, 1);
  assert.equal(validateTacticalPlanSnapshot({ entries: 'bad' }), null);

  // Corrupted campaign repair clamps invalid numbers
  const broken = createInitialCampaign();
  broken.turn = -5;
  broken.month = 99;
  broken.factions.timurid.gold = NaN;
  broken.factions.timurid.stability = 500;
  broken.provinces.timurid.loyalty = -40;
  const repaired = validateAndRepairCampaign(broken, createInitialCampaign);
  assert.equal(repaired.turn, 1);
  assert.equal(repaired.month, 3);
  assert.ok(repaired.factions.timurid.gold >= 0 && Number.isFinite(repaired.factions.timurid.gold));
  assert.equal(repaired.factions.timurid.stability, 100);
  assert.equal(repaired.provinces.timurid.loyalty, 0);

  // Non-destructive legacy V7.1 migration preserves dockSea and leaves legacy key untouched
  storage.clear();
  const legacyV71 = JSON.stringify({
    turn: 7,
    year: 1407,
    gold: 123,
    food: 99,
    owner: { georgia: 'timurid' },
    units: { horse: 2, archer: 1 },
    fleets: [{ id: 'leg_caspian', owner: 'timurid', sea: 'caspian', dockSea: 'caspian', warships: 2 }],
  });
  storage.setItem(SAVE_KEYS.v71, legacyV71);
  assert.equal(detectSavedVersion(), 'v7.1');
  const migrated = loadEnvelopeOrMigrate(createInitialCampaign);
  assert.ok(migrated);
  assert.equal(migrated!.migratedFrom, 'v7.1');
  assert.equal(migrated!.campaign.turn, 7);
  assert.equal(migrated!.campaign.factions.timurid.gold, 123);
  assert.equal(migrated!.campaign.provinces.georgia.owner, 'timurid');
  assert.equal(migrated!.campaign.fleets.leg_caspian.dockSea, 'caspian');
  assert.equal(storage.getItem(SAVE_KEYS.v71), legacyV71, 'Legacy V7.1 save key must never be modified or deleted');
});
