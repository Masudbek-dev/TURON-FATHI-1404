import React, { useRef } from 'react';
import { Download, Save, Upload, X } from 'lucide-react';
import { getDict, SUPPORTED_LOCALES } from '../i18n';
import type { SettingsState } from '../types/game';

interface SettingsPopoverProps {
  open: boolean;
  settings: SettingsState;
  onChange: (next: SettingsState) => void;
  onClose: () => void;
  onSave: () => void;
  onLoad: () => void;
  onExport: () => void;
  onImport: (file: File) => void;
}

export const SettingsPopover: React.FC<SettingsPopoverProps> = ({
  open,
  settings,
  onChange,
  onClose,
  onSave,
  onLoad,
  onExport,
  onImport,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  if (!open) return null;

  const dict = getDict(settings.language);
  const set = <K extends keyof SettingsState>(key: K, val: SettingsState[K]) => {
    onChange({ ...settings, [key]: val });
  };

  const Toggle = ({ active, onClick }: { active: boolean; onClick: () => void }) => (
    <button
      onClick={onClick}
      className={`px-2.5 py-0.5 text-[10.5px] font-medium border ${
        active
          ? 'bg-[#4A6B4E] border-[#6DAE7B] text-[#F0F2F5]'
          : 'bg-[#20242B] border-[#323944] text-[#86909F]'
      }`}
    >
      {active ? dict.settings.on : dict.settings.off}
    </button>
  );

  return (
    <div className="fixed top-11 right-3 z-40 w-76 max-h-[82vh] overflow-y-auto bg-[#181B20] border border-[#323944] text-[#F0F2F5] p-3 space-y-2.5 text-xs">
      <div className="flex items-center justify-between border-b border-[#323944] pb-1.5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[#C9AE70]">{dict.settings.title}</h3>
        <button onClick={onClose} className="p-0.5 text-[#86909F] hover:text-[#F0F2F5]">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex items-center justify-between">
        <span className="text-[#B6BEC9]">{dict.settings.language}</span>
        <div className="flex border border-[#323944]">
          {SUPPORTED_LOCALES.map((loc) => (
            <button
              key={loc.code}
              onClick={() => set('language', loc.code)}
              className={`px-2.5 py-0.5 text-[10.5px] font-semibold ${
                settings.language === loc.code ? 'bg-[#C9AE70] text-[#14171C]' : 'bg-[#20242B] text-[#B6BEC9]'
              }`}
            >
              {loc.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5 border-t border-[#323944] pt-2">
        <div className="flex items-center justify-between">
          <span className="text-[#B6BEC9]">{dict.settings.graphics}</span>
          <select
            value={settings.graphicsQuality}
            onChange={(e) => set('graphicsQuality', e.target.value as SettingsState['graphicsQuality'])}
            className="bg-[#20242B] border border-[#323944] px-2 py-0.5 text-[11px]"
          >
            <option value="low">{dict.settings.low}</option>
            <option value="medium">{dict.settings.medium}</option>
            <option value="high">{dict.settings.high}</option>
          </select>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[#B6BEC9]">{dict.settings.shadows}</span>
          <Toggle active={settings.shadowsEnabled} onClick={() => set('shadowsEnabled', !settings.shadowsEnabled)} />
        </div>
      </div>

      <div className="space-y-1.5 border-t border-[#323944] pt-2">
        <div className="flex items-center justify-between">
          <span className="text-[#B6BEC9]">{dict.settings.audio}</span>
          <Toggle active={settings.soundEnabled} onClick={() => set('soundEnabled', !settings.soundEnabled)} />
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#86909F]">{dict.settings.volume}</span>
          <input
            type="range"
            min={0}
            max={100}
            value={settings.soundVolume}
            onChange={(e) => set('soundVolume', Number(e.target.value))}
            className="w-28 accent-[#C9AE70]"
          />
        </div>
      </div>

      <div className="space-y-1.5 border-t border-[#323944] pt-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#B6BEC9]">{dict.settings.cameraSens}</span>
          <input
            type="range"
            min={0.5}
            max={2}
            step={0.1}
            value={settings.cameraSensitivity}
            onChange={(e) => set('cameraSensitivity', Number(e.target.value))}
            className="w-28 accent-[#C9AE70]"
          />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[#B6BEC9]">{dict.settings.autoPause}</span>
          <Toggle active={settings.autoPauseOnContact} onClick={() => set('autoPauseOnContact', !settings.autoPauseOnContact)} />
        </div>
      </div>

      <div className="space-y-1.5 border-t border-[#323944] pt-2">
        <div className="flex items-center justify-between">
          <span className="text-[#B6BEC9]">{dict.settings.turnInterval}</span>
          <select
            value={settings.turnIntervalMonths}
            onChange={(e) => set('turnIntervalMonths', Number(e.target.value) as 3 | 6 | 12)}
            className="bg-[#20242B] border border-[#323944] px-2 py-0.5 text-[11px] tabular-nums"
          >
            <option value={3}>3 {dict.settings.months}</option>
            <option value={6}>6 {dict.settings.months}</option>
            <option value={12}>12 {dict.settings.months}</option>
          </select>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[#B6BEC9]">{dict.settings.difficulty}</span>
          <select
            value={settings.difficulty}
            onChange={(e) => set('difficulty', e.target.value as SettingsState['difficulty'])}
            className="bg-[#20242B] border border-[#323944] px-2 py-0.5 text-[11px]"
          >
            <option value="easy">{dict.settings.easy}</option>
            <option value="normal">{dict.settings.normal}</option>
            <option value="hard">{dict.settings.hard}</option>
          </select>
        </div>
      </div>

      <div className="space-y-1.5 border-t border-[#323944] pt-2">
        <div className="flex items-center justify-between">
          <span className="text-[#B6BEC9]">{dict.settings.showConfidence}</span>
          <Toggle active={settings.showConfidenceBadges} onClick={() => set('showConfidenceBadges', !settings.showConfidenceBadges)} />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[#B6BEC9]">{dict.settings.highContrast}</span>
          <Toggle active={settings.highContrast} onClick={() => set('highContrast', !settings.highContrast)} />
        </div>
      </div>

      <div className="space-y-1.5 border-t border-[#323944] pt-2">
        <div className="text-[10px] uppercase tracking-wider text-[#86909F]">{dict.settings.saves}</div>
        <div className="grid grid-cols-2 gap-1.5">
          <button onClick={onSave} className="flex items-center justify-center gap-1 py-1 bg-[#C9AE70] text-[#14171C] font-semibold">
            <Save className="w-3 h-3" /> {dict.settings.saveNow}
          </button>
          <button onClick={onLoad} className="flex items-center justify-center gap-1 py-1 bg-[#20242B] border border-[#323944]">
            {dict.settings.loadNow}
          </button>
          <button onClick={onExport} className="flex items-center justify-center gap-1 py-1 bg-[#20242B] border border-[#323944]">
            <Download className="w-3 h-3" /> {dict.settings.exportJson}
          </button>
          <button onClick={() => fileRef.current?.click()} className="flex items-center justify-center gap-1 py-1 bg-[#20242B] border border-[#323944]">
            <Upload className="w-3 h-3" /> {dict.settings.importJson}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImport(f);
              e.target.value = '';
            }}
          />
        </div>
        <div className="text-[10px] text-[#86909F] pt-1">
          {dict.settings.legacyArchives}:{' '}
          <a href="/assets/aistudio/turon_fathi_1404_v4_99bf2390.html" target="_blank" rel="noreferrer" className="text-[#C9AE70] underline mr-2">V4</a>
          <a href="/turon_fathi_1404_v7.html" target="_blank" rel="noreferrer" className="text-[#C9AE70] underline mr-2">V7</a>
          <a href="/turon_fathi_1404_v7_1.html" target="_blank" rel="noreferrer" className="text-[#C9AE70] underline">V7.1</a>
        </div>
      </div>
    </div>
  );
};
