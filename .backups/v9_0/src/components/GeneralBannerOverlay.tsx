import React from 'react';
import { X } from 'lucide-react';
import { getHistoricalFlag } from '../data/historicalFlags';
import { getPoliticalMapColor } from '../data/politicalPalette';
import { getArmyManpower } from '../engine/campaignEngine';
import type { ProjectedArmyBanner, ProjectedProvinceLabel } from '../engine/world3DEngine';
import { getDict } from '../i18n';
import type { CampaignState, Locale, ZoomLevel } from '../types/game';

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

/**
 * V9.0 Option C — Clean Military Identification Overlay.
 * Displays projected historical banners (flag, general name, title, strength)
 * and zoom-responsive province name labels over the continuous 2D -> 3D map.
 * Strictly avoids AI portraits, fantasy logos, neon dots, or backdrop blur.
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
  const activeArmy =
    panelOpen && selectedArmyId ? campaign.armies[selectedArmyId] || null : null;
  const activeFaction = activeArmy ? campaign.factions[activeArmy.owner] : null;
  const activeProv = activeArmy ? campaign.provinces[activeArmy.provinceId] : null;
  const activeFlag = activeArmy
    ? getHistoricalFlag(activeArmy.owner, activeFaction?.flagKey)
    : null;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none overflow-hidden select-none">
      {/* Province name labels (Levels 2, 3, and 4) */}
      {zoomLevel >= 2 &&
        labels.map((lbl) => {
          if (!lbl.visible) return null;
          const prov = campaign.provinces[lbl.provinceId];
          if (!prov) return null;
          const isSelected = campaign.selectedProvinceId === prov.id;
          return (
            <div
              key={lbl.provinceId}
              className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-center"
              style={{ left: `${lbl.x}px`, top: `${lbl.y}px` }}
            >
              <span
                className={`font-serif tracking-wide ${
                  isSelected
                    ? 'text-[12px] font-bold text-[#1A1612]'
                    : zoomLevel >= 3
                      ? 'text-[11px] font-semibold text-[#231F1B]'
                      : 'text-[10px] font-semibold text-[#2C2722]'
                }`}
                style={{
                  textShadow:
                    '0 1px 0 rgba(233,227,216,0.92), 0 -1px 0 rgba(233,227,216,0.92), 1px 0 0 rgba(233,227,216,0.92), -1px 0 0 rgba(233,227,216,0.92)',
                }}
              >
                {prov.name}
              </span>
            </div>
          );
        })}

      {/* Option C military banners (projected above each non-embarked army) */}
      {banners.map((b) => {
        if (!b.visible) return null;
        const army = campaign.armies[b.armyId];
        if (!army) return null;
        const fac = campaign.factions[army.owner];
        const flag = getHistoricalFlag(army.owner, fac?.flagKey);
        const manpower = getArmyManpower(army);
        const selected = campaign.selectedArmyId === army.id;
        const factionColor = fac?.color || getPoliticalMapColor(army.owner);

        return (
          <button
            key={b.armyId}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectArmy(army.id);
            }}
            title={`${army.commander.title} ${army.commander.name} — ${manpower.toLocaleString()}`}
            className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-full flex items-center text-left transition-colors cursor-pointer ${
              selected
                ? 'bg-[#1D1A16] border border-[#C6A769] text-[#F2ECE0]'
                : 'bg-[#1A1815]/95 border border-[#8D7648]/80 text-[#EAE3D5] hover:border-[#C6A769]'
            }`}
            style={{
              left: `${b.x}px`,
              top: `${b.y}px`,
              padding: compact ? '2px 5px' : '3px 7px',
              gap: compact ? '5px' : '6px',
            }}
          >
            <img
              src={flag.src}
              alt={fac?.name || army.owner}
              className="shrink-0 object-cover border border-[#3E3529]"
              style={{
                width: compact ? '16px' : '22px',
                height: compact ? '11px' : '15px',
              }}
            />
            {compact ? (
              <div className="flex items-center gap-1.5 leading-none">
                <span className="font-serif text-[10px] font-semibold tracking-wide whitespace-nowrap">
                  {army.commander.name.split(' ')[0]}
                </span>
                <span
                  className="text-[10px] tabular-nums text-[#E5D2A6] whitespace-nowrap"
                  style={{ borderBottom: `2px solid ${factionColor}` }}
                >
                  {manpower >= 1000 ? `${(manpower / 1000).toFixed(1)}k` : manpower}
                </span>
              </div>
            ) : (
              <div className="flex flex-col leading-tight">
                <div className="flex items-center gap-1.5">
                  <span className="font-serif text-[10.5px] font-semibold tracking-wide whitespace-nowrap">
                    {army.commander.name}
                  </span>
                  <span className="text-[10px] tabular-nums text-[#E5D2A6] font-semibold whitespace-nowrap">
                    {manpower.toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[9px] text-[#BFB39C] whitespace-nowrap">
                  <span>{army.commander.title}</span>
                  <span
                    className="inline-block w-3 h-[2px]"
                    style={{ backgroundColor: factionColor }}
                  />
                </div>
              </div>
            )}
          </button>
        );
      })}

      {/* Polished General & Army Information Panel (shown when a banner is clicked) */}
      {activeArmy && activeFaction && activeFlag && (
        <section
          aria-label={dict.general.panelTitle}
          className="pointer-events-auto fixed top-14 left-3 z-20 w-72 bg-[#1A1816]/96 border border-[#B89A5A]/55 text-[#EFE9DD]"
        >
          <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[#B89A5A]/25">
            <div className="flex items-center gap-2 min-w-0">
              <img
                src={activeFlag.src}
                alt={activeFaction.name}
                className="w-8 h-5 object-cover border border-[#B89A5A]/50 shrink-0"
              />
              <div className="min-w-0">
                <div className="font-serif text-xs font-semibold tracking-wide text-[#E7D3A3] truncate">
                  {activeArmy.commander.name}
                </div>
                <div className="text-[10px] text-[#C2B69F] truncate">
                  {activeArmy.commander.title} · {activeFaction.name}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onCloseArmyPanel}
              className="p-1 text-[#B9AC96] hover:text-[#EFE9DD]"
              aria-label={dict.reports.close}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-3 space-y-2 text-[11px]">
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 tabular-nums">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#A99D87]">
                  {dict.general.strength}
                </div>
                <div className="font-semibold text-[#EFE9DD]">
                  {getArmyManpower(activeArmy).toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#A99D87]">
                  {dict.general.location}
                </div>
                <div className="font-semibold text-[#EFE9DD] truncate">
                  {activeProv?.name || activeArmy.provinceId}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#A99D87]">
                  {dict.dock.supply}
                </div>
                <div className="text-[#D8CBB0]">{activeArmy.supply}%</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#A99D87]">
                  {dict.general.orders}
                </div>
                <div className="text-[#D8CBB0]">
                  {activeArmy.embarkedFleetId
                    ? dict.naval.embark
                    : campaign.selectedArmyId === activeArmy.id && campaign.plannedRoute.length > 0
                      ? `${dict.general.marching} (${campaign.plannedRoute.length})`
                      : dict.general.garrisoned}
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-[#B89A5A]/20">
              <div className="text-[10px] uppercase tracking-wider text-[#A99D87] mb-1">
                {dict.general.composition} ({activeArmy.regiments.length})
              </div>
              <div className="max-h-32 overflow-y-auto space-y-1 pr-1">
                {activeArmy.regiments.map((reg) => (
                  <div
                    key={reg.id}
                    className="flex items-center justify-between text-[10.5px] tabular-nums text-[#D8CBB0]"
                  >
                    <span>{dict.units[reg.type]}</span>
                    <span className="text-[#E7D3A3]">
                      {Math.round(reg.count)}/{reg.maxCount}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-[#B89A5A]/20 flex items-center justify-between text-[10px] text-[#A99D87] tabular-nums">
              <span>{dict.general.movement}: {activeArmy.movementLeft}/{activeArmy.maxMovement}</span>
              <span>{dict.formations[activeArmy.formation]}</span>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
