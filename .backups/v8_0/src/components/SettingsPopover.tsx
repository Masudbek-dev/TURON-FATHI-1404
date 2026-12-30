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

  return (
    <div className="fixed top-12 right-3 z-40 w-80 max-h-[82vh] overflow-y-auto bg-[#16120F]/97 border border-[#C6A25A]/45 text-[#F4ECE0] p-3.5 space-y-3 text-xs">
      <div className="flex items-center justify-between border-b border-[#C6A25A]/25 pb-2">
        <h3 className="font-serif text-sm font-semibold text-[#E8C97E]">{dict.settings.title}</h3>
        <button onClick={onClose} className="p-0.5 text-[#C8B99D] hover:text-white">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* 1. Language (UZ / EN live switch) */}
      <div className="flex items-center justify-between">
        <span className="text-[#D8CBB0]">{dict.settings.language}</span>
        <div className="flex border border-[#C6A25A]/30">
          {SUPPORTED_LOCALES.map((loc) => (
            <button
              key={loc.code}
              onClick={() => set('language', loc.code)}
              className={`px-2.5 py-1 text-[11px] font-semibold ${
                settings.language === loc.code
                  ? 'bg-[#C6A25A] text-[#14110E]'
                  : 'bg-[#1D1814] text-[#C8B99D]'
              }`}
            >
              {loc.label}
            </button>
          ))}
        </div>
      </div>

      {/* 2. Graphics Quality & Shadows */}
      <div className="space-y-1.5 border-t border-[#C6A25A]/15 pt-2">
        <div className="flex items-center justify-between">
          <span className="text-[#D8CBB0]">{dict.settings.graphics}</span>
          <select
            value={settings.graphicsQuality}
            onChange={(e) => set('graphicsQuality', e.target.value as SettingsState['graphicsQuality'])}
            className="bg-[#1D1814] border border-[#C6A25A]/30 px-2 py-1 text-[11px]"
          >
            <option value="low">{dict.settings.low}</option>
            <option value="medium">{dict.settings.medium}</option>
            <option value="high">{dict.settings.high}</option>
          </select>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[#D8CBB0]">{dict.settings.shadows}</span>
          <button
            onClick={() => set('shadowsEnabled', !settings.shadowsEnabled)}
            className={`px-2.5 py-0.5 text-[11px] border ${
              settings.shadowsEnabled ? 'bg-[#2C6E49] border-[#4CA06F]' : 'bg-[#1D1814] border-[#C6A25A]/25'
            }`}
          >
            {settings.shadowsEnabled ? dict.settings.on : dict.settings.off}
          </button>
        </div>
      </div>

      {/* 3. Audio */}
      <div className="space-y-1.5 border-t border-[#C6A25A]/15 pt-2">
        <div className="flex items-center justify-between">
          <span className="text-[#D8CBB0]">{dict.settings.audio}</span>
          <button
            onClick={() => set('soundEnabled', !settings.soundEnabled)}
            className={`px-2.5 py-0.5 text-[11px] border ${
              settings.soundEnabled ? 'bg-[#2C6E49] border-[#4CA06F]' : 'bg-[#1D1814] border-[#C6A25A]/25'
            }`}
          >
            {settings.soundEnabled ? dict.settings.on : dict.settings.off}
          </button>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#B8A98E]">{dict.settings.volume}</span>
          <input
            type="range"
            min={0}
            max={100}
            value={settings.soundVolume}
            onChange={(e) => set('soundVolume', Number(e.target.value))}
            className="w-32 accent-[#C6A25A]"
          />
        </div>
      </div>

      {/* 4–5. Controls & Camera */}
      <div className="space-y-1.5 border-t border-[#C6A25A]/15 pt-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#D8CBB0]">{dict.settings.cameraSens}</span>
          <input
            type="range"
            min={0.5}
            max={2}
            step={0.1}
            value={settings.cameraSensitivity}
            onChange={(e) => set('cameraSensitivity', Number(e.target.value))}
            className="w-32 accent-[#C6A25A]"
          />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[#D8CBB0]">{dict.settings.autoPause}</span>
          <button
            onClick={() => set('autoPauseOnContact', !settings.autoPauseOnContact)}
            className={`px-2.5 py-0.5 text-[11px] border ${
              settings.autoPauseOnContact ? 'bg-[#2C6E49] border-[#4CA06F]' : 'bg-[#1D1814] border-[#C6A25A]/25'
            }`}
          >
            {settings.autoPauseOnContact ? dict.settings.on : dict.settings.off}
          </button>
        </div>
      </div>

      {/* 6–7. Gameplay & Turn Interval */}
      <div className="space-y-1.5 border-t border-[#C6A25A]/15 pt-2">
        <div className="flex items-center justify-between">
          <span className="text-[#D8CBB0]">{dict.settings.turnInterval}</span>
          <select
            value={settings.turnIntervalMonths}
            onChange={(e) => set('turnIntervalMonths', Number(e.target.value) as 3 | 6 | 12)}
            className="bg-[#1D1814] border border-[#C6A25A]/30 px-2 py-1 text-[11px] tabular-nums"
          >
            <option value={3}>3 {dict.settings.months}</option>
            <option value={6}>6 {dict.settings.months}</option>
            <option value={12}>12 {dict.settings.months}</option>
          </select>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[#D8CBB0]">{dict.settings.difficulty}</span>
          <select
            value={settings.difficulty}
            onChange={(e) => set('difficulty', e.target.value as SettingsState['difficulty'])}
            className="bg-[#1D1814] border border-[#C6A25A]/30 px-2 py-1 text-[11px]"
          >
            <option value="easy">{dict.settings.easy}</option>
            <option value="normal">{dict.settings.normal}</option>
            <option value="hard">{dict.settings.hard}</option>
          </select>
        </div>
      </div>

      {/* 8–9. Realism & Accessibility */}
      <div className="space-y-1.5 border-t border-[#C6A25A]/15 pt-2">
        <div className="flex items-center justify-between">
          <span className="text-[#D8CBB0]">{dict.settings.showConfidence}</span>
          <button
            onClick={() => set('showConfidenceBadges', !settings.showConfidenceBadges)}
            className={`px-2.5 py-0.5 text-[11px] border ${
              settings.showConfidenceBadges ? 'bg-[#2C6E49] border-[#4CA06F]' : 'bg-[#1D1814] border-[#C6A25A]/25'
            }`}
          >
            {settings.showConfidenceBadges ? dict.settings.on : dict.settings.off}
          </button>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[#D8CBB0]">{dict.settings.highContrast}</span>
          <button
            onClick={() => set('highContrast', !settings.highContrast)}
            className={`px-2.5 py-0.5 text-[11px] border ${
              settings.highContrast ? 'bg-[#2C6E49] border-[#4CA06F]' : 'bg-[#1D1814] border-[#C6A25A]/25'
            }`}
          >
            {settings.highContrast ? dict.settings.on : dict.settings.off}
          </button>
        </div>
      </div>

      {/* 10. Saves & Legacy Archives */}
      <div className="space-y-2 border-t border-[#C6A25A]/15 pt-2">
        <div className="text-[11px] text-[#B8A98E]">{dict.settings.saves}</div>
        <div className="grid grid-cols-2 gap-1.5">
          <button onClick={onSave} className="flex items-center justify-center gap-1 py-1.5 bg-[#C6A25A] text-[#14110E] font-semibold">
            <Save className="w-3 h-3" /> {dict.settings.saveNow}
          </button>
          <button onClick={onLoad} className="flex items-center justify-center gap-1 py-1.5 bg-[#2A231C] border border-[#C6A25A]/35">
            {dict.settings.loadNow}
          </button>
          <button onClick={onExport} className="flex items-center justify-center gap-1 py-1.5 bg-[#1D1814] border border-[#C6A25A]/25">
            <Download className="w-3 h-3" /> {dict.settings.exportJson}
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            className="flex items-center justify-center gap-1 py-1.5 bg-[#1D1814] border border-[#C6A25A]/25"
          >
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
        <div className="text-[10px] text-[#A99B80] pt-1">
          {dict.settings.legacyArchives}:{' '}
          <a href="/assets/aistudio/turon_fathi_1404_v4_99bf2390.html" target="_blank" rel="noreferrer" className="text-[#E8C97E] underline mr-2">V4</a>
          <a href="/turon_fathi_1404_v7.html" target="_blank" rel="noreferrer" className="text-[#E8C97E] underline mr-2">V7</a>
          <a href="/turon_fathi_1404_v7_1.html" target="_blank" rel="noreferrer" className="text-[#E8C97E] underline">V7.1</a>
        </div>
      </div>
    </div>
  );
};
