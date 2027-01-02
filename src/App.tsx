import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BottomRtsDock } from './components/BottomRtsDock';
import { ContextDrawers } from './components/ContextDrawers';
import { EventAndBattleModals } from './components/EventAndBattleModals';
import { GeneralBannerOverlay } from './components/GeneralBannerOverlay';
import { SettingsPopover } from './components/SettingsPopover';
import { TacticalPlannerOverlay } from './components/TacticalPlannerOverlay';
import { TopHudBar, type DrawerTab } from './components/TopHudBar';
import { audioEngine } from './engine/audioEngine';
import {
  applyTacticalPlanSnapshot,
  applyTolgamaManeuver,
  assignUnitPlannedPath,
  autoResolveBattle,
  buildBattleReport,
  buildTacticalPlanSnapshot,
  clearAllPlannedPaths,
  createBattleFromCampaign,
  deployFormationLine,
  issueOrderToSelected,
  selectAllPlayerUnits,
  selectBattleUnits,
  setSelectedFacing,
  setSelectedFormation,
  setSelectedFormationGeometry,
  setUnitDeployment,
  toggleSelectedReserve,
} from './engine/battleEngine';
import {
  advanceCampaignTurn,
  applyBattleReport,
  assignGovernor,
  buildShip,
  constructBuilding,
  createInitialCampaign,
  demandTributary,
  disembarkArmy,
  embarkArmy,
  initiateLandSiege,
  liftLandSiege,
  moveArmyOneStep,
  negotiatePeaceTreaty,
  offerPeaceTreaty,
  planLandRoute,
  proposeDynasticTie,
  proposeMilitaryAccess,
  proposeTradePact,
  recruitRegiment,
  releaseVassal,
  resolveEventOption,
  sailFleet,
  sendDiplomaticGift,
  sendUltimatum,
  setDiplomacy,
  setFleetBlockade,
  signNonAggression,
  startResearch,
} from './engine/campaignEngine';
import {
  detectSavedVersion,
  exportSaveJson,
  importSaveJson,
  loadEnvelopeOrMigrate,
  loadSettingsOnly,
  readLegacyTacticalPlan,
  saveGame,
  saveSettingsOnly,
  writeLegacyTacticalPlan,
} from './engine/saveManager';
import {
  World3DEngine,
  type ProjectedArmyBanner,
  type ProjectedProvinceLabel,
} from './engine/world3DEngine';
import { useBattleLoop } from './hooks/useBattleLoop';
import { getDict, t } from './i18n';
import type {
  BattleOrderType,
  BattleReport,
  BattleState,
  BuildingType,
  CampaignState,
  DiplomaticStatus,
  FormationType,
  PeaceTermType,
  SettingsState,
  ShipClass,
  TacticalPlanSnapshot,
  UnitClass,
  ZoomLevel,
} from './types/game';

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<World3DEngine | null>(null);
  const campaignRef = useRef<CampaignState>(createInitialCampaign());
  const battleRef = useRef<BattleState | null>(null);
  const settingsRef = useRef<SettingsState>(loadSettingsOnly());
  const tacticalPlanRef = useRef<TacticalPlanSnapshot | null>(readLegacyTacticalPlan());

  const [campaign, setCampaign] = useState<CampaignState>(() => campaignRef.current);
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [settings, setSettings] = useState<SettingsState>(() => settingsRef.current);
  const [zoomLevel, setZoomLevel] = useState<ZoomLevel>(1);
  const [battleViewMode, setBattleViewMode] = useState<'2d' | '3d'>('2d');
  const [overlayBanners, setOverlayBanners] = useState<ProjectedArmyBanner[]>([]);
  const [overlayLabels, setOverlayLabels] = useState<ProjectedProvinceLabel[]>([]);
  const [armyPanelOpen, setArmyPanelOpen] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState<DrawerTab>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showRoutes, setShowRoutes] = useState(false);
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

  const finishBattle = useCallback(
    (finishedBattle: BattleState) => {
      if (finishedBattle.isSkirmish) {
        battleRef.current = null;
        setBattle(null);
        engineRef.current?.setBattleMode(false, null);
        audioEngine.play(finishedBattle.winner === 'attacker' ? 'victory' : 'defeat');
        return;
      }
      const report = buildBattleReport(finishedBattle);
      applyBattleReport(campaignRef.current, finishedBattle, report);
      battleRef.current = null;
      setBattle(null);
      setBattleReport(report);
      engineRef.current?.setBattleMode(false, null);
      commitCampaign();
      audioEngine.play(report.winner === 'attacker' ? 'victory' : 'defeat');
    },
    [commitCampaign]
  );

  const startBattle = useCallback(
    (attackerArmyId: string, targetProvinceId: string, isSkirmish = false, forceUnpaused = false) => {
      const autoPause = forceUnpaused ? false : isSkirmish ? false : settingsRef.current.autoPauseOnContact;
      const b = createBattleFromCampaign(
        campaignRef.current,
        attackerArmyId,
        targetProvinceId,
        autoPause,
        isSkirmish,
        settingsRef.current.difficulty
      );
      if (!b) return;
      battleRef.current = b;
      setActiveDrawer(null);
      setSettingsOpen(false);
      setArmyPanelOpen(false);
      setBattleViewMode('2d');
      setBattle({ ...b, units: [...b.units] });
      engineRef.current?.setBattleMode(true, b);
      audioEngine.play('horn');
    },
    []
  );

  const openBattlefieldForProvince = useCallback(
    (provinceId: string) => {
      if (battleRef.current) return;
      const state = campaignRef.current;
      state.selectedProvinceId = provinceId;
      const playerArmy =
        (state.selectedArmyId && state.armies[state.selectedArmyId]?.owner === state.playerFactionId
          ? state.armies[state.selectedArmyId]
          : null) ||
        Object.values(state.armies).find((a) => a.owner === state.playerFactionId);
      if (!playerArmy) return;
      const targetProv = state.provinces[provinceId];
      const isHostile = targetProv && targetProv.owner !== state.playerFactionId && state.factions[state.playerFactionId]?.relations[targetProv.owner]?.status === 'war';
      // V9.1: Start tactical planning view paused in 2D Plan so the player can position units and draw arrows first!
      startBattle(playerArmy.id, provinceId, !isHostile, false);
    },
    [startBattle]
  );

  const exitSkirmish = useCallback(() => {
    const b = battleRef.current;
    if (!b || !b.isSkirmish) return;
    battleRef.current = null;
    setBattle(null);
    engineRef.current?.setBattleMode(false, null);
    commitCampaign();
  }, [commitCampaign]);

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

          state.selectedProvinceId = provinceId;
          const armyHere = Object.values(state.armies).find(
            (a) => a.provinceId === provinceId && a.owner === state.playerFactionId
          );
          if (armyHere) {
            state.selectedArmyId = armyHere.id;
            state.plannedRoute = [];
          } else if (
            prevArmy &&
            prevArmy.owner === state.playerFactionId &&
            state.provinces[prevArmy.provinceId]?.adj.includes(provinceId)
          ) {
            state.plannedRoute = [provinceId];
          }
          commitCampaign();
          audioEngine.play('select');
        },
        onZoomLevelChange: (lvl) => setZoomLevel(lvl),
        onBattleViewModeChange: (mode) => setBattleViewMode(mode),
        onOverlayProjections: (banners, labels) => {
          setOverlayBanners(banners);
          setOverlayLabels(labels);
        },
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
          const targetEnemy = targetUnitId
            ? b.units.find((u) => u.id === targetUnitId && u.side === 'defender')
            : null;
          issueOrderToSelected(b, targetEnemy ? 'attack' : 'move', x, z, targetEnemy?.id || null);
          engineRef.current?.pulseOrderMarker(x, z, Boolean(targetEnemy));
          engineRef.current?.syncBattle(b);
          setBattle({ ...b, units: [...b.units] });
          audioEngine.play(targetEnemy ? 'horn' : 'march');
          if (b.paused) pushToast(getDict(settingsRef.current.language).dock.pauseHint);
        },
        onContextLost: () => setWebglLost(true),
        onContextRestored: () => setWebglLost(false),
      });
      engineRef.current = engine;
      engine.syncCampaign(campaignRef.current);
      // Expose live read-only runtime province audit helper for browser QA inspection
      (window as unknown as { __TF1404_AUDIT__?: () => unknown }).__TF1404_AUDIT__ = () => ({
        ...engine.getProvinceAudit(),
        inBattle: Boolean(battleRef.current),
        battleUnits: battleRef.current?.units.length || 0,
      });
    } catch {
      setWebglLost(true);
      return;
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [commitCampaign, pushToast]);

  // Real-time battle simulation tick loop (extracted to src/hooks/useBattleLoop.ts)
  const handleBattleSnapshot = useCallback((snapshot: BattleState) => {
    setBattle(snapshot);
  }, []);

  useBattleLoop({
    battleRef,
    engineRef,
    onFinishBattle: finishBattle,
    onSnapshot: handleBattleSnapshot,
  });

  // Keyboard shortcuts: SPACE pause, 1/2/3 speed, R reset camera, Escape close drawers/settings
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        setActiveDrawer(null);
        setSettingsOpen(false);
        return;
      }
      if (e.key.toLowerCase() === 'r') {
        engineRef.current?.resetCamera();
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
      startBattle(armyId, res.defenderProvinceId, false, false);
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

  const handleInitiateSiege = (armyId: string, targetProvinceId: string) => {
    const res = initiateLandSiege(campaignRef.current, armyId, targetProvinceId);
    if (res.ok) {
      campaignRef.current.plannedRoute = [];
      commitCampaign();
      audioEngine.play('horn');
      pushToast(t(settings.language, 'messages.siegeStarted'));
    } else if (res.reason) {
      pushToast(t(settings.language, res.reason));
    }
  };

  const handleSave = () => {
    const ok = saveGame(campaignRef.current, settingsRef.current, tacticalPlanRef.current);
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
    tacticalPlanRef.current = loaded.tacticalPlan;
    if (loaded.tacticalPlan) {
      writeLegacyTacticalPlan(loaded.tacticalPlan);
    }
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
    <div className={`relative w-screen h-screen overflow-hidden bg-[#C9C2B2] ${settings.highContrast ? 'contrast-125' : ''}`}>
      {/* Full-viewport Three.js WebGL canvas */}
      <div ref={mountRef} className="w-full h-full" />

      {/* V9.0 Option C Military Banners, Province Labels & General Info Panel (campaign view only) */}
      {!battle && !webglLost && (
        <GeneralBannerOverlay
          campaign={campaign}
          banners={overlayBanners}
          labels={overlayLabels}
          zoomLevel={zoomLevel}
          locale={settings.language}
          selectedArmyId={campaign.selectedArmyId}
          panelOpen={armyPanelOpen}
          onSelectArmy={(armyId) => {
            const state = campaignRef.current;
            const army = state.armies[armyId];
            if (!army) return;
            state.selectedArmyId = armyId;
            state.selectedProvinceId = army.provinceId;
            setArmyPanelOpen(true);
            commitCampaign();
            audioEngine.play('select');
          }}
          onCloseArmyPanel={() => setArmyPanelOpen(false)}
        />
      )}

      {/* V10 Interactive 2D Tactical Planner & Live Minimap (during battles) */}
      {battle && !webglLost && (
        <TacticalPlannerOverlay
          battle={battle}
          battleViewMode={battleViewMode}
          locale={settings.language}
          onSelectUnit={(unitId, additive) => {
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
          }}
          onDeployUnit={(unitId, x, z) => {
            const b = battleRef.current;
            if (!b) return;
            setUnitDeployment(b, unitId, x, z);
            engineRef.current?.syncBattle(b);
            setBattle({ ...b, units: [...b.units] });
          }}
          onDeployLine={(x1, z1, x2, z2) => {
            const b = battleRef.current;
            if (!b) return;
            deployFormationLine(b, x1, z1, x2, z2);
            engineRef.current?.syncBattle(b);
            setBattle({ ...b, units: [...b.units] });
            audioEngine.play('march');
          }}
          onSetGeometry={(widthMult, depthMult) => {
            const b = battleRef.current;
            if (!b) return;
            setSelectedFormationGeometry(b, widthMult, depthMult);
            engineRef.current?.syncBattle(b);
            setBattle({ ...b, units: [...b.units] });
          }}
          onSetFacing={(facingOffsetRad) => {
            const b = battleRef.current;
            if (!b) return;
            setSelectedFacing(b, facingOffsetRad);
            engineRef.current?.syncBattle(b);
            setBattle({ ...b, units: [...b.units] });
          }}
          onToggleReserve={() => {
            const b = battleRef.current;
            if (!b) return;
            toggleSelectedReserve(b);
            engineRef.current?.syncBattle(b);
            setBattle({ ...b, units: [...b.units] });
            audioEngine.play('click');
          }}
          onAssignPath={(unitId, path, order, role) => {
            const b = battleRef.current;
            if (!b) return;
            assignUnitPlannedPath(b, unitId, path, order, role);
            engineRef.current?.syncBattle(b);
            setBattle({ ...b, units: [...b.units] });
            audioEngine.play('march');
          }}
          onApplyTolgama={() => {
            const b = battleRef.current;
            if (!b) return;
            applyTolgamaManeuver(b);
            engineRef.current?.syncBattle(b);
            setBattle({ ...b, units: [...b.units] });
            audioEngine.play('horn');
          }}
          onClearPlans={() => {
            const b = battleRef.current;
            if (!b) return;
            clearAllPlannedPaths(b);
            engineRef.current?.syncBattle(b);
            setBattle({ ...b, units: [...b.units] });
          }}
          onSavePlan={() => {
            const b = battleRef.current;
            if (!b) return;
            try {
              const snap = buildTacticalPlanSnapshot(b);
              tacticalPlanRef.current = snap;
              writeLegacyTacticalPlan(snap);
              saveGame(campaignRef.current, settingsRef.current, snap);
              pushToast(dict.planner.savePlan);
            } catch {
              pushToast('Save failed');
            }
          }}
          onLoadPlan={() => {
            const b = battleRef.current;
            if (!b) return;
            try {
              const snap = tacticalPlanRef.current ?? readLegacyTacticalPlan();
              if (!snap) {
                pushToast(dict.messages.noSave);
                return;
              }
              const count = applyTacticalPlanSnapshot(b, snap);
              engineRef.current?.syncBattle(b);
              setBattle({ ...b, units: [...b.units] });
              pushToast(`${dict.planner.loadPlan} (${count})`);
            } catch {
              pushToast(dict.messages.noSave);
            }
          }}
          onStartCombat={() => {
            const b = battleRef.current;
            if (!b) return;
            b.paused = !b.paused;
            setBattle({ ...b, units: [...b.units] });
            audioEngine.play(b.paused ? 'click' : 'horn');
          }}
        />
      )}

      {/* Graceful WebGL fallback overlay */}
      {webglLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#14171C]/96 p-6 text-center text-[#F0F2F5]">
          <div className="max-w-sm space-y-3 border border-[#323944] p-6 bg-[#181B20]">
            <h2 className="font-serif text-lg text-[#C9AE70]">{dict.webglFallbackTitle}</h2>
            <p className="text-xs text-[#B6BEC9]">{dict.webglFallbackBody}</p>
            <button onClick={() => window.location.reload()} className="px-4 py-1.5 bg-[#C9AE70] text-[#14171C] text-xs font-semibold">
              {dict.retry}
            </button>
          </div>
        </div>
      )}

      {/* Subtle launch overlay letting user jump straight into 1404 map or resume saved campaign */}
      {!started && !webglLost && (
        <div className="fixed inset-0 z-30 flex items-end justify-center pb-16 pointer-events-none">
          <div className="pointer-events-auto flex flex-col items-center gap-3 px-8 py-5 bg-[#181B20]/96 border border-[#323944] text-center text-[#F0F2F5]">
            <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-wider text-[#C9AE70]">
              {dict.appTitle}
            </h1>
            <p className="text-xs tracking-widest uppercase text-[#B6BEC9]">{dict.appSubtitle}</p>
            <div className="flex items-center gap-2.5 pt-1">
              <button
                onClick={() => {
                  setStarted(true);
                  audioEngine.play('horn');
                }}
                className="px-6 py-2 bg-[#C9AE70] hover:bg-[#D8BF84] text-[#14171C] font-semibold text-sm tracking-wide"
              >
                {dict.newCampaign}
              </button>
              {hasLegacyOrSave && (
                <button
                  onClick={handleLoadOrMigrate}
                  className="px-4 py-2 bg-[#20242B] hover:bg-[#282E37] border border-[#323944] text-[#F0F2F5] text-xs font-semibold"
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
        showRoutes={showRoutes}
        onSelectDrawer={(tab) => {
          setActiveDrawer(tab);
          setSettingsOpen(false);
        }}
        onToggleSettings={() => setSettingsOpen((o) => !o)}
        onToggleRoutes={() => {
          setShowRoutes((prev) => {
            const next = !prev;
            engineRef.current?.setShowTradeRoutes(next);
            return next;
          });
        }}
        onResetCamera={() => engineRef.current?.resetCamera()}
        onJumpLod={(lvl) => {
          if (battleRef.current?.isSkirmish) {
            exitSkirmish();
          }
          // V9.0 rule: zooming to any level (including Close 3D Level 4) stays on the campaign map and NEVER auto-starts a battle.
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
          onReleaseVassal={(vassalId) => {
            if (releaseVassal(campaignRef.current, campaignRef.current.playerFactionId, vassalId)) {
              commitCampaign();
              audioEngine.play('select');
              pushToast(t(settings.language, 'messages.treatySigned'));
            }
          }}
          onGift={(targetId) => {
            if (sendDiplomaticGift(campaignRef.current, campaignRef.current.playerFactionId, targetId, 15)) {
              commitCampaign();
              audioEngine.play('coin');
              pushToast(t(settings.language, 'messages.treatySigned'));
            }
          }}
          onAssignGovernor={(provinceId, focus, traitId) => {
            const pName = campaignRef.current.provinces[provinceId]?.name || 'Viloyat';
            if (assignGovernor(campaignRef.current, provinceId, `${pName} Hokimi`, focus, traitId)) {
              commitCampaign();
              audioEngine.play('select');
              pushToast(dict.provincePanel.governor);
            }
          }}
          onTradePact={(targetId) => {
            if (proposeTradePact(campaignRef.current, campaignRef.current.playerFactionId, targetId)) {
              commitCampaign();
              audioEngine.play('coin');
              pushToast(t(settings.language, 'messages.treatySigned'));
            }
          }}
          onNonAggression={(targetId) => {
            if (signNonAggression(campaignRef.current, campaignRef.current.playerFactionId, targetId)) {
              commitCampaign();
              audioEngine.play('select');
              pushToast(t(settings.language, 'messages.treatySigned'));
            }
          }}
          onMilitaryAccess={(targetId) => {
            if (proposeMilitaryAccess(campaignRef.current, campaignRef.current.playerFactionId, targetId)) {
              commitCampaign();
              audioEngine.play('select');
              pushToast(t(settings.language, 'messages.treatySigned'));
            }
          }}
          onDynasticTie={(targetId) => {
            if (proposeDynasticTie(campaignRef.current, campaignRef.current.playerFactionId, targetId)) {
              commitCampaign();
              audioEngine.play('horn');
              pushToast(t(settings.language, 'messages.treatySigned'));
            }
          }}
          onUltimatum={(targetId) => {
            const res = sendUltimatum(campaignRef.current, campaignRef.current.playerFactionId, targetId);
            commitCampaign();
            audioEngine.play(res.accepted ? 'coin' : 'horn');
            pushToast(res.accepted ? dict.diplomacy.ultimatum : (res.reason || 'Refused'));
          }}
          onDemandTributary={(targetId) => {
            if (demandTributary(campaignRef.current, campaignRef.current.playerFactionId, targetId)) {
              commitCampaign();
              audioEngine.play('horn');
              pushToast(t(settings.language, 'messages.treatySigned'));
            }
          }}
          onOfferPeace={(targetId) => {
            if (offerPeaceTreaty(campaignRef.current, campaignRef.current.playerFactionId, targetId)) {
              commitCampaign();
              audioEngine.play('select');
              pushToast(t(settings.language, 'messages.treatySigned'));
            }
          }}
          onNegotiatePeace={(targetId, term: PeaceTermType) => {
            const res = negotiatePeaceTreaty(campaignRef.current, campaignRef.current.playerFactionId, targetId, term);
            if (res.accepted) {
              commitCampaign();
              audioEngine.play('select');
              pushToast(`${t(settings.language, 'messages.treatySigned')}: ${dict.diplomacy.peaceTerms[term]}`);
            } else {
              pushToast(res.reason || 'Peace terms rejected');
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
          onEmbarkArmy={(fleetId, armyId) => {
            const res = embarkArmy(campaignRef.current, fleetId, armyId);
            if (!res.ok && res.reason) {
              pushToast(res.reason);
              return;
            }
            commitCampaign();
            audioEngine.play('march');
          }}
          onDisembarkArmy={(fleetId, targetProvinceId) => {
            const armyId = campaignRef.current.fleets[fleetId]?.embarkedArmyId || null;
            const res = disembarkArmy(campaignRef.current, fleetId, targetProvinceId);
            if (!res.ok && res.reason) {
              pushToast(t(settings.language, res.reason));
              return;
            }
            commitCampaign();
            if (res.battleTriggered && armyId) {
              startBattle(armyId, targetProvinceId, false, false);
            } else {
              audioEngine.play('march');
            }
          }}
          onInitiateSiege={handleInitiateSiege}
          onLiftSiege={(provinceId) => {
            if (liftLandSiege(campaignRef.current, provinceId)) {
              commitCampaign();
              audioEngine.play('click');
              pushToast(t(settings.language, 'messages.siegeLifted'));
            }
          }}
          onSetBlockade={(fleetId, targetProvinceId) => {
            const res = setFleetBlockade(campaignRef.current, fleetId, targetProvinceId);
            if (!res.ok && res.reason) {
              pushToast(t(settings.language, res.reason));
              return;
            }
            commitCampaign();
            audioEngine.play(targetProvinceId ? 'horn' : 'click');
            pushToast(t(settings.language, targetProvinceId ? 'messages.blockadeStarted' : 'messages.blockadeLifted'));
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
        onExport={() => exportSaveJson(campaignRef.current, settingsRef.current, tacticalPlanRef.current)}
        onImport={async (file) => {
          const env = await importSaveJson(file, createInitialCampaign);
          if (env) {
            campaignRef.current = env.campaign;
            tacticalPlanRef.current = env.tacticalPlan ?? null;
            if (env.tacticalPlan) writeLegacyTacticalPlan(env.tacticalPlan);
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
        battleViewMode={battleViewMode}
        locale={settings.language}
        onEndTurn={handleEndTurn}
        onClearRoute={() => {
          campaignRef.current.plannedRoute = [];
          commitCampaign();
        }}
        onExecuteRouteStep={handleExecuteRouteStep}
        onInitiateSiege={handleInitiateSiege}
        onEnterBattlefieldPreview={() => openBattlefieldForProvince(campaignRef.current.selectedProvinceId || 'timurid')}
        onExitSkirmish={exitSkirmish}
        onToggleBattlePause={() => {
          const b = battleRef.current;
          if (!b) return;
          b.paused = !b.paused;
          setBattle({ ...b, units: [...b.units] });
        }}
        onToggleBattleViewMode={(mode) => {
          setBattleViewMode(mode);
          engineRef.current?.setBattleViewMode(mode);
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
          engineRef.current?.syncBattle(b);
          setBattle({ ...b, units: [...b.units] });
          audioEngine.play('click');
          if (b.paused) pushToast(dict.dock.pauseHint);
        }}
        onIssueOrder={(o: BattleOrderType) => {
          const b = battleRef.current;
          if (!b) return;
          issueOrderToSelected(b, o);
          const first = b.units.find((u) => u.side === 'attacker' && u.selected && u.count > 0);
          if (first) {
            engineRef.current?.pulseOrderMarker(first.targetX, first.targetZ, o === 'attack' || o === 'charge' || o === 'siege_gate');
          }
          engineRef.current?.syncBattle(b);
          setBattle({ ...b, units: [...b.units] });
          audioEngine.play(o === 'charge' ? 'horn' : o === 'flank' ? 'gallop' : o === 'volley' ? 'volley' : 'march');
          if (b.paused) pushToast(dict.dock.pauseHint);
        }}
        onSelectAllUnits={() => {
          const b = battleRef.current;
          if (!b) return;
          selectAllPlayerUnits(b);
          engineRef.current?.syncBattle(b);
          setBattle({ ...b, units: [...b.units] });
        }}
        onSelectUnit={(unitId) => {
          const b = battleRef.current;
          if (!b) return;
          selectBattleUnits(b, [unitId]);
          engineRef.current?.syncBattle(b);
          setBattle({ ...b, units: [...b.units] });
          audioEngine.play('click');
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
        <div className="fixed top-12 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1 bg-[#181B20] border border-[#C9AE70] text-xs font-medium text-[#C9AE70]">
          {toastMsg}
        </div>
      )}
    </div>
  );
}

export default App;
