import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  FastForward,
  LogOut,
  Pause,
  Play,
  SkipForward,
  Swords,
  X,
} from 'lucide-react';
import { getArmyManpower } from '../engine/campaignEngine';
import { getDict } from '../i18n';
import type {
  BattleOrderType,
  BattleState,
  CampaignState,
  FormationType,
  Locale,
} from '../types/game';

interface BottomRtsDockProps {
  campaign: CampaignState;
  battle: BattleState | null;
  locale: Locale;
  onEndTurn: () => void;
  onClearRoute: () => void;
  onExecuteRouteStep: () => void;
  onEnterBattlefieldPreview: () => void;
  onExitSkirmish: () => void;
  onToggleBattlePause: () => void;
  onSetBattleSpeed: (s: 1 | 2 | 3) => void;
  onSetFormation: (f: FormationType) => void;
  onIssueOrder: (o: BattleOrderType) => void;
  onResolveBattle: () => void;
  onSelectAllUnits: () => void;
  onSelectUnit: (unitId: string) => void;
}

const FORMATIONS: FormationType[] = [
  'barangor',
  'juvangor',
  'qalb',
  'hirovul',
  'tolgama',
  'line',
  'wedge',
  'square',
  'shield_wall',
  'loose',
];

const ORDERS: BattleOrderType[] = [
  'move',
  'attack',
  'flank',
  'charge',
  'volley',
  'hold',
  'siege_gate',
  'retreat',
];

