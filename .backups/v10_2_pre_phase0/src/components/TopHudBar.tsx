import React from 'react';
import {
  Anchor,
  BookOpen,
  Coins,
  Crown,
  Eye,
  FlaskConical,
  Handshake,
  Landmark,
  RotateCcw,
  Route,
  ScrollText,
  Settings,
  Shield,
  Target,
  TrendingUp,
  Users,
  Wheat,
} from 'lucide-react';
import { getHistoricalFlag } from '../data/historicalFlags';
import { getFactionProvinceCount, getFactionTotalManpower } from '../engine/campaignEngine';
import { getDict } from '../i18n';
import type { CampaignState, Locale, ZoomLevel } from '../types/game';

export type DrawerTab =
  | 'overview'
  | 'province'
  | 'economy'
  | 'army'
  | 'research'
  | 'diplomacy'
  | 'intelligence'
  | 'events'
  | 'objectives'
  | 'naval'
  | 'codex'
  | null;

interface TopHudBarProps {
  campaign: CampaignState;
  locale: Locale;
  zoomLevel: ZoomLevel;
  inBattle: boolean;
  activeDrawer: DrawerTab;
  settingsOpen: boolean;
  showRoutes: boolean;
  onSelectDrawer: (tab: DrawerTab) => void;
  onToggleSettings: () => void;
  onToggleRoutes: () => void;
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
  showRoutes,
  onSelectDrawer,
  onToggleSettings,
  onToggleRoutes,
  onJumpLod,
  onResetCamera,
}) => {
  const dict = getDict(locale);
  const player = campaign.factions[campaign.playerFactionId];
  const provCount = getFactionProvinceCount(campaign, campaign.playerFactionId);
  const totalMen = getFactionTotalManpower(campaign, campaign.playerFactionId);
  const flagSrc = player ? getHistoricalFlag(player.id, player.flagKey).src : null;

  const navItems: { id: Exclude<DrawerTab, null>; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: dict.tabs.overview, icon: <Crown className="w-3.5 h-3.5" /> },
    { id: 'province', label: dict.tabs.province, icon: <Landmark className="w-3.5 h-3.5" /> },
    { id: 'economy', label: dict.tabs.economy, icon: <TrendingUp className="w-3.5 h-3.5" /> },
    { id: 'army', label: dict.tabs.army, icon: <Shield className="w-3.5 h-3.5" /> },
    { id: 'diplomacy', label: dict.tabs.diplomacy, icon: <Handshake className="w-3.5 h-3.5" /> },
    { id: 'research', label: dict.tabs.research, icon: <FlaskConical className="w-3.5 h-3.5" /> },
    { id: 'intelligence', label: dict.tabs.intelligence, icon: <Eye className="w-3.5 h-3.5" /> },
    { id: 'events', label: dict.tabs.events, icon: <ScrollText className="w-3.5 h-3.5" /> },
    { id: 'objectives', label: dict.tabs.objectives, icon: <Target className="w-3.5 h-3.5" /> },
    { id: 'naval', label: dict.tabs.naval, icon: <Anchor className="w-3.5 h-3.5" /> },
    { id: 'codex', label: dict.tabs.codex, icon: <BookOpen className="w-3.5 h-3.5" /> },
  ];

  return (
    <header className="fixed top-0 left-0 right-0 z-20 flex items-center justify-between gap-2 px-3 h-10 bg-[#181B20] border-b border-[#323944] text-[#F0F2F5] select-none">
      {/* Left: Empire Identity & Core Economy Readout */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          {flagSrc ? (
            <img src={flagSrc} alt={player?.name || 'Flag'} className="w-6 h-4 object-cover border border-black/50" />
          ) : (
            <div className="w-5 h-3.5 border border-black/40" style={{ backgroundColor: player?.color || '#2B4C7E' }} />
          )}
          <span className="text-xs font-semibold tracking-wide text-[#F0F2F5] whitespace-nowrap">
            {player?.name}
          </span>
        </div>

        <div className="hidden lg:flex items-center gap-3 text-[11px] tabular-nums border-l border-[#323944] pl-3 whitespace-nowrap">
          <span className="text-[#B6BEC9]">
            <strong className="text-[#F0F2F5]">{campaign.year}</strong> · {dict.seasons[campaign.season]} · T{campaign.turn}
          </span>
          <span className="flex items-center gap-1 text-[#C9AE70]" title={dict.hud.gold}>
            <Coins className="w-3.5 h-3.5" /> {player?.gold ?? 0}
          </span>
          <span className="flex items-center gap-1 text-[#6DAE7B]" title={dict.hud.food}>
            <Wheat className="w-3.5 h-3.5" /> {player?.food ?? 0}
          </span>
          <span className="flex items-center gap-1 text-[#F0F2F5]" title={dict.hud.manpower}>
            <Users className="w-3.5 h-3.5 text-[#86909F]" /> {totalMen.toLocaleString()}
          </span>
          <span className="hidden xl:inline text-[#86909F]" title={dict.hud.provinces}>
            {provCount}/80
          </span>
        </div>
      </div>

      {/* Center: Compact 2D -> 3D Map Zoom Switcher */}
      <div className="hidden md:flex items-center gap-1">
        <div className="flex items-center bg-[#20242B] border border-[#323944]">
          {([1, 2, 3, 4] as ZoomLevel[]).map((lvl) => (
            <button
              key={lvl}
              onClick={() => onJumpLod(lvl)}
              className={`px-2 py-1 text-[10.5px] font-medium transition-colors whitespace-nowrap ${
                zoomLevel === lvl
                  ? 'bg-[#C9AE70] text-[#14171C] font-semibold'
                  : 'text-[#B6BEC9] hover:bg-[#282E37] hover:text-[#F0F2F5]'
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
        {!inBattle && (
          <button
            type="button"
            onClick={onToggleRoutes}
            title={dict.hud.routes}
            className={`flex items-center gap-1 px-1.5 py-1 text-[10.5px] font-medium border transition-colors whitespace-nowrap ${
              showRoutes
                ? 'bg-[#C9AE70] text-[#14171C] border-[#C9AE70]'
                : 'bg-[#20242B] text-[#B6BEC9] border-[#323944] hover:border-[#C9AE70] hover:text-[#F0F2F5]'
            }`}
          >
            <Route className="w-3 h-3" />
            <span className="hidden 2xl:inline">{dict.hud.routes}</span>
          </button>
        )}
        <button
          onClick={onResetCamera}
          title="Reset camera (R)"
          className="p-1.5 bg-[#20242B] border border-[#323944] text-[#B6BEC9] hover:border-[#C9AE70] hover:text-[#F0F2F5]"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
      </div>

      {/* Right: Clean Single-Line Navigation */}
      <nav className="flex items-center gap-1 shrink-0">
        {!inBattle &&
          navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => onSelectDrawer(activeDrawer === item.id ? null : item.id)}
              title={item.label}
              className={`flex items-center gap-1 px-1.5 py-1 text-[10px] font-medium border transition-colors whitespace-nowrap ${
                activeDrawer === item.id
                  ? 'bg-[#C9AE70] text-[#14171C] border-[#C9AE70]'
                  : 'bg-[#20242B] text-[#B6BEC9] border-[#323944] hover:border-[#86909F] hover:text-[#F0F2F5]'
              }`}
            >
              {item.icon}
              <span className="hidden 2xl:inline">{item.label}</span>
            </button>
          ))}

        <button
          onClick={onToggleSettings}
          title={dict.tabs.settings}
          className={`flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium border transition-colors whitespace-nowrap ${
            settingsOpen
              ? 'bg-[#C9AE70] text-[#14171C] border-[#C9AE70]'
              : 'bg-[#20242B] text-[#B6BEC9] border-[#323944] hover:border-[#86909F] hover:text-[#F0F2F5]'
          }`}
        >
          <Settings className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{locale.toUpperCase()}</span>
        </button>
      </nav>
    </header>
  );
};
