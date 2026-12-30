import React, { useState } from 'react';
import { Anchor, ShieldAlert, X } from 'lucide-react';
import {
  BUILDING_DEFS,
  HISTORICAL_STRENGTH_NOTES,
  RECRUITABLE_UNITS,
  SEA_ZONES,
  TECH_TREE,
  UNIT_DEFS,
} from '../data/historicalData';
import { getAllHistoricalFlags, getHistoricalFlag } from '../data/historicalFlags';
import { getInternalProvincesForRegion } from '../data/internalProvinces';
import { getAllowedFleetSeas, getArmyManpower, getEconomyBreakdown } from '../engine/campaignEngine';
import { getDict } from '../i18n';
import type {
  BuildingType,
  CampaignState,
  DiplomaticStatus,
  Locale,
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
  onAssignGovernor: (provinceId: string, focus: 'tax' | 'food' | 'defense' | 'order') => void;
  onTradePact: (targetId: string) => void;
  onNonAggression: (targetId: string) => void;
  onDemandTributary: (targetId: string) => void;
  onOfferPeace: (targetId: string) => void;
  onSailFleet: (fleetId: string, seaZoneId: string) => void;
  onBuildShip: (fleetId: string, ship: ShipClass) => void;
  onEmbarkArmy: (fleetId: string, armyId: string) => void;
  onDisembarkArmy: (fleetId: string, targetProvinceId: string) => void;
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
  onOfferPeace,
  onSailFleet,
  onBuildShip,
  onEmbarkArmy,
  onDisembarkArmy,
}) => {
  const [selectedFleetId, setSelectedFleetId] = useState<string>('fleet_timurid_caspian');
  const [govFocus, setGovFocus] = useState<'tax' | 'food' | 'defense' | 'order'>('tax');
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
                    <div className="flex items-center gap-1 pt-1 border-t border-[#323944]">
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
                      <button
                        type="button"
                        onClick={() => onAssignGovernor(prov.id, govFocus)}
                        className="px-2 py-1 text-[10px] font-semibold bg-[#2B4C7E] hover:bg-[#365E99] border border-[#5D80B6] text-[#F0F2F5] whitespace-nowrap"
                      >
                        {dict.provincePanel.governor}
                      </button>
                    </div>
                    {prov.governorName && (
                      <div className="text-[10px] text-[#B6BEC9]">
                        {dict.provincePanel.governor}: <strong className="text-[#F0F2F5]">{prov.governorName}</strong> ({prov.governorFocus || 'tax'})
                      </div>
                    )}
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
                  const locked = def.reqTech && (player.techLevels[def.reqTech] || 0) < 1;
                  const can = !locked && player.gold >= def.recruitGold && army.regiments.length < 18 && army.owner === player.id;
                  return (
                    <div key={u} className="flex items-center justify-between gap-2 px-2 py-1.5 bg-[#20242B] border border-[#323944]">
                      <div className="flex items-center gap-2 min-w-0">
                        <UnitVectorIcon kind={getUnitIconKind(u)} className="w-4 h-4 text-[#B6BEC9] shrink-0" />
                        <div className="min-w-0">
                          <div className="font-medium text-[#F0F2F5] text-[11px] truncate">{dict.units[u]}</div>
                          <div className="text-[9.5px] text-[#86909F] tabular-nums">
                            {def.recruitGold}g · A{def.attack}/D{def.defense} · {def.headcount}
                            {locked ? ` · ${def.reqTech}` : ''}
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
          <div className="space-y-1.5">
            <div className="p-2 bg-[#20242B] border border-[#323944] tabular-nums flex justify-between text-[11px]">
              <span>{dict.hud.science}: <strong className="text-[#C9AE70]">{player.sciencePoints}</strong></span>
              {player.activeTechId && (
                <span className="text-[#86909F] truncate ml-2">{TECH_TREE.find((t) => t.id === player.activeTechId)?.name}</span>
              )}
            </div>
            {TECH_TREE.map((tech) => {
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
                  <div className="text-[10px] text-[#86909F] mt-0.5">{tech.branch} · {tech.desc}</div>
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
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {rel.status !== 'war' ? (
                        <button onClick={() => onDiplomacy(fac.id, 'war')} className="px-2 py-0.5 text-[10px] bg-[#752E3A] border border-[#A64A58] text-[#F0F2F5]">
                          {dict.diplomacy.declareWar}
                        </button>
                      ) : (
                        <button onClick={() => onOfferPeace(fac.id)} className="px-2 py-0.5 text-[10px] bg-[#4A6B4E] text-[#F0F2F5]">
                          {dict.diplomacy.peaceTreaty}
                        </button>
                      )}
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
