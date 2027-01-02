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
import { getUnitIconKind, UnitVectorIcon } from './UnitIcons';

interface BottomRtsDockProps {
  campaign: CampaignState;
  battle: BattleState | null;
  battleViewMode: '2d' | '3d';
  locale: Locale;
  onEndTurn: () => void;
  onClearRoute: () => void;
  onExecuteRouteStep: () => void;
  onEnterBattlefieldPreview: () => void;
  onExitSkirmish: () => void;
  onToggleBattlePause: () => void;
  onToggleBattleViewMode: (mode: '2d' | '3d') => void;
  onSetBattleSpeed: (s: 1 | 2 | 3) => void;
  onSetFormation: (f: FormationType) => void;
  onIssueOrder: (o: BattleOrderType) => void;
  onResolveBattle: () => void;
  onSelectAllUnits: () => void;
  onSelectUnit: (unitId: string) => void;
  onInitiateSiege: (armyId: string, targetProvinceId: string) => void;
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
  'ambush',
  'cavalry_reserve',
  'archery_line',
  'encirclement',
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
  battleViewMode,
  locale,
  onEndTurn,
  onClearRoute,
  onExecuteRouteStep,
  onEnterBattlefieldPreview,
  onExitSkirmish,
  onToggleBattlePause,
  onToggleBattleViewMode,
  onSetBattleSpeed,
  onSetFormation,
  onIssueOrder,
  onResolveBattle,
  onSelectAllUnits,
  onSelectUnit,
  onInitiateSiege,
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
    const latestEvents = (battle.eventsLog || []).slice(0, 2);

