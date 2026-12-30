import React from 'react';
import type { Army, UnitClass } from '../types/game';

/**
 * V9.1 Original Vector Military Iconography
 * Clean, historically inspired silhouettes legible at small map sizes (14–22px).
 * Zero emoji, zero generic circles, zero copyrighted game assets.
 */

export type MilitaryIconKind =
  | 'elephant'
  | 'heavy_cavalry'
  | 'light_cavalry'
  | 'horse_archer'
  | 'archer'
  | 'spearman'
  | 'shield_infantry'
  | 'swordsman'
  | 'siege'
  | 'fleet';

export function getUnitIconKind(type: UnitClass): MilitaryIconKind {
  switch (type) {
    case 'war_elephant':
      return 'elephant';
    case 'heavy_cavalry':
    case 'armored_cavalry':
      return 'heavy_cavalry';
    case 'light_cavalry':
      return 'light_cavalry';
    case 'horse_archers':
      return 'horse_archer';
    case 'archers':
    case 'crossbowmen':
      return 'archer';
    case 'spearmen':
      return 'spearman';
    case 'shield_infantry':
      return 'shield_infantry';
    case 'battering_ram':
    case 'trebuchet':
    case 'catapult':
      return 'siege';
    case 'swordsmen':
    case 'garrison':
    default:
      return 'swordsman';
  }
}

/** Pick the most recognizable silhouette representing an army's main fighting strength. */
export function getDominantArmyIcon(army: Army): MilitaryIconKind {
  if (!army.regiments.length) return 'swordsman';
  // Prefer iconic arms if substantial (war elephants >= 15%, cavalry >= 35%, horse archers, etc.)
  const total = Math.max(1, army.regiments.reduce((s, r) => s + r.count, 0));
  const counts: Record<MilitaryIconKind, number> = {
    elephant: 0,
    heavy_cavalry: 0,
    light_cavalry: 0,
    horse_archer: 0,
    archer: 0,
    spearman: 0,
    shield_infantry: 0,
    swordsman: 0,
    siege: 0,
    fleet: 0,
  };
  for (const r of army.regiments) {
    counts[getUnitIconKind(r.type)] += r.count;
  }
  if (counts.elephant > 0 && counts.elephant / total >= 0.08) return 'elephant';
  if (counts.horse_archer >= total * 0.25) return 'horse_archer';
  if (counts.heavy_cavalry >= total * 0.25) return 'heavy_cavalry';
  if (counts.light_cavalry + counts.horse_archer + counts.heavy_cavalry >= total * 0.42) return 'light_cavalry';
  if (counts.siege >= total * 0.2) return 'siege';
  if (counts.archer >= total * 0.35) return 'archer';
  if (counts.shield_infantry >= counts.swordsman && counts.shield_infantry >= counts.spearman) return 'shield_infantry';
  if (counts.spearman >= counts.swordsman) return 'spearman';
  return 'swordsman';
}

interface UnitVectorIconProps {
  kind: MilitaryIconKind;
  className?: string;
}

