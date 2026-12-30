import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BottomRtsDock } from './components/BottomRtsDock';
import { ContextDrawers } from './components/ContextDrawers';
import { EventAndBattleModals } from './components/EventAndBattleModals';
import { SettingsPopover } from './components/SettingsPopover';
import { TopHudBar, type DrawerTab } from './components/TopHudBar';
import { audioEngine } from './engine/audioEngine';
import {
  autoResolveBattle,
  buildBattleReport,
  createBattleFromCampaign,
  issueOrderToSelected,
  selectAllPlayerUnits,
  selectBattleUnits,
  setSelectedFormation,
  stepBattle,
} from './engine/battleEngine';
import {
  advanceCampaignTurn,
  applyBattleReport,
  buildShip,
  constructBuilding,
  createInitialCampaign,
  moveArmyOneStep,
  planLandRoute,
  recruitRegiment,
  resolveEventOption,
  sailFleet,
  sendDiplomaticGift,
  setDiplomacy,
  startResearch,
} from './engine/campaignEngine';
import {
  detectSavedVersion,
  exportSaveJson,
  importSaveJson,
  loadEnvelopeOrMigrate,
  loadSettingsOnly,
  saveGame,
  saveSettingsOnly,
} from './engine/saveManager';
import { World3DEngine } from './engine/world3DEngine';
import { getDict, t } from './i18n';
import type {
  BattleOrderType,
  BattleReport,
  BattleState,
  BuildingType,
  CampaignState,
  DiplomaticStatus,
  FormationType,
  SettingsState,
  ShipClass,
  UnitClass,
  ZoomLevel,
} from './types/game';

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<World3DEngine | null>(null);
  const campaignRef = useRef<CampaignState>(createInitialCampaign());
  const battleRef = useRef<BattleState | null>(null);
  const settingsRef = useRef<SettingsState>(loadSettingsOnly());

  const [campaign, setCampaign] = useState<CampaignState>(() => campaignRef.current);
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [settings, setSettings] = useState<SettingsState>(() => settingsRef.current);
  const [zoomLevel, setZoomLevel] = useState<ZoomLevel>(1);
  const [activeDrawer, setActiveDrawer] = useState<DrawerTab>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [battleReport, setBattleReport] = useState<BattleReport | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [webglLost, setWebglLost] = useState(false);
  const [started, setStarted] = useState(false);
  const [hasLegacyOrSave, setHasLegacyOrSave] = useState<string | null>(null);

  const pushToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const id = window.setTimeout(() => setToastMsg(null), 2800);
    return () => window.clearTimeout(id);
  }, [toastMsg]);

  const commitCampaign = useCallback(() => {
    const next = { ...campaignRef.current };
    setCampaign(next);
    engineRef.current?.syncCampaign(next);
  }, []);

  const finishBattle = useCallback((finishedBattle: BattleState) => {
    const report = buildBattleReport(finishedBattle);
    applyBattleReport(campaignRef.current, finishedBattle, report);
    battleRef.current = null;
    setBattle(null);
    setBattleReport(report);
    engineRef.current?.setBattleMode(false, null);
    commitCampaign();
    audioEngine.play(report.winner === 'attacker' ? 'victory' : 'defeat');
  }, [commitCampaign]);

  const startBattle = useCallback((attackerArmyId: string, targetProvinceId: string) => {
    const b = createBattleFromCampaign(
      campaignRef.current,
      attackerArmyId,
      targetProvinceId,
      settingsRef.current.autoPauseOnContact
    );
    if (!b) return;
    battleRef.current = b;
    setActiveDrawer(null);
    setSettingsOpen(false);
    setBattle({ ...b, units: [...b.units] });
    engineRef.current?.setBattleMode(true, b);
    audioEngine.play('horn');
  }, []);

  // Detect existing save (V8 / V7.1 / V7 / V4) on mount
  useEffect(() => {
    setHasLegacyOrSave(detectSavedVersion());
    audioEngine.configure(settingsRef.current.soundEnabled, settingsRef.current.soundVolume);
  }, []);

  // Mount Three.js engine once
  useEffect(() => {
    if (!mountRef.current) return;
    let engine: World3DEngine;
    try {
      engine = new World3DEngine(mountRef.current, settingsRef.current, {
        onProvinceClick: (provinceId, rightClick) => {
          const state = campaignRef.current;
          const prevArmy = state.selectedArmyId ? state.armies[state.selectedArmyId] : null;

          if (rightClick && prevArmy && prevArmy.owner === state.playerFactionId && provinceId !== prevArmy.provinceId) {
            const route = planLandRoute(state, prevArmy.provinceId, provinceId);
            state.plannedRoute = route;
            commitCampaign();
            audioEngine.play('march');
            return;
          }

          // Left click: select province and own army there (or plan route if same province already clicked on neighbor)
          state.selectedProvinceId = provinceId;
          const armyHere = Object.values(state.armies).find(
            (a) => a.provinceId === provinceId && a.owner === state.playerFactionId
          );
          if (armyHere) {
            state.selectedArmyId = armyHere.id;
            state.plannedRoute = [];
          } else if (prevArmy && prevArmy.owner === state.playerFactionId && state.provinces[prevArmy.provinceId]?.adj.includes(provinceId)) {
            state.plannedRoute = [provinceId];
          }
          commitCampaign();
          audioEngine.play('select');
        },
        onZoomLevelChange: (lvl) => setZoomLevel(lvl),
        onBattleUnitClick: (unitId, additive) => {
          const b = battleRef.current;
          if (!b) return;
          if (additive) {
            const u = b.units.find((x) => x.id === unitId && x.side === 'attacker');
            if (u) u.selected = !u.selected;
          } else {
            selectBattleUnits(b, [unitId]);
          }
          engineRef.current?.syncBattle(b);
          setBattle({ ...b, units: [...b.units] });
          audioEngine.play('click');
        },
        onBattleGroundOrder: (x, z, targetUnitId) => {
          const b = battleRef.current;
          if (!b) return;
          const targetEnemy = targetUnitId ? b.units.find((u) => u.id === targetUnitId && u.side === 'defender') : null;
          issueOrderToSelected(b, targetEnemy ? 'attack' : 'move', x, z, targetEnemy?.id || null);
          engineRef.current?.syncBattle(b);
          setBattle({ ...b, units: [...b.units] });
          audioEngine.play(targetEnemy ? 'horn' : 'march');
        },
        onContextLost: () => setWebglLost(true),
        onContextRestored: () => setWebglLost(false),
      });
      engineRef.current = engine;
      engine.syncCampaign(campaignRef.current);
    } catch {
      setWebglLost(true);
      return;
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [commitCampaign]);

  // Real-time battle simulation tick loop (throttled HUD snapshots!)
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let lastHudSync = 0;
    let lastSfx = 0;

    const tick = (ts: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.06, (ts - lastTs) / 1000);
      lastTs = ts;

      const b = battleRef.current;
      if (!b) return;

      const ev = stepBattle(b, dt);
      engineRef.current?.syncBattle(b);

      if (ts - lastSfx > 380) {
        if (ev.siegeHit) {
          audioEngine.play('siege');
          lastSfx = ts;
        } else if (ev.firedVolley) {
          audioEngine.play('volley');
          lastSfx = ts;
        } else if (ev.meleeClash) {
          audioEngine.play('clash');
          lastSfx = ts;
        }
      }

      if (b.finished) {
        finishBattle(b);
        return;
      }

      if (ts - lastHudSync > 120) {
        lastHudSync = ts;
        setBattle({ ...b, units: [...b.units] });
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [finishBattle]);

  // Keyboard shortcuts: SPACE pause, 1/2/3 speed, Escape close drawers/settings
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        setActiveDrawer(null);
        setSettingsOpen(false);
        return;
      }
      const b = battleRef.current;
      if (b) {
        if (e.code === 'Space') {
          e.preventDefault();
          b.paused = !b.paused;
          setBattle({ ...b, units: [...b.units] });
        } else if (e.key === '1' || e.key === '2' || e.key === '3') {
          b.speed = Number(e.key) as 1 | 2 | 3;
          setBattle({ ...b, units: [...b.units] });
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleSettingsChange = (next: SettingsState) => {
    settingsRef.current = next;
    setSettings(next);
    saveSettingsOnly(next);
    audioEngine.configure(next.soundEnabled, next.soundVolume);
    engineRef.current?.updateSettings(next);
  };

  const handleExecuteRouteStep = () => {
    const state = campaignRef.current;
    const armyId = state.selectedArmyId;
    if (!armyId || state.plannedRoute.length === 0) return;
    const nextProv = state.plannedRoute[0];
    const res = moveArmyOneStep(state, armyId, nextProv);
    if (res.battleTriggered && res.defenderProvinceId) {
      state.plannedRoute = [];
      startBattle(armyId, res.defenderProvinceId);
      return;
    }
    if (res.moved) {
      state.plannedRoute.shift();
      state.selectedProvinceId = nextProv;
      engineRef.current?.focusProvince(nextProv);
      audioEngine.play('march');
    } else if (res.reason) {
      pushToast(t(settings.language, res.reason));
    }
    commitCampaign();
  };

  const handleEndTurn = () => {
    advanceCampaignTurn(campaignRef.current, settingsRef.current);
    commitCampaign();
    audioEngine.play('click');
  };

  const handleSave = () => {
    const ok = saveGame(campaignRef.current, settingsRef.current);
    pushToast(ok ? t(settings.language, 'messages.saved') : 'Save failed');
    setHasLegacyOrSave('v8');
  };

  const handleLoadOrMigrate = () => {
    const loaded = loadEnvelopeOrMigrate(createInitialCampaign);
    if (!loaded) {
      pushToast(t(settings.language, 'messages.noSave'));
      return;
    }
    campaignRef.current = loaded.campaign;
    settingsRef.current = loaded.settings;
    setSettings(loaded.settings);
    engineRef.current?.updateSettings(loaded.settings);
    commitCampaign();
    if (loaded.campaign.selectedProvinceId) {
      engineRef.current?.focusProvince(loaded.campaign.selectedProvinceId);
    }
    pushToast(
      loaded.migratedFrom
        ? `${t(settings.language, 'messages.migrated')} (${loaded.migratedFrom.toUpperCase()})`
        : t(settings.language, 'messages.loaded')
    );
    setStarted(true);
  };

  const dict = getDict(settings.language);

  return (
    <div className={`relative w-screen h-screen overflow-hidden bg-[#D9CEB8] ${settings.highContrast ? 'contrast-125' : ''}`}>
      {/* Full-viewport Three.js WebGL canvas */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Graceful WebGL fallback overlay */}
      {webglLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1511]/95 p-6 text-center text-[#F4ECE0]">
          <div className="max-w-sm space-y-3 border border-[#C6A25A] p-6 bg-[#14110E]">
            <h2 className="font-serif text-lg text-[#E8C97E]">{dict.webglFallbackTitle}</h2>
            <p className="text-xs text-[#D8CBB0]">{dict.webglFallbackBody}</p>
            <button onClick={() => window.location.reload()} className="px-4 py-1.5 bg-[#C6A25A] text-[#14110E] text-xs font-semibold">
              {dict.retry}
            </button>
          </div>
        </div>
      )}

      {/* Subtle launch overlay letting user jump straight into sunlit 1404 world or resume V4/V7/V7.1 save */}
      {!started && !webglLost && (
        <div className="fixed inset-0 z-30 flex items-end justify-center pb-16 pointer-events-none">
          <div className="pointer-events-auto flex flex-col items-center gap-3 px-8 py-5 bg-[#14110E]/92 border border-[#C6A25A]/60 text-center text-[#F4ECE0]">
            <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-wider text-[#E8C97E]">
              {dict.appTitle}
            </h1>
            <p className="text-xs tracking-widest uppercase text-[#C8B99D]">{dict.appSubtitle}</p>
            <div className="flex items-center gap-2.5 pt-1">
              <button
                onClick={() => {
                  setStarted(true);
                  audioEngine.play('horn');
                }}
                className="px-6 py-2 bg-[#C6A25A] hover:bg-[#D6B46C] text-[#14110E] font-serif font-semibold text-sm tracking-wide"
              >
                {dict.newCampaign}
              </button>
              {hasLegacyOrSave && (
                <button
                  onClick={handleLoadOrMigrate}
                  className="px-4 py-2 bg-[#262019] hover:bg-[#332A20] border border-[#C6A25A]/45 text-[#E8C97E] text-xs font-semibold"
                >
                  {dict.continueCampaign} ({hasLegacyOrSave.toUpperCase()})
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Top HUD bar */}
      <TopHudBar
        campaign={campaign}
        locale={settings.language}
        zoomLevel={zoomLevel}
        inBattle={battle !== null}
        activeDrawer={activeDrawer}
        settingsOpen={settingsOpen}
        onSelectDrawer={(tab) => {
          setActiveDrawer(tab);
          setSettingsOpen(false);
        }}
        onToggleSettings={() => setSettingsOpen((o) => !o)}
        onJumpLod={(lvl) => {
          engineRef.current?.setZoomLevel(lvl);
          setZoomLevel(lvl);
        }}
      />

      {/* Context Slide-Over Drawers */}
      {!battle && (
        <ContextDrawers
          tab={activeDrawer}
          campaign={campaign}
          locale={settings.language}
          showConfidenceBadges={settings.showConfidenceBadges}
          onClose={() => setActiveDrawer(null)}
          onBuild={(provId, b: BuildingType) => {
            if (constructBuilding(campaignRef.current, provId, b)) {
              commitCampaign();
              audioEngine.play('coin');
              pushToast(t(settings.language, 'messages.built'));
            } else {
              pushToast(t(settings.language, 'messages.noGold'));
            }
          }}
          onSetTax={(provId, tax) => {
            const p = campaignRef.current.provinces[provId];
            if (p) p.taxLevel = tax;
            commitCampaign();
          }}
          onRecruit={(armyId, u: UnitClass) => {
            const res = recruitRegiment(campaignRef.current, armyId, u);
            if (res.ok) {
              commitCampaign();
              audioEngine.play('coin');
              pushToast(t(settings.language, 'messages.recruited'));
            } else if (res.reason) {
              pushToast(t(settings.language, res.reason));
            }
          }}
          onStartResearch={(techId) => {
            if (startResearch(campaignRef.current, campaignRef.current.playerFactionId, techId)) {
              commitCampaign();
              audioEngine.play('select');
              pushToast(t(settings.language, 'messages.researchStarted'));
            }
          }}
          onDiplomacy={(targetId, status: DiplomaticStatus) => {
            setDiplomacy(campaignRef.current, campaignRef.current.playerFactionId, targetId, status);
            commitCampaign();
            audioEngine.play('click');
            pushToast(t(settings.language, 'messages.treatySigned'));
          }}
          onGift={(targetId) => {
            if (sendDiplomaticGift(campaignRef.current, campaignRef.current.playerFactionId, targetId, 15)) {
              commitCampaign();
              audioEngine.play('coin');
              pushToast(t(settings.language, 'messages.treatySigned'));
            }
          }}
          onSailFleet={(fleetId, seaZoneId) => {
            const res = sailFleet(campaignRef.current, fleetId, seaZoneId);
            if (!res.ok && res.reason) {
              pushToast(t(settings.language, res.reason));
              return;
            }
            commitCampaign();
            audioEngine.play(res.report ? 'siege' : 'march');
          }}
          onBuildShip={(fleetId, sc: ShipClass) => {
            if (buildShip(campaignRef.current, fleetId, sc)) {
              commitCampaign();
              audioEngine.play('coin');
            } else {
              pushToast(t(settings.language, 'messages.noGold'));
            }
          }}
        />
      )}

      {/* Floating Settings Popover (10 categories + live UZ / EN toggle) */}
      <SettingsPopover
        open={settingsOpen}
        settings={settings}
        onChange={handleSettingsChange}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSave}
        onLoad={handleLoadOrMigrate}
        onExport={() => exportSaveJson(campaignRef.current, settingsRef.current)}
        onImport={async (file) => {
          const env = await importSaveJson(file);
          if (env) {
            campaignRef.current = env.campaign;
            handleSettingsChange(env.settings);
            commitCampaign();
            pushToast(t(settings.language, 'messages.loaded'));
          } else {
            pushToast(t(settings.language, 'messages.noSave'));
          }
        }}
      />

      {/* Bottom RTS Dock */}
      <BottomRtsDock
        campaign={campaign}
        battle={battle}
        locale={settings.language}
        onEndTurn={handleEndTurn}
        onClearRoute={() => {
          campaignRef.current.plannedRoute = [];
          commitCampaign();
        }}
        onExecuteRouteStep={handleExecuteRouteStep}
        onToggleBattlePause={() => {
          const b = battleRef.current;
          if (!b) return;
          b.paused = !b.paused;
          setBattle({ ...b, units: [...b.units] });
        }}
        onSetBattleSpeed={(spd) => {
          const b = battleRef.current;
          if (!b) return;
          b.speed = spd;
          setBattle({ ...b, units: [...b.units] });
        }}
        onSetFormation={(f: FormationType) => {
          const b = battleRef.current;
          if (!b) return;
          setSelectedFormation(b, f);
          setBattle({ ...b, units: [...b.units] });
        }}
        onIssueOrder={(o: BattleOrderType) => {
          const b = battleRef.current;
          if (!b) return;
          issueOrderToSelected(b, o);
          engineRef.current?.syncBattle(b);
          setBattle({ ...b, units: [...b.units] });
          audioEngine.play(o === 'charge' ? 'horn' : 'march');
        }}
        onSelectAllUnits={() => {
          const b = battleRef.current;
          if (!b) return;
          selectAllPlayerUnits(b);
          engineRef.current?.syncBattle(b);
          setBattle({ ...b, units: [...b.units] });
        }}
        onResolveBattle={() => {
          const b = battleRef.current;
          if (!b) return;
          autoResolveBattle(b);
          finishBattle(b);
        }}
      />

      {/* Event / Battle Sync / Victory-Defeat Modals */}
      <EventAndBattleModals
        campaign={campaign}
        locale={settings.language}
        battleReport={battleReport}
        onChooseEventOption={(evId, optId) => {
          resolveEventOption(campaignRef.current, evId, optId);
          commitCampaign();
          audioEngine.play('select');
        }}
        onCloseReport={() => setBattleReport(null)}
        onRestart={() => {
          campaignRef.current = createInitialCampaign();
          battleRef.current = null;
          setBattle(null);
          setBattleReport(null);
          commitCampaign();
        }}
      />

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 px-4 py-1.5 bg-[#14110E]/95 border border-[#C6A25A] text-xs font-medium text-[#E8C97E]">
          {toastMsg}
        </div>
      )}
    </div>
  );
}

export default App;