export const BottomRtsDock: React.FC<BottomRtsDockProps> = ({
  campaign,
  battle,
  locale,
  onEndTurn,
  onClearRoute,
  onExecuteRouteStep,
  onEnterBattlefieldPreview,
  onExitSkirmish,
  onToggleBattlePause,
  onSetBattleSpeed,
  onSetFormation,
  onIssueOrder,
  onResolveBattle,
  onSelectAllUnits,
  onSelectUnit,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const dict = getDict(locale);

  if (battle) {
    const playerUnits = battle.units.filter((u) => u.side === 'attacker' && u.count > 0 && !u.routing);
    const selectedUnits = playerUnits.filter((u) => u.selected);
    const attMen = battle.units.filter((u) => u.side === 'attacker' && u.count > 0).reduce((s, u) => s + Math.round(u.count), 0);
    const defMen = battle.units.filter((u) => u.side === 'defender' && u.count > 0).reduce((s, u) => s + Math.round(u.count), 0);
    const activeFormation = selectedUnits[0]?.formation || 'line';
    const primaryUnit = selectedUnits[0] || null;
    const activeTolgama = selectedUnits.find((u) => u.formation === 'tolgama' && u.tolgamaPhase && u.tolgamaPhase !== 'idle')?.tolgamaPhase;
    const latestEvents = (battle.eventsLog || []).slice(0, 2);

    return (
      <footer className="fixed bottom-0 left-0 right-0 z-20 flex flex-col bg-[#14110E]/94 border-t border-[#C6A25A]/35 text-[#F4ECE0] select-none">
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-[#C6A25A]/15">
          <div className="flex items-center gap-3 text-xs tabular-nums whitespace-nowrap overflow-x-auto">
            <span className="font-serif font-semibold text-[#E8C97E]">{battle.provinceName}</span>
            <span className="text-[#69C0CC]">{attMen} vs</span>
            <span className="text-[#E07A68]">{defMen}</span>
            {battle.isSiege && (
              <span className="text-[#C8B99D]">
                {dict.dock.wall}: {Math.round(battle.wallHp)} · {dict.dock.gate}: {Math.round(battle.gateHp)}
              </span>
            )}
            {battle.isSiege && battle.assaultPhase && (
              <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 bg-[#2A2118] border border-[#C6A25A]/35 text-[#E8C97E]">
                {dict.dock.assaultPhase}: {battle.assaultPhase.replace('_', ' ')}
              </span>
            )}
            {activeTolgama && (
              <span className="text-[11px] font-semibold text-[#F8D46C]">
                To‘lg‘ama: {activeTolgama.replace('_', ' ')}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={onSelectAllUnits}
              className="px-2 py-1 text-[11px] bg-[#1D1814] border border-[#C6A25A]/30 hover:border-[#C6A25A]"
            >
              All ({playerUnits.length})
            </button>
            <button
              onClick={onToggleBattlePause}
              title={dict.dock.pauseHint}
              className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border ${
                battle.paused
                  ? 'bg-[#C94A38] border-[#E06D5C] text-white'
                  : 'bg-[#2C6E49] border-[#4CA06F] text-white'
              }`}
            >
              {battle.paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
              {battle.paused ? dict.dock.paused : dict.dock.playing}
            </button>
            {([1, 2, 3] as const).map((spd) => (
              <button
                key={spd}
                onClick={() => onSetBattleSpeed(spd)}
                className={`px-2 py-1 text-[11px] tabular-nums border ${
                  battle.speed === spd
                    ? 'bg-[#C6A25A] text-[#14110E] border-[#C6A25A]'
                    : 'bg-[#1D1814] text-[#D8CBB0] border-[#C6A25A]/25'
                }`}
              >
                {spd}×
              </button>
            ))}
            {battle.isSkirmish ? (
              <button
                onClick={onExitSkirmish}
                className="flex items-center gap-1 px-2.5 py-1 text-[11px] bg-[#2A231C] border border-[#C6A25A]/45 text-[#E8C97E] hover:bg-[#3A3026]"
              >
                <LogOut className="w-3 h-3" />
                Map
              </button>
            ) : (
              <button
                onClick={onResolveBattle}
                className="flex items-center gap-1 px-2.5 py-1 text-[11px] bg-[#2A231C] border border-[#C6A25A]/45 text-[#E8C97E] hover:bg-[#3A3026]"
              >
                <FastForward className="w-3 h-3" />
                {dict.dock.autoResolve}
              </button>
            )}
            <button
              onClick={() => setCollapsed((c) => !c)}
              className="p-1 text-[#C8B99D] hover:text-white"
              aria-label="Toggle dock"
            >
              {collapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {!collapsed && (
          <div className="flex flex-col gap-1.5 px-3 py-2">
            {/* Compact Selected Regiment Inspector + Battle Event Feed */}
            {(primaryUnit || latestEvents.length > 0) && (
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[#C6A25A]/15 text-[10px]">
                {primaryUnit && (
                  <div className="flex flex-wrap items-center gap-3 tabular-nums">
                    <span className="font-semibold text-[#E8C97E]">
                      {dict.units[primaryUnit.type]} ({Math.round(primaryUnit.count)}/{primaryUnit.maxCount})
                    </span>
                    <div className="flex items-center gap-1">
                      <span className="text-[#B8A98E]">{dict.dock.morale}</span>
                      <div className="w-12 h-1.5 bg-[#2A231C]">
                        <div className="h-full bg-[#E8C468]" style={{ width: `${Math.max(0, Math.min(100, primaryUnit.morale))}%` }} />
                      </div>
                      <span>{Math.round(primaryUnit.morale)}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-[#B8A98E]">{dict.dock.fatigue}</span>
                      <div className="w-12 h-1.5 bg-[#2A231C]">
                        <div className="h-full bg-[#D97A52]" style={{ width: `${Math.max(0, Math.min(100, primaryUnit.fatigue))}%` }} />
                      </div>
                      <span>{Math.round(primaryUnit.fatigue)}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-[#B8A98E]">{dict.dock.cohesion}</span>
                      <div className="w-12 h-1.5 bg-[#2A231C]">
                        <div className="h-full bg-[#69C0CC]" style={{ width: `${Math.max(0, Math.min(100, primaryUnit.cohesion))}%` }} />
                      </div>
                      <span>{Math.round(primaryUnit.cohesion)}</span>
                    </div>
                    <span className="text-[#C8B99D]">
                      {dict.dock.supply}: {Math.round(battle.attackerSupply ?? 100)}%
                    </span>
                    <span className="text-[#A99B80]">
                      [{dict.formations[primaryUnit.formation]} · {dict.orders[primaryUnit.order]}]
                    </span>
                    {primaryUnit.onWall && <span className="text-[#E8C97E]">[{dict.dock.onWall}]</span>}
                    {primaryUnit.inForest && <span className="text-[#8FC47E]">[{dict.dock.inForest}]</span>}
                    {primaryUnit.inRiver && <span className="text-[#69C0CC]">[{dict.dock.inRiver}]</span>}
                  </div>
                )}
                {latestEvents.length > 0 && (
                  <div className="text-[#D8CBB0] truncate max-w-md">
                    <span className="text-[#C6A25A] mr-1">{dict.dock.events}:</span>
                    {latestEvents.join(' · ')}
                  </div>
                )}
              </div>
            )}

            {/* Unit Selector Chips */}
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {playerUnits.map((u) => (
                <button
                  key={u.id}
                  onClick={() => onSelectUnit(u.id)}
                  className={`px-2 py-0.5 text-[10px] tabular-nums border whitespace-nowrap ${
                    u.selected
                      ? 'bg-[#2C4B54] border-[#69C0CC] text-white'
                      : 'bg-[#1D1814] border-[#C6A25A]/20 text-[#C8B99D]'
                  }`}
                >
                  {dict.units[u.type]} ({Math.round(u.count)})
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Orders */}
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[10px] uppercase tracking-wider text-[#B8A98E] mr-1">{dict.dock.orders}:</span>
                {ORDERS.map((ord) => (
                  <button
                    key={ord}
                    onClick={() => onIssueOrder(ord)}
                    disabled={ord === 'siege_gate' && (!battle.isSiege || battle.gateHp <= 0)}
                    className="px-2 py-1 text-[11px] bg-[#1F1A15] border border-[#C6A25A]/25 hover:border-[#C6A25A] disabled:opacity-35 transition-colors whitespace-nowrap"
                  >
                    {dict.orders[ord]}
                  </button>
                ))}
              </div>

              {/* Medieval Formations */}
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[10px] uppercase tracking-wider text-[#B8A98E] mr-1">{dict.dock.formations}:</span>
                {FORMATIONS.map((f) => (
                  <button
                    key={f}
                    onClick={() => onSetFormation(f)}
                    className={`px-2 py-1 text-[11px] border transition-colors whitespace-nowrap ${
                      activeFormation === f
                        ? 'bg-[#C6A25A] text-[#14110E] border-[#C6A25A]'
                        : 'bg-[#1F1A15] text-[#D8CBB0] border-[#C6A25A]/20 hover:border-[#C6A25A]/55'
                    }`}
                  >
                    {dict.formations[f]}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </footer>
    );
  }

  // Campaign mode dock
  const prov = campaign.selectedProvinceId ? campaign.provinces[campaign.selectedProvinceId] : null;
  const army = campaign.selectedArmyId ? campaign.armies[campaign.selectedArmyId] : null;
  const owner = prov ? campaign.factions[prov.owner] : null;
  const hasRoute = campaign.plannedRoute.length > 0 && army && army.owner === campaign.playerFactionId;

  return (
    <footer className="fixed bottom-0 left-0 right-0 z-20 flex items-center justify-between gap-3 px-3 py-2 bg-[#14110E]/92 border-t border-[#C6A25A]/30 text-[#F4ECE0] select-none">
      <div className="flex items-center gap-3 min-w-0 text-xs">
        {prov ? (
          <>
            <div className="w-2.5 h-8 shrink-0" style={{ backgroundColor: owner?.color || prov.initialColor }} />
            <div className="min-w-0">
              <div className="font-serif text-sm font-semibold text-[#E8C97E] truncate">{prov.name}</div>
              <div className="text-[11px] text-[#C8B99D] tabular-nums truncate">
                {owner?.name} · {dict.biomes[prov.biome]} · {dict.dock.wall} Lv.{prov.fortLevel}
                {army ? ` · ${army.name} (${getArmyManpower(army).toLocaleString()} · MV ${army.movementLeft})` : ''}
              </div>
            </div>
          </>
        ) : (
          <span className="text-[#B8A98E]">{dict.dock.selectPrompt}</span>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {hasRoute && (
          <>
            <button
              onClick={onExecuteRouteStep}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#C94A38] hover:bg-[#D85A47] text-white border border-[#E67A68] whitespace-nowrap"
            >
              <Swords className="w-3.5 h-3.5" />
              {dict.dock.moveMode} ({campaign.plannedRoute.length})
            </button>
            <button
              onClick={onClearRoute}
              title={dict.dock.clearRoute}
              className="p-1.5 bg-[#1D1814] border border-[#C6A25A]/25 text-[#D8CBB0] hover:border-[#C6A25A]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </>
        )}
        <button
          onClick={onEnterBattlefieldPreview}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1F3A44] hover:bg-[#274B58] text-[#D8EEF7] border border-[#4D92AA] whitespace-nowrap"
        >
          <Eye className="w-3.5 h-3.5" />
          {dict.dock.enterBattle}
        </button>
        <button
          onClick={onEndTurn}
          className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-serif font-semibold tracking-wide bg-[#C6A25A] hover:bg-[#D6B46C] text-[#14110E] whitespace-nowrap"
        >
          <SkipForward className="w-3.5 h-3.5" />
          {dict.hud.endTurn}
        </button>
      </div>
    </footer>
  );
};