    return (
      <footer className="fixed bottom-0 left-0 right-0 z-20 flex flex-col bg-[#181B20] border-t border-[#323944] text-[#F0F2F5] select-none">
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-[#323944]">
          <div className="flex items-center gap-3 text-xs tabular-nums whitespace-nowrap overflow-x-auto">
            <span className="font-semibold text-[#F0F2F5]">{battle.provinceName}</span>
            <span className="text-[#7DA4CF] font-semibold">{attMen}</span>
            <span className="text-[#86909F]">vs</span>
            <span className="text-[#D16C62] font-semibold">{defMen}</span>
            {battle.isSiege && (
              <span className="text-[#B6BEC9] text-[11px]">
                {dict.dock.wall} {Math.round(battle.wallHp)} · {dict.dock.gate} {Math.round(battle.gateHp)}
              </span>
            )}
            {battle.encirclementDetected && (
              <span className="text-[10.5px] font-semibold text-[#6DAE7B]">{dict.planner.encircled}</span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="flex items-center bg-[#20242B] border border-[#323944]">
              <button
                onClick={() => onToggleBattleViewMode('2d')}
                className={`px-2 py-1 text-[10.5px] font-medium whitespace-nowrap ${
                  battleViewMode === '2d' ? 'bg-[#C9AE70] text-[#14171C] font-semibold' : 'text-[#B6BEC9] hover:bg-[#282E37]'
                }`}
              >
                {dict.dock.view2d}
              </button>
              <button
                onClick={() => onToggleBattleViewMode('3d')}
                className={`px-2 py-1 text-[10.5px] font-medium whitespace-nowrap ${
                  battleViewMode === '3d' ? 'bg-[#C9AE70] text-[#14171C] font-semibold' : 'text-[#B6BEC9] hover:bg-[#282E37]'
                }`}
              >
                {dict.dock.view3d}
              </button>
            </div>
            <button
              onClick={onSelectAllUnits}
              className="px-2 py-1 text-[10.5px] bg-[#20242B] border border-[#323944] hover:border-[#C9AE70]"
            >
              All ({playerUnits.length})
            </button>
            <button
              onClick={onToggleBattlePause}
              title={dict.dock.pauseHint}
              className={`flex items-center gap-1 px-2.5 py-1 text-[10.5px] font-semibold border ${
                battle.paused
                  ? 'bg-[#752E3A] border-[#A64A58] text-[#F0F2F5]'
                  : 'bg-[#4A6B4E] border-[#6DAE7B] text-[#F0F2F5]'
              }`}
            >
              {battle.paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
              {battle.paused ? dict.dock.paused : dict.dock.playing}
            </button>
            {([1, 2, 3] as const).map((spd) => (
              <button
                key={spd}
                onClick={() => onSetBattleSpeed(spd)}
                className={`px-2 py-1 text-[10.5px] tabular-nums border ${
                  battle.speed === spd
                    ? 'bg-[#C9AE70] text-[#14171C] border-[#C9AE70] font-semibold'
                    : 'bg-[#20242B] text-[#B6BEC9] border-[#323944]'
                }`}
              >
                {spd}×
              </button>
            ))}
            {battle.isSkirmish ? (
              <button
                onClick={onExitSkirmish}
                className="flex items-center gap-1 px-2.5 py-1 text-[10.5px] bg-[#20242B] border border-[#323944] hover:border-[#C9AE70] text-[#F0F2F5]"
              >
                <LogOut className="w-3 h-3" />
                Map
              </button>
            ) : (
              <button
                onClick={onResolveBattle}
                className="flex items-center gap-1 px-2.5 py-1 text-[10.5px] bg-[#20242B] border border-[#323944] hover:border-[#C9AE70] text-[#C9AE70]"
              >
                <FastForward className="w-3 h-3" />
                {dict.dock.autoResolve}
              </button>
            )}
            <button
              onClick={() => setCollapsed((c) => !c)}
              className="p-1 text-[#86909F] hover:text-[#F0F2F5]"
              aria-label="Toggle dock"
            >
              {collapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {!collapsed && (
          <div className="flex flex-col gap-1.5 px-3 py-1.5">
            {(primaryUnit || latestEvents.length > 0) && (
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-[#323944] text-[10px]">
                {primaryUnit && (
                  <div className="flex flex-wrap items-center gap-3 tabular-nums">
                    <span className="flex items-center gap-1 font-semibold text-[#F0F2F5]">
                      <UnitVectorIcon kind={getUnitIconKind(primaryUnit.type)} className="w-3.5 h-3.5 text-[#C9AE70]" />
                      {dict.units[primaryUnit.type]} ({Math.round(primaryUnit.count)}/{primaryUnit.maxCount})
                    </span>
                    <span className="text-[#B6BEC9]">{dict.dock.morale} <strong className="text-[#6DAE7B]">{Math.round(primaryUnit.morale)}</strong></span>
                    <span className="text-[#B6BEC9]">{dict.dock.fatigue} <strong className="text-[#D19E62]">{Math.round(primaryUnit.fatigue)}</strong></span>
                    <span className="text-[#B6BEC9]">{dict.dock.cohesion} <strong className="text-[#7DA4CF]">{Math.round(primaryUnit.cohesion)}</strong></span>
                    <span className="text-[#86909F]">{dict.dock.supply}: {Math.round(battle.attackerSupply ?? 100)}%</span>
                  </div>
                )}
                {latestEvents.length > 0 && (
                  <div className="text-[#B6BEC9] truncate max-w-md">{latestEvents.join(' · ')}</div>
                )}
              </div>
            )}

            {/* Unit Selector Strip with Vector Icons */}
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {playerUnits.map((u) => (
                <button
                  key={u.id}
                  onClick={() => onSelectUnit(u.id)}
                  className={`flex items-center gap-1 px-2 py-0.5 text-[10px] tabular-nums border whitespace-nowrap ${
                    u.selected
                      ? 'bg-[#2B4C7E] border-[#7DA4CF] text-[#F0F2F5]'
                      : 'bg-[#20242B] border-[#323944] text-[#B6BEC9] hover:border-[#86909F]'
                  }`}
                >
                  <UnitVectorIcon kind={getUnitIconKind(u.type)} className="w-3 h-3 shrink-0" />
                  <span>{Math.round(u.count)}</span>
                  {u.isReserve && (
                    <span className="text-[8.5px] font-semibold text-[#C9AE70] border border-[#C9AE70]/50 px-0.5 leading-tight">
                      RES
                    </span>
                  )}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {ORDERS.map((ord) => (
                  <button
                    key={ord}
                    onClick={() => onIssueOrder(ord)}
                    disabled={ord === 'siege_gate' && (!battle.isSiege || battle.gateHp <= 0)}
                    className="px-2 py-0.5 text-[10.5px] bg-[#20242B] border border-[#323944] hover:border-[#C9AE70] disabled:opacity-35 whitespace-nowrap"
                  >
                    {dict.orders[ord]}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {FORMATIONS.map((f) => (
                  <button
                    key={f}
                    onClick={() => onSetFormation(f)}
                    className={`px-2 py-0.5 text-[10.5px] border whitespace-nowrap ${
                      activeFormation === f
                        ? 'bg-[#C9AE70] text-[#14171C] border-[#C9AE70] font-semibold'
                        : 'bg-[#20242B] text-[#B6BEC9] border-[#323944] hover:border-[#86909F]'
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

  // Campaign mode compact bottom bar
  const prov = campaign.selectedProvinceId ? campaign.provinces[campaign.selectedProvinceId] : null;
  const army = campaign.selectedArmyId ? campaign.armies[campaign.selectedArmyId] : null;
  const owner = prov ? campaign.factions[prov.owner] : null;
  const hasRoute = campaign.plannedRoute.length > 0 && army && army.owner === campaign.playerFactionId;
  const nextRouteProv = hasRoute ? campaign.provinces[campaign.plannedRoute[0]] : null;
  const canSiegeNext = Boolean(
    hasRoute &&
    army &&
    nextRouteProv &&
    nextRouteProv.owner !== army.owner &&
    campaign.provinces[army.provinceId]?.adj.includes(nextRouteProv.id) &&
    nextRouteProv.siegedBy !== army.owner &&
    army.movementLeft > 0
  );

  return (
    <footer className="fixed bottom-0 left-0 right-0 z-20 flex items-center justify-between gap-3 px-3 h-11 bg-[#181B20] border-t border-[#323944] text-[#F0F2F5] select-none">
      <div className="flex items-center gap-2.5 min-w-0 text-xs">
        {prov ? (
          <>
            <div className="w-1.5 h-6 shrink-0" style={{ backgroundColor: owner?.color || prov.initialColor }} />
            <div className="min-w-0 leading-tight">
              <div className="text-xs font-semibold text-[#F0F2F5] truncate">{prov.name}</div>
              <div className="text-[10.5px] text-[#86909F] tabular-nums truncate">
                {owner?.name} · {dict.biomes[prov.biome]} · {dict.dock.wall} Lv.{prov.fortLevel}
                {army ? ` · ${getArmyManpower(army).toLocaleString()} · MV ${army.movementLeft}` : ''}
              </div>
            </div>
          </>
        ) : (
          <span className="text-[11px] text-[#86909F]">{dict.dock.selectPrompt}</span>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {hasRoute && (
          <>
            {canSiegeNext && army && nextRouteProv && (
              <button
                onClick={() => onInitiateSiege(army.id, nextRouteProv.id)}
                className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[#4B3A24] hover:bg-[#5E492D] text-[#F5E6BC] border border-[#C9AE70]/70 whitespace-nowrap"
              >
                {dict.provincePanel.besiege}
              </button>
            )}
            <button
              onClick={onExecuteRouteStep}
              className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[#752E3A] hover:bg-[#8A3947] text-[#F0F2F5] border border-[#A64A58] whitespace-nowrap"
            >
              <Swords className="w-3.5 h-3.5" />
              {dict.dock.moveMode} ({campaign.plannedRoute.length})
            </button>
            <button
              onClick={onClearRoute}
              title={dict.dock.clearRoute}
              className="p-1.5 bg-[#20242B] border border-[#323944] text-[#B6BEC9] hover:border-[#C9AE70]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </>
        )}
        <button
          onClick={onEnterBattlefieldPreview}
          className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-[#2B4C7E] hover:bg-[#365E99] text-[#F0F2F5] border border-[#5D80B6] whitespace-nowrap"
        >
          <Eye className="w-3.5 h-3.5" />
          {dict.dock.enterBattle}
        </button>
        <button
          onClick={onEndTurn}
          className="flex items-center gap-1 px-3.5 py-1 text-[11px] font-semibold bg-[#C9AE70] hover:bg-[#D8BF84] text-[#14171C] whitespace-nowrap"
        >
          <SkipForward className="w-3.5 h-3.5" />
          {dict.hud.endTurn}
        </button>
      </div>
    </footer>
  );
};
