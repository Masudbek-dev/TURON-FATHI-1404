import { useEffect, type MutableRefObject } from 'react';
import { audioEngine } from '../engine/audioEngine';
import { stepBattle } from '../engine/battleEngine';
import type { World3DEngine } from '../engine/world3DEngine';
import type { BattleState } from '../types/game';

interface UseBattleLoopOptions {
  battleRef: MutableRefObject<BattleState | null>;
  engineRef: MutableRefObject<World3DEngine | null>;
  onFinishBattle: (battle: BattleState) => void;
  onSnapshot: (snapshot: BattleState) => void;
}

/**
 * Decoupled real-time battle simulation loop.
 * Preserves fixed dt clamping (0.001..0.06s), audio cue cooldown gating,
 * and throttled (~110 ms) React HUD snapshots without altering combat math.
 */
export function useBattleLoop({
  battleRef,
  engineRef,
  onFinishBattle,
  onSnapshot,
}: UseBattleLoopOptions): void {
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let lastHudSync = 0;
    let lastSfx = 0;

    const tick = (ts: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.06, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const b = battleRef.current;
      if (!b) return;

      const ev = stepBattle(b, dt);
      engineRef.current?.syncBattle(b);

      if (ts - lastSfx > 380) {
        if (ev.siegeHit) {
          audioEngine.play('siege');
          lastSfx = ts;
        } else if (ev.firedVolley) {
          audioEngine.play('volley');
          lastSfx = ts;
        } else if (ev.meleeClash) {
          audioEngine.play('clash');
          lastSfx = ts;
        } else if (!b.paused && ts - lastSfx > 3800) {
          audioEngine.play('ambience');
          lastSfx = ts;
        }
      }

      if (b.finished) {
        onFinishBattle(b);
        return;
      }

      if (ts - lastHudSync > 110) {
        lastHudSync = ts;
        onSnapshot({ ...b, units: [...b.units] });
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [battleRef, engineRef, onFinishBattle, onSnapshot]);
}
