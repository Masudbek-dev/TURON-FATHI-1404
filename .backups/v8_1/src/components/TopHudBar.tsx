import React from 'react';
import {
  Anchor,
  BookOpen,
  Coins,
  FlaskConical,
  Handshake,
  Landmark,
  RotateCcw,
  Settings,
  Shield,
  Users,
  Wheat,
} from 'lucide-react';
import { EMBEDDED_FLAGS } from '../data/historicalData';
import { getFactionProvinceCount, getFactionTotalManpower } from '../engine/campaignEngine';
import { getDict } from '../i18n';
import type { CampaignState, Locale, ZoomLevel } from '../types/game';

export type DrawerTab = 'province' | 'army' | 'research' | 'diplomacy' | 'naval' | 'codex' | null;

interface TopHudBarProps {
  campaign: CampaignState;
  locale: Locale;
  zoomLevel: ZoomLevel;
  inBattle: boolean;
  activeDrawer: DrawerTab;
  settingsOpen: boolean;
  onSelectDrawer: (tab: DrawerTab) => void;
  onToggleSettings: () => void;
  onJumpLod: (level: ZoomLevel) => void;
  onResetCamera: () => void;
}

export const TopHudBar: React.FC<TopHudBarProps> = ({
  campaign,
  locale,
  zoomLevel,
  inBattle,
  activeDrawer,
  settingsOpen,
  onSelectDrawer,
  onToggleSettings,
  onJumpLod,
  onResetCamera,
}) => {
  const dict = getDict(locale);
  const player = campaign.factions[campaign.playerFactionId];
  const provCount = getFactionProvinceCount(campaign, campaign.playerFactionId);
  const totalMen = getFactionTotalManpower(campaign, campaign.playerFactionId);
  const flagSrc = player?.flagKey ? EMBEDDED_FLAGS[player.flagKey] : null;

  const navItems: { id: Exclude<DrawerTab, null>; label: string; icon: React.ReactNode }[] = [
    { id: 'province', label: dict.tabs.province, icon: <Landmark className="w-3.5 h-3.5" /> },
    { id: 'army', label: dict.tabs.army, icon: <Shield className="w-3.5 h-3.5" /> },
    { id: 'research', label: dict.tabs.research, icon: <FlaskConical className="w-3.5 h-3.5" /> },
    { id: 'diplomacy', label: dict.tabs.diplomacy, icon: <Handshake className="w-3.5 h-3.5" /> },
    { id: 'naval', label: dict.tabs.naval, icon: <Anchor className="w-3.5 h-3.5" /> },
    { id: 'codex', label: dict.tabs.codex, icon: <BookOpen className="w-3.5 h-3.5" /> },
  ];

  return (
    <header className="fixed top-0 left-0 right-0 z-20 flex items-center justify-between gap-2 px-3 h-11 bg-[#14110E]/92 border-b border-[#C6A25A]/30 text-[#F4ECE0] select-none">
      {/* Left: Faction identity & key resources */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          {flagSrc ? (
            <img src={flagSrc} alt={player?.name || 'Flag'} className="w-6 h-4 object-cover border border-[#C6A25A]/50" />
          ) : (
            <div className="w-5 h-4 border border-[#C6A25A]/50" style={{ backgroundColor: player?.color || '#1e8f9c' }} />
          )}
          <span className="font-serif text-xs font-semibold tracking-wide text-[#E8C97E] whitespace-nowrap">
            {player?.rulerTitle} · {player?.name}
          </span>
        </div>

        <div className="hidden lg:flex items-center gap-2.5 text-xs tabular-nums border-l border-[#C6A25A]/20 pl-2.5 whitespace-nowrap">
          <span className="text-[#D8CBB0]">
            <strong className="text-[#F4ECE0]">{campaign.year}</strong> {dict.seasons[campaign.season]} · T{campaign.turn}
          </span>
          <span className="flex items-center gap-1 text-[#E8C97E]" title={dict.hud.gold}>
            <Coins className="w-3.5 h-3.5" /> {player?.gold ?? 0}
          </span>
          <span className="flex items-center gap-1 text-[#95C47B]" title={dict.hud.food}>
            <Wheat className="w-3.5 h-3.5" /> {player?.food ?? 0}
          </span>
          <span className="flex items-center gap-1 text-[#E0C39B]" title={dict.hud.manpower}>
            <Users className="w-3.5 h-3.5" /> {totalMen.toLocaleString()}
          </span>
          <span className="hidden xl:inline text-[#B8A98E]" title={dict.hud.provinces}>
            {provCount}/80
          </span>
        </div>
      </div>

      {/* Center: Continuous 4-level LOD framing controls + Reset Camera */}
      <div className="hidden md:flex items-center gap-1">
        <div className="flex items-center border border-[#C6A25A]/25 bg-[#1D1814]">
          {([1, 2, 3, 4] as ZoomLevel[]).map((lvl) => (
            <button
              key={lvl}
              onClick={() => onJumpLod(lvl)}
              className={`px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                zoomLevel === lvl
                  ? 'bg-[#C6A25A] text-[#14110E]'
                  : 'text-[#C8B99D] hover:bg-[#2A231C]'
              }`}
            >
              {lvl === 1
                ? dict.hud.lodStrategic
                : lvl === 2
                  ? dict.hud.lodRegional
                  : lvl === 3
                    ? dict.hud.lodTactical
                    : dict.hud.lodBattle}
            </button>
          ))}
        </div>
        <button
          onClick={onResetCamera}
          title="Reset camera (R)"
          className="p-1.5 bg-[#1D1814] border border-[#C6A25A]/25 text-[#D8CBB0] hover:border-[#C6A25A] hover:text-[#E8C97E]"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Right: Drawer buttons + Settings */}
      <nav className="flex items-center gap-1 shrink-0">
        {!inBattle &&
          navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => onSelectDrawer(activeDrawer === item.id ? null : item.id)}
              title={item.label}
              className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium border transition-colors whitespace-nowrap ${
                activeDrawer === item.id
                  ? 'bg-[#C6A25A] text-[#14110E] border-[#C6A25A]'
                  : 'bg-[#1D1814] text-[#D8CBB0] border-[#C6A25A]/20 hover:border-[#C6A25A]/55'
              }`}
            >
              {item.icon}
              <span className="hidden xl:inline">{item.label}</span>
            </button>
          ))}

        <button
          onClick={onToggleSettings}
          title={dict.tabs.settings}
          className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium border transition-colors whitespace-nowrap ${
            settingsOpen
              ? 'bg-[#C6A25A] text-[#14110E] border-[#C6A25A]'
              : 'bg-[#1D1814] text-[#D8CBB0] border-[#C6A25A]/20 hover:border-[#C6A25A]/55'
          }`}
        >
          <Settings className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{locale.toUpperCase()}</span>
        </button>
      </nav>
    </header>
  );
};
