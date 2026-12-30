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
        <div className="max-w-md w-full bg-[#16120F] border border-[#C6A25A] p-6 text-center text-[#F4ECE0] space-y-4">
          <h2 className="font-serif text-2xl font-bold text-[#E8C97E]">
            {campaign.gameResult === 'victory' ? dict.reports.victory : dict.reports.defeat}
          </h2>
          <p className="text-sm text-[#D8CBB0]">
            {campaign.gameResult === 'victory' ? dict.reports.campaignVictory : dict.reports.campaignDefeat}
          </p>
          <button
            onClick={onRestart}
            className="px-5 py-2 bg-[#C6A25A] text-[#14110E] font-serif font-semibold"
          >
            {dict.newCampaign}
          </button>
        </div>
      </div>
    );
  }

  if (activeEvent) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
        <div className="max-w-lg w-full bg-[#16120F] border border-[#C6A25A]/70 p-5 text-[#F4ECE0] space-y-4">
          <h2 className="font-serif text-lg font-bold text-[#E8C97E]">{t(locale, activeEvent.titleKey)}</h2>
          <p className="text-xs leading-relaxed text-[#D8CBB0]">{t(locale, activeEvent.bodyKey)}</p>
          <div className="space-y-2">
            {activeEvent.options.map((opt) => (
              <button
                key={opt.id}
                onClick={() => onChooseEventOption(activeEvent.id, opt.id)}
                className="w-full text-left p-3 bg-[#1F1915] border border-[#C6A25A]/30 hover:border-[#C6A25A] transition-colors"
              >
                <div className="font-semibold text-sm text-[#F4ECE0]">{t(locale, opt.labelKey)}</div>
                <div className="text-[11px] text-[#C6A25A] mt-0.5">{t(locale, opt.effectSummaryKey)}</div>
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
        <div className="max-w-md w-full bg-[#16120F] border border-[#C6A25A]/70 p-5 text-[#F4ECE0] space-y-3">
          <h2 className={`font-serif text-xl font-bold ${won ? 'text-[#E8C97E]' : 'text-[#E07A68]'}`}>
            {won ? dict.reports.victory : dict.reports.defeat} — {battleReport.provinceName}
          </h2>
          <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
            <div className="p-2 bg-[#1F1915] border border-[#C6A25A]/15">
              <div className="text-[#B8A98E]">{dict.reports.attackerLost}</div>
              <div className="text-base font-semibold text-[#F4ECE0]">{battleReport.attackerLost}</div>
            </div>
            <div className="p-2 bg-[#1F1915] border border-[#C6A25A]/15">
              <div className="text-[#B8A98E]">{dict.reports.defenderLost}</div>
              <div className="text-base font-semibold text-[#F4ECE0]">{battleReport.defenderLost}</div>
            </div>
          </div>
          {battleReport.capturedProvince && (
            <div className="text-xs text-[#95C47B] tabular-nums">
              {dict.reports.captured} · {dict.reports.loot}: +{battleReport.lootGold}g
            </div>
          )}
          {battleReport.wallBreached && (
            <div className="text-xs text-[#E8C97E]">{dict.reports.breached}</div>
          )}
          <div className="flex justify-end pt-1">
            <button
              onClick={onCloseReport}
              className="px-4 py-1.5 bg-[#C6A25A] text-[#14110E] font-semibold text-xs"
            >
              {dict.reports.close}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
