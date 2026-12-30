import React from 'react';
import { X } from 'lucide-react';
import { UNIT_DEFS } from '../data/historicalData';
import { getHistoricalFlag } from '../data/historicalFlags';
import { getPoliticalMapColor } from '../data/politicalPalette';
import { getArmyManpower } from '../engine/campaignEngine';
import type { ProjectedArmyBanner, ProjectedProvinceLabel } from '../engine/world3DEngine';
import { getDict } from '../i18n';
import type { Army, CampaignState, Locale, ZoomLevel } from '../types/game';
import { getDominantArmyIcon, getUnitIconKind, UnitVectorIcon } from './UnitIcons';

interface GeneralBannerOverlayProps {
  campaign: CampaignState;
  banners: ProjectedArmyBanner[];
  labels: ProjectedProvinceLabel[];
  zoomLevel: ZoomLevel;
  locale: Locale;
  selectedArmyId: string | null;
  panelOpen: boolean;
  onSelectArmy: (armyId: string) => void;
  onCloseArmyPanel: () => void;
}

function summarizeComposition(army: Army) {
  let infantry = 0;
  let archers = 0;
  let cavalry = 0;
  let elephants = 0;
  let siegeOther = 0;
  let avgMorale = 0;
  let avgFatigue = 0;
  let total = 0;

  for (const r of army.regiments) {
    const cnt = Math.round(r.count);
    total += cnt;
    avgMorale += r.morale * cnt;
    avgFatigue += r.fatigue * cnt;
    const cat = UNIT_DEFS[r.type].category;
    if (cat === 'infantry') infantry += cnt;
    else if (cat === 'ranged') archers += cnt;
    else if (cat === 'cavalry') cavalry += cnt;
    else if (cat === 'elephant') elephants += cnt;
    else siegeOther += cnt;
  }

  return {
    total,
    infantry,
    archers,
    cavalry,
    elephants,
    siegeOther,
    morale: total > 0 ? Math.round(avgMorale / total) : 0,
    fatigue: total > 0 ? Math.round(avgFatigue / total) : 0,
  };
}

/**
 * V9.1 Dummynation-Inspired Compact Military Marker Overlay
 *
 * STRICT RULE: NO general names, NO long labels, NO floating text blocks on the campaign map.
 * Markers display ONLY: [Historical Flag] [Vector Unit Silhouette] [Compact Strength Number].
 * Clicking a marker opens a clean compact Army Composition panel.
 */
