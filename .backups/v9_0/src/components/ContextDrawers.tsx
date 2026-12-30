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
  onSailFleet,
  onBuildShip,
  onEmbarkArmy,
  onDisembarkArmy,
}) => {
  const [selectedFleetId, setSelectedFleetId] = useState<string>('fleet_timurid_caspian');
  if (!tab) return null;

  const dict = getDict(locale);
  const player = campaign.factions[campaign.playerFactionId];
  const prov = campaign.selectedProvinceId ? campaign.provinces[campaign.selectedProvinceId] : null;
  const army = campaign.selectedArmyId ? campaign.armies[campaign.selectedArmyId] : null;

  return (
    <aside className="fixed top-11 bottom-12 right-0 z-20 w-full max-w-sm bg-[#16120F]/95 border-l border-[#C6A25A]/30 text-[#F4ECE0] flex flex-col overflow-hidden">
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[#C6A25A]/25">
        <h2 className="font-serif text-sm font-semibold tracking-wide text-[#E8C97E]">
          {dict.tabs[tab]}
        </h2>
        <button onClick={onClose} className="p-1 text-[#C8B99D] hover:text-white">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
        {tab === 'province' && prov && (
          <>
            <div className="p-2.5 bg-[#1F1915] border border-[#C6A25A]/20">
              <div className="font-serif text-sm text-[#E8C97E]">{prov.name}</div>
              <div className="text-[#C8B99D] mt-1 tabular-nums">
                {dict.biomes[prov.biome]} · Pop {prov.population}k · Loyalty {prov.loyalty}%
              </div>
              <div className="text-[#B8A98E] mt-1 tabular-nums">
                +{prov.goldYield} {dict.hud.gold} · +{prov.foodYield} {dict.hud.food} · {dict.dock.wall} {prov.wallHp}/{prov.maxWallHp}
              </div>
              {prov.owner === player.id && (
                <div className="flex items-center gap-1 mt-2">
                  {(['low', 'normal', 'high'] as const).map((tx) => (
                    <button
                      key={tx}
                      onClick={() => onSetTax(prov.id, tx)}
                      className={`px-2 py-1 text-[11px] border ${
                        prov.taxLevel === tx
                          ? 'bg-[#C6A25A] text-[#14110E] border-[#C6A25A]'
                          : 'bg-[#14110E] text-[#C8B99D] border-[#C6A25A]/25'
                      }`}
                    >
                      Tax: {tx}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {(() => {
              const econ = getEconomyBreakdown(campaign, player.id);
              return (
                <div className="p-2.5 bg-[#191512] border border-[#C6A25A]/20 space-y-1 tabular-nums">
                  <div className="text-[11px] font-semibold text-[#E8C97E]">{dict.economy.title}</div>
                  <div className="flex justify-between text-[11px] text-[#C8B99D]">
                    <span>{dict.economy.grossTax}</span><span>+{econ.grossTax}g</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-[#C8B99D]">
                    <span>{dict.economy.tradeBonus} ({econ.connectedTradeRoutes})</span><span>+{econ.tradeBonus}g</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-[#E07A68]">
                    <span>{dict.economy.armyUpkeep}</span><span>-{econ.armyUpkeep}g</span>
                  </div>
                  <div className="flex justify-between text-[11px] font-semibold border-t border-[#C6A25A]/15 pt-1 text-[#E8C97E]">
                    <span>{dict.economy.netGold}</span><span>{econ.netGold >= 0 ? '+' : ''}{econ.netGold}g</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-[#C8B99D] pt-0.5">
                    <span>{dict.economy.netFood}</span><span>{econ.netFood >= 0 ? '+' : ''}{econ.netFood}f ({econ.foodProduced} - {econ.foodConsumed})</span>
                  </div>
                  <div className="text-[10px] text-[#8E8169]">{dict.economy.estimateNote}</div>
                </div>
              );
            })()}

            <div className="space-y-1.5">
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
                  <div key={b} className="flex items-center justify-between gap-2 p-2 bg-[#1D1814] border border-[#C6A25A]/15">
                    <div>
                      <div className="text-[#F4ECE0] font-medium">
                        {dict.buildings[b]} <span className="text-[#C6A25A] tabular-nums">Lv.{cur}/{def.maxLevel}</span>
                      </div>
                      <div className="text-[11px] text-[#B8A98E] tabular-nums">
                        {cost}g{def.goldIncome ? ` · +${def.goldIncome}g` : ''}{def.foodIncome ? ` · +${def.foodIncome}f` : ''}
                      </div>
                    </div>
                    <button
                      disabled={!canBuild}
                      onClick={() => onBuild(prov.id, b)}
                      className="px-2.5 py-1 text-[11px] bg-[#C6A25A] text-[#14110E] font-semibold disabled:opacity-30"
                    >
                      {dict.dock.build}
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {tab === 'army' && army && (
          <>
            <div className="p-2.5 bg-[#1F1915] border border-[#C6A25A]/20">
              <div className="font-serif text-sm text-[#E8C97E]">{army.name}</div>
              <div className="text-[#C8B99D] mt-0.5">
                {army.commander.title} {army.commander.name} · {getArmyManpower(army).toLocaleString()} men
              </div>
              <div className="text-[11px] text-[#B8A98E] mt-1 tabular-nums">
                Supply {army.supply}% · MV {army.movementLeft}/{army.maxMovement} · Regiments {army.regiments.length}/18
              </div>
            </div>

            <div className="space-y-1 max-h-40 overflow-y-auto">
              {army.regiments.map((r) => (
                <div key={r.id} className="flex items-center justify-between px-2 py-1 bg-[#1A1511] border border-[#C6A25A]/15 tabular-nums">
                  <span>{dict.units[r.type]}</span>
                  <span className="text-[#C8B99D]">
                    {Math.round(r.count)}/{r.maxCount} · M{Math.round(r.morale)}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-[#C6A25A]/20 space-y-1.5">
              <div className="text-[11px] uppercase tracking-wider text-[#B8A98E]">{dict.dock.recruit}</div>
              {RECRUITABLE_UNITS.map((u) => {
                const def = UNIT_DEFS[u];
                const locked = def.reqTech && (player.techLevels[def.reqTech] || 0) < 1;
                const can = !locked && player.gold >= def.recruitGold && army.regiments.length < 18 && army.owner === player.id;
                return (
                  <div key={u} className="flex items-center justify-between gap-2 p-2 bg-[#1D1814] border border-[#C6A25A]/15">
                    <div>
                      <div className="font-medium text-[#F4ECE0]">{dict.units[u]}</div>
                      <div className="text-[11px] text-[#B8A98E] tabular-nums">
                        {def.recruitGold}g · ATK {def.attack} / DEF {def.defense} · {def.headcount}
                        {locked ? ` · req ${def.reqTech}` : ''}
                      </div>
                    </div>
                    <button
                      disabled={!can}
                      onClick={() => onRecruit(army.id, u)}
                      className="px-2.5 py-1 text-[11px] bg-[#C6A25A] text-[#14110E] font-semibold disabled:opacity-30"
                    >
                      +
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {tab === 'research' && (
          <div className="space-y-2">
            <div className="p-2 bg-[#1F1915] border border-[#C6A25A]/20 tabular-nums">
              {dict.hud.science}: <strong className="text-[#E8C97E]">{player.sciencePoints}</strong>
              {player.activeTechId && (
                <span className="text-[#B8A98E]"> · Active: {TECH_TREE.find((t) => t.id === player.activeTechId)?.name}</span>
              )}
            </div>
            {TECH_TREE.map((tech) => {
              const lvl = player.techLevels[tech.id] || 0;
              const isActive = player.activeTechId === tech.id;
              return (
                <div key={tech.id} className={`p-2.5 border ${isActive ? 'bg-[#262018] border-[#C6A25A]' : 'bg-[#1D1814] border-[#C6A25A]/15'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#F4ECE0]">{tech.name}</span>
                    <span className="text-[#C6A25A] tabular-nums">Lv.{lvl}/{tech.max}</span>
                  </div>
                  <div className="text-[11px] text-[#A99B80] mt-0.5">{tech.branch} · {tech.desc}</div>
                  {lvl < tech.max && (
                    <button
                      onClick={() => onStartResearch(tech.id)}
                      className={`mt-2 px-2.5 py-1 text-[11px] font-semibold ${
                        isActive ? 'bg-[#2C6E49] text-white' : 'bg-[#C6A25A] text-[#14110E]'
                      }`}
                    >
                      {isActive ? 'Active' : `Research (${tech.spCost * (lvl + 1)} SP)`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {tab === 'diplomacy' && (
          <div className="space-y-2">
            <div className="p-2 bg-[#1F1915] border border-[#C6A25A]/25 flex items-center justify-between text-[11px] tabular-nums">
              <span className="text-[#C8B99D]">{player.rulerTitle} {player.rulerName}</span>
              <span className="text-[#E8C97E] font-semibold">{dict.diplomacy.reputation}: {player.reputation ?? 80}/100</span>
            </div>
            {Object.values(campaign.factions)
              .filter((f) => f.id !== player.id && !f.eliminated && !f.isNeutral)
              .slice(0, 28)
              .map((fac) => {
                const rel = player.relations[fac.id] || { status: 'peace', score: 0, truceUntilTurn: 0 };
                return (
                  <div key={fac.id} className="p-2.5 bg-[#1D1814] border border-[#C6A25A]/15 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#EFE9DD] flex items-center gap-1.5 min-w-0">
                        <img
                          src={getHistoricalFlag(fac.id, fac.flagKey).src}
                          alt={fac.name}
                          className="w-5 h-3.5 object-cover border border-[#B89A5A]/40 shrink-0"
                        />
                        <span className="truncate">{fac.name}</span>
                        <span className="text-[10px] text-[#A99D87] shrink-0">({fac.rulerTitle})</span>
                      </span>
                      <span className="text-[11px] tabular-nums text-[#E7D3A3] shrink-0">
                        {dict.diplomacy[rel.status]} ({rel.score})
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {rel.status !== 'war' ? (
                        <button
                          onClick={() => onDiplomacy(fac.id, 'war')}
                          className="px-2 py-0.5 text-[10px] bg-[#7A2A20] border border-[#C94A38] text-white"
                        >
                          {dict.diplomacy.declareWar}
                        </button>
                      ) : (
                        <button
                          onClick={() => onDiplomacy(fac.id, 'peace')}
                          className="px-2 py-0.5 text-[10px] bg-[#2C6E49] text-white"
                        >
                          {dict.diplomacy.offerPeace}
                        </button>
                      )}
                      {rel.status !== 'alliance' && rel.status !== 'war' && (
                        <button
                          onClick={() => onDiplomacy(fac.id, 'alliance')}
                          className="px-2 py-0.5 text-[10px] bg-[#243B55] text-[#D8E8F8] border border-[#4D78A8]"
                        >
                          {dict.diplomacy.proposeAlliance}
                        </button>
                      )}
                      {rel.status !== 'vassal' && rel.score > 20 && (
                        <button
                          onClick={() => onDiplomacy(fac.id, 'vassal')}
                          className="px-2 py-0.5 text-[10px] bg-[#463621] text-[#E8C97E] border border-[#C6A25A]/50"
                        >
                          {dict.diplomacy.demandVassal}
                        </button>
                      )}
                      {fac.overlord === player.id && (
                        <button
                          onClick={() => onReleaseVassal(fac.id)}
                          className="px-2 py-0.5 text-[10px] bg-[#2D3D31] text-[#D7F0DC] border border-[#5A8E66]"
                        >
                          {dict.diplomacy.grantIndependence}
                        </button>
                      )}
                      <button
                        onClick={() => onGift(fac.id)}
                        disabled={player.gold < 15}
                        className="px-2 py-0.5 text-[10px] bg-[#2A231C] border border-[#C6A25A]/30 disabled:opacity-35"
                      >
                        {dict.diplomacy.sendTribute} (15g)
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        )}

        {tab === 'naval' && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              {Object.values(campaign.fleets)
                .filter((fl) => fl.owner === player.id)
                .map((fl) => {
                  const selected = fl.id === selectedFleetId;
                  return (
                    <button
                      key={fl.id}
                      onClick={() => setSelectedFleetId(fl.id)}
                      className={`w-full text-left p-2.5 border transition-colors ${
                        selected ? 'bg-[#262018] border-[#C6A25A]' : 'bg-[#1D1814] border-[#C6A25A]/15'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-[#E8C97E] flex items-center gap-1.5">
                          <Anchor className="w-3.5 h-3.5" /> {fl.name}
                        </span>
                        <span className="text-[11px] tabular-nums text-[#C8B99D]">MV {fl.movementLeft}</span>
                      </div>
                      <div className="text-[11px] text-[#B8A98E] mt-1 tabular-nums">
                        {dict.naval.originSea}: <strong className="text-[#69C0CC]">{SEA_ZONES[fl.dockSea || fl.seaZoneId]?.name}</strong>
                      </div>
                      <div className="text-[11px] text-[#C8B99D] mt-0.5 tabular-nums">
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
                <div className="p-2.5 bg-[#1F1915] border border-[#C6A25A]/25 space-y-2">
                  {fl.dockSea === 'caspian' && (
                    <div className="flex items-start gap-2 p-2 bg-[#3A2218] border border-[#C94A38]/50 text-[#F2B5A7] text-[11px]">
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{dict.naval.caspianWarning}</span>
                    </div>
                  )}
                  <div className="text-[11px] text-[#C8B99D]">{dict.naval.sailTo}:</div>
                  <div className="flex flex-wrap gap-1">
                    {allowed.map((sid) => (
                      <button
                        key={sid}
                        onClick={() => onSailFleet(fl.id, sid)}
                        disabled={fl.movementLeft <= 0}
                        className="px-2 py-1 text-[11px] bg-[#1B3A4B] border border-[#4588A8] text-[#D8EEF7] disabled:opacity-35"
                      >
                        {SEA_ZONES[sid]?.name || sid}
                      </button>
                    ))}
                    <button
                      onClick={() => onSailFleet(fl.id, 'red_gulf')}
                      className="px-2 py-1 text-[11px] bg-[#2D1A18] border border-[#C94A38]/40 text-[#E6A398]"
                      title="Verify dockSea block"
                    >
                      Test: {SEA_ZONES.red_gulf?.name}
                    </button>
                  </div>
                  <div className="pt-2 border-t border-[#C6A25A]/20">
                    <div className="text-[11px] text-[#C8B99D] mb-1">{dict.naval.buildShip}:</div>
                    <div className="flex gap-1">
                      {(['galley', 'warship', 'transport'] as ShipClass[]).map((sc) => (
                        <button
                          key={sc}
                          onClick={() => onBuildShip(fl.id, sc)}
                          className="px-2 py-1 text-[11px] bg-[#C6A25A] text-[#14110E] font-semibold"
                        >
                          +{dict.naval[sc]}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="pt-2 border-t border-[#C6A25A]/20 space-y-1.5">
                    {!fl.embarkedArmyId ? (
                      <button
                        disabled={!campaign.selectedArmyId || fl.ships.transport <= 0}
                        onClick={() => {
                          if (campaign.selectedArmyId) onEmbarkArmy(fl.id, campaign.selectedArmyId);
                        }}
                        className="w-full py-1.5 text-[11px] font-semibold bg-[#24424E] border border-[#4D92AA] text-[#D8EEF7] disabled:opacity-35"
                      >
                        {dict.naval.embark}
                      </button>
                    ) : (
                      <>
                        <div className="text-[11px] text-[#E8C97E]">{dict.naval.disembark}:</div>
                        <div className="flex flex-wrap gap-1">
                          {(SEA_ZONES[fl.dockSea || fl.seaZoneId]?.ports || []).map((pid) => (
                            <button
                              key={pid}
                              onClick={() => onDisembarkArmy(fl.id, pid)}
                              className="px-2 py-1 text-[10px] bg-[#2C4B3B] border border-[#4CA06F] text-[#E2F4E9]"
                            >
                              {campaign.provinces[pid]?.name || pid}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })()}

            {campaign.lastNavalReport && (
              <div className="p-2.5 bg-[#1B2228] border border-[#4588A8]/50 space-y-1">
                <div className="font-semibold text-[#69C0CC]">{dict.naval.combatBreakdown}</div>
                <div>{campaign.lastNavalReport.seaZoneName}: {campaign.lastNavalReport.summary}</div>
              </div>
            )}
          </div>
        )}

        {tab === 'codex' && (
          <div className="space-y-2.5">
            <div className="p-2.5 bg-[#1F1B17] border border-[#B89A5A]/30 text-[#D8CBB0]">
              <div className="font-serif text-sm text-[#E7D3A3] mb-1">{dict.codex.title}</div>
              <p className="text-[11px] leading-relaxed">{dict.codex.note}</p>
            </div>
            {HISTORICAL_STRENGTH_NOTES.map((note) => (
              <div key={note.factionId} className="p-2.5 bg-[#1D1A16] border border-[#B89A5A]/18 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#EFE9DD]">{note.factionName}</span>
                  <span className="text-[10px] text-[#C8BCA6]">{note.year}</span>
                </div>
                {showConfidenceBadges && (
                  <div className="text-[10px] font-semibold tracking-wider text-[#E7D3A3]">
                    [{note.confidence}]
                  </div>
                )}
                <div className="text-[11px] text-[#D8CBB0]">{note.operationalRange}</div>
                <div className="text-[11px] text-[#A99D87]">{note.nominalNote}</div>
                <div className="text-[10px] text-[#8E836E]">{dict.codex.source}: {note.source}</div>
              </div>
            ))}

            <div className="p-2.5 bg-[#1F1B17] border border-[#B89A5A]/30 text-[#D8CBB0] mt-3">
              <div className="font-serif text-sm text-[#E7D3A3] mb-1">{dict.codex.flagsTitle}</div>
              <p className="text-[11px] leading-relaxed">{dict.codex.flagsNote}</p>
            </div>
            {getAllHistoricalFlags().map((flag) => (
              <div key={flag.id} className="p-2.5 bg-[#1D1A16] border border-[#B89A5A]/18 space-y-1.5">
                <div className="flex items-center gap-2.5">
                  <img
                    src={flag.src}
                    alt={flag.factionName}
                    className="w-12 h-8 object-cover border border-[#B89A5A]/45 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-[#EFE9DD] text-[11px] truncate">{flag.factionName}</div>
                    <div className="text-[10px] text-[#B8AC97]">{flag.period} · {flag.kind}</div>
                    <div className="text-[9.5px] font-semibold tracking-wider text-[#E7D3A3]">
                      [{flag.confidence}]
                    </div>
                  </div>
                </div>
                <div className="text-[10px] text-[#C8BCA6] leading-snug">{flag.notes}</div>
                <div className="text-[9.5px] text-[#8E836E]">{dict.codex.source}: {flag.source}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};
