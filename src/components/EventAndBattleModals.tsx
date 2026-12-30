import React from 'react';
import { getDict, t } from '../i18n';
import type { BattleReport, CampaignState, Locale } from '../types/game';

interface EventAndBattleModalsProps {
  campaign: CampaignState;
  locale: Locale;
  battleReport: BattleReport | null;
  onChooseEventOption: (eventId: string, optionId: string) => void;
  onCloseReport: () => void;
  onRestart: () => void;
}

export const EventAndBattleModals: React.FC<EventAndBattleModalsProps> = ({
  campaign,
  locale,
  battleReport,
  onChooseEventOption,
  onCloseReport,
  onRestart,
}) => {
  const dict = getDict(locale);
  const activeEvent = campaign.activeEventId
    ? campaign.events.find((e) => e.id === campaign.activeEventId) || null
    : null;

  if (campaign.gameResult !== 'playing') {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
        <div className="max-w-md w-full bg-[#181B20] border border-[#C9AE70] p-6 text-center text-[#F0F2F5] space-y-4">
          <h2 className="font-serif text-2xl font-bold text-[#C9AE70]">
            {campaign.gameResult === 'victory' ? dict.reports.victory : dict.reports.defeat}
          </h2>
          <p className="text-sm text-[#B6BEC9]">
            {campaign.gameResult === 'victory' ? dict.reports.campaignVictory : dict.reports.campaignDefeat}
          </p>
          <button onClick={onRestart} className="px-5 py-2 bg-[#C9AE70] text-[#14171C] font-semibold">
            {dict.newCampaign}
          </button>
        </div>
      </div>
    );
  }

  if (activeEvent) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
        <div className="max-w-lg w-full bg-[#181B20] border border-[#323944] p-5 text-[#F0F2F5] space-y-4">
          <h2 className="font-serif text-lg font-bold text-[#C9AE70]">{t(locale, activeEvent.titleKey)}</h2>
          <p className="text-xs leading-relaxed text-[#B6BEC9]">{t(locale, activeEvent.bodyKey)}</p>
          <div className="space-y-2">
            {activeEvent.options.map((opt) => (
              <button
                key={opt.id}
                onClick={() => onChooseEventOption(activeEvent.id, opt.id)}
                className="w-full text-left p-3 bg-[#20242B] border border-[#323944] hover:border-[#C9AE70] transition-colors"
              >
                <div className="font-semibold text-sm text-[#F0F2F5]">{t(locale, opt.labelKey)}</div>
                <div className="text-[11px] text-[#C9AE70] mt-0.5">{t(locale, opt.effectSummaryKey)}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (battleReport) {
    const won = battleReport.winner === 'attacker';
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
        <div className="max-w-md w-full bg-[#181B20] border border-[#323944] p-5 text-[#F0F2F5] space-y-3">
          <h2 className={`font-serif text-xl font-bold ${won ? 'text-[#C9AE70]' : 'text-[#D16C62]'}`}>
            {won ? dict.reports.victory : dict.reports.defeat} — {battleReport.provinceName}
          </h2>
          <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
            <div className="p-2.5 bg-[#20242B] border border-[#323944]">
              <div className="text-[#86909F]">{dict.reports.attackerLost}</div>
              <div className="text-base font-semibold text-[#F0F2F5]">{battleReport.attackerLost}</div>
            </div>
            <div className="p-2.5 bg-[#20242B] border border-[#323944]">
              <div className="text-[#86909F]">{dict.reports.defenderLost}</div>
              <div className="text-base font-semibold text-[#F0F2F5]">{battleReport.defenderLost}</div>
            </div>
          </div>
          {battleReport.capturedProvince && (
            <div className="p-2 bg-[#20242B] border border-[#C9AE70]/50 text-xs space-y-0.5 tabular-nums">
              <div className="text-[#C9AE70] font-semibold">
                {battleReport.occupiedOnly ? dict.reports.occupied : dict.reports.captured}
                {battleReport.occupiedInternalName ? ` (${battleReport.occupiedInternalName})` : ''}
              </div>
              <div className="text-[11px] text-[#B6BEC9]">
                {dict.reports.loot}: +{battleReport.lootGold}g
                {typeof battleReport.warScoreDelta === 'number' && (
                  <span> · {dict.reports.warScore}: {battleReport.warScoreDelta > 0 ? `+${battleReport.warScoreDelta}` : battleReport.warScoreDelta}</span>
                )}
              </div>
              {battleReport.occupiedOnly && (
                <div className="text-[10px] text-[#86909F]">{dict.reports.peaceRequired}</div>
              )}
            </div>
          )}
          {battleReport.wallBreached && <div className="text-xs text-[#C9AE70]">{dict.reports.breached}</div>}
          <div className="flex justify-end pt-1">
            <button onClick={onCloseReport} className="px-4 py-1.5 bg-[#C9AE70] text-[#14171C] font-semibold text-xs">
              {dict.reports.close}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
