import React, { useState } from 'react';
import { Anchor, ShieldAlert, X } from 'lucide-react';
import {
  BUILDING_DEFS,
  HISTORICAL_STRENGTH_NOTES,
  RECRUITABLE_UNITS,
  RESEARCH_BRANCHES,
  SEA_ZONES,
  TECH_TREE,
  UNIT_DEFS,
} from '../data/historicalData';
import { getAllHistoricalFlags, getHistoricalFlag } from '../data/historicalFlags';
import { getInternalProvincesForRegion } from '../data/internalProvinces';
import {
  formatControlRatioPercent,
  getAllowedFleetSeas,
  getArmyManpower,
  getBlockadableProvinces,
  getCampaignObjectives,
  getEconomyBreakdown,
  getFactionProvinceCount,
  getFactionTotalManpower,
  getIntelligenceReport,
  getRecruitRequirements,
  getWarScore,
} from '../engine/campaignEngine';
import { getDict } from '../i18n';
import type {
  BuildingType,
  CampaignState,
  DiplomaticStatus,
  GovernorProfile,
  Locale,
  PeaceTermType,
  ShipClass,
  UnitClass,
} from '../types/game';
import type { DrawerTab } from './TopHudBar';
import { getUnitIconKind, UnitVectorIcon } from './UnitIcons';

interface ContextDrawersProps {
  tab: DrawerTab;
  campaign: CampaignState;
  locale: Locale;
  showConfidenceBadges: boolean;
  onClose: () => void;
  onBuild: (provinceId: string, b: BuildingType) => void;
  onSetTax: (provinceId: string, tax: 'low' | 'normal' | 'high') => void;
  onRecruit: (armyId: string, u: UnitClass) => void;
  onStartResearch: (techId: string) => void;
  onDiplomacy: (targetId: string, status: DiplomaticStatus) => void;
  onReleaseVassal: (vassalId: string) => void;
  onGift: (targetId: string) => void;
  onAssignGovernor: (provinceId: string, focus: 'tax' | 'food' | 'defense' | 'order', traitId?: GovernorProfile['traitId']) => void;
  onTradePact: (targetId: string) => void;
  onNonAggression: (targetId: string) => void;
  onDemandTributary: (targetId: string) => void;
  onMilitaryAccess: (targetId: string) => void;
  onDynasticTie: (targetId: string) => void;
  onUltimatum: (targetId: string) => void;
  onOfferPeace: (targetId: string) => void;
  onNegotiatePeace: (targetId: string, term: PeaceTermType) => void;
  onSailFleet: (fleetId: string, seaZoneId: string) => void;
  onBuildShip: (fleetId: string, ship: ShipClass) => void;
  onEmbarkArmy: (fleetId: string, armyId: string) => void;
  onDisembarkArmy: (fleetId: string, targetProvinceId: string) => void;
  onInitiateSiege: (armyId: string, targetProvinceId: string) => void;
  onLiftSiege: (provinceId: string) => void;
  onSetBlockade: (fleetId: string, targetProvinceId: string | null) => void;
}

const BUILDINGS: BuildingType[] = [
  'castle',
  'barracks',
  'stables',
  'market',
  'granary',
  'harbor',
  'watchtower',
  'workshop',
];