export const GeneralBannerOverlay: React.FC<GeneralBannerOverlayProps> = ({
  campaign,
  banners,
  labels,
  zoomLevel,
  locale,
  selectedArmyId,
  panelOpen,
  onSelectArmy,
  onCloseArmyPanel,
}) => {
  const dict = getDict(locale);
  const compact = zoomLevel === 1;
  const activeArmy = panelOpen && selectedArmyId ? campaign.armies[selectedArmyId] || null : null;
  const activeFaction = activeArmy ? campaign.factions[activeArmy.owner] : null;
  const activeProv = activeArmy ? campaign.provinces[activeArmy.provinceId] : null;
  const activeFlag = activeArmy ? getHistoricalFlag(activeArmy.owner, activeFaction?.flagKey) : null;
  const comp = activeArmy ? summarizeComposition(activeArmy) : null;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none overflow-hidden select-none">
      {/* Province & Capital Name Labels: Level 1 shows ONLY major world capitals; Levels 2–4 show regional/internal names */}
      {labels.map((lbl) => {
        if (!lbl.visible) return null;
        const isInternal = Boolean(lbl.isInternal);
        const name = lbl.displayName || campaign.provinces[lbl.provinceId]?.name;
        if (!name) return null;
        const isSelected = !isInternal && campaign.selectedProvinceId === lbl.provinceId;
        const isDistantCap = zoomLevel === 1;

        return (
          <div
            key={lbl.provinceId}
            className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-center"
            style={{ left: `${lbl.x}px`, top: `${lbl.y}px` }}
          >
            <span
              className={
                isInternal
                  ? 'font-sans text-[10px] font-semibold tracking-wide text-[#F4EFE4]'
                  : isDistantCap
                    ? `font-serif tracking-[0.12em] uppercase ${
                        isSelected
                          ? 'text-[10.5px] font-bold text-[#1E1A14]'
                          : 'text-[9.5px] font-semibold text-[#231E18]'
                      }`
                    : `font-serif tracking-wider uppercase ${
                        isSelected
                          ? 'text-[12px] font-bold text-[#F5E6BC]'
                          : 'text-[10.5px] font-semibold text-[#1A1713]'
                      }`
              }
              style={{
                textShadow: isInternal
                  ? '0 1px 2px rgba(10,12,16,0.95), 0 0 3px rgba(10,12,16,0.85)'
                  : '0 1px 0 rgba(235,230,220,0.94), 0 -1px 0 rgba(235,230,220,0.94), 1px 0 0 rgba(235,230,220,0.94), -1px 0 0 rgba(235,230,220,0.94)',
              }}
            >
              {name}
            </span>
          </div>
        );
      })}

      {/* Compact Army Counters: [Flag] [Vector Icon] [Strength] — ZERO general names! */}
      {banners.map((b) => {
        if (!b.visible) return null;
        const army = campaign.armies[b.armyId];
        if (!army) return null;
        const fac = campaign.factions[army.owner];
        const flag = getHistoricalFlag(army.owner, fac?.flagKey);
        const manpower = getArmyManpower(army);
        const selected = campaign.selectedArmyId === army.id;
        const factionColor = fac?.color || getPoliticalMapColor(army.owner);
        const iconKind = getDominantArmyIcon(army);
        const strengthLabel = compact
          ? manpower >= 1000
            ? `${(manpower / 1000).toFixed(1)}k`
            : `${manpower}`
          : manpower.toLocaleString();

        return (
          <button
            key={b.armyId}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectArmy(army.id);
            }}
            aria-label={`${fac?.name || army.owner} army — ${manpower}`}
            className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-full flex items-center cursor-pointer transition-colors ${
              selected
                ? 'bg-[#181B20] border border-[#C9AE70] text-[#F0F2F5]'
                : 'bg-[#181B20]/94 border border-[#323944] text-[#F0F2F5] hover:border-[#C9AE70]'
            }`}
            style={{
              left: `${b.x}px`,
              top: `${b.y}px`,
              padding: compact ? '2px 5px' : '3px 6px',
              gap: '4px',
              borderBottomWidth: '2px',
              borderBottomColor: factionColor,
            }}
          >
            <img
              src={flag.src}
              alt={fac?.name || army.owner}
              className="shrink-0 object-cover border border-black/40"
              style={{
                width: compact ? '14px' : '18px',
                height: compact ? '10px' : '12px',
              }}
            />
            <UnitVectorIcon
              kind={iconKind}
              className={compact ? 'w-3 h-3 text-[#D8DEE9] shrink-0' : 'w-3.5 h-3.5 text-[#E5D3A3] shrink-0'}
            />
            <span className={`tabular-nums font-semibold leading-none whitespace-nowrap ${compact ? 'text-[9.5px]' : 'text-[10.5px]'}`}>
              {strengthLabel}
            </span>
          </button>
        );
      })}

      {/* Compact Dummynation-Inspired Army Composition Panel (shown ONLY when an army is selected) */}
      {activeArmy && activeFaction && activeFlag && comp && (
        <section
          aria-label={dict.general.panelTitle}
          className="pointer-events-auto fixed top-12 left-3 z-20 w-64 bg-[#181B20]/96 border border-[#323944] text-[#F0F2F5]"
        >
          <div
            className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[#323944]"
            style={{ borderTop: `2px solid ${activeFaction.color}` }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <img
                src={activeFlag.src}
                alt={activeFaction.name}
                className="w-6 h-4 object-cover border border-black/40 shrink-0"
              />
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[#F0F2F5] truncate tabular-nums">
                  {comp.total.toLocaleString()} · {activeFaction.name}
                </div>
                <div className="text-[10px] text-[#86909F] truncate">
                  {activeProv?.name || activeArmy.provinceId}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onCloseArmyPanel}
              className="p-0.5 text-[#86909F] hover:text-[#F0F2F5]"
              aria-label={dict.reports.close}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-2.5 space-y-2 text-[10.5px]">
            {/* Key Composition Counts */}
            <div className="grid grid-cols-2 gap-1.5 tabular-nums">
              <div className="flex items-center justify-between px-2 py-1 bg-[#20242B]">
                <span className="flex items-center gap-1 text-[#B6BEC9]">
                  <UnitVectorIcon kind="swordsman" className="w-3 h-3 text-[#C9AE70]" />
                  {dict.general.infantry}
                </span>
                <span className="font-semibold">{comp.infantry.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between px-2 py-1 bg-[#20242B]">
                <span className="flex items-center gap-1 text-[#B6BEC9]">
                  <UnitVectorIcon kind="archer" className="w-3 h-3 text-[#C9AE70]" />
                  {dict.general.archers}
                </span>
                <span className="font-semibold">{comp.archers.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between px-2 py-1 bg-[#20242B]">
                <span className="flex items-center gap-1 text-[#B6BEC9]">
                  <UnitVectorIcon kind="light_cavalry" className="w-3 h-3 text-[#C9AE70]" />
                  {dict.general.cavalry}
                </span>
                <span className="font-semibold">{comp.cavalry.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between px-2 py-1 bg-[#20242B]">
                <span className="flex items-center gap-1 text-[#B6BEC9]">
                  <UnitVectorIcon kind="elephant" className="w-3 h-3 text-[#C9AE70]" />
                  {dict.general.elephants}
                </span>
                <span className="font-semibold">{comp.elephants.toLocaleString()}</span>
              </div>
              {comp.siegeOther > 0 && (
                <div className="col-span-2 flex items-center justify-between px-2 py-1 bg-[#20242B]">
                  <span className="flex items-center gap-1 text-[#B6BEC9]">
                    <UnitVectorIcon kind="siege" className="w-3 h-3 text-[#C9AE70]" />
                    {dict.general.other}
                  </span>
                  <span className="font-semibold">{comp.siegeOther.toLocaleString()}</span>
                </div>
              )}
            </div>

            {/* Readiness Metrics */}
            <div className="grid grid-cols-3 gap-1 pt-1.5 border-t border-[#323944] text-center tabular-nums">
              <div>
                <div className="text-[9px] uppercase text-[#86909F]">{dict.dock.supply}</div>
                <div className="font-semibold text-[#F0F2F5]">{activeArmy.supply}%</div>
              </div>
              <div>
                <div className="text-[9px] uppercase text-[#86909F]">{dict.dock.morale}</div>
                <div className="font-semibold text-[#6DAE7B]">{comp.morale}%</div>
              </div>
              <div>
                <div className="text-[9px] uppercase text-[#86909F]">{dict.dock.fatigue}</div>
                <div className="font-semibold text-[#D19E62]">{comp.fatigue}%</div>
              </div>
            </div>

            {/* Current Orders & Formation */}
            <div className="flex items-center justify-between pt-1.5 border-t border-[#323944] text-[10px] text-[#B6BEC9]">
              <span>
                {activeArmy.embarkedFleetId
                  ? dict.naval.embark
                  : campaign.selectedArmyId === activeArmy.id && campaign.plannedRoute.length > 0
                    ? `${dict.general.marching} (${campaign.plannedRoute.length})`
                    : dict.general.garrisoned}
              </span>
              <span className="tabular-nums text-[#C9AE70]">{dict.formations[activeArmy.formation]}</span>
            </div>

            {/* Detailed Regiment Breakdown */}
            <div className="max-h-28 overflow-y-auto pt-1.5 border-t border-[#323944] space-y-1">
              {activeArmy.regiments.map((reg) => (
                <div key={reg.id} className="flex items-center justify-between text-[10px] text-[#B6BEC9] tabular-nums">
                  <span className="flex items-center gap-1.5 truncate">
                    <UnitVectorIcon kind={getUnitIconKind(reg.type)} className="w-3 h-3 text-[#86909F] shrink-0" />
                    <span className="truncate">{dict.units[reg.type]}</span>
                  </span>
                  <span className="text-[#F0F2F5] shrink-0">{Math.round(reg.count)}</span>
                </div>
              ))}
            </div>

            {/* Commander shown discreetly inside detail panel ONLY (never on the map) */}
            <div className="pt-1.5 border-t border-[#323944] text-[9.5px] text-[#86909F] truncate">
              {activeArmy.commander.title} {activeArmy.commander.name}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