export const UnitVectorIcon: React.FC<UnitVectorIconProps> = ({ kind, className = 'w-4 h-4' }) => {
  switch (kind) {
    case 'elephant':
      // Armored war elephant with howdah turret & curved tusk
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M9 5h5v3H9z" />
          <path d="M4 11c0-2.5 2-4.5 4.8-4.5h6.4c2.8 0 4.5 1.8 4.8 4.3l1.1 3.7c.2.8-.4 1.5-1.1 1.5h-.9l-1-3.2c-.3-.2-.8-.3-1.2-.3V19h-2.5v-4.2H11V19H8.5v-5.2L7 15.8c-.3.4-.9.4-1.2 0-.5-.7-.4-2 .4-2.8L4.8 14c-.6-.4-.8-1.8-.8-3z" />
          <path d="M19.2 14.3l2.6 1.5-2.1.6z" />
        </svg>
      );
    case 'heavy_cavalry':
      // Armored horseman silhouette with raised lance & pennant
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M4.5 18.5l1.5-5.5 3.6-2.2 2.2-3.3 1.4.4-1 3.1 4.2-.8 2.4-3.1 1.2.8-2.2 4.3-1.2 6.3h-2l.5-4.3-2.9.6-1.7 3.7H8.6l1.3-3.4-2.3.5L6.3 19z" />
          <path d="M10.2 3.2L19 9.5l-.8 1.1L9.5 4.3z" />
          <path d="M12.2 3.4h3.2l-1.1 1.7 1.1 1.4h-3.2z" />
        </svg>
      );
    case 'light_cavalry':
      // Swift steppe horse & rider with sabre
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M4 15.5l3.1-4.2 3.8-.9 1.6-3.9 1.8.6-1 3.1 3.7-1.1 3.1-2.5 1 .9-2.5 3.9-.4 7h-2l-.1-4.6-2.6.9-1.9 3.7H9.6l1.6-3.5-2.5.4-1.8 3.1H5.1l1.2-2.7z" />
          <path d="M12 5.2l3.8-2.5.6.9-3.2 2.6z" />
        </svg>
      );
    case 'horse_archer':
      // Mounted Timurid archer drawing composite bow
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M3.5 16.5l3.2-3.8 3.5-.8 1.2-3.5 1.8.5-.7 2.8 3.4-.5 2.7-2.6 1.1.9-2.2 3.8-.7 5.7h-1.9l.1-4.1-2.5.7-1.6 3.4H9l1.3-3.2-2.2.3-1.7 2.9H4.7l.8-2.5z" />
          <path d="M14.3 4.2c2.1 1.1 2.7 3.6 1.3 5.5l-.9-.6c1-1.3.7-3.1-.8-3.9l.4-1z" />
          <path d="M11.6 6.2h5.8v.9h-5.8z" />
        </svg>
      );
    case 'archer':
      // Composite bow and drawn arrow
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M9.5 3.2c5.3 2.5 7.4 8.2 4.8 14-.8 1.7-2.1 3.1-3.8 4.1l-1.3-1.5c1.3-.8 2.4-1.9 3.1-3.3 2.1-4.6.4-9.3-3.9-11.5l1.1-1.8z" />
          <path d="M9.2 4.5v15h.9v-15z" />
          <path d="M3.8 11.4h13.5l-2.3-2.3 1-1 4 4-4 4-1-1 2.3-2.3H3.8v-1.4z" />
        </svg>
      );
    case 'spearman':
      // Paired angled medieval spears / pikes
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M5.5 20L17 6.8l.4-3.3 1.4 3.5-1.1.7L6.5 20.8z" />
          <path d="M18.5 20L7 6.8 6.6 3.5 5.2 7l1.1.7L17.5 20.8z" />
          <path d="M11.2 4.2L12 1.8l.8 2.4v16.6h-1.6z" />
        </svg>
      );
    case 'shield_infantry':
      // Heater / round shield with sword behind
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2.5L4.5 5.8v5.9c0 4.8 3.2 8.7 7.5 10.1 4.3-1.4 7.5-5.3 7.5-10.1V5.8L12 2.5zm0 2.6l5.2 2.3v4.3c0 3.6-2.2 6.6-5.2 7.8-3-1.2-5.2-4.2-5.2-7.8V7.4L12 5.1z" />
          <path d="M11.2 7.8h1.6v8.2h-1.6zM9 10.4h6v1.4H9z" />
        </svg>
      );
    case 'siege':
      // Trebuchet / braced siege frame
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M3 18h18v2H3z" />
          <path d="M6.5 18L11.2 8.5h1.6L17.5 18h-2.1l-3.4-7-3.4 7z" />
          <path d="M4.2 6.2l15.2 5.4-.5 1.5L3.7 7.7z" />
          <circle cx="5.2" cy="9.2" r="2.2" />
          <path d="M18.2 9.8l1.6 1.6-1.6 1.6-1.6-1.6z" />
        </svg>
      );
    case 'fleet':
      // Medieval war galley with lateen sail
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 3v11h1.3V6.8l5.8 7.2H12v1.2h8l-2 4.5H6L3.6 15.2H11V4.5z" />
          <path d="M11.2 4.8L5.2 13.8h6z" />
          <path d="M4.5 21c1.8-.9 3.5-.9 5.3 0 1.8.9 3.5.9 5.3 0 1.4-.7 2.8-.8 4.2-.2v1.4c-1.4-.6-2.8-.5-4.2.2-1.8.9-3.5.9-5.3 0-1.8-.9-3.5-.9-5.3 0V21z" />
        </svg>
      );
    case 'swordsman':
    default:
      // Crossed Central Asian curved shamshir sabres
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M18.8 3.6c-4.5 1.2-8.2 4.3-11 8.5l-1.9-1.6-1 1.2 2 1.7-2.6 3.7 1.4 1 2.6-3.6 1.8 1.5 1-1.2-1.8-1.5c2.6-3.8 5.9-6.5 9.8-7.7l-.3-2z" />
          <path d="M5.2 3.6l-.3 2c3.9 1.2 7.2 3.9 9.8 7.7l-1.8 1.5 1 1.2 1.8-1.5 2.6 3.6 1.4-1-2.6-3.7 2-1.7-1-1.2-1.9 1.6c-2.8-4.2-6.5-7.3-11-8.5z" />
        </svg>
      );
  }
};