export const ContextDrawers: React.FC<ContextDrawersProps> = ({
  tab,
  campaign,
  locale,
  showConfidenceBadges,
  onClose,
  onBuild,
  onSetTax,
  onRecruit,
  onStartResearch,
  onDiplomacy,
  onReleaseVassal,
  onGift,
  onAssignGovernor,
  onTradePact,
  onNonAggression,
  onDemandTributary,
  onMilitaryAccess,
  onDynasticTie,
  onUltimatum,
  onOfferPeace,
  onNegotiatePeace,
  onSailFleet,
  onBuildShip,
  onEmbarkArmy,
  onDisembarkArmy,
  onInitiateSiege,
  onLiftSiege,
  onSetBlockade,
}) => {
  const [selectedFleetId, setSelectedFleetId] = useState<string>('fleet_timurid_caspian');
  const [govFocus, setGovFocus] = useState<'tax' | 'food' | 'defense' | 'order'>('tax');
  const [govTrait, setGovTrait] = useState<GovernorProfile['traitId']>('treasurer');
  if (!tab) return null;

  const dict = getDict(locale);
  const player = campaign.factions[campaign.playerFactionId];
  const prov = campaign.selectedProvinceId ? campaign.provinces[campaign.selectedProvinceId] : null;
  const army = campaign.selectedArmyId ? campaign.armies[campaign.selectedArmyId] : null;

  return (
    <aside className="fixed top-10 bottom-11 right-0 z-20 w-full max-w-[332px] bg-[#181B20] border-l border-[#323944] text-[#F0F2F5] flex flex-col overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 border-b border-[#323944]">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#C9AE70]">
          {dict.tabs[tab]}
        </h2>
        <button onClick={onClose} className="p-0.5 text-[#86909F] hover:text-[#F0F2F5]">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
        {tab === 'overview' && (() => {
          const econ = getEconomyBreakdown(campaign, player.id);
          const mp = getFactionTotalManpower(campaign, player.id);
          const pc = getFactionProvinceCount(campaign, player.id);
          const activeWars = Object.entries(player.relations).filter(([, r]) => r.status === 'war');
          const objs = getCampaignObjectives(campaign);
          const flag = getHistoricalFlag(player.id, player.flagKey);
          return (
            <div className="space-y-2">
              <div className="p-2.5 bg-[#20242B] border border-[#323944] space-y-2">
                <div className="flex items-center gap-2.5">
                  <img src={flag.src} alt={player.name} className="w-10 h-6 object-cover border border-black/50 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-[#F0F2F5] truncate">{player.name}</div>
                    <div className="text-[10.5px] text-[#C9AE70] truncate">{player.rulerTitle} {player.rulerName}</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[10.5px] tabular-nums">
                  <div className="bg-[#181B20] p-1.5 flex justify-between"><span className="text-[#86909F]">{dict.provincePanel.capital}</span><span className="text-[#C9AE70] font-semibold">{player.capitalCity || 'Samarkand'}</span></div>
                  <div className="bg-[#181B20] p-1.5 flex justify-between"><span className="text-[#86909F]">{dict.hud.provinces}</span><span className="font-semibold">{pc}/80</span></div>
                  <div className="bg-[#181B20] p-1.5 flex justify-between"><span className="text-[#86909F]">{dict.hud.manpower}</span><span className="font-semibold">{mp.toLocaleString()}</span></div>
                  <div className="bg-[#181B20] p-1.5 flex justify-between"><span className="text-[#86909F]">{dict.hud.stability}</span><span className="text-[#6DAE7B] font-semibold">{player.stability}%</span></div>
                  <div className="bg-[#181B20] p-1.5 flex justify-between"><span className="text-[#86909F]">{dict.economy.netGold}</span><span className={econ.netGold >= 0 ? 'text-[#C9AE70]' : 'text-[#D16C62]'}>{econ.netGold >= 0 ? '+' : ''}{econ.netGold}g</span></div>
                  <div className="bg-[#181B20] p-1.5 flex justify-between"><span className="text-[#86909F]">{dict.diplomacy.reputation}</span><span className="font-semibold">{player.reputation ?? 74}</span></div>
                </div>
              </div>
              <div className="p-2.5 bg-[#20242B] border border-[#323944] space-y-1">
                <div className="text-[10px] uppercase tracking-wider text-[#C9AE70] font-semibold">{dict.diplomacy.war} ({activeWars.length})</div>
                {activeWars.length === 0 ? (
                  <div className="text-[10.5px] text-[#86909F]">{dict.diplomacy.peace}</div>
                ) : activeWars.map(([id, rel]) => (
                  <div key={id} className="flex justify-between text-[10.5px] bg-[#181B20] px-2 py-1 tabular-nums">
                    <span className="text-[#F0F2F5]">{campaign.factions[id]?.name || id}</span>
                    <span className={(rel.warScore ?? 0) >= 0 ? 'text-[#6DAE7B]' : 'text-[#D16C62]'}>WS {rel.warScore ?? 0}</span>
                  </div>
                ))}
              </div>
              <div className="p-2.5 bg-[#20242B] border border-[#323944] space-y-1">
                <div className="text-[10px] uppercase tracking-wider text-[#86909F]">{dict.objectives.title}</div>
                {objs.slice(0, 3).map((o) => (
                  <div key={o.id} className="flex justify-between text-[10.5px] tabular-nums">
                    <span className="text-[#B6BEC9] truncate pr-2">{dict.objectives[o.id as keyof typeof dict.objectives]}</span>
                    <span className={o.completed ? 'text-[#6DAE7B] font-semibold' : 'text-[#C9AE70]'}>{o.current}/{o.target}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {tab === 'economy' && (() => {
          const econ = getEconomyBreakdown(campaign, player.id);
          const myProvs = Object.values(campaign.provinces).filter((p) => p.owner === player.id);
          return (
            <div className="space-y-2">
              <div className="p-2.5 bg-[#20242B] border border-[#323944] space-y-1.5 tabular-nums text-[10.5px]">
                <div className="font-semibold text-[#C9AE70] text-[10px] uppercase tracking-wider">{dict.economy.title}</div>
                <div className="flex justify-between text-[#B6BEC9]"><span>{dict.economy.seasonEffect}</span><span className="text-[#C9AE70]">{dict.seasons[campaign.season]} ({econ.seasonModLabel})</span></div>
                <div className="flex justify-between text-[#B6BEC9]"><span>{dict.economy.grossTax}</span><span>+{econ.grossTax}g</span></div>
                <div className="flex justify-between text-[#B6BEC9]"><span>{dict.economy.tradeBonus} ({econ.connectedTradeRoutes})</span><span>+{econ.tradeBonus}g</span></div>
                {(econ.occupationLossGold ?? 0) > 0 && (
                  <div className="flex justify-between text-[#D16C62]"><span>{dict.economy.occupationDrag}</span><span>-{econ.occupationLossGold}g</span></div>
                )}
                {(econ.warExhaustionPenalty ?? 0) > 0 && (
                  <div className="flex justify-between text-[#D16C62]"><span>{dict.economy.warExhaustionDrag}</span><span>-{econ.warExhaustionPenalty}g</span></div>
                )}
                <div className="flex justify-between text-[#D16C62]"><span>{dict.economy.armyUpkeep}</span><span>-{econ.armyUpkeep}g</span></div>
                <div className="flex justify-between font-semibold border-t border-[#323944] pt-1">
                  <span>{dict.economy.netGold}</span>
                  <span className={econ.netGold >= 0 ? 'text-[#C9AE70]' : 'text-[#D16C62]'}>{econ.netGold >= 0 ? '+' : ''}{econ.netGold}g</span>
                </div>
                <div className="flex justify-between text-[#B6BEC9]"><span>{dict.economy.foodProduced}</span><span className="text-[#6DAE7B]">+{econ.foodProduced}f</span></div>
                <div className="flex justify-between text-[#B6BEC9]"><span>{dict.economy.foodConsumed}</span><span className="text-[#D16C62]">-{econ.foodConsumed}f</span></div>
                <div className="flex justify-between font-semibold border-t border-[#323944] pt-1">
                  <span>{dict.economy.netFood}</span>
                  <span className={econ.netFood >= 0 ? 'text-[#6DAE7B]' : 'text-[#D16C62]'}>{econ.netFood >= 0 ? '+' : ''}{econ.netFood}f</span>
                </div>
              </div>
              <div className="p-2 bg-[#20242B] border border-[#323944] space-y-1">
                <div className="text-[10px] uppercase tracking-wider text-[#86909F]">{dict.tabs.province} ({myProvs.length})</div>
                {myProvs.map((p) => (
                  <div key={p.id} className="bg-[#181B20] px-2 py-1.5 text-[10px] tabular-nums flex items-center justify-between gap-2">
                    <span className="text-[#F0F2F5] truncate">{p.name}</span>
                    <span className="text-[#B6BEC9] shrink-0">{p.prosperity ?? 65}% · {p.taxLevel} · {dict.provincePanel.rebellionRisk}: {p.rebellionRisk ?? 0}%</span>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {tab === 'intelligence' && (() => {
          const rows = getIntelligenceReport(campaign);
          return (
            <div className="space-y-1.5">
              <div className="p-2 bg-[#20242B] border border-[#323944] text-[10.5px] font-semibold text-[#C9AE70] uppercase tracking-wider">
                {dict.intelligence.title}
              </div>
              {rows.map((r) => (
                <div key={r.factionId} className="p-2 bg-[#20242B] border border-[#323944] space-y-1 text-[10px] tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#F0F2F5] truncate">{r.name}</span>
                    <span className={`px-1.5 py-0.5 border text-[9px] uppercase ${
                      r.threatLevel === 'high' ? 'border-[#A64A58] text-[#EBC8C4] bg-[#2E1E20]' :
                      r.threatLevel === 'medium' ? 'border-[#C9AE70] text-[#C9AE70] bg-[#2D281D]' :
                      'border-[#5A8E66] text-[#CFEAD5] bg-[#1D2B22]'
                    }`}>
                      {dict.intelligence.threat}: {r.threatLevel}
                    </span>
                  </div>
                  <div className="text-[#86909F] truncate">{r.capitalCity} · {r.rulerName}</div>
                  <div className="grid grid-cols-3 gap-1 text-[#B6BEC9]">
                    <span>{r.estimatedManpower.toLocaleString()}</span>
                    <span>{dict.intelligence.techs}: {r.techCount}</span>
                    <span className="capitalize">{r.treasuryTier}</span>
                  </div>
                  {(r.isCoalitionMember || r.occupiedByThem > 0) && (
                    <div className="flex gap-2 text-[9.5px] text-[#EBC8C4]">
                      {r.isCoalitionMember && <span>{dict.diplomacy.coalition}</span>}
                      {r.occupiedByThem > 0 && <span>{dict.intelligence.occupied}: {r.occupiedByThem}</span>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          );
        })()}

        {tab === 'events' && (
          <div className="space-y-1.5">
            <div className="p-2 bg-[#20242B] border border-[#323944] text-[10.5px] font-semibold text-[#C9AE70] uppercase tracking-wider">
              {dict.eventFeed.title}
            </div>
            {(!campaign.eventLog || campaign.eventLog.length === 0) ? (
              <div className="p-3 bg-[#20242B] border border-[#323944] text-[10.5px] text-[#86909F]">
                {dict.eventFeed.empty}
              </div>
            ) : campaign.eventLog.map((entry, idx) => (
              <div key={idx} className="p-2 bg-[#20242B] border border-[#323944] space-y-0.5 text-[10.5px]">
                <div className="flex justify-between text-[9.5px] text-[#86909F] tabular-nums">
                  <span>{entry.year} · {dict.seasons[entry.season]} · T{entry.turn}</span>
                  <span className="uppercase text-[#C9AE70]">{entry.category}</span>
                </div>
                <div className="text-[#F0F2F5]">{entry.text}</div>
              </div>
            ))}
          </div>
        )}

        {tab === 'objectives' && (() => {
          const objs = getCampaignObjectives(campaign);
          return (
            <div className="space-y-2">
              <div className="p-2 bg-[#20242B] border border-[#323944] text-[10.5px] font-semibold text-[#C9AE70] uppercase tracking-wider">
                {dict.objectives.title}
              </div>
              {objs.map((o) => {
                const pct = Math.min(100, Math.round((o.current / Math.max(1, o.target)) * 100));
                return (
                  <div key={o.id} className="p-2.5 bg-[#20242B] border border-[#323944] space-y-1.5 text-[10.5px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#F0F2F5]">{dict.objectives[o.id as keyof typeof dict.objectives]}</span>
                      <span className={o.completed ? 'text-[#6DAE7B] font-semibold' : 'text-[#C9AE70] tabular-nums'}>
                        {o.completed ? dict.objectives.done : `${o.current}/${o.target}`}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-[#181B20] overflow-hidden">
                      <div className={o.completed ? 'h-full bg-[#6DAE70]' : 'h-full bg-[#C9AE70]'} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })()}

        {tab === 'province' && prov && (() => {
          const internalList = getInternalProvincesForRegion(prov.id);
          const owner = campaign.factions[prov.owner];
          const econ = getEconomyBreakdown(campaign, player.id);
          return (
            <>
              <div className="p-2.5 bg-[#20242B] border border-[#323944] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-[#F0F2F5]">{prov.name}</span>
                  <span className="text-[10.5px] text-[#B6BEC9]">{owner?.name}</span>
                </div>
                {prov.capitalCity && (
                  <div className="flex items-center justify-between px-2 py-1 bg-[#252A33] border border-[#C9AE70]/50 text-[10px]">
                    <span className="text-[#86909F] uppercase tracking-wider">{dict.provincePanel.capital}</span>
                    <span className="font-semibold text-[#C9AE70]">{prov.capitalCity}</span>
                  </div>
                )}
                {prov.occupiedBy && prov.occupiedBy !== prov.owner && (
                  <div className="px-2 py-1.5 bg-[#2F1F20] border border-[#A64E44] text-[10px] text-[#EBC8C4] flex items-center justify-between gap-2 tabular-nums">
                    <span>
                      {dict.provincePanel.occupiedBy}: <strong>{campaign.factions[prov.occupiedBy]?.name || prov.occupiedBy}</strong>
                    </span>
                    <span>
                      {dict.provincePanel.control} {formatControlRatioPercent(prov.controlRatio)}%
                      {(prov.occupiedInternalIds?.length ?? 0) > 0 ? ` (${prov.occupiedInternalIds!.length})` : ''}
                    </span>
                  </div>
                )}
                {prov.siegedBy && (
                  <div className="px-2 py-1.5 bg-[#33271D] border border-[#C9AE70]/70 text-[10px] text-[#F5E6BC] flex items-center justify-between gap-2 tabular-nums">
                    <span>
                      {dict.provincePanel.underSiege}: <strong>{campaign.factions[prov.siegedBy]?.name || prov.siegedBy}</strong> (T{prov.siegeTurns || 0})
                    </span>
                    {prov.siegedBy === player.id && (
                      <button
                        type="button"
                        onClick={() => onLiftSiege(prov.id)}
                        className="px-1.5 py-0.5 text-[9.5px] bg-[#181B20] border border-[#C9AE70]/60 text-[#C9AE70]"
                      >
                        {dict.provincePanel.liftSiege}
                      </button>
                    )}
                  </div>
                )}
                {prov.owner !== player.id && army && army.owner === player.id && campaign.provinces[army.provinceId]?.adj.includes(prov.id) && prov.siegedBy !== player.id && (
                  <button
                    type="button"
                    disabled={army.movementLeft <= 0}
                    onClick={() => onInitiateSiege(army.id, prov.id)}
                    className="w-full px-2 py-1 text-[10.5px] font-semibold bg-[#752E3A] hover:bg-[#8A3947] border border-[#A64A58] text-[#F0F2F5] disabled:opacity-35"
                  >
                    {dict.provincePanel.besiege} ({army.name})
                  </button>
                )}
                <div className="grid grid-cols-3 gap-1.5 text-center tabular-nums text-[10.5px]">
                  <div className="bg-[#181B20] p-1.5">
                    <div className="text-[9px] text-[#86909F]">POP</div>
                    <div className="font-semibold">{prov.population}k</div>
                  </div>
                  <div className="bg-[#181B20] p-1.5">
                    <div className="text-[9px] text-[#86909F]">{dict.hud.gold}</div>
                    <div className="font-semibold text-[#C9AE70]">+{prov.goldYield}</div>
                  </div>
                  <div className="bg-[#181B20] p-1.5">
                    <div className="text-[9px] text-[#86909F]">{dict.hud.food}</div>
                    <div className="font-semibold text-[#6DAE7B]">+{prov.foodYield}</div>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[10.5px] text-[#86909F] tabular-nums">
                  <span>{dict.biomes[prov.biome]}</span>
                  <span>{dict.dock.wall} {prov.wallHp}/{prov.maxWallHp} · {prov.loyalty}%</span>
                </div>
                <div className="flex items-center justify-between text-[10px] text-[#B6BEC9] tabular-nums">
                  <span>{dict.provincePanel.prosperity}: <strong className="text-[#6DAE7B]">{prov.prosperity ?? 60}%</strong></span>
                  <span>{dict.provincePanel.warExhaustion}: <strong className="text-[#D16C62]">{owner?.warExhaustion ?? 0}%</strong></span>
                </div>
                {prov.owner === player.id && (
                  <div className="space-y-1.5 pt-1">
                    <div className="grid grid-cols-3 gap-1">
                      {(['low', 'normal', 'high'] as const).map((tx) => (
                        <button
                          key={tx}
                          onClick={() => onSetTax(prov.id, tx)}
                          className={`py-1 text-[10.5px] border capitalize ${
                            prov.taxLevel === tx
                              ? 'bg-[#C9AE70] text-[#14171C] border-[#C9AE70] font-semibold'
                              : 'bg-[#181B20] text-[#B6BEC9] border-[#323944]'
                          }`}
                        >
                          {tx}
                        </button>
                      ))}
                    </div>
                    <div className="space-y-1 pt-1 border-t border-[#323944]">
                      <div className="flex items-center gap-1">
                        <select
                          value={govFocus}
                          onChange={(e) => setGovFocus(e.target.value as 'tax' | 'food' | 'defense' | 'order')}
                          className="flex-1 bg-[#181B20] border border-[#323944] px-1.5 py-1 text-[10px] text-[#F0F2F5]"
                        >
                          <option value="tax">{dict.provincePanel.govTax}</option>
                          <option value="food">{dict.provincePanel.govFood}</option>
                          <option value="defense">{dict.provincePanel.govDefense}</option>
                          <option value="order">{dict.provincePanel.govOrder}</option>
                        </select>
                        <select
                          value={govTrait}
                          onChange={(e) => setGovTrait(e.target.value as GovernorProfile['traitId'])}
                          className="flex-1 bg-[#181B20] border border-[#323944] px-1.5 py-1 text-[10px] text-[#F0F2F5]"
                        >
                          {(['treasurer', 'marshal', 'agronomist', 'sage', 'corrupt', 'harsh'] as const).map((tid) => (
                            <option key={tid} value={tid}>{dict.provincePanel.traits[tid]}</option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => onAssignGovernor(prov.id, govFocus, govTrait)}
                        className="w-full px-2 py-1 text-[10px] font-semibold bg-[#2B4C7E] hover:bg-[#365E99] border border-[#5D80B6] text-[#F0F2F5] whitespace-nowrap"
                      >
                        {dict.provincePanel.governor}
                      </button>
                    </div>
                    {prov.governorName && (
                      <div className="text-[10px] text-[#B6BEC9] space-y-0.5 tabular-nums">
                        <div>
                          {dict.provincePanel.governor}: <strong className="text-[#F0F2F5]">{prov.governorName}</strong> ({prov.governorFocus || 'tax'})
                        </div>
                        {prov.governor && (
                          <div className="text-[#C9AE70]">
                            {dict.provincePanel.governorTrait}: {dict.provincePanel.traits[prov.governor.traitId]} · S{prov.governor.stewardship >= 0 ? '+' : ''}{prov.governor.stewardship} · F{prov.governor.foodBonus >= 0 ? '+' : ''}{prov.governor.foodBonus} · M+{prov.governor.military} · L{prov.governor.loyaltyBonus >= 0 ? '+' : ''}{prov.governor.loyaltyBonus}
                          </div>
                        )}
                      </div>
                    )}
                    <div className="flex items-center justify-between text-[10px] tabular-nums text-[#B6BEC9]">
                      <span>{dict.provincePanel.rebellionRisk}: <strong className={(prov.rebellionRisk ?? 0) >= 35 ? 'text-[#D16C62]' : 'text-[#6DAE7B]'}>{prov.rebellionRisk ?? 0}%</strong></span>
                      {(prov.occupationResistance ?? 0) > 0 && (
                        <span>{dict.provincePanel.resistance}: <strong className="text-[#D19E62]">{prov.occupationResistance}%</strong></span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Internal Province Subdivisions (Samarkand, Bukhara, Khiva, Herat, Balkh, Tashkent, Andijan...) */}
              {internalList.length > 0 && (
                <div className="p-2.5 bg-[#20242B] border border-[#323944] space-y-1.5">
                  <div className="text-[10px] uppercase tracking-wider text-[#86909F]">
                    {dict.provincePanel.internalTitle} ({internalList.length})
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {internalList.map((ip) => (
                      <div key={ip.id} className="flex items-center justify-between px-2 py-1 bg-[#181B20] text-[10.5px]">
                        <span className={ip.isCapital ? 'font-semibold text-[#C9AE70]' : 'text-[#F0F2F5]'}>
                          {ip.name}
                        </span>
                        <span className="text-[9px] text-[#86909F] truncate ml-1">{ip.biomeLabel.split(' ')[0]}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Compact 1:1 Economy Breakdown */}
              <div className="p-2.5 bg-[#20242B] border border-[#323944] space-y-1 tabular-nums text-[10.5px]">
                <div className="font-semibold text-[#C9AE70] text-[10px] uppercase tracking-wider">{dict.economy.title}</div>
                <div className="flex justify-between text-[#B6BEC9]"><span>{dict.economy.grossTax}</span><span>+{econ.grossTax}g</span></div>
                <div className="flex justify-between text-[#B6BEC9]"><span>{dict.economy.tradeBonus} ({econ.connectedTradeRoutes})</span><span>+{econ.tradeBonus}g</span></div>
                <div className="flex justify-between text-[#D16C62]"><span>{dict.economy.armyUpkeep}</span><span>-{econ.armyUpkeep}g</span></div>
                <div className="flex justify-between font-semibold border-t border-[#323944] pt-1">
                  <span>{dict.economy.netGold}</span>
                  <span className={econ.netGold >= 0 ? 'text-[#C9AE70]' : 'text-[#D16C62]'}>{econ.netGold >= 0 ? '+' : ''}{econ.netGold}g</span>
                </div>
                <div className="flex justify-between text-[#B6BEC9]">
                  <span>{dict.economy.netFood}</span>
                  <span>{econ.netFood >= 0 ? '+' : ''}{econ.netFood}f</span>
                </div>
              </div>

              {/* Infrastructure Buildings */}
              <div className="space-y-1">
                {BUILDINGS.map((b) => {
                  const def = BUILDING_DEFS[b];
                  const cur = prov.buildings[b] || 0;
                  const cost = def.goldCost + cur * 8;
                  const canBuild =
                    prov.owner === player.id &&
                    cur < def.maxLevel &&
                    player.gold >= cost &&
                    (b !== 'harbor' || prov.hasPort);
                  return (
                    <div key={b} className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-[#20242B] border border-[#323944]">
                      <div>
                        <div className="text-[#F0F2F5] font-medium text-[11px]">
                          {dict.buildings[b]} <span className="text-[#C9AE70] tabular-nums">Lv.{cur}/{def.maxLevel}</span>
                        </div>
                        <div className="text-[10px] text-[#86909F] tabular-nums">
                          {cost}g{def.goldIncome ? ` · +${def.goldIncome}g` : ''}{def.foodIncome ? ` · +${def.foodIncome}f` : ''}
                        </div>
                      </div>
                      <button
                        disabled={!canBuild}
                        onClick={() => onBuild(prov.id, b)}
                        className="px-2 py-1 text-[10.5px] bg-[#C9AE70] text-[#14171C] font-semibold disabled:opacity-30"
                      >
                        {dict.dock.build}
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          );
        })()}

        {tab === 'army' && army && (() => {
          const sum = (cats: string[]) =>
            army.regiments
              .filter((r) => cats.includes(UNIT_DEFS[r.type].category))
              .reduce((s, r) => s + Math.round(r.count), 0);
          return (
            <>
              <div className="p-2.5 bg-[#20242B] border border-[#323944] space-y-2">
                <div className="flex items-center justify-between tabular-nums">
                  <span className="font-semibold text-sm text-[#F0F2F5]">{getArmyManpower(army).toLocaleString()}</span>
                  <span className="text-[10.5px] text-[#C9AE70]">{dict.formations[army.formation]}</span>
                </div>
                <div className="grid grid-cols-2 gap-1 text-[10.5px] tabular-nums">
                  <div className="flex justify-between px-2 py-1 bg-[#181B20]">
                    <span className="text-[#86909F]">{dict.general.infantry}</span><span>{sum(['infantry'])}</span>
                  </div>
                  <div className="flex justify-between px-2 py-1 bg-[#181B20]">
                    <span className="text-[#86909F]">{dict.general.archers}</span><span>{sum(['ranged'])}</span>
                  </div>
                  <div className="flex justify-between px-2 py-1 bg-[#181B20]">
                    <span className="text-[#86909F]">{dict.general.cavalry}</span><span>{sum(['cavalry'])}</span>
                  </div>
                  <div className="flex justify-between px-2 py-1 bg-[#181B20]">
                    <span className="text-[#86909F]">{dict.general.elephants}</span><span>{sum(['elephant'])}</span>
                  </div>
                </div>
                <div className="text-[10px] text-[#86909F] tabular-nums flex justify-between">
                  <span>{dict.dock.supply}: {army.supply}%</span>
                  <span>MV {army.movementLeft}/{army.maxMovement} · {army.regiments.length}/18</span>
                </div>
              </div>

              <div className="space-y-1 max-h-36 overflow-y-auto">
                {army.regiments.map((r) => (
                  <div key={r.id} className="flex items-center justify-between px-2 py-1 bg-[#20242B] border border-[#323944] tabular-nums text-[10.5px]">
                    <span className="flex items-center gap-1.5">
                      <UnitVectorIcon kind={getUnitIconKind(r.type)} className="w-3.5 h-3.5 text-[#C9AE70]" />
                      {dict.units[r.type]}
                    </span>
                    <span className="text-[#B6BEC9]">{Math.round(r.count)} · M{Math.round(r.morale)}</span>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-[#323944] space-y-1">
                <div className="text-[10px] uppercase tracking-wider text-[#86909F]">{dict.dock.recruit}</div>
                {RECRUITABLE_UNITS.map((u) => {
                  const def = UNIT_DEFS[u];
                  const req = getRecruitRequirements(campaign, army.id, u);
                  const can = req.ok && army.owner === player.id;
                  return (
                    <div key={u} className="flex items-center justify-between gap-2 px-2 py-1.5 bg-[#20242B] border border-[#323944]">
                      <div className="flex items-center gap-2 min-w-0">
                        <UnitVectorIcon kind={getUnitIconKind(u)} className="w-4 h-4 text-[#B6BEC9] shrink-0" />
                        <div className="min-w-0">
                          <div className="font-medium text-[#F0F2F5] text-[11px] truncate">{dict.units[u]}</div>
                          <div className="text-[9.5px] text-[#86909F] tabular-nums">
                            {req.effectiveCost}g
                            {req.effectiveCost < def.recruitGold ? ` (-${def.recruitGold - req.effectiveCost}g)` : ''}
                            {` · A${def.attack}/D${def.defense} · ${def.headcount}`}
                            {req.experienceBonus > 0 ? ` · +${req.experienceBonus}XP` : ''}
                            {req.requiredBuilding ? ` · ${dict.buildings[req.requiredBuilding]}` : ''}
                            {req.requiredTech ? ` · ${req.requiredTech}` : ''}
                          </div>
                        </div>
                      </div>
                      <button
                        disabled={!can}
                        onClick={() => onRecruit(army.id, u)}
                        className="px-2 py-0.5 text-[11px] bg-[#C9AE70] text-[#14171C] font-semibold disabled:opacity-30"
                      >
                        +
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          );
        })()}

        {tab === 'research' && (
          <div className="space-y-2">
            <div className="p-2 bg-[#20242B] border border-[#323944] tabular-nums flex justify-between text-[11px]">
              <span>{dict.hud.science}: <strong className="text-[#C9AE70]">{player.sciencePoints}</strong></span>
              <span className="text-[#86909F]">{RESEARCH_BRANCHES.length} branches</span>
            </div>
            {RESEARCH_BRANCHES.map((branch) => {
              const items = TECH_TREE.filter((t) => t.branch === branch);
              if (items.length === 0) return null;
              return (
                <div key={branch} className="space-y-1">
                  <div className="text-[9.5px] uppercase tracking-wider text-[#C9AE70] font-semibold px-0.5">{branch}</div>
                  {items.map((tech) => {
                    const lvl = player.techLevels[tech.id] || 0;
                    const isActive = player.activeTechId === tech.id;
                    const reqLocked = Boolean(tech.reqTech && (player.techLevels[tech.reqTech] || 0) < 1);
                    const reqName = tech.reqTech ? TECH_TREE.find((t) => t.id === tech.reqTech)?.name || tech.reqTech : null;
                    return (
                      <div key={tech.id} className={`p-2 border ${isActive ? 'bg-[#252A33] border-[#C9AE70]' : 'bg-[#20242B] border-[#323944]'}`}>
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-medium text-[#F0F2F5]">{tech.name}</span>
                          <span className="text-[#C9AE70] tabular-nums">Lv.{lvl}/{tech.max}</span>
                        </div>
                        <div className="text-[10px] text-[#86909F] mt-0.5">{tech.desc}</div>
                        {reqLocked && reqName && (
                          <div className="text-[9.5px] text-[#D19E62] mt-0.5">REQ: {reqName}</div>
                        )}
                        {lvl < tech.max && (
                          <button
                            disabled={reqLocked}
                            onClick={() => onStartResearch(tech.id)}
                            className={`mt-1.5 px-2 py-0.5 text-[10px] font-semibold disabled:opacity-35 ${
                              isActive ? 'bg-[#4A6B4E] text-[#F0F2F5]' : 'bg-[#C9AE70] text-[#14171C]'
                            }`}
                          >
                            {isActive ? 'Active' : `${tech.spCost * (lvl + 1)} SP`}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}

        {tab === 'diplomacy' && (
          <div className="space-y-1.5">
            <div className="p-2 bg-[#20242B] border border-[#323944] flex items-center justify-between text-[11px] tabular-nums">
              <span className="text-[#B6BEC9]">{player.name}</span>
              <span className="text-[#C9AE70] font-semibold">{dict.diplomacy.reputation}: {player.reputation ?? 80}/100</span>
            </div>
            {Object.values(campaign.factions)
              .filter((f) => f.id !== player.id && !f.eliminated && !f.isNeutral)
              .slice(0, 28)
              .map((fac) => {
                const rel = player.relations[fac.id] || { status: 'peace', score: 0, truceUntilTurn: 0 };
                return (
                  <div key={fac.id} className="p-2 bg-[#20242B] border border-[#323944] space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#F0F2F5] flex items-center gap-1.5 min-w-0 text-[11px]">
                        <img
                          src={getHistoricalFlag(fac.id, fac.flagKey).src}
                          alt={fac.name}
                          className="w-5 h-3.5 object-cover border border-black/40 shrink-0"
                        />
                        <span className="truncate">{fac.name}</span>
                      </span>
                      <span className="text-[10px] tabular-nums text-[#C9AE70] shrink-0">
                        {dict.diplomacy[rel.status]} ({rel.score})
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1 text-[9px]">
                      {rel.tradePact && (
                        <span className="px-1.5 py-0.5 border border-[#6DAE7B] text-[#CFEAD5] bg-[#1D2B22]">
                          {dict.diplomacy.tradePact}
                        </span>
                      )}
                      {rel.tributary && (
                        <span className="px-1.5 py-0.5 border border-[#C9AE70] text-[#C9AE70] bg-[#2D281D]">
                          {dict.diplomacy.tributary}
                        </span>
                      )}
                      {(rel.nonAggressionUntilTurn ?? 0) > campaign.turn && (
                        <span className="px-1.5 py-0.5 border border-[#7DA4CF] text-[#BFD4EC] bg-[#1D2632]">
                          NAP T{rel.nonAggressionUntilTurn}
                        </span>
                      )}
                      {rel.militaryAccess && (
                        <span className="px-1.5 py-0.5 border border-[#5D80B6] text-[#DCE6F2] bg-[#1D2632]">
                          {dict.diplomacy.militaryAccess}
                        </span>
                      )}
                      {rel.dynasticTie && (
                        <span className="px-1.5 py-0.5 border border-[#C9AE70] text-[#F5E6BC] bg-[#302819]">
                          {dict.diplomacy.dynasticTie}
                        </span>
                      )}
                      {fac.coalitionAgainst === player.id && (
                        <span className="px-1.5 py-0.5 border border-[#A64A58] text-[#EBC8C4] bg-[#2E1E20]">
                          {dict.diplomacy.coalition}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {rel.status !== 'war' ? (
                        <button onClick={() => onDiplomacy(fac.id, 'war')} className="px-2 py-0.5 text-[10px] bg-[#752E3A] border border-[#A64A58] text-[#F0F2F5]">
                          {dict.diplomacy.declareWar}
                        </button>
                      ) : (() => {
                        const ws = getWarScore(campaign, player.id, fac.id);
                        const capControlled = Boolean(campaign.provinces[fac.id]?.occupiedBy === player.id && campaign.provinces[fac.id]?.capitalControlled);
                        const terms: { id: PeaceTermType; ok: boolean }[] = [
                          { id: 'white_peace', ok: true },
                          { id: 'reparations', ok: ws >= 20 },
                          { id: 'tributary', ok: ws >= 35 },
                          { id: 'cede_occupied', ok: ws >= 30 },
                          { id: 'partial_annex', ok: ws >= 45 },
                          { id: 'release_vassals', ok: ws >= 30 },
                          { id: 'full_annex', ok: ws >= 80 && capControlled },
                        ];
                        return (
                          <div className="w-full space-y-1 p-1.5 bg-[#181B20] border border-[#323944]">
                            <div className="flex items-center justify-between text-[10px] tabular-nums">
                              <span className="text-[#B6BEC9]">{dict.diplomacy.warScore}</span>
                              <span className={ws >= 0 ? 'font-semibold text-[#6DAE7B]' : 'font-semibold text-[#D16C62]'}>
                                {ws >= 0 ? `+${ws}` : ws}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {terms.map((tm) => (
                                <button
                                  key={tm.id}
                                  disabled={!tm.ok}
                                  onClick={() => onNegotiatePeace(fac.id, tm.id)}
                                  className={`px-1.5 py-0.5 text-[9.5px] border disabled:opacity-35 ${
                                    tm.id === 'full_annex'
                                      ? 'bg-[#6E2D36] border-[#A64A58] text-[#F0F2F5]'
                                      : 'bg-[#28382C] border-[#5A8E66] text-[#CFEAD5]'
                                  }`}
                                >
                                  {dict.diplomacy.peaceTerms[tm.id]}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })()}
                      {rel.status !== 'war' && !rel.tradePact && (
                        <button onClick={() => onTradePact(fac.id)} className="px-2 py-0.5 text-[10px] bg-[#28382C] border border-[#5A8E66] text-[#CFEAD5]">
                          {dict.diplomacy.tradePact}
                        </button>
                      )}
                      {rel.status !== 'war' && (rel.nonAggressionUntilTurn ?? 0) <= campaign.turn && (
                        <button onClick={() => onNonAggression(fac.id)} className="px-2 py-0.5 text-[10px] bg-[#202B3A] border border-[#5D80B6] text-[#DCE6F2]">
                          {dict.diplomacy.nonAggression}
                        </button>
                      )}
                      {rel.status !== 'alliance' && rel.status !== 'war' && (
                        <button onClick={() => onDiplomacy(fac.id, 'alliance')} className="px-2 py-0.5 text-[10px] bg-[#2B4C7E] text-[#F0F2F5]">
                          {dict.diplomacy.proposeAlliance}
                        </button>
                      )}
                      {rel.status !== 'war' && !rel.tributary && (
                        <button onClick={() => onDemandTributary(fac.id)} className="px-2 py-0.5 text-[10px] bg-[#3B3325] text-[#C9AE70] border border-[#C9AE70]/40">
                          {dict.diplomacy.demandTributary}
                        </button>
                      )}
                      {rel.status !== 'vassal' && rel.score > 20 && (
                        <button onClick={() => onDiplomacy(fac.id, 'vassal')} className="px-2 py-0.5 text-[10px] bg-[#3B3325] text-[#C9AE70] border border-[#C9AE70]/40">
                          {dict.diplomacy.demandVassal}
                        </button>
                      )}
                      {fac.overlord === player.id && (
                        <button onClick={() => onReleaseVassal(fac.id)} className="px-2 py-0.5 text-[10px] bg-[#28382C] text-[#CFEAD5] border border-[#5A8E66]">
                          {dict.diplomacy.grantIndependence}
                        </button>
                      )}
                      {rel.status !== 'war' && !rel.militaryAccess && (
                        <button onClick={() => onMilitaryAccess(fac.id)} className="px-2 py-0.5 text-[10px] bg-[#202B3A] border border-[#5D80B6] text-[#DCE6F2]">
                          {dict.diplomacy.militaryAccess}
                        </button>
                      )}
                      {rel.status !== 'war' && !rel.dynasticTie && (
                        <button onClick={() => onDynasticTie(fac.id)} disabled={player.gold < 20} className="px-2 py-0.5 text-[10px] bg-[#3B3325] border border-[#C9AE70]/50 text-[#F5E6BC] disabled:opacity-35">
                          {dict.diplomacy.dynasticTie} (20g)
                        </button>
                      )}
                      <button onClick={() => onUltimatum(fac.id)} className="px-2 py-0.5 text-[10px] bg-[#46252B] border border-[#A64A58] text-[#EBC8C4]">
                        {dict.diplomacy.ultimatum}
                      </button>
                      <button onClick={() => onGift(fac.id)} disabled={player.gold < 15} className="px-2 py-0.5 text-[10px] bg-[#181B20] border border-[#323944] disabled:opacity-35">
                        15g
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        )}

        {tab === 'naval' && (
          <div className="space-y-2.5">
            <div className="space-y-1">
              {Object.values(campaign.fleets)
                .filter((fl) => fl.owner === player.id)
                .map((fl) => {
                  const selected = fl.id === selectedFleetId;
                  return (
                    <button
                      key={fl.id}
                      onClick={() => setSelectedFleetId(fl.id)}
                      className={`w-full text-left p-2 border ${
                        selected ? 'bg-[#252A33] border-[#C9AE70]' : 'bg-[#20242B] border-[#323944]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-[#F0F2F5] flex items-center gap-1.5">
                          <UnitVectorIcon kind="fleet" className="w-3.5 h-3.5 text-[#7DA4CF]" /> {fl.name}
                        </span>
                        <span className="text-[10px] tabular-nums text-[#86909F]">MV {fl.movementLeft}</span>
                      </div>
                      <div className="text-[10px] text-[#B6BEC9] mt-1 tabular-nums">
                        {dict.naval.originSea}: <strong className="text-[#7DA4CF]">{SEA_ZONES[fl.dockSea || fl.seaZoneId]?.name}</strong>
                      </div>
                      <div className="text-[10px] text-[#86909F] tabular-nums">
                        {dict.naval.galley} {fl.ships.galley} · {dict.naval.warship} {fl.ships.warship} · {dict.naval.transport} {fl.ships.transport}
                      </div>
                    </button>
                  );
                })}
            </div>

            {campaign.fleets[selectedFleetId] && (() => {
              const fl = campaign.fleets[selectedFleetId];
              const allowed = getAllowedFleetSeas(fl);
              const blockadable = getBlockadableProvinces(campaign, fl.id);
              return (
                <div className="p-2.5 bg-[#20242B] border border-[#323944] space-y-2">
                  {fl.dockSea === 'caspian' && (
                    <div className="flex items-start gap-2 p-2 bg-[#2E1E20] border border-[#752E3A] text-[#E6B8BC] text-[10px]">
                      <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{dict.naval.caspianWarning}</span>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1">
                    {allowed.map((sid) => (
                      <button
                        key={sid}
                        onClick={() => onSailFleet(fl.id, sid)}
                        disabled={fl.movementLeft <= 0}
                        className="px-2 py-1 text-[10.5px] bg-[#2B4C7E] text-[#F0F2F5] disabled:opacity-35"
                      >
                        <Anchor className="w-3 h-3 inline mr-1" />{SEA_ZONES[sid]?.name || sid}
                      </button>
                    ))}
                  </div>
                  {(fl.blockadingProvinceId || blockadable.length > 0) && (
                    <div className="pt-2 border-t border-[#323944] space-y-1">
                      <div className="text-[10px] uppercase tracking-wider text-[#C9AE70] font-semibold">{dict.naval.blockade}</div>
                      {fl.blockadingProvinceId && (
                        <div className="flex items-center justify-between gap-2 px-2 py-1 bg-[#33271D] border border-[#C9AE70]/60 text-[10px] text-[#F5E6BC]">
                          <span>{dict.naval.blockading}: <strong>{campaign.provinces[fl.blockadingProvinceId]?.name || fl.blockadingProvinceId}</strong></span>
                          <button
                            type="button"
                            onClick={() => onSetBlockade(fl.id, null)}
                            className="px-1.5 py-0.5 bg-[#181B20] border border-[#C9AE70]/60 text-[#C9AE70]"
                          >
                            {dict.naval.liftBlockade}
                          </button>
                        </div>
                      )}
                      {blockadable.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {blockadable.map((pid) => {
                            const active = fl.blockadingProvinceId === pid;
                            return (
                              <button
                                key={pid}
                                type="button"
                                disabled={active}
                                onClick={() => onSetBlockade(fl.id, pid)}
                                className="px-2 py-1 text-[10px] bg-[#752E3A] border border-[#A64A58] text-[#F0F2F5] disabled:opacity-45"
                              >
                                {dict.naval.blockade}: {campaign.provinces[pid]?.name || pid}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                  <div className="pt-2 border-t border-[#323944] flex gap-1">
                    {(['galley', 'warship', 'transport'] as ShipClass[]).map((sc) => (
                      <button key={sc} onClick={() => onBuildShip(fl.id, sc)} className="flex-1 py-1 text-[10px] bg-[#C9AE70] text-[#14171C] font-semibold">
                        +{dict.naval[sc]}
                      </button>
                    ))}
                  </div>
                  <div className="pt-2 border-t border-[#323944] space-y-1">
                    {!fl.embarkedArmyId ? (
                      <button
                        disabled={!campaign.selectedArmyId || fl.ships.transport <= 0}
                        onClick={() => { if (campaign.selectedArmyId) onEmbarkArmy(fl.id, campaign.selectedArmyId); }}
                        className="w-full py-1 text-[10.5px] font-semibold bg-[#2B4C7E] text-[#F0F2F5] disabled:opacity-35"
                      >
                        {dict.naval.embark}
                      </button>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {(SEA_ZONES[fl.dockSea || fl.seaZoneId]?.ports || []).map((pid) => (
                          <button key={pid} onClick={() => onDisembarkArmy(fl.id, pid)} className="px-2 py-1 text-[10px] bg-[#4A6B4E] text-[#F0F2F5]">
                            {campaign.provinces[pid]?.name || pid}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {campaign.lastNavalReport && (
              <div className="p-2 bg-[#20242B] border border-[#323944] text-[10.5px]">
                <div className="font-semibold text-[#7DA4CF]">{dict.naval.combatBreakdown}</div>
                <div className="text-[#B6BEC9]">{campaign.lastNavalReport.seaZoneName}: {campaign.lastNavalReport.summary}</div>
              </div>
            )}
          </div>
        )}

        {tab === 'codex' && (
          <div className="space-y-2">
            <div className="p-2 bg-[#20242B] border border-[#323944] text-[#B6BEC9]">
              <div className="font-semibold text-[#C9AE70] mb-0.5 text-[11px]">{dict.codex.title}</div>
              <p className="text-[10px] leading-relaxed">{dict.codex.note}</p>
            </div>
            {HISTORICAL_STRENGTH_NOTES.map((note) => (
              <div key={note.factionId} className="p-2 bg-[#20242B] border border-[#323944] space-y-0.5">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-[#F0F2F5]">{note.factionName}</span>
                  <span className="text-[9.5px] text-[#86909F]">{note.year}</span>
                </div>
                {showConfidenceBadges && (
                  <div className="text-[9.5px] font-semibold text-[#C9AE70]">[{note.confidence}]</div>
                )}
                <div className="text-[10.5px] text-[#B6BEC9]">{note.operationalRange}</div>
                <div className="text-[9.5px] text-[#86909F]">{dict.codex.source}: {note.source}</div>
              </div>
            ))}

            <div className="p-2 bg-[#20242B] border border-[#323944] text-[#B6BEC9] mt-2">
              <div className="font-semibold text-[#C9AE70] mb-0.5 text-[11px]">{dict.codex.flagsTitle}</div>
              <p className="text-[10px] leading-relaxed">{dict.codex.flagsNote}</p>
            </div>
            {getAllHistoricalFlags().map((flag) => (
              <div key={flag.id} className="p-2 bg-[#20242B] border border-[#323944] space-y-1">
                <div className="flex items-center gap-2">
                  <img src={flag.src} alt={flag.factionName} className="w-11 h-7 object-cover border border-black/40 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-semibold text-[#F0F2F5] text-[10.5px] truncate">{flag.factionName}</div>
                    <div className="text-[9.5px] text-[#86909F]">{flag.period} · {flag.assetType || flag.kind}</div>
                    <div className="text-[9px] font-semibold text-[#C9AE70]">[{flag.confidence}]</div>
                  </div>
                </div>
                <div className="text-[9.5px] text-[#B6BEC9] leading-snug">{flag.notes}</div>
                <div className="text-[9px] text-[#86909F]">{dict.codex.source}: {flag.source}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};
